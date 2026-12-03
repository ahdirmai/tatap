import { Head, Link } from '@inertiajs/react'
import { Download, FileSpreadsheet, Printer, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest } from '../lib/api'
import {
  EmptyState,
  LoadingState,
  PageHead,
  downloadFile,
  errorText,
} from '../components/datapages/ui'

interface AcademicYear {
  id: number
  name: string
  semesters: { id: number; name: string }[]
}

interface Classroom {
  id: number
  name: string
  grade_level: string
}

interface AttendanceRow {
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

interface ExportPayload {
  data: AttendanceRow[]
  meta: { from: string; to: string; semester_id: number | null; total_students: number }
}

export default function ReportsExport() {
  const [years, setYears] = useState<AcademicYear[]>([])
  const [classrooms, setClassrooms] = useState<Classroom[]>([])
  const [semesterId, setSemesterId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [selectorsLoading, setSelectorsLoading] = useState(true)
  const [selectorsError, setSelectorsError] = useState<string | null>(null)
  const [payload, setPayload] = useState<ExportPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setSelectorsLoading(true)
      setSelectorsError(null)
      try {
        const [yearsRes, classroomsRes] = await Promise.all([
          apiRequest<{ data: AcademicYear[] }>('/api/v1/master/academic_years?per_page=100'),
          apiRequest<{ data: Classroom[] }>('/api/v1/master/classrooms?per_page=100'),
        ])
        if (cancelled) return
        setYears(yearsRes.data)
        setClassrooms(classroomsRes.data)
      } catch (err) {
        if (!cancelled) setSelectorsError(errorText(err, 'Daftar semester dan rombel gagal dimuat.'))
      } finally {
        if (!cancelled) setSelectorsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const semesterOptions = useMemo(
    () =>
      years.flatMap((y) =>
        y.semesters.map((s) => ({ value: String(s.id), label: `${y.name} · ${s.name}` }))
      ),
    [years]
  )

  const buildParams = useCallback(
    (format: 'json' | 'csv') => {
      const params = new URLSearchParams({ format })
      if (semesterId) params.set('semester_id', semesterId)
      if (classroomId) params.set('classroom_id', classroomId)
      return params.toString()
    },
    [semesterId, classroomId]
  )

  const loadPreview = async () => {
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await apiRequest<ExportPayload>(`/api/v1/reports/attendance/export?${buildParams('json')}`)
      setPayload(res)
    } catch (err) {
      setPayload(null)
      setError(errorText(err, 'Pratinjau rekap gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }

  const downloadCsv = async () => {
    setError(null)
    setNotice(null)
    try {
      await downloadFile(`/api/v1/reports/attendance/export?${buildParams('csv')}`, 'rekap-kehadiran.csv')
      setNotice('CSV rekap kehadiran berhasil diunduh.')
    } catch (err) {
      setError(errorText(err, 'CSV gagal diunduh.'))
    }
  }

  const rows = payload?.data ?? []
  const totals = rows.reduce(
    (acc, row) => ({
      hadir: acc.hadir + row.hadir,
      terlambat: acc.terlambat + row.terlambat,
      sakit: acc.sakit + row.sakit,
      izin: acc.izin + row.izin,
      alpha: acc.alpha + row.alpha,
    }),
    { hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpha: 0 }
  )

  return (
    <TatapLayout active="reports">
      <Head title="Rekap & Ekspor — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Rekap semester · e-Rapor"
          title="Rekap dan ekspor kehadiran"
          sub="Rekap sakit, izin, alpha, dan bolos JP per siswa. Pratinjau memakai sumber data yang sama dengan unduhan CSV."
          actions={
            <>
              <Link className="btn" href="/app/print/rekap">
                <Printer className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Cetak rekap
              </Link>
              <button type="button" className="btn btn-primary" onClick={() => void downloadCsv()}>
                <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Ekspor CSV
              </button>
            </>
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}
        {error && (
          <div className="alert error mb-4" role="alert" aria-live="assertive">
            <div>{error}</div>
          </div>
        )}

        {selectorsLoading ? (
          <LoadingState label="Memuat pilihan semester dan rombel…" />
        ) : (
          <div className="bento">
            <div className="card span-5">
              <div className="card-head">
                <div>
                  <h2>Parameter ekspor</h2>
                  <p className="card-sub">Kosongkan rombel untuk seluruh sekolah.</p>
                </div>
                <FileSpreadsheet className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
              </div>
              {selectorsError && (
                <div className="alert warn mb-4" role="status">
                  <div>
                    <strong>Pilihan terbatas</strong>
                    {selectorsError} Ekspor tetap memakai semester aktif dan seluruh rombel.
                  </div>
                </div>
              )}
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="report-semester">Semester</label>
                  <select
                    id="report-semester"
                    className="select"
                    value={semesterId}
                    onChange={(e) => setSemesterId(e.target.value)}
                  >
                    <option value="">Semester aktif</option>
                    {semesterOptions.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label htmlFor="report-classroom">Rombel</label>
                  <select
                    id="report-classroom"
                    className="select"
                    value={classroomId}
                    onChange={(e) => setClassroomId(e.target.value)}
                  >
                    <option value="">Semua rombel</option>
                    {classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · Tingkat {c.grade_level}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={loading} onClick={() => void loadPreview()}>
                  <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  {loading ? 'Menyiapkan…' : 'Muat pratinjau'}
                </button>
                <button type="button" className="btn" onClick={() => void downloadCsv()}>
                  <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Unduh CSV
                </button>
              </div>
              <div className="alert info mt-4">
                <div>
                  <strong>Format unduhan CSV</strong>
                  Kolom mengikuti rekap e-Rapor: NISN, nama, kelas, hadir, terlambat, sakit, izin, alpha, bolos JP, dan
                  persentase kehadiran.
                </div>
              </div>
            </div>

            <div className="card span-7">
              <div className="card-head">
                <div>
                  <h2>Ringkasan pratinjau</h2>
                  <p className="card-sub">
                    {payload
                      ? `${payload.meta.total_students} siswa · ${payload.meta.from} s.d. ${payload.meta.to}`
                      : 'Muat pratinjau untuk melihat angka.'}
                  </p>
                </div>
              </div>
              {payload === null ? (
                <EmptyState
                  title="Belum ada pratinjau"
                  description="Pilih parameter lalu tekan Muat pratinjau."
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {[
                    ['Hadir', totals.hadir],
                    ['Terlambat', totals.terlambat],
                    ['Sakit', totals.sakit],
                    ['Izin', totals.izin],
                    ['Alpha', totals.alpha],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-xl border border-[var(--line)] p-3">
                      <div className="card-title">{label}</div>
                      <div className="text-xl font-bold tabular-nums">{value}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {loading && (
              <div className="span-12">
                <LoadingState label="Menyiapkan rekap…" />
              </div>
            )}

            {payload && !loading && (
              <div className="table-wrap span-12">
                <div className="between flex-wrap gap-3 p-4">
                  <div>
                    <div className="card-title">Pratinjau per siswa</div>
                    <span className="tiny muted">
                      {payload.meta.total_students} baris · persentase dihitung server
                    </span>
                  </div>
                </div>
                {rows.length === 0 ? (
                  <EmptyState title="Belum ada data kehadiran" description="Pilih rombel lain atau periode semester." />
                ) : (
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">NISN</th>
                          <th scope="col">Nama</th>
                          <th scope="col">Kelas</th>
                          <th scope="col" className="num">Hadir</th>
                          <th scope="col" className="num">Terlambat</th>
                          <th scope="col" className="num">Sakit</th>
                          <th scope="col" className="num">Izin</th>
                          <th scope="col" className="num">Alpha</th>
                          <th scope="col" className="num">Bolos JP</th>
                          <th scope="col" className="num">%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row.student_id}>
                            <td className="mono">{row.nisn}</td>
                            <td className="cell-name">{row.nama}</td>
                            <td>{row.kelas}</td>
                            <td className="num">{row.hadir}</td>
                            <td className="num">{row.terlambat}</td>
                            <td className="num">{row.sakit}</td>
                            <td className="num">{row.izin}</td>
                            <td className="num">{row.alpha}</td>
                            <td className="num">{row.bolos_jp}</td>
                            <td className="num font-semibold">{row.persentase_kehadiran}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </TatapLayout>
  )
}
