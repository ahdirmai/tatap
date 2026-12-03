import { Head, Link } from '@inertiajs/react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileUp,
  History,
  Upload,
} from 'lucide-react'
import { type ChangeEvent, useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId } from '../lib/api'
import { StatusBadge } from '../components/ui/StatusBadge'
import { PageHead, downloadFile, errorText } from '../components/datapages/ui'

type Row = Record<string, unknown>

interface ImportPreview {
  id: string | null
  entity: string
  policy: string
  status: string
  dry_run: boolean
  total_rows: number
  processed_rows: number
  created_rows?: number
  updated_rows?: number
  skipped_rows?: number
  error_rows: number
  errors: Row[]
  review_candidates: Row[]
  preview_rows: Row[]
  batch_id?: string
}

interface ImportBatch {
  id: string
  entity: string
  status: string
  policy: string
  total_rows: number
  processed_rows: number
  error_rows: number
  created_by_name: string
  created_at: string
  completed_at: string | null
}

const ENTITIES = ['SISWA', 'GURU', 'ROMBEL', 'MAPEL', 'JADWAL'] as const
const POLICIES: { value: string; label: string }[] = [
  { value: 'SKIP', label: 'SKIP — lewati duplikat' },
  { value: 'UPDATE', label: 'UPDATE — perbarui data duplikat' },
  { value: 'REVIEW', label: 'REVIEW — tandai untuk tinjauan' },
]

const STEPS = ['Unggah', 'Petakan kolom', 'Validasi', 'Impor'] as const

function str(row: Row, key: string): string {
  const value = row[key]
  return value === null || value === undefined ? '—' : String(value)
}

