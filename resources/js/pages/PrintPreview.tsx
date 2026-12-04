import { Head, Link, usePage } from '@inertiajs/react'
import { AlertTriangle, ArrowLeft, Printer, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapBrandMark } from '../components/TatapBrandMark'
import { QrMatrix } from '../components/ui/QrMatrix'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

type PrintTemplate = 'rekap' | 'sp' | 'gate-pass' | 'kartu' | 'eksekutif'

interface PrintPageProps extends SharedPageProps {
  template: PrintTemplate
  refId: string | null
}

interface RekapRow {
  student_id: string
  nisn: string
  nama: string
  kelas: string
  hadir: number
  terlambat: number
  sakit: number
  izin: number
  alpha: number
  bolos_jp: number
  persentase_kehadiran: string
}

interface WarningLetter {
  id: string
  student_id: string
  student_name: string
  student_identity: string
  classroom_name: string | null
  discipline_points: number
  level: number
  issued_at: string
  verification_code: string
  verify_url: string
  issued_by_name: string
}

interface GatePass {
  id: string
  student_name: string
  classroom_name: string | null
  reason: string
  valid_from: string
  valid_until: string
  returned_at: string | null
  status: string
}

interface Student {
  id: string
  identity_number: string
  full_name: string
  photo_path: string | null
  classroom_name: string | null
  grade_level: string | number | null
  discipline_points: number
}

interface ExecutiveData {
  today: {
    date: string
    total_active_students: number
    present_count: number
    attendance_rate_pct: number
    counts: Record<string, number>
  }
  trend_7_days: Array<{ date: string; attendance_rate_pct: number; late: number; absent: number }>
  classrooms: Array<{
    classroom_id: number
    name: string
    grade_level: string | number
    total_students: number
    present: number
    late: number
    absent: number
    bolos: number
    attendance_rate_pct: number
  }>
  pending_documents_count: number
  early_warning_summary: {
    total_flagged: number
    critical_count: number
    high_count: number
    warning_count: number
  }
  generated_at: string
}

type PrintPayload =
  | {
      kind: 'rekap'
      rows: RekapRow[]
      meta: { from: string; to: string; total_students: number }
    }
  | { kind: 'sp'; letter: WarningLetter }
  | { kind: 'gate-pass'; pass: GatePass }
  | { kind: 'kartu'; student: Student }
  | { kind: 'eksekutif'; dash: ExecutiveData }

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; payload: PrintPayload }

const TEMPLATE_LABELS: Record<PrintTemplate, string> = {
  rekap: 'Rekap kehadiran',
  sp: 'Surat peringatan',
  'gate-pass': 'Gate pass',
  kartu: 'Kartu pelajar',
  eksekutif: 'Laporan eksekutif',
}

const BACK_LINKS: Record<PrintTemplate, string> = {
  rekap: '/app/reports',
  sp: '/app/discipline',
  'gate-pass': '/app/gate-passes',
  kartu: '/app/master/students',
  eksekutif: '/app/dashboard',
}

function textInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export default function PrintPreview() {
  const { template, refId, school, auth } = usePage<PrintPageProps>().props
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  const load = useCallback(async () => {
    setState({ status: 'loading' })

    const requiresId = template === 'sp' || template === 'gate-pass' || template === 'kartu'
    if (requiresId && (!refId || refId.trim().length === 0)) {
      setState({
        status: 'error',
        message:
          'Dokumen ini memerlukan nomor rujukan (?id=...). Buka cetak dari halaman data yang sesuai.',
      })
      return
    }

    try {
      if (template === 'rekap') {
        if (refId && !/^\d+$/.test(refId)) {
          setState({
            status: 'error',
            message: 'Rujukan rombel tidak valid. Gunakan ID rombel berupa angka.',
          })
          return
        }
        const query = new URLSearchParams({ format: 'json' })
        if (refId) query.set('classroom_id', refId)
        const res = await apiRequest<{
          data: RekapRow[]
          meta: { from: string; to: string; total_students: number }
        }>(`/api/v1/reports/attendance/export?${query.toString()}`)
        setState({ status: 'ready', payload: { kind: 'rekap', rows: res.data, meta: res.meta } })
        return
      }

      if (template === 'sp') {
        const res = await apiRequest<{ data: WarningLetter[] }>('/api/v1/warning-letters')
        const letter = res.data.find((item) => item.id === refId)
        if (!letter) {
          setState({
            status: 'error',
            message: 'Surat peringatan tidak ditemukan atau tidak dapat diakses akun ini.',
          })
          return
        }
        setState({ status: 'ready', payload: { kind: 'sp', letter } })
        return
      }

      if (template === 'gate-pass') {
        const res = await apiRequest<{ data: GatePass[] }>('/api/v1/gate-passes')
        const pass = res.data.find((item) => item.id === refId)
        if (!pass) {
          setState({
            status: 'error',
            message: 'Gate pass tidak ditemukan atau tidak dapat diakses akun ini.',
          })
          return
        }
        setState({ status: 'ready', payload: { kind: 'gate-pass', pass } })
        return
      }

      if (template === 'kartu') {
        const res = await apiRequest<{ data: Student }>(`/api/v1/master/students/${refId}`)
        setState({ status: 'ready', payload: { kind: 'kartu', student: res.data } })
        return
      }

      if (template === 'eksekutif') {
        const res = await apiRequest<{ data: ExecutiveData }>('/api/v1/dashboard/executive')
        setState({ status: 'ready', payload: { kind: 'eksekutif', dash: res.data } })
        return
      }

      setState({ status: 'error', message: 'Template cetak tidak dikenal.' })
    } catch (err) {
      setState({
        status: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Gagal memuat data dokumen. Periksa koneksi ke server sekolah.',
      })
    }
  }, [refId, template])

  useEffect(() => {
    void load()
  }, [load])

  const schoolName = school?.school_name ?? 'TATAP'
  const principalName = school?.principal_name ?? ''
  const principalNip = school?.principal_nip ?? ''
  const printedAt = new Date().toISOString()
  const backHref = BACK_LINKS[template] ?? '/app'

  const signatureBlock = (signerLabel: string, signerName: string, signerNip?: string) => (
    <div style={{ marginTop: '10mm', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12mm' }}>
      <div style={{ fontSize: '9pt' }}>
        <div>Dicetak oleh</div>
        <div style={{ height: '16mm' }} />
        <div style={{ fontWeight: 600 }}>{auth.user?.full_name ?? '—'}</div>
        <div>{auth.user?.identity_number ?? ''}</div>
      </div>
      <div style={{ fontSize: '9pt', textAlign: 'right' }}>
        <div>{signerLabel}</div>
        <div style={{ height: '16mm' }} />
        <div style={{ fontWeight: 600 }}>{signerName || '—'}</div>
        <div>{signerNip ? `NIP ${signerNip}` : ''}</div>
      </div>
    </div>
  )

  return (
    <>
      <Head title={`Cetak — ${TEMPLATE_LABELS[template] ?? 'Dokumen'}`} />
      <style>{`@media print { @page { size: ${template === 'eksekutif' ? 'A4 landscape' : 'A4'}; margin: 12mm; } .print-main { background: #fff !important; padding: 0 !important; } }`}</style>

      <main className="print-main" style={{ minHeight: '100dvh', background: '#e7ebef', padding: '24px 16px 56px' }}>
        <div
          className="no-print"
          style={{
            maxWidth: '1100px',
            margin: '0 auto 20px',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <Link href={backHref} className="btn">
            <ArrowLeft aria-hidden="true" />
            Kembali
          </Link>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <div className="text-sm font-bold tracking-tight">{TEMPLATE_LABELS[template]}</div>
            <div className="text-xs text-[var(--muted-strong)]">{schoolName}</div>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => void load()}
            disabled={state.status === 'loading'}
          >
            <RefreshCw aria-hidden="true" />
            Muat ulang
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
            disabled={state.status !== 'ready'}
          >
            <Printer aria-hidden="true" />
            Cetak / Simpan PDF
          </button>
        </div>

        <div aria-live="polite" className="sr-only">
          {state.status === 'loading' ? 'Memuat dokumen' : ''}
        </div>

        {state.status === 'loading' && (
          <section className="card" style={{ maxWidth: '420px', margin: '0 auto' }}>
            <div className="card-title">Memuat…</div>
            <p className="card-sub">Menyiapkan dokumen cetak dari data server.</p>
          </section>
        )}

        {state.status === 'error' && (
          <section className="card" style={{ maxWidth: '560px', margin: '0 auto' }}>
            <div className="alert error" role="alert">
              <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
              <div>
                <strong>Dokumen tidak dapat dicetak</strong>
                {state.message}
              </div>
            </div>
            <div className="row mt-4">
              <Link href={backHref} className="btn btn-sm">
                Kembali ke data
              </Link>
              <button type="button" className="btn btn-sm" onClick={() => void load()}>
                Coba lagi
              </button>
            </div>
          </section>
        )}

        {state.status === 'ready' && state.payload.kind === 'rekap' && (
          <section className="paper">
            <div className="print-head" style={{ display: 'flex', alignItems: 'center', gap: '4mm' }}>
              <TatapBrandMark logoPath={school?.logo_path} variant="school-placeholder" size={44} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '15pt', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {schoolName}
                </div>
                <div style={{ fontSize: '8.5pt', color: '#475569' }}>
                  {school?.npsn ? `NPSN ${school.npsn}` : ''}
                  {school?.address ? ` · ${school.address}` : ''}
                </div>
              </div>
              <img src="/brand/tatap-mark-mono.svg" alt="" aria-hidden="true" width={26} height={26} style={{ opacity: 0.72 }} />
            </div>
            <div style={{ textAlign: 'center', margin: '6mm 0 4mm' }}>
              <h2 style={{ fontSize: '13pt', fontWeight: 700 }}>REKAP KEHADIRAN SISWA</h2>
              <p style={{ fontSize: '9pt', color: '#475569' }}>
                Periode {formatDateId(state.payload.meta.from)} –{' '}
                {formatDateId(state.payload.meta.to)} · {state.payload.meta.total_students} siswa
              </p>
            </div>

            {state.payload.rows.length === 0 ? (
              <p style={{ fontSize: '9.5pt' }}>
                Belum ada data kehadiran pada periode dan rombel ini.
              </p>
            ) : (
              <table className="print-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>NISN</th>
                    <th>Nama siswa</th>
                    <th>Kelas</th>
                    <th className="num">Hadir</th>
                    <th className="num">Terlambat</th>
                    <th className="num">Sakit</th>
                    <th className="num">Izin</th>
                    <th className="num">Alpha</th>
                    <th className="num">Bolos JP</th>
                    <th className="num">Kehadiran</th>
                  </tr>
                </thead>
                <tbody>
                  {state.payload.rows.map((row, index) => (
                    <tr key={row.student_id}>
                      <td>{index + 1}</td>
                      <td className="mono">{row.nisn}</td>
                      <td>{row.nama}</td>
                      <td>{row.kelas}</td>
                      <td className="num">{row.hadir}</td>
                      <td className="num">{row.terlambat}</td>
                      <td className="num">{row.sakit}</td>
                      <td className="num">{row.izin}</td>
                      <td className="num">{row.alpha}</td>
                      <td className="num">{row.bolos_jp}</td>
                      <td className="num">{row.persentase_kehadiran}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <p style={{ fontSize: '8pt', marginTop: '3mm' }}>
              Catatan: rekap diambil dari presensi gerbang dan presensi jam pelajaran. Dokumen ini
              tidak memuat kode verifikasi publik.
            </p>
            {signatureBlock('Kepala Sekolah', principalName, principalNip)}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '7.5pt',
                color: '#475569',
                marginTop: '8mm',
                borderTop: '1px solid #cbd5e1',
                paddingTop: '2mm',
              }}
            >
              <span>Dokumen dihasilkan TATAP · bukan TTE tersertifikasi</span>
              <span>Dicetak {formatDateId(printedAt)}</span>
            </div>
          </section>
        )}

        {state.status === 'ready' && state.payload.kind === 'sp' && (
          <section className="paper">
            <div className="print-head" style={{ display: 'flex', alignItems: 'center', gap: '4mm' }}>
              <TatapBrandMark logoPath={school?.logo_path} variant="school-placeholder" size={44} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '15pt', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {schoolName}
                </div>
                <div style={{ fontSize: '8.5pt', color: '#475569' }}>
                  {school?.npsn ? `NPSN ${school.npsn}` : ''}
                  {school?.address ? ` · ${school.address}` : ''}
                </div>
              </div>
              <img src="/brand/tatap-mark-mono.svg" alt="" aria-hidden="true" width={26} height={26} style={{ opacity: 0.72 }} />
            </div>
            <div style={{ textAlign: 'center', margin: '6mm 0 4mm' }}>
              <h2 style={{ fontSize: '13pt', fontWeight: 700 }}>
                SURAT PERINGATAN SISWA (SP{state.payload.letter.level})
              </h2>
              <p style={{ fontSize: '9pt', color: '#475569' }}>
                Diterbitkan {formatDateId(state.payload.letter.issued_at)} · Kode{' '}
                {state.payload.letter.verification_code}
              </p>
            </div>

            <table className="print-table" style={{ width: '100%' }}>
              <tbody>
                <tr>
                  <th style={{ width: '38mm' }}>Nama</th>
                  <td>{state.payload.letter.student_name}</td>
                </tr>
                <tr>
                  <th>NISN</th>
                  <td className="mono">{state.payload.letter.student_identity}</td>
                </tr>
                <tr>
                  <th>Kelas</th>
                  <td>{state.payload.letter.classroom_name ?? '—'}</td>
                </tr>
                <tr>
                  <th>Total poin</th>
                  <td>{state.payload.letter.discipline_points} poin</td>
                </tr>
              </tbody>
            </table>

            <p style={{ fontSize: '9.5pt', marginTop: '4mm' }}>
              Berdasarkan akumulasi pelanggaran tata tertib sekolah, siswa tersebut di atas
              menerima Surat Peringatan level {state.payload.letter.level}. Surat ini menjadi
              pemberitahuan resmi kepada orang tua/wali dan wajib ditindaklanjuti melalui pembinaan
              Guru BK.
            </p>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: '8mm',
                marginTop: '6mm',
              }}
            >
              <div style={{ fontSize: '8.5pt', maxWidth: '70mm' }}>
                <div style={{ fontWeight: 600, marginBottom: '2mm' }}>Verifikasi keaslian</div>
                <div className="mono">{state.payload.letter.verification_code}</div>
                <div style={{ wordBreak: 'break-all' }}>{state.payload.letter.verify_url}</div>
              </div>
              <QrMatrix
                value={state.payload.letter.verify_url}
                size={104}
                label="QR verifikasi surat peringatan"
              />
            </div>

            {signatureBlock('Kepala Sekolah', principalName, principalNip)}
            <div style={{ fontSize: '8pt', marginTop: '4mm' }}>
              Penerbit surat: {state.payload.letter.issued_by_name}. QR memverifikasi keaslian
              internal dokumen, bukan tanda tangan elektronik tersertifikasi (bukan TTE).
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '7.5pt',
                color: '#475569',
                marginTop: '4mm',
                borderTop: '1px solid #cbd5e1',
                paddingTop: '2mm',
              }}
            >
              <span>Dokumen dihasilkan TATAP</span>
              <span>Dicetak {formatDateId(printedAt)}</span>
            </div>
          </section>
        )}

        {state.status === 'ready' && state.payload.kind === 'gate-pass' && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '8mm 0' }}>
            <section className="paper-slip">
              <div style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 800 }}>
                GATE PASS
              </div>
              <div style={{ textAlign: 'center', fontSize: '8pt', color: '#475569' }}>
                {schoolName}
              </div>
              <div style={{ marginTop: '4mm', fontSize: '9pt' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Nama</span>
                  <strong>{state.payload.pass.student_name}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Kelas</span>
                  <strong>{state.payload.pass.classroom_name ?? '—'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Alasan</span>
                  <strong style={{ textAlign: 'right', maxWidth: '44mm' }}>
                    {state.payload.pass.reason}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Keluar</span>
                  <strong>
                    {formatDateId(state.payload.pass.valid_from)} ·{' '}
                    {formatTimeWib(state.payload.pass.valid_from)}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Kembali</span>
                  <strong>
                    {formatDateId(state.payload.pass.valid_until)} ·{' '}
                    {formatTimeWib(state.payload.pass.valid_until)}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5mm 0' }}>
                  <span>Status</span>
                  <strong>{state.payload.pass.status}</strong>
                </div>
              </div>
              <div
                style={{
                  borderTop: '1px dashed #94a3b8',
                  marginTop: '4mm',
                  paddingTop: '2mm',
                  textAlign: 'center',
                  fontSize: '7.5pt',
                }}
              >
                Satpam memindai kartu siswa atau gate pass saat keluar dan kembali. Pass hangus
                setelah batas kembali.
              </div>
              <div
                style={{ textAlign: 'center', fontSize: '7pt', color: '#64748b', marginTop: '2mm' }}
              >
                Dicetak {formatDateId(printedAt)} · {formatTimeWib(printedAt)} · TATAP
              </div>
            </section>
          </div>
        )}

        {state.status === 'ready' && state.payload.kind === 'kartu' && (
          <div>
            <div
              className="paper-card"
              style={{ marginBottom: '6mm', display: 'flex', gap: '4mm' }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '7.5pt', fontWeight: 700, color: '#475569' }}>
                  {schoolName}
                </div>
                <div style={{ fontSize: '11pt', fontWeight: 800, marginTop: '2mm' }}>
                  {state.payload.student.full_name}
                </div>
                <div style={{ fontSize: '7.5pt', marginTop: '1mm' }}>
                  NISN {state.payload.student.identity_number}
                </div>
                <div style={{ fontSize: '7.5pt' }}>
                  Kelas {state.payload.student.classroom_name ?? '—'}
                </div>
                <div style={{ fontSize: '7.5pt' }}>NPSN {school?.npsn ?? '—'}</div>
              </div>
              {state.payload.student.photo_path ? (
                <img
                  src={state.payload.student.photo_path}
                  alt={`Foto ${state.payload.student.full_name}`}
                  style={{
                    width: '22mm',
                    height: '28mm',
                    objectFit: 'cover',
                    borderRadius: '2mm',
                    border: '1px solid #cbd5e1',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '22mm',
                    height: '28mm',
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '2mm',
                    background: '#f1f5f9',
                    fontWeight: 700,
                    fontSize: '11pt',
                    color: '#475569',
                  }}
                  aria-hidden="true"
                >
                  {textInitials(state.payload.student.full_name)}
                </div>
              )}
            </div>

            <div className="paper-card" style={{ background: '#0f172a', color: '#fff' }}>
              <div style={{ fontSize: '7pt', letterSpacing: '0.08em', color: '#bef264' }}>
                KARTU PELAJAR
              </div>
              <img
                src="/brand/tatap-lockup-light.svg"
                alt="TATAP"
                style={{ height: '7.5mm', width: 'auto', display: 'block', marginTop: '3mm' }}
              />
              <div style={{ fontSize: '7.5pt', color: '#cbd5e1', marginTop: '1.5mm' }}>{schoolName}</div>
              <div style={{ position: 'absolute', left: '4mm', bottom: '4mm', fontSize: '6.5pt', color: '#cbd5e1' }}>
                QR dinamis siswa diterbitkan di aplikasi siswa, tidak dicetak pada kartu ini.
              </div>
            </div>
            <p className="tiny" style={{ textAlign: 'center', marginTop: '4mm' }}>
              Ukuran CR80 85,6 × 54 mm. Sisi depan dan belakang. Kartu ini bukan TTE.
            </p>
          </div>
        )}

        {state.status === 'ready' && state.payload.kind === 'eksekutif' && (
          <section className="paper" style={{ width: '297mm', minHeight: '210mm', maxWidth: '100%' }}>
            <div className="print-head" style={{ display: 'flex', alignItems: 'center', gap: '4mm' }}>
              <TatapBrandMark logoPath={school?.logo_path} variant="school-placeholder" size={44} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '15pt', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {schoolName}
                </div>
                <div style={{ fontSize: '8.5pt', color: '#475569' }}>
                  {school?.npsn ? `NPSN ${school.npsn}` : ''} · Laporan eksekutif{' '}
                  {formatDateId(state.payload.dash.today.date)}
                </div>
              </div>
              <img src="/brand/tatap-mark-mono.svg" alt="" aria-hidden="true" width={26} height={26} style={{ opacity: 0.72 }} />
            </div>
            <div style={{ textAlign: 'center', margin: '5mm 0 4mm' }}>
              <h2 style={{ fontSize: '13pt', fontWeight: 700 }}>
                LAPORAN KEHADIRAN DAN KEDISIPLINAN
              </h2>
              <p style={{ fontSize: '9pt', color: '#475569' }}>
                Ringkasan untuk kepala sekolah dan yayasan
              </p>
            </div>

            <div style={{ display: 'flex', gap: '6mm', marginBottom: '5mm' }}>
              {[
                {
                  label: 'Kehadiran siswa',
                  value: `${state.payload.dash.today.attendance_rate_pct}%`,
                  sub: `${state.payload.dash.today.present_count} dari ${state.payload.dash.today.total_active_students} siswa`,
                },
                {
                  label: 'Terlambat',
                  value: String(state.payload.dash.today.counts.TERLAMBAT ?? 0),
                  sub: 'scan gerbang setelah batas masuk',
                },
                {
                  label: 'Alpha atau bolos',
                  value: String(
                    (state.payload.dash.today.counts.ALPHA ?? 0) +
                      (state.payload.dash.today.counts.BOLOS_JP ?? 0)
                  ),
                  sub: 'tanpa izin dan tanpa gate pass',
                },
                {
                  label: 'Radar perwalian',
                  value: String(state.payload.dash.early_warning_summary.total_flagged),
                  sub: `${state.payload.dash.early_warning_summary.critical_count} kritis`,
                },
              ].map((tile) => (
                <div
                  key={tile.label}
                  style={{
                    flex: 1,
                    border: '1px solid #cbd5e1',
                    borderRadius: '3mm',
                    padding: '4mm',
                  }}
                >
                  <div style={{ fontSize: '8pt', color: '#475569' }}>{tile.label}</div>
                  <div
                    style={{
                      fontSize: '26pt',
                      fontWeight: 700,
                      letterSpacing: '-0.04em',
                    }}
                  >
                    {tile.value}
                  </div>
                  <div style={{ fontSize: '8pt' }}>{tile.sub}</div>
                </div>
              ))}
            </div>

            {state.payload.dash.classrooms.length === 0 ? (
              <p style={{ fontSize: '9pt' }}>Belum ada data rombel untuk dilaporkan.</p>
            ) : (
              <table className="print-table">
                <thead>
                  <tr>
                    <th>Rombel</th>
                    <th className="num">Siswa</th>
                    <th className="num">Hadir</th>
                    <th className="num">Terlambat</th>
                    <th className="num">Absen</th>
                    <th className="num">Bolos JP</th>
                    <th className="num">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {state.payload.dash.classrooms.map((room) => (
                    <tr key={room.classroom_id}>
                      <td>{room.name}</td>
                      <td className="num">{room.total_students}</td>
                      <td className="num">{room.present}</td>
                      <td className="num">{room.late}</td>
                      <td className="num">{room.absent}</td>
                      <td className="num">{room.bolos}</td>
                      <td className="num">{room.attendance_rate_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <p style={{ fontSize: '9pt', marginTop: '4mm' }}>
              {state.payload.dash.pending_documents_count} permintaan dokumen menunggu tindakan.
              Ringkasan dihasilkan otomatis dari data presensi dan kedisiplinan pada server sekolah;
              tidak memuat kode verifikasi publik.
            </p>
            {signatureBlock('Kepala Sekolah', principalName, principalNip)}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '7.5pt',
                color: '#475569',
                marginTop: '6mm',
                borderTop: '1px solid #cbd5e1',
                paddingTop: '2mm',
              }}
            >
              <span>Dokumen internal sekolah · bukan TTE tersertifikasi</span>
              <span>Dicetak {formatDateId(printedAt)}</span>
            </div>
          </section>
        )}
      </main>
    </>
  )
}
