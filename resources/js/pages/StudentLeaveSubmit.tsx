import { Head, router } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  FileText,
  Paperclip,
  WifiOff,
} from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId } from '../lib/api'

type LeaveType = 'SAKIT' | 'IZIN' | 'DISPENSASI'

interface LeaveRow {
  id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  decision_note: string | null
  created_at: string
}

const TYPE_LABELS: Record<LeaveType, string> = {
  SAKIT: 'Sakit',
  IZIN: 'Izin',
  DISPENSASI: 'Dispensasi',
}

const todayIso = () => new Date().toLocaleDateString('en-CA')

const isActiveStatus = (status: LeaveRow['status']): boolean =>
  status === 'PENDING' || status === 'APPROVED'

export default function StudentLeaveSubmit() {
  const [leaveType, setLeaveType] = useState<LeaveType>('SAKIT')
  const [startDate, setStartDate] = useState(todayIso())
  const [endDate, setEndDate] = useState(todayIso())
  const [reason, setReason] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [existing, setExisting] = useState<LeaveRow[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<LeaveRow | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiRequest<{ data: LeaveRow[] }>('/api/v1/leave-requests')
        setExisting(res.data)
      } catch {
        // Riwayat hanya dipakai untuk validasi tumpang tindih; server tetap memvalidasi ulang.
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  const pickFile = (selected: File | null) => {
    setErrorMessage(null)
    if (selected === null) {
      setFile(null)
      return
    }
    const allowed = ['image/jpeg', 'image/png', 'application/pdf']
    if (!allowed.includes(selected.type)) {
      setErrorMessage('Lampiran harus JPG, PNG, atau PDF.')
      return
    }
    if (selected.size > 5 * 1024 * 1024) {
      setErrorMessage('Ukuran lampiran maksimal 5 MB.')
      return
    }
    setFile(selected)
  }

  const validate = (): string | null => {
    if (!startDate || !endDate) return 'Tanggal mulai dan selesai wajib diisi.'
    if (endDate < startDate) return 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
    if (reason.trim().length < 5) return 'Keterangan minimal 5 karakter.'
    if (reason.trim().length > 1000) return 'Keterangan maksimal 1000 karakter.'
    const overlap = existing.some(
      (row) =>
        isActiveStatus(row.status) &&
        row.start_date <= endDate &&
        row.end_date >= startDate
    )
    if (overlap) return 'Sudah ada pengajuan aktif pada rentang tanggal tersebut.'
    return null
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    setNotice(null)
    if (!online) {
      setErrorMessage('Belum tersimpan — koneksi diperlukan untuk mengirim pengajuan.')
      return
    }
    const validation = validate()
    if (validation !== null) {
      setErrorMessage(validation)
      return
    }
    setSubmitting(true)
    try {
      const form = new FormData()
      form.append('leave_type', leaveType)
      form.append('start_date', startDate)
      form.append('end_date', endDate)
      form.append('reason', reason.trim())
      if (file !== null) form.append('attachment', file)

      const res = await apiRequest<{ data: LeaveRow }>('/api/v1/leave-requests', {
        method: 'POST',
        formData: form,
      })
      setSubmitted(res.data)
      setNotice('Pengajuan izin terkirim ke wali kelas.')
      setExisting((rows) => [res.data, ...rows])
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Pengajuan gagal dikirim — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const resetForm = () => {
    setSubmitted(null)
    setReason('')
    setFile(null)
    setStartDate(todayIso())
    setEndDate(todayIso())
    setLeaveType('SAKIT')
    setNotice(null)
    setErrorMessage(null)
  }

  return (
    <TatapLayout active="leave-new" maxWidth="mobile">
      <Head title="Ajukan Izin" />

      <button type="button" className="back-link" onClick={() => router.visit('/app/card')}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kartu pelajar
      </button>

      <div className="page-head">
        <div>
          <div className="kicker">Pengajuan Izin · Siswa</div>
          <h1>{submitted !== null ? 'Pengajuan terkirim' : 'Ajukan izin'}</h1>
          <p>
            {submitted !== null
              ? 'Menunggu verifikasi wali kelas.'
              : 'Sakit, izin, atau dispensasi. Pengajuan langsung diteruskan ke wali kelas.'}
          </p>
        </div>
      </div>

      {!online && (
        <div className="alert warn mb-3" role="status">
          <WifiOff className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Mode offline</strong>
            <span>Belum tersimpan — koneksi diperlukan. Pengajuan tidak disimpan sebagai draft.</span>
          </div>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {notice ?? ''}
      </p>

      {notice !== null && (
        <div className="alert info mb-3">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <div>{notice}</div>
        </div>
      )}

      {submitted !== null ? (
        <>
          <div className="card text-center">
            <CheckCircle2
              className="mx-auto mb-3 size-12 text-[var(--on-sage)]"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold">Menunggu wali kelas</h2>
            <p className="muted text-sm mt-1">
              {TYPE_LABELS[submitted.leave_type]} pada {formatDateId(submitted.start_date)}
              {submitted.end_date !== submitted.start_date
                ? ` – ${formatDateId(submitted.end_date)}`
                : ''}{' '}
              sudah diajukan. Status kehadiran diperbarui setelah disetujui.
            </p>
            <div className="mt-3">
              <span className="pill pending">Menunggu</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-block mt-3" onClick={resetForm}>
            Ajukan izin lain
          </button>
          <button
            type="button"
            className="btn btn-block mt-2"
            onClick={() => router.visit('/app/history')}
          >
            Lihat riwayat
          </button>
        </>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <div className="tabs mb-3" role="tablist" aria-label="Jenis izin">
            {(Object.keys(TYPE_LABELS) as LeaveType[]).map((type) => (
              <button
                key={type}
                type="button"
                role="tab"
                className={`tab ${leaveType === type ? 'active' : ''}`}
                aria-selected={leaveType === type}
                onClick={() => setLeaveType(type)}
              >
                {TYPE_LABELS[type]}
              </button>
            ))}
          </div>

          <div className="card">
            <div className="stack">
              <div className="field">
                <label htmlFor="start-date">Tanggal mulai</label>
                <input
                  id="start-date"
                  className="input"
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(event) => setStartDate(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="end-date">Tanggal selesai</label>
                <input
                  id="end-date"
                  className="input"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => setEndDate(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="reason">Keterangan</label>
                <textarea
                  id="reason"
                  className="textarea"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Contoh: demam, surat dokter terlampir."
                  maxLength={1000}
                  required
                  aria-describedby="reason-hint"
                />
                <span id="reason-hint" className="tiny muted">
                  {reason.trim().length}/1000 karakter · minimal 5 karakter.
                </span>
              </div>
              <div className="field">
                <label htmlFor="attachment">Lampiran (opsional)</label>
                <label className="input flex items-center gap-2 cursor-pointer" htmlFor="attachment">
                  <Paperclip className="size-4" aria-hidden="true" />
                  <span className="grow truncate text-sm">
                    {file !== null ? file.name : 'Pilih JPG, PNG, atau PDF'}
                  </span>
                  <span className="tiny muted">Maks 5 MB</span>
                </label>
                <input
                  id="attachment"
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
                />
                {file !== null && (
                  <button
                    type="button"
                    className="btn btn-sm self-start"
                    onClick={() => pickFile(null)}
                  >
                    Hapus lampiran
                  </button>
                )}
                <span className="tiny muted">
                  Simpan salinan fisik surat untuk diserahkan ke wali kelas bila diminta.
                </span>
              </div>
            </div>
          </div>

          {errorMessage !== null && (
            <div className="alert error mt-3" role="alert">
              <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
              <div>{errorMessage}</div>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block mt-3"
            disabled={submitting || !online}
            aria-busy={submitting}
          >
            <CalendarPlus className="size-4" aria-hidden="true" />
            {submitting ? 'Mengirim…' : 'Kirim pengajuan'}
          </button>
          {!online && (
            <p className="tiny muted text-center mt-2">
              Belum tersimpan — koneksi diperlukan. Tidak ada draft lokal.
            </p>
          )}
        </form>
      )}

      {!loading && existing.length > 0 && submitted === null && (
        <div className="card mt-3">
          <div className="card-head">
            <h2 className="card-title">
              <FileText className="size-4" aria-hidden="true" /> Pengajuan terakhir
            </h2>
          </div>
          <ul className="stack">
            {existing.slice(0, 3).map((row) => (
              <li key={row.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                <div>
                  <div className="text-sm font-semibold">{TYPE_LABELS[row.leave_type]}</div>
                  <div className="tiny muted">
                    {formatDateId(row.start_date)}
                    {row.end_date !== row.start_date ? ` – ${formatDateId(row.end_date)}` : ''}
                  </div>
                </div>
                <span
                  className={`pill ${
                    row.status === 'APPROVED'
                      ? 'approved'
                      : row.status === 'REJECTED'
                        ? 'rejected'
                        : row.status === 'CANCELLED'
                          ? 'neutral'
                          : 'pending'
                  }`}
                >
                  {row.status === 'APPROVED'
                    ? 'Disetujui'
                    : row.status === 'REJECTED'
                      ? 'Ditolak'
                      : row.status === 'CANCELLED'
                        ? 'Dibatalkan'
                        : 'Menunggu'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </TatapLayout>
  )
}
