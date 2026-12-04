import { Head, usePage } from '@inertiajs/react'
import {
  Camera,
  Check,
  ImageUp,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react'
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'
import { StatusBadge } from '../components/ui/StatusBadge'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHead,
  errorText,
} from '../components/datapages/ui'

interface Student {
  id: string
  identity_number: string
  full_name: string
  classroom_name: string | null
}

interface Review {
  id: string
  user_id: string
  identity_number: string
  full_name: string
  sample_path: string | null
  quality_score: number | null
  reason: string | null
  status: string
  reviewed_by_name: string | null
  reviewed_at: string | null
  created_at: string
}

interface EnrolledUser {
  user_id: string
  identity_number: string
  full_name: string
  classroom_name: string | null
  embedding_count: number
  max_quality_score: number | null
  model_version: string | null
  last_enrolled_at: string | null
}

interface EnrollmentPayload {
  summary: {
    total_active_students: number
    enrolled_students: number
    unenrolled_students: number
    coverage_pct: number
    active_embeddings_count: number
    pending_reviews_count: number
    model_version: string
  }
  enrolled_users: EnrolledUser[]
  reviews: Review[]
}

const FACE_CROP_EDGE = 256
const FACE_CROP_MAX_BYTES = 40 * 1024

async function encodeFaceCrop(
  source: CanvasImageSource,
  width: number,
  height: number,
  filename: string
): Promise<File> {
  if (width <= 0 || height <= 0) {
    throw new Error('Gambar tidak valid atau belum selesai dimuat.')
  }

  const side = Math.min(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = FACE_CROP_EDGE
  canvas.height = FACE_CROP_EDGE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Peramban tidak mendukung pemrosesan gambar.')

  context.drawImage(
    source,
    (width - side) / 2,
    (height - side) / 2,
    side,
    side,
    0,
    0,
    FACE_CROP_EDGE,
    FACE_CROP_EDGE
  )

  for (const quality of [0.92, 0.85, 0.78, 0.7, 0.6]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    )
    if (blob !== null && blob.size <= FACE_CROP_MAX_BYTES) {
      return new File([blob], filename, { type: 'image/jpeg' })
    }
  }

  throw new Error('Sampel gagal dikompres di bawah 40 KB. Gunakan foto wajah yang lebih dekat.')
}

