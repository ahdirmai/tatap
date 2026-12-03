import { Head, Link } from '@inertiajs/react'
import { AlertTriangle, ArrowRight, CheckCircle2, GraduationCap, Play } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest } from '../lib/api'
import { StatusBadge } from '../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState, PageHead, errorText } from '../components/datapages/ui'

interface Classroom {
  id: number
  name: string
  grade_level: string
  academic_year_id: number
}

interface AcademicYear {
  id: number
  name: string
  is_active: boolean
}

interface Transition {
  student_id: string
  identity_number: string
  from_classroom_id: number
  to_classroom_id: number | null
  action: 'PROMOTED' | 'GRADUATED'
}

interface PromotionResult {
  batch_id: string | null
  dry_run: boolean
  from_academic_year_id: number
  to_academic_year_id: number
  promoted_count: number
  graduated_count: number
  unmapped_count: number
  total_affected: number
  transitions: Transition[]
}

type MappingRow = { fromId: number; destination: string }

export default function ClassPromotion() {
  const [years, setYears] = useState<AcademicYear[]>([])
  const [fromYear, setFromYear] = useState('')
  const [toYear, setToYear] = useState('')
  const [fromClassrooms, setFromClassrooms] = useState<Classroom[]>([])
  const [toClassrooms, setToClassrooms] = useState<Classroom[]>([])
  const [mapping, setMapping] = useState<Record<number, string>>({})
  const [reason, setReason] = useState('')
  const [loadingYears, setLoadingYears] = useState(true)
  const [loadingClassrooms, setLoadingClassrooms] = useState(false)
  const [yearsError, setYearsError] = useState<string | null>(null)
  const [preview, setPreview] = useState<PromotionResult | null>(null)
  const [committed, setCommitted] = useState<PromotionResult | null>(null)
  const [busy, setBusy] = useState<'preview' | 'commit' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoadingYears(true)
      setYearsError(null)
      try {
        const res = await apiRequest<{ data: AcademicYear[] }>('/api/v1/master/academic_years?per_page=100')
        if (!cancelled) {
          setYears(res.data)
          const active = res.data.find((y) => y.is_active)
          if (active) setToYear(String(active.id))
        }
      } catch (err) {
        if (!cancelled) setYearsError(errorText(err, 'Daftar tahun ajaran gagal dimuat.'))
      } finally {
        if (!cancelled) setLoadingYears(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const loadClassrooms = useCallback(async () => {
    if (!fromYear || !toYear) return
    setLoadingClassrooms(true)
    setError(null)
    setPreview(null)
    setCommitted(null)
    try {
      const [fromRes, toRes] = await Promise.all([
        apiRequest<{ data: Classroom[] }>(`/api/v1/master/classrooms?per_page=100&academic_year_id=${fromYear}`),
        apiRequest<{ data: Classroom[] }>(`/api/v1/master/classrooms?per_page=100&academic_year_id=${toYear}`),
      ])
      setFromClassrooms(fromRes.data)
      setToClassrooms(toRes.data)
      setMapping({})
    } catch (err) {
      setError(errorText(err, 'Rombel gagal dimuat.'))
      setFromClassrooms([])
      setToClassrooms([])
    } finally {
      setLoadingClassrooms(false)
    }
  }, [fromYear, toYear])

  useEffect(() => {
    void loadClassrooms()
  }, [loadClassrooms])

  const mappings = useMemo<MappingRow[]>(
    () =>
      fromClassrooms
        .filter((c) => mapping[c.id] !== undefined && mapping[c.id] !== '')
        .map((c) => ({ fromId: c.id, destination: mapping[c.id] ?? '' })),
    [fromClassrooms, mapping]
  )

  const buildPayload = (dryRun: boolean) => ({
    from_academic_year_id: Number(fromYear),
    to_academic_year_id: Number(toYear),
    dry_run: dryRun,
    reason: reason.trim() || undefined,
    mappings: mappings.map((row) => ({
      from_classroom_id: row.fromId,
      to_classroom_id: row.destination === 'graduate' ? null : Number(row.destination),
    })),
  })

  const runDryRun = async () => {
    setError(null)
    if (!fromYear || !toYear) {
      setError('Pilih tahun ajaran asal dan tujuan terlebih dahulu.')
      return
    }
    if (Number(fromYear) >= Number(toYear)) {
      setError('Tahun ajaran tujuan harus lebih baru dari tahun ajaran asal.')
      return
    }
    if (mappings.length === 0) {
      setError('Tentukan tujuan minimal satu rombel.')
      return
    }
    setBusy('preview')
    setPreview(null)
    setCommitted(null)
    try {
      const res = await apiRequest<{ data: PromotionResult }>('/api/v1/promotions', {
        method: 'POST',
        body: buildPayload(true),
      })
      setPreview(res.data)
    } catch (err) {
      setError(errorText(err, 'Pratinjau promosi gagal dihitung.'))
    } finally {
      setBusy(null)
    }
  }

  const runCommit = async () => {
    setError(null)
    setBusy('commit')
    try {
      const res = await apiRequest<{ data: PromotionResult }>('/api/v1/promotions', {
        method: 'POST',
        body: buildPayload(false),
      })
      setCommitted(res.data)
      setPreview(null)
    } catch (err) {
      setError(errorText(err, 'Promosi gagal dijalankan.'))
    } finally {
      setBusy(null)
    }
  }

  const classroomName = (id: number | null) => {
    if (id === null) return 'Lulus'
    const found =
      fromClassrooms.find((c) => c.id === id) ?? toClassrooms.find((c) => c.id === id)
    return found?.name ?? `Rombel #${id}`
  }

  const targetOptions = toClassrooms.filter((c) => c.academic_year_id === Number(toYear))

  return (
    <TatapLayout active="master">
      <Head title="Kenaikan Kelas — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Data master · Promosi batch"
          title="Kenaikan kelas & kelulusan"
          sub="Petakan rombel tahun ajaran asal ke rombel tujuan. Pratinjau dihitung tanpa mengubah data; simpan hanya setelah angka sesuai."
          actions={
            <Link className="btn" href="/app/master/students">
              Kembali ke data master
            </Link>
          }
        />

        {loadingYears ? (
          <LoadingState label="Memuat tahun ajaran…" />
        ) : yearsError ? (
          <ErrorState message={yearsError} />
        ) : (
          <div className="bento">
            <div className="card span-5">
              <div className="card-head">
                <div>
                  <h2>Parameter promosi</h2>
                  <p className="card-sub">Riwayat kehadiran siswa tidak berubah.</p>
                </div>
                <GraduationCap className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="promo-from">Dari tahun ajaran</label>
                  <select id="promo-from" className="select" value={fromYear} onChange={(e) => {
                      setFromYear(e.target.value)
                      setCommitted(null)
                    }}>
                    <option value="">Pilih tahun ajaran</option>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                        {y.is_active ? ' (aktif)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label htmlFor="promo-to">Ke tahun ajaran</label>
                  <select id="promo-to" className="select" value={toYear} onChange={(e) => {
                      setToYear(e.target.value)
                      setCommitted(null)
                    }}>
                    <option value="">Pilih tahun ajaran</option>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label htmlFor="promo-reason">Catatan (opsional)</label>
                  <input
                    id="promo-reason"
                    className="input"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Contoh: Kenaikan kelas 2026/2027"
                  />
                </div>
              </div>

              {error && (
                <div className="alert error mt-4" role="alert" aria-live="assertive">
                  <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <div>{error}</div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn" disabled={busy !== null} onClick={() => void runDryRun()}>
                  {busy === 'preview' ? 'Menghitung…' : 'Pratinjau'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy !== null || preview === null || committed !== null}
                  onClick={() => void runCommit()}
                >
                  <Play className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  {busy === 'commit' ? 'Menjalankan…' : 'Jalankan promosi'}
                </button>
              </div>

              <div className="alert warn mt-4">
                <div>
                  <strong>Perubahan massal</strong>
                  Siswa pada rombel tanpa tujuan tidak dipindahkan. Siswa kelas akhir dengan tujuan “Lulus” akan
                  dinonaktifkan, bukan dihapus.
                </div>
              </div>
            </div>

            <div className="card span-7">
              <div className="card-head">
                <div>
                  <h2>Pemetaan rombel</h2>
                  <p className="card-sub">
                    {fromYear && toYear
                      ? `${fromClassrooms.length} rombel asal · ${targetOptions.length} rombel tujuan`
                      : 'Pilih tahun ajaran untuk memuat rombel.'}
                  </p>
                </div>
              </div>

              {loadingClassrooms ? (
                <LoadingState label="Memuat rombel…" />
              ) : fromClassrooms.length === 0 ? (
                <EmptyState
                  title="Belum ada rombel asal"
                  description="Tahun ajaran yang dipilih belum memiliki rombel."
                />
              ) : (
                <div className="table-wrap">
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">Rombel asal</th>
                          <th scope="col">Tingkat</th>
                          <th scope="col">Tujuan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fromClassrooms.map((c) => (
                          <tr key={c.id}>
                            <td className="cell-name">{c.name}</td>
                            <td>{c.grade_level}</td>
                            <td>
                              <select
                                className="select"
                                aria-label={`Tujuan untuk ${c.name}`}
                                value={mapping[c.id] ?? ''}
                                onChange={(e) => {
                                  setCommitted(null)
                                  setMapping((prev) => ({ ...prev, [c.id]: e.target.value }))
                                }}
                              >
                                <option value="">Lewati</option>
                                <option value="graduate">Lulus (nonaktifkan)</option>
                                {targetOptions.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {preview && (
              <div className="card span-12">
                <div className="card-head">
                  <div>
                    <h2>Pratinjau per siswa</h2>
                    <p className="card-sub">
                      {preview.promoted_count} naik kelas · {preview.graduated_count} lulus · {preview.unmapped_count}{' '}
                      tidak terpetakan. Belum ada perubahan tersimpan.
                    </p>
                  </div>
                  <StatusBadge tone="warning">Pratinjau</StatusBadge>
                </div>
                {preview.transitions.length === 0 ? (
                  <EmptyState title="Tidak ada siswa pada pemetaan ini" />
                ) : (
                  <div className="table-wrap">
                    <div className="table-scroll">
                      <table className="table">
                        <thead>
                          <tr>
                            <th scope="col">NISN</th>
                            <th scope="col">Dari</th>
                            <th scope="col">Ke</th>
                            <th scope="col">Tindakan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.transitions.map((t) => (
                            <tr key={t.student_id}>
                              <td className="mono">{t.identity_number}</td>
                              <td>{classroomName(t.from_classroom_id)}</td>
                              <td>{classroomName(t.to_classroom_id)}</td>
                              <td>
                                <StatusBadge tone={t.action === 'GRADUATED' ? 'info' : 'present'}>
                                  {t.action === 'GRADUATED' ? 'Lulus' : 'Naik kelas'}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {committed && (
              <div className="card span-12">
                <div className="alert info">
                  <CheckCircle2 className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <strong>Promosi tersimpan</strong>
                    {committed.promoted_count} siswa naik kelas dan {committed.graduated_count} siswa diluluskan.
                    {committed.batch_id && (
                      <span className="block text-xs">Batch: {committed.batch_id}</span>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link className="btn btn-primary" href="/app/master/students">
                    Lihat data siswa
                    <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                  <Link className="btn" href="/app/reports">
                    Rekap kehadiran
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </TatapLayout>
  )
}