function parseCsvHeader(file: File): Promise<string[]> {
  const { promise, resolve } = Promise.withResolvers<string[]>()
  if (!/\.csv$/i.test(file.name)) {
    resolve([])
    return promise
  }
  const reader = new FileReader()
  reader.onload = () => {
    const raw = String(reader.result ?? '')
    const firstLine = raw.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
    const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ','
    resolve(
      firstLine
        .split(delimiter)
        .map((h) => h.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
    )
  }
  reader.onerror = () => resolve([])
  reader.readAsText(file.slice(0, 8192))
  return promise
}

export default function DapodikImport({ initialEntity }: { initialEntity: string }) {
  const [step, setStep] = useState(0)
  const [entity, setEntity] = useState(
    ENTITIES.includes(initialEntity.toUpperCase() as (typeof ENTITIES)[number])
      ? initialEntity.toUpperCase()
      : 'SISWA'
  )
  const [policy, setPolicy] = useState('SKIP')
  const [academicYearId, setAcademicYearId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [years, setYears] = useState<{ id: number; name: string }[]>([])
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [committed, setCommitted] = useState<ImportPreview | null>(null)
  const [history, setHistory] = useState<ImportBatch[]>([])
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadHistory = useCallback(async () => {
    setHistoryError(null)
    try {
      const res = await apiRequest<{ data: ImportBatch[] }>(`/api/v1/imports?entity=${entity}&per_page=10`)
      setHistory(res.data)
    } catch (err) {
      setHistoryError(errorText(err, 'Riwayat impor tidak dapat dimuat.'))
    }
  }, [entity])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await apiRequest<{ data: Row[] }>('/api/v1/master/academic_years?per_page=100')
        if (!cancelled) {
          setYears(res.data.map((r) => ({ id: Number(r.id), name: String(r.name) })))
        }
      } catch {
        if (!cancelled) setYears([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null
    setFile(selected)
    setPreview(null)
    setCommitted(null)
    setNotice(null)
    setError(null)
    setHeaders(selected ? await parseCsvHeader(selected) : [])
  }

  const buildFormData = (dryRun: boolean): FormData => {
    const formData = new FormData()
    formData.append('entity', entity)
    formData.append('policy', policy)
    if (academicYearId) formData.append('academic_year_id', academicYearId)
    if (dryRun) formData.append('dry_run', '1')
    if (file) formData.append('file', file)
    return formData
  }

  const validateFile = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await apiRequest<{ data: ImportPreview }>('/api/v1/imports', {
        method: 'POST',
        formData: buildFormData(true),
      })
      setPreview(res.data)
      setStep(2)
      setNotice('Validasi selesai. Tidak ada baris yang tersimpan pada tahap ini.')
    } catch (err) {
      setError(errorText(err, 'Validasi file gagal. Periksa format dan isi file.'))
    } finally {
      setBusy(false)
    }
  }

  const commitImport = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await apiRequest<{ data: ImportPreview }>('/api/v1/imports', {
        method: 'POST',
        formData: buildFormData(false),
      })
      setCommitted(res.data)
      setStep(3)
      setNotice(
        `Impor selesai: ${res.data.processed_rows} baris diproses, ${res.data.error_rows} baris gagal. Data valid sudah tersimpan.`
      )
      await loadHistory()
    } catch (err) {
      setError(errorText(err, 'Impor gagal dijalankan.'))
    } finally {
      setBusy(false)
    }
  }

  const openBatch = async (batchId: string) => {
    setBusy(true)
    setError(null)
    try {
      const res = await apiRequest<{ data: ImportPreview }>(`/api/v1/imports/${batchId}`)
      setCommitted(res.data)
      setPreview(null)
      setStep(3)
      setNotice(`Batch ${res.data.entity} dimuat dari server.`)
    } catch (err) {
      setError(errorText(err, 'Detail batch impor gagal dimuat.'))
    } finally {
      setBusy(false)
    }
  }

  const downloadErrors = async (batchId: string) => {
    setError(null)
    try {
      await downloadFile(`/api/v1/imports/${batchId}/errors?format=csv`, `import-errors-${batchId}.csv`)
    } catch (err) {
      setError(errorText(err, 'Berkas error gagal diunduh.'))
    }
  }

  const importId = committed?.id ?? null

  return (
    <TatapLayout active="master">
      <Head title="Impor Dapodik — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Data master · Sumber tunggal"
          title="Impor Dapodik"
          sub="Buat akun siswa, guru, rombel, mapel, dan jadwal dari file CSV ekspor Dapodik. Baris valid tetap masuk meski sebagian baris gagal."
          actions={
            <>
              <Link className="btn" href="/app/master/students">
                Lihat data master
              </Link>
              <Link className="btn" href="/app/master/promosi">
                Kenaikan kelas
              </Link>
            </>
          }
        />

        <div className="steps" role="tablist" aria-label="Tahapan impor">
          {STEPS.map((label, index) => (
            <div
              key={label}
              role="tab"
              aria-selected={index === step}
              className={`step ${index === step ? 'active' : index < step ? 'done' : ''}`}
            >
              <span className="n">{index < step ? '✓' : index + 1}</span>
              {label}
            </div>
          ))}
        </div>

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <CheckCircle2 className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div>{notice}</div>
          </div>
        )}
        {error && (
          <div className="alert error mb-4" role="alert" aria-live="assertive">
            <div>{error}</div>
          </div>
        )}

        <div className="bento">
          <div className="card span-8">
            {step === 0 && (
              <>
                <div className="card-head">
                  <div>
                    <h2>Unggah file Dapodik</h2>
                    <p className="card-sub">Format CSV (UTF-8) maksimal 10 MB.</p>
                  </div>
                  <Upload className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="import-entity">Jenis data</label>
                    <select
                      id="import-entity"
                      className="select"
                      value={entity}
                      onChange={(e) => {
                        setEntity(e.target.value)
                        setHeaders([])
                        setFile(null)
                        setPreview(null)
                        setCommitted(null)
                      }}
                    >
                      {ENTITIES.map((e) => (
                        <option key={e} value={e}>
                          {e}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="import-policy">Kebijakan duplikat</label>
                    <select id="import-policy" className="select" value={policy} onChange={(e) => setPolicy(e.target.value)}>
                      {POLICIES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="import-year">Tahun ajaran (opsional)</label>
                    <select
                      id="import-year"
                      className="select"
                      value={academicYearId}
                      onChange={(e) => setAcademicYearId(e.target.value)}
                    >
                      <option value="">Gunakan tahun ajaran aktif</option>
                      {years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="import-file">Berkas CSV</label>
                    <input
                      id="import-file"
                      type="file"
                      className="input"
                      accept=".csv,text/csv"
                      onChange={(e) => void pickFile(e)}
                    />
                    {file && (
                      <p className="text-xs text-[var(--muted-strong)]">
                        {file.name} · {(file.size / 1024).toFixed(0)} KB
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <button type="button" className="btn btn-primary" disabled={!file || busy} onClick={() => setStep(1)}>
                    Lanjut ke pemetaan
                    <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="card-head">
                  <div>
                    <h2>Pemetaan kolom</h2>
                    <p className="card-sub">
                      Kolom dicocokkan otomatis oleh server memakai alias header Dapodik. Periksa kolom yang terdeteksi
                      sebelum validasi.
                    </p>
                  </div>
                  <FileUp className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
                </div>
                {headers.length > 0 ? (
                  <div className="table-wrap">
                    <div className="table-scroll">
                      <table className="table">
                        <thead>
                          <tr>
                            <th scope="col">#</th>
                            <th scope="col">Header terdeteksi</th>
                            <th scope="col">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {headers.map((header, index) => (
                            <tr key={`${header}-${index}`}>
                              <td className="mono">{index + 1}</td>
                              <td className="cell-name">{header}</td>
                              <td>
                                <StatusBadge tone="neutral">Akan dipetakan server</StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="alert warn">
                    <div>
                      <strong>Header CSV tidak terbaca</strong>
                      Berkas bukan CSV atau kosong. Server tetap memvalidasi isi saat tahap berikutnya, tetapi periksa
                      kembali file Anda.
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap justify-between gap-2">
                  <button type="button" className="btn" onClick={() => setStep(0)}>
                    <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    Kembali
                  </button>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void validateFile()}>
                    {busy ? 'Memvalidasi…' : 'Validasi file'}
                  </button>
                </div>
              </>
            )}

            {step === 2 && preview && (
              <>
                <div className="card-head">
                  <div>
                    <h2>Pratinjau validasi</h2>
                    <p className="card-sub">Belum ada data yang tersimpan pada tahap ini.</p>
                  </div>
                  <StatusBadge tone={preview.error_rows > 0 ? 'warning' : 'present'}>
                    {preview.error_rows > 0 ? `${preview.error_rows} perlu perbaikan` : 'Semua baris valid'}
                  </StatusBadge>
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    ['Total baris', preview.total_rows],
                    ['Dibuat', preview.created_rows],
                    ['Diperbarui', preview.updated_rows],
                    ['Dilewati', preview.skipped_rows],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-xl border border-[var(--line)] p-3">
                      <div className="card-title">{label}</div>
                      <div className="text-xl font-bold tabular-nums">{value}</div>
                    </div>
                  ))}
                </div>

                {preview.preview_rows.length > 0 && (
                  <div className="table-wrap mt-4">
                    <div className="px-4 py-3">
                      <div className="card-title">Contoh baris terbaca</div>
                    </div>
                    <div className="table-scroll">
                      <table className="table">
                        <thead>
                          <tr>
                            {Object.keys(preview.preview_rows[0] ?? {}).map((key) => (
                              <th key={key} scope="col">
                                {key}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {preview.preview_rows.slice(0, 10).map((row, index) => (
                            <tr key={index}>
                              {Object.keys(preview.preview_rows[0] ?? {}).map((key) => (
                                <td key={key} className={key === 'identity_number' ? 'mono' : undefined}>
                                  {str(row, key)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {preview.errors.length > 0 && (
                  <div className="table-wrap mt-4">
                    <div className="px-4 py-3">
                      <div className="card-title">Baris gagal</div>
                    </div>
                    <div className="table-scroll">
                      <table className="table">
                        <thead>
                          <tr>
                            <th scope="col">Baris</th>
                            <th scope="col">Identitas</th>
                            <th scope="col">Kode</th>
                            <th scope="col">Pesan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.errors.map((err, index) => (
                            <tr key={`${str(err, 'row')}-${index}`}>
                              <td className="mono">{str(err, 'row')}</td>
                              <td className="mono">{str(err, 'identity_number')}</td>
                              <td>
                                <StatusBadge tone="danger">{str(err, 'code')}</StatusBadge>
                              </td>
                              <td>{str(err, 'message')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {preview.review_candidates.length > 0 && (
                  <div className="alert warn mt-4">
                    <div>
                      <strong>{preview.review_candidates.length} kandidat duplikat</strong>
                      Tinjau data setelah impor sebelum mengaktifkan akun terkait.
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap justify-between gap-2">
                  <button type="button" className="btn" onClick={() => setStep(1)}>
                    <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    Kembali
                  </button>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void commitImport()}>
                    {busy ? 'Mengimpor…' : `Impor ${preview.processed_rows} baris`}
                  </button>
                </div>
              </>
            )}

            {step === 3 && committed && (
              <>
                <div className="card-head">
                  <div>
                    <h2>Hasil impor</h2>
                    <p className="card-sub">
                      {committed.processed_rows} baris diproses · {committed.error_rows} gagal · {committed.skipped_rows ?? 0}{' '}
                      dilewati
                    </p>
                  </div>
                  <StatusBadge tone={committed.error_rows > 0 ? 'warning' : 'present'}>
                    {committed.error_rows > 0 ? 'Selesai dengan catatan' : 'Selesai'}
                  </StatusBadge>
                </div>
                <div className="alert info">
                  <div>
                    <strong>Data valid sudah tersimpan</strong>
                    Baris gagal dapat diperbaiki lalu diimpor ulang. Riwayat batch tercatat di daftar impor.
                  </div>
                </div>
                {(committed.errors ?? []).length > 0 && (
                  <div className="table-wrap mt-4">
                    <div className="px-4 py-3">
                      <div className="card-title">Baris gagal pada batch ini</div>
                    </div>
                    <div className="table-scroll">
                      <table className="table">
                        <thead>
                          <tr>
                            <th scope="col">Baris</th>
                            <th scope="col">Identitas</th>
                            <th scope="col">Kode</th>
                            <th scope="col">Pesan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(committed.errors ?? []).map((err, index) => (
                            <tr key={index}>
                              <td className="mono">{str(err, 'row')}</td>
                              <td className="mono">{str(err, 'identity_number')}</td>
                              <td>{str(err, 'code')}</td>
                              <td>{str(err, 'message')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {importId && (
                    <button type="button" className="btn" onClick={() => void downloadErrors(importId)}>
                      <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      Unduh baris gagal
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setStep(0)
                      setFile(null)
                      setHeaders([])
                      setPreview(null)
                      setCommitted(null)
                      setNotice(null)
                    }}
                  >
                    Impor file lain
                  </button>
                  <Link className="btn btn-primary" href="/app/master/students">
                    Lihat data master
                  </Link>
                </div>
              </>
            )}
          </div>

          <div className="card span-4">
            <div className="card-head">
              <div>
                <h2>Aturan impor</h2>
                <p className="card-sub">Sesuai kontrak backend.</p>
              </div>
            </div>
            <ul className="stack text-xs text-[var(--muted-strong)]">
              <li>NISN dan NIP menjadi kunci unik; baris tanpa identitas ditolak.</li>
              <li>Rombel, mapel, dan jadwal harus cocok dengan data master yang ada.</li>
              <li>Kebijakan SKIP, UPDATE, atau REVIEW menentukan perlakuan duplikat.</li>
              <li>Baris valid tidak dibatalkan saat baris lain gagal.</li>
              <li>Kenaikan kelas dijalankan terpisah setelah impor.</li>
            </ul>
            <hr className="hr" />
            <div className="card-title mb-2 flex items-center gap-2">
              <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Riwayat impor terakhir
            </div>
            {historyError ? (
              <p className="text-xs text-[var(--muted-strong)]">{historyError}</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-[var(--muted-strong)]">Belum ada batch impor untuk jenis data ini.</p>
            ) : (
              <ul className="stack">
                {history.slice(0, 5).map((batch) => (
                  <li key={batch.id} className="rounded-xl border border-[var(--line)] p-2.5 text-xs">
                    <div className="between">
                      <span className="font-semibold">{batch.entity}</span>
                      <StatusBadge tone={batch.status === 'COMPLETED' ? 'present' : 'warning'}>
                        {batch.status}
                      </StatusBadge>
                    </div>
                    <div className="mt-1 text-[var(--muted-strong)]">
                      {formatDateId(batch.created_at)} · {batch.processed_rows} diproses · {batch.error_rows} gagal
                    </div>
                    <div className="text-[var(--muted-strong)]">oleh {batch.created_by_name}</div>
                    <button type="button" className="btn btn-sm mt-2" disabled={busy} onClick={() => void openBatch(batch.id)}>
                      Buka
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
    </TatapLayout>
  )
}