async function fileToFaceCrop(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih berkas gambar JPEG.')
  }

  const filename = `crop-${Date.now()}.jpg`

  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file)
      try {
        return await encodeFaceCrop(bitmap, bitmap.width, bitmap.height, filename)
      } finally {
        bitmap.close?.()
      }
    } catch {
      // Fall through to the <img> decoder for browsers that reject the format.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return await encodeFaceCrop(image, image.naturalWidth, image.naturalHeight, filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}

interface EnrollmentOutcome {
  user_id: string
  status: 'ENROLLED' | 'PENDING_REVIEW' | 'REJECTED'
  error_code?: string
  message?: string
  quality_score?: number | null
  reason?: string | null
}

export default function BiometricEnrollment() {
  const { auth } = usePage<SharedPageProps>().props
  const canManage = auth.user?.permissions.includes('enrollment.manage') ?? false
  const [payload, setPayload] = useState<EnrollmentPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reviewStatus, setReviewStatus] = useState('PENDING')
  const [consentChecked, setConsentChecked] = useState(false)
  const [studentQuery, setStudentQuery] = useState('')
  const [students, setStudents] = useState<Student[]>([])
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [student, setStudent] = useState<Student | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<EnrollmentOutcome | null>(null)
  const [gateError, setGateError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [captured, setCaptured] = useState<File | null>(null)
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null)
  const [prepBusy, setPrepBusy] = useState(false)
  const [decideTarget, setDecideTarget] = useState<Review | null>(null)
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED')
  const [decisionNote, setDecisionNote] = useState('')
  const [decideError, setDecideError] = useState<string | null>(null)
  const [decideBusy, setDecideBusy] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiRequest<{ data: EnrollmentPayload }>(
        `/api/v1/enrollment/batches?status=${reviewStatus}`
      )
      setPayload(res.data)
    } catch (err) {
      setLoadError(errorText(err, 'Data enrollment gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }, [reviewStatus])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void (async () => {
        setStudentsError(null)
        try {
          const params = new URLSearchParams({ per_page: '15' })
          if (studentQuery.trim()) params.set('q', studentQuery.trim())
          const res = await apiRequest<{ data: Student[] }>(`/api/v1/master/students?${params.toString()}`)
          setStudents(res.data)
        } catch (err) {
          setStudents([])
          setStudentsError(errorText(err, 'Daftar siswa tidak dapat dimuat.'))
        }
      })()
    }, 350)
    return () => window.clearTimeout(t)
  }, [studentQuery])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraActive(false)
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  useEffect(() => {
    if (captured === null) {
      setCapturedUrl(null)
      return
    }
    const url = URL.createObjectURL(captured)
    setCapturedUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [captured])

  const startCamera = async () => {
    setCameraError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Peramban tidak mendukung akses kamera. Gunakan unggah foto JPEG.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      streamRef.current = stream
      setCameraActive(true)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak tersedia. Gunakan unggah foto JPEG.')
    }
  }

  const captureFrame = async () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) {
      setCameraError('Kamera belum siap. Tunggu pratinjau muncul lalu coba lagi.')
      return
    }

    setPrepBusy(true)
    try {
      const file = await encodeFaceCrop(
        video,
        video.videoWidth,
        video.videoHeight,
        `webcam-${Date.now()}.jpg`
      )
      setCaptured(file)
      setCameraError(null)
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Gagal mengambil gambar dari kamera.')
    } finally {
      setPrepBusy(false)
    }
  }

  const submitSample = async (file: File) => {
    if (!student) {
      setGateError('Pilih siswa terlebih dahulu.')
      return
    }
    if (!consentChecked) {
      setGateError('Konfirmasi consent biometrik aktif sebelum enrollment.')
      return
    }
    setSubmitting(true)
    setOutcome(null)
    setGateError(null)
    setNotice(null)
    try {
      const formData = new FormData()
      formData.append('user_id', student.id)
      formData.append('face_crop', file)
      const res = await apiRequest<{ data: EnrollmentOutcome }>('/api/v1/enrollment/batches', {
        method: 'POST',
        formData,
      })
      setOutcome(res.data)
      setCaptured(null)
      setStudent(null)
      stopCamera()
      await load()
    } catch (err) {
      if (err instanceof ApiClientError && (err.code === 'CONSENT_REQUIRED' || err.status === 403)) {
        setGateError(
          'Consent biometrik aktif belum ada untuk siswa ini. Enrollment ditolak server. Minta orang tua memberi persetujuan lewat Portal Orang Tua — tidak ada jalur bypass.'
        )
      } else {
        setGateError(errorText(err, 'Enrollment gagal diproses. Periksa sampel wajah.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const onFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    e.target.value = ''
    if (file === null) return

    if (file.size > 10 * 1024 * 1024) {
      setGateError('Ukuran foto maksimal 10 MB.')
      return
    }

    setPrepBusy(true)
    setGateError(null)
    try {
      setCaptured(await fileToFaceCrop(file))
    } catch (err) {
      setCaptured(null)
      setGateError(err instanceof Error ? err.message : 'Foto wajah gagal diproses.')
    } finally {
      setPrepBusy(false)
    }
  }

  const submitDecision = async () => {
    if (!decideTarget) return
    if (decision === 'REJECTED' && decisionNote.trim() === '') {
      setDecideError('Catatan wajib diisi saat menolak review.')
      return
    }
    setDecideBusy(true)
    setDecideError(null)
    try {
      await apiRequest(`/api/v1/enrollment/reviews/${decideTarget.id}/decide`, {
        method: 'POST',
        body: { decision, note: decisionNote.trim() || undefined },
      })
      setNotice(`Review ${decideTarget.full_name} ditandai ${decision === 'APPROVED' ? 'disetujui' : 'ditolak'}.`)
      setDecideTarget(null)
      setDecisionNote('')
      await load()
    } catch (err) {
      setDecideError(errorText(err, 'Keputusan review gagal disimpan.'))
    } finally {
      setDecideBusy(false)
    }
  }

  const summary = payload?.summary
  const reviews = payload?.reviews ?? []
  const enrolledUsers = payload?.enrolled_users ?? []

  return (
    <TatapLayout active="enrollment">
      <Head title="Enrollment Biometrik — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Biometrik · Batch enrollment"
          title="Rekam wajah siswa"
          sub="Sampel wajah diproses server menjadi vektor biometrik. Consent biometrik aktif wajib ada sebelum rekaman dikirim; wajah buram atau ganda masuk antrean tinjauan."
          actions={
            <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Muat ulang
            </button>
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}

        {loading ? (
          <LoadingState />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => void load()} />
        ) : (
          <div className="bento">
            <div className="card span-3">
              <div className="card-title">Sudah terdaftar</div>
              <div className="kpi">{summary?.enrolled_students ?? 0}</div>
              <div className="card-sub">dari {summary?.total_active_students ?? 0} siswa aktif</div>
            </div>
            <div className="card span-3">
              <div className="card-title">Cakupan</div>
              <div className="kpi">{(summary?.coverage_pct ?? 0).toFixed(1)}%</div>
              <div className="card-sub">{summary?.active_embeddings_count ?? 0} embedding aktif</div>
            </div>
            <div className="card span-3">
              <div className="card-title">Perlu tinjau</div>
              <div className="kpi">{summary?.pending_reviews_count ?? 0}</div>
              <div className="card-sub">antrean review menunggu keputusan</div>
            </div>
            <div className="card span-3">
              <div className="card-title">Model aktif</div>
              <div className="text-lg font-bold">{summary?.model_version ?? '—'}</div>
              <div className="card-sub">versi embedding dari server</div>
            </div>

            <div className="card span-4">
              <div className="card-head">
                <div>
                  <h2>Pilih siswa</h2>
                  <p className="card-sub">Cari berdasarkan nama atau NISN.</p>
                </div>
                <ScanFace className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="field">
                <label htmlFor="enroll-student-search">Cari siswa</label>
                <input
                  id="enroll-student-search"
                  className="input"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Nama atau NISN"
                />
              </div>
              {studentsError ? (
                <p className="mt-2 text-xs text-[var(--on-coral)]">{studentsError}</p>
              ) : (
                <div className="mt-3 max-h-72 overflow-y-auto">
                  {students.length === 0 ? (
                    <p className="text-xs text-[var(--muted-strong)]">Tidak ada siswa ditemukan.</p>
                  ) : (
                    <ul className="stack">
                      {students.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            className={`w-full rounded-xl border p-2.5 text-left text-sm ${
                              student?.id === s.id
                                ? 'border-[var(--ink)] bg-[var(--lime)]/30'
                                : 'border-[var(--line)]'
                            }`}
                            onClick={() => {
                              setStudent(s)
                              setOutcome(null)
                              setGateError(null)
                            }}
                            aria-pressed={student?.id === s.id}
                          >
                            <span className="block font-semibold">{s.full_name}</span>
                            <span className="block text-xs text-[var(--muted-strong)]">
                              {s.identity_number} · {s.classroom_name ?? 'Tanpa rombel'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <label className="mt-4 flex items-start gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                />
                Saya memastikan consent biometrik aktif untuk siswa yang direkam. Server tetap menolak sampel tanpa
                consent.
              </label>
            </div>

            <div className="card span-8">
              <div className="card-head">
                <div>
                  <h2>Rekam atau unggah sampel</h2>
                  <p className="card-sub">
                    {student ? `${student.full_name} · ${student.identity_number}` : 'Belum ada siswa terpilih.'}
                  </p>
                </div>
                <StatusBadge tone={consentChecked ? 'present' : 'warning'}>
                  {consentChecked ? 'Consent dikonfirmasi' : 'Consent belum dikonfirmasi'}
                </StatusBadge>
              </div>

              <div className="form-grid">
                <div className="field full">
                  <span className="label">Kamera langsung</span>
                  <div className="relative mx-auto aspect-[3/4] w-full max-w-[300px] overflow-hidden rounded-2xl bg-slate-900">
                    <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Pratinjau kamera" />
                    {!cameraActive && (
                      <div className="absolute inset-0 grid place-items-center text-xs text-slate-300">
                        Pratinjau kamera belum aktif
                      </div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!cameraActive ? (
                      <button type="button" className="btn btn-sm" onClick={() => void startCamera()}>
                        <Camera className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Aktifkan kamera
                      </button>
                    ) : (
                      <>
                        <button type="button" className="btn btn-sm" onClick={() => void captureFrame()} disabled={prepBusy}>
                          <Camera className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Ambil gambar
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={stopCamera}>
                          <Square className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Hentikan
                        </button>
                      </>
                    )}
                  </div>
                  {cameraError && <p className="text-xs text-[var(--on-amber)]">{cameraError}</p>}
                </div>

                <div className="field full">
                  <label htmlFor="enroll-file">Atau unggah foto JPEG</label>
                  <input
                    id="enroll-file"
                    type="file"
                    accept="image/jpeg"
                    className="input"
                    onChange={(e) => void onFilePicked(e)}
                  />
                  <p className="hint">Foto otomatis dipotong tengah menjadi 256×256 JPEG (maks. 40 KB).</p>
                </div>
              </div>

              {prepBusy && (
                <p className="mt-3 text-xs muted" role="status">
                  Menyiapkan potongan wajah 256×256…
                </p>
              )}

              {captured && (
                <div className="alert info mt-4 flex items-start gap-3">
                  {capturedUrl !== null && (
                    <img
                      src={capturedUrl}
                      alt="Pratinjau sampel wajah"
                      width={96}
                      height={128}
                      className="aspect-[3/4] w-24 shrink-0 rounded-xl border border-white/60 object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <strong>Sampel siap dikirim</strong>
                    <span className="block truncate text-xs">
                      {captured.name} · {(captured.size / 1024).toFixed(0)} KB · 256×256
                    </span>
                  </div>
                  <ImageUp className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </div>
              )}

              {gateError && (
                <div className="alert error mt-4" role="alert" aria-live="assertive">
                  <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <div>{gateError}</div>
                </div>
              )}

              {outcome && (
                <div
                  className={`alert mt-4 ${outcome.status === 'ENROLLED' ? 'info' : outcome.status === 'PENDING_REVIEW' ? 'warn' : 'error'}`}
                  role="status"
                  aria-live="polite"
                >
                  <div>
                    <strong>
                      {outcome.status === 'ENROLLED'
                        ? 'Enrollment berhasil'
                        : outcome.status === 'PENDING_REVIEW'
                          ? 'Masuk antrean tinjauan'
                          : 'Sampel ditolak'}
                    </strong>
                    {outcome.message ?? outcome.reason ?? 'Sampel sudah diproses server.'}
                    {outcome.quality_score !== null && outcome.quality_score !== undefined && (
                      <span className="block text-xs">Kualitas: {outcome.quality_score.toFixed(2)}</span>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canManage || !captured || !student || submitting || prepBusy}
                  onClick={() => captured && void submitSample(captured)}
                >
                  {submitting ? 'Mengirim sampel…' : 'Kirim sampel wajah'}
                </button>
                <span className="text-xs text-[var(--muted-strong)]">
                  Sampel dikirim ke layanan biometrik server; tidak ada data wajah contoh.
                </span>
              </div>
            </div>

            <div className="card span-12">
              <div className="card-head flex-wrap gap-3">
                <div>
                  <h2>Antrean tinjauan</h2>
                  <p className="card-sub">Kualitas rendah, wajah ganda, atau duplikat ditinjau manual.</p>
                </div>
                <div className="tabs" role="tablist" aria-label="Filter status review">
                  {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      role="tab"
                      aria-selected={reviewStatus === status || (status === 'ALL' && reviewStatus === '')}
                      className={`tab ${reviewStatus === status || (status === 'ALL' && reviewStatus === '') ? 'active' : ''}`}
                      onClick={() => setReviewStatus(status === 'ALL' ? '' : status)}
                    >
                      {status === 'ALL' ? 'Semua' : status}
                    </button>
                  ))}
                </div>
              </div>

              {reviews.length === 0 ? (
                <EmptyState title="Tidak ada item review" description="Ubah filter status atau rekam sampel baru." />
              ) : (
                <div className="table-wrap">
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">Siswa</th>
                          <th scope="col">Alasan</th>
                          <th scope="col">Kualitas</th>
                          <th scope="col">Status</th>
                          <th scope="col">Dibuat</th>
                          <th scope="col" style={{ textAlign: 'right' }}>
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {reviews.map((review) => (
                          <tr key={review.id}>
                            <td>
                              <div className="cell-name">{review.full_name}</div>
                              <div className="cell-sub mono">{review.identity_number}</div>
                            </td>
                            <td>{review.reason ?? '—'}</td>
                            <td className="mono">
                              {review.quality_score !== null ? review.quality_score.toFixed(2) : '—'}
                            </td>
                            <td>
                              <StatusBadge
                                tone={
                                  review.status === 'APPROVED'
                                    ? 'present'
                                    : review.status === 'REJECTED'
                                      ? 'danger'
                                      : 'warning'
                                }
                              >
                                {review.status}
                              </StatusBadge>
                            </td>
                            <td className="text-xs text-[var(--muted-strong)]">{formatDateId(review.created_at)}</td>
                            <td className="actions-cell">
                              {canManage && review.status === 'PENDING' && (
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => {
                                    setDecideTarget(review)
                                    setDecision('APPROVED')
                                    setDecisionNote('')
                                    setDecideError(null)
                                  }}
                                >
                                  Putuskan
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="card span-12">
              <div className="card-head">
                <div>
                  <h2>Embedding aktif</h2>
                  <p className="card-sub">Data dari server; tidak ada sampel wajah yang ditampilkan.</p>
                </div>
              </div>
              {enrolledUsers.length === 0 ? (
                <EmptyState title="Belum ada embedding" description="Enrollment pertama akan muncul di sini." />
              ) : (
                <div className="table-wrap">
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">Siswa</th>
                          <th scope="col">Rombel</th>
                          <th scope="col">Embedding</th>
                          <th scope="col">Kualitas maks</th>
                          <th scope="col">Model</th>
                          <th scope="col">Terakhir</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrolledUsers.map((user) => (
                          <tr key={user.user_id}>
                            <td>
                              <div className="cell-name">{user.full_name}</div>
                              <div className="cell-sub mono">{user.identity_number}</div>
                            </td>
                            <td>{user.classroom_name ?? '—'}</td>
                            <td className="num">{user.embedding_count}</td>
                            <td className="mono">
                              {user.max_quality_score !== null ? user.max_quality_score.toFixed(2) : '—'}
                            </td>
                            <td className="text-xs">{user.model_version ?? '—'}</td>
                            <td className="text-xs text-[var(--muted-strong)]">
                              {user.last_enrolled_at ? formatDateId(user.last_enrolled_at) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <Modal
        open={decideTarget !== null}
        onClose={() => setDecideTarget(null)}
        title="Keputusan review enrollment"
        sub={decideTarget ? `${decideTarget.full_name} · ${decideTarget.identity_number}` : undefined}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setDecideTarget(null)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" disabled={decideBusy} onClick={() => void submitDecision()}>
              {decideBusy ? 'Menyimpan…' : decision === 'APPROVED' ? 'Setujui' : 'Tolak'}
            </button>
          </>
        }
      >
        {decideError && (
          <div className="alert error mb-4" role="alert" aria-live="assertive">
            <div>{decideError}</div>
          </div>
        )}
        <div className="field">
          <span className="label">Keputusan</span>
          <div className="row" role="group" aria-label="Keputusan review">
            <button
              type="button"
              className={`btn btn-sm ${decision === 'APPROVED' ? 'btn-primary' : ''}`}
              aria-pressed={decision === 'APPROVED'}
              onClick={() => setDecision('APPROVED')}
            >
              <Check className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              Setujui
            </button>
            <button
              type="button"
              className={`btn btn-sm ${decision === 'REJECTED' ? 'btn-danger' : ''}`}
              aria-pressed={decision === 'REJECTED'}
              onClick={() => setDecision('REJECTED')}
            >
              <X className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              Tolak
            </button>
          </div>
        </div>
        <div className="field mt-3">
          <label htmlFor="review-note">Catatan {decision === 'REJECTED' ? '(wajib)' : '(opsional)'}</label>
          <textarea
            id="review-note"
            className="textarea"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="Alasan keputusan untuk jejak audit"
          />
        </div>
        {decideTarget?.reason && (
          <p className="mt-3 text-xs text-[var(--muted-strong)]">Alasan sistem: {decideTarget.reason}</p>
        )}
        <p className="mt-3 text-xs text-[var(--muted-strong)]">
          Menyetujui review hanya berhasil bila consent biometrik aktif. Server menolak persetujuan tanpa consent.
        </p>
      </Modal>
    </TatapLayout>
  )
}
