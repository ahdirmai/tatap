import { Head } from '@inertiajs/react'
import {
  AlertTriangle,
  Gavel,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  UserRoundX,
} from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import {
  Drawer,
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingState,
  Modal,
  PageHead,
  Pill,
  errorText,
  statusTone,
  useApi,
} from '../components/ops/ui'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId, formatTimeWib } from '../lib/api'

interface Breakdown {
  alpha_count: number
  late_count: number
  bolos_count: number
  discipline_points: number
}

interface RiskStudent {
  student_id: string
  identity_number: string
  full_name: string
  classroom_id: number | null
  classroom_name: string | null
  grade_level: string | null
  severity: string
  triggers: string[]
  breakdown: Breakdown
  latest_sp_level: number
}

interface EarlyWarningResponse {
  data: RiskStudent[]
  meta: {
    scope: string
    read_only: boolean
    from: string
    to: string
    thresholds: { alpha: number; late: number; bolos: number; discipline_points: number }
    total: number
  }
}

interface Violation {
  id: string
  student_id: string
  student_name: string
  student_identity: string
  classroom_id: number | null
  classroom_name: string | null
  violation_type_id: number
  violation_code: string
  violation_name: string
  source_type: string
  source_id: string | null
  points: number
  occurred_at: string
  note: string | null
  recorded_by: string
  recorded_by_name: string
  is_voided: boolean
  voided_at: string | null
  voided_by: string | null
  voided_by_name: string | null
  created_at: string
}

interface ViolationType {
  id: number
  code: string
  name: string
  points: number
}

interface ViolationsResponse {
  data: Violation[]
  violation_types: ViolationType[]
  student_totals: { student_id: string; student_name: string; classroom_name: string | null; discipline_points: number }[]
}

interface WarningLetter {
  id: string
  student_id: string
  student_name: string
  student_identity: string
  classroom_id: number | null
  classroom_name: string | null
  discipline_points: number
  level: number
  issued_at: string
  verification_code: string
  verify_url: string
  issued_by: string
  issued_by_name: string
}

interface BolosCase {
  lesson_attendance_id: string
  session_id: string
  student_id: string
  student_name: string
  classroom_name: string
  subject_name: string
  session_date: string
  jp_start: number
  jp_end: number
  status: string
  note: string | null
  followup_status: string
  followup_count: number
}

interface IssuedLetter {
  id: string
  student_name: string
  level: number
  issued_at: string
  verification_code: string
  verify_url: string
}

interface DisciplineRadarProps {
  canManage: boolean
  canIssueSp: boolean
  canFollowUp: boolean
}

const TRIGGER_LABELS: Record<string, string> = {
  ALPHA: 'Alpha',
  LATE: 'Terlambat',
  BOLOS_JP: 'Bolos JP',
  DISCIPLINE_POINTS: 'Poin',
}

const SEVERITY_LABELS: Record<string, string> = {
  CRITICAL: 'Kritis',
  HIGH: 'Tinggi',
  WARNING: 'Perhatian',
}

const SOURCE_LABELS: Record<string, string> = {
  GATE_EVENT: 'Gerbang',
  LESSON_ATTENDANCE: 'Jam pelajaran',
  MANUAL: 'Manual',
}

const FOLLOWUP_ACTIONS = [
  ['KONSELING_TINDAK_LANJUT', 'Konseling dan tindak lanjut'],
  ['PANGGILAN_ORANG_TUA', 'Panggilan orang tua'],
  ['KONSELING_BK', 'Konseling BK'],
] as const

function localToday(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
}

export default function DisciplineRadar({ canManage, canIssueSp, canFollowUp }: DisciplineRadarProps) {
  const risk = useApi<EarlyWarningResponse>('/api/v1/early-warning')
  const ledger = useApi<ViolationsResponse>('/api/v1/violations?include_voided=true')
  const letters = useApi<{ data: WarningLetter[] }>('/api/v1/warning-letters')

  const [selected, setSelected] = useState<RiskStudent | null>(null)
  const [bolos, setBolos] = useState<BolosCase[] | null>(null)
  const [bolosLoading, setBolosLoading] = useState(false)
  const [bolosError, setBolosError] = useState<string | null>(null)

  const [violationOpen, setViolationOpen] = useState(false)
  const [violationTypeId, setViolationTypeId] = useState('')
  const [violationNote, setViolationNote] = useState('')
  const [violationError, setViolationError] = useState<string | null>(null)
  const [violationSaving, setViolationSaving] = useState(false)

  const [voidTarget, setVoidTarget] = useState<Violation | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)
  const [voidSaving, setVoidSaving] = useState(false)

  const [spOpen, setSpOpen] = useState(false)
  const [spLevel, setSpLevel] = useState('1')
  const [spNote, setSpNote] = useState('')
  const [spError, setSpError] = useState<string | null>(null)
  const [spSaving, setSpSaving] = useState(false)
  const [issuedLetter, setIssuedLetter] = useState<IssuedLetter | null>(null)

  const [followupTarget, setFollowupTarget] = useState<BolosCase | null>(null)
  const [followupAction, setFollowupAction] = useState('KONSELING_TINDAK_LANJUT')
  const [followupNote, setFollowupNote] = useState('')
  const [followupViolationType, setFollowupViolationType] = useState('')
  const [followupError, setFollowupError] = useState<string | null>(null)
  const [followupSaving, setFollowupSaving] = useState(false)

  const [notice, setNotice] = useState<string | null>(null)

  const violationTypes = ledger.data?.violation_types ?? []

  useEffect(() => {
    if (selected === null || !canFollowUp) return
    let alive = true
    setBolosLoading(true)
    setBolosError(null)
    apiRequest<{ data: BolosCase[] }>(
      `/api/v1/attendance?filter=bolos&date=${encodeURIComponent(localToday())}`
    )
      .then((res) => {
        if (alive) setBolos(res.data)
      })
      .catch((err) => {
        if (alive) setBolosError(errorText(err, 'Daftar kasus bolos gagal dimuat.'))
      })
      .finally(() => {
        if (alive) setBolosLoading(false)
      })

    return () => {
      alive = false
    }
  }, [selected, canFollowUp])

  const openCase = (student: RiskStudent) => {
    setSelected(student)
    setBolos(null)
    setBolosError(null)
    setNotice(null)
  }

  const reloadAll = () => {
    risk.reload()
    ledger.reload()
    letters.reload()
  }

  const submitViolation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (selected === null) return
    if (violationTypeId === '') {
      setViolationError('Pilih jenis pelanggaran.')
      return
    }
    setViolationSaving(true)
    setViolationError(null)
    try {
      await apiRequest('/api/v1/violations', {
        method: 'POST',
        body: {
          student_id: selected.student_id,
          violation_type_id: Number(violationTypeId),
          source_type: 'MANUAL',
          note: violationNote.trim() === '' ? null : violationNote.trim(),
        },
      })
      setViolationOpen(false)
      setViolationTypeId('')
      setViolationNote('')
      setNotice(`Pelanggaran ${selected.full_name} tercatat.`)
      reloadAll()
    } catch (err) {
      setViolationError(errorText(err, 'Pelanggaran gagal dicatat.'))
    } finally {
      setViolationSaving(false)
    }
  }

  const submitVoid = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (voidTarget === null) return
    if (voidReason.trim().length < 5) {
      setVoidError('Alasan pembatalan minimal 5 karakter.')
      return
    }
    setVoidSaving(true)
    setVoidError(null)
    try {
      await apiRequest(`/api/v1/violations/${voidTarget.id}/void`, {
        method: 'POST',
        body: { reason: voidReason.trim() },
      })
      setNotice(`Pelanggaran ${voidTarget.violation_name} dibatalkan.`)
      setVoidTarget(null)
      setVoidReason('')
      reloadAll()
    } catch (err) {
      setVoidError(errorText(err, 'Pelanggaran gagal dibatalkan.'))
    } finally {
      setVoidSaving(false)
    }
  }

  const submitSp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (selected === null) return
    setSpSaving(true)
    setSpError(null)
    try {
      const res = await apiRequest<{ data: IssuedLetter }>('/api/v1/warning-letters', {
        method: 'POST',
        body: {
          student_id: selected.student_id,
          level: Number(spLevel),
          note: spNote.trim() === '' ? null : spNote.trim(),
        },
      })
      setIssuedLetter(res.data)
      setNotice(`SP${res.data.level} untuk ${res.data.student_name} diterbitkan.`)
      letters.reload()
      risk.reload()
    } catch (err) {
      setSpError(errorText(err, 'Surat Peringatan gagal diterbitkan.'))
    } finally {
      setSpSaving(false)
    }
  }

  const submitFollowup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (followupTarget === null) return
    if (followupNote.trim().length < 5) {
      setFollowupError('Catatan tindak lanjut minimal 5 karakter.')
      return
    }
    setFollowupSaving(true)
    setFollowupError(null)
    try {
      await apiRequest('/api/v1/discipline/followups', {
        method: 'POST',
        body: {
          lesson_attendance_id: followupTarget.lesson_attendance_id,
          action: followupAction,
          note: followupNote.trim(),
          violation_type_id:
            followupViolationType === '' ? null : Number(followupViolationType),
        },
      })
      setNotice(`Tindak lanjut bolos ${followupTarget.student_name} tersimpan.`)
      setFollowupTarget(null)
      setFollowupNote('')
      setFollowupViolationType('')
      setBolos((prev) =>
        prev === null
          ? prev
          : prev.map((row) =>
              row.lesson_attendance_id === followupTarget.lesson_attendance_id
                ? { ...row, followup_status: 'FOLLOWED_UP', followup_count: row.followup_count + 1 }
                : row
            )
      )
      ledger.reload()
    } catch (err) {
      setFollowupError(errorText(err, 'Tindak lanjut gagal disimpan.'))
    } finally {
      setFollowupSaving(false)
    }
  }

  const selectedViolations = (ledger.data?.data ?? []).filter(
    (row) => selected !== null && row.student_id === selected.student_id
  )
  const selectedLetters = (letters.data?.data ?? []).filter(
    (row) => selected !== null && row.student_id === selected.student_id
  )
  const selectedBolos = (bolos ?? []).filter(
    (row) => selected !== null && row.student_id === selected.student_id
  )

  const criticalCount = (risk.data?.data ?? []).filter((row) => row.severity === 'CRITICAL').length
  const topRisk = (risk.data?.data ?? []).reduce<RiskStudent | null>(
    (best, row) =>
      best === null || row.breakdown.discipline_points > best.breakdown.discipline_points ? row : best,
    null
  )

  const riskErrorIsPermission =
    risk.error !== null && (risk.error.includes('izin') || risk.error.includes('403'))

  return (
    <TatapLayout active="discipline">
      <Head title="Radar Kedisiplinan" />

      <PageHead
        kicker="Kedisiplinan"
        title="Radar kedisiplinan"
        sub="Poin dan alpha terkumpul dari gerbang dan jam pelajaran. Bukti dibuka per siswa."
        actions={
          <button type="button" className="btn" onClick={reloadAll} disabled={risk.loading}>
            <RefreshCw className={`size-4 ${risk.loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Muat ulang
          </button>
        }
      />

      <div aria-live="polite" className="sr-only">
        {notice ?? ''}
      </div>

      {notice && (
        <div className="mb-4">
          <InlineAlert tone="info" live>
            <strong>Tersimpan</strong>
            <span>{notice}</span>
          </InlineAlert>
        </div>
      )}

      {letters.error && (
        <div className="mb-4">
          <InlineAlert tone="warn" live>
            <strong>Daftar Surat Peringatan gagal dimuat</strong>
            <span>{letters.error} — muat ulang halaman untuk mencoba lagi.</span>
          </InlineAlert>
        </div>
      )}

      {risk.data && (
        <>
          <div className="mb-4">
            <InlineAlert tone="info">
              <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div className="grow">
                <strong>
                  {risk.data.meta.scope === 'SCHOOL' ? 'Cakupan sekolah' : 'Cakupan perwalian'}
                  {risk.data.meta.read_only ? ' · hanya baca' : ''}
                </strong>
                <span>
                  Rentang {formatDateId(`${risk.data.meta.from}T12:00:00`)} —{' '}
                  {formatDateId(`${risk.data.meta.to}T12:00:00`)}. Ambang: alpha ≥{' '}
                  {risk.data.meta.thresholds.alpha}, terlambat ≥ {risk.data.meta.thresholds.late}, bolos ≥{' '}
                  {risk.data.meta.thresholds.bolos}, poin ≥ {risk.data.meta.thresholds.discipline_points}.
                </span>
              </div>
            </InlineAlert>
          </div>

          <div className="bento">
            <div className="card span-3">
              <div className="card-title">Siswa berisiko</div>
              <div className="kpi">{risk.data.meta.total}</div>
              <div className="card-sub">memenuhi minimal satu ambang</div>
            </div>
            <div className="card span-3">
              <div className="card-title">Kritis</div>
              <div className="kpi">{criticalCount}</div>
              <div className={`delta ${criticalCount > 0 ? 'bad' : 'good'} mt-1`}>
                <AlertTriangle className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {criticalCount > 0 ? 'perlu tindakan segera' : 'tidak ada kasus kritis'}
              </div>
            </div>
            <div className="card span-3">
              <div className="card-title">Poin tertinggi</div>
              <div className="kpi">{topRisk?.breakdown.discipline_points ?? 0}</div>
              <div className="card-sub">{topRisk?.full_name ?? 'Belum ada poin tercatat'}</div>
            </div>
            <div className="card span-3">
              <div className="card-title">SP terbit</div>
              <div className="kpi">{letters.data?.data.length ?? 0}</div>
              <div className="card-sub">total surat peringatan pada cakupan Anda</div>
            </div>

            <section className="table-wrap span-12">
              <div className="between px-5 pb-3 pt-5">
                <div>
                  <div className="card-title">Daftar siswa</div>
                  <h3 className="mt-0.5">Diurutkan dari tingkat risiko</h3>
                </div>
                <Pill tone="info">{risk.data.data.length} kasus</Pill>
              </div>

              {risk.data.data.length === 0 ? (
                <EmptyState
                  title="Tidak ada siswa berisiko"
                  description="Belum ada siswa yang melewati ambang alpha, keterlambatan, bolos, atau poin."
                />
              ) : (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Siswa</th>
                        <th scope="col">Kelas</th>
                        <th scope="col">Tingkat</th>
                        <th scope="col">Pemicu</th>
                        <th scope="col" className="num">
                          Poin
                        </th>
                        <th scope="col">Alpha</th>
                        <th scope="col">Bolos</th>
                        <th scope="col">SP terakhir</th>
                        <th scope="col" className="actions-cell">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {risk.data.data.map((student) => (
                        <tr key={student.student_id}>
                          <td className="cell-primary">
                            <span className="cell-name">{student.full_name}</span>
                            <div className="cell-sub mono">{student.identity_number}</div>
                          </td>
                          <td>{student.classroom_name ?? '—'}</td>
                          <td>
                            <Pill tone={statusTone(student.severity)}>
                              {SEVERITY_LABELS[student.severity] ?? student.severity}
                            </Pill>
                          </td>
                          <td>
                            <div className="row gap-1">
                              {student.triggers.map((trigger) => (
                                <Pill key={trigger} tone="neutral">
                                  {TRIGGER_LABELS[trigger] ?? trigger}
                                </Pill>
                              ))}
                            </div>
                          </td>
                          <td className="num font-semibold">{student.breakdown.discipline_points}</td>
                          <td className="mono">{student.breakdown.alpha_count} hari</td>
                          <td className="mono">{student.breakdown.bolos_count} JP</td>
                          <td>
                            {student.latest_sp_level > 0 ? (
                              <Pill tone={statusTone(student.latest_sp_level >= 2 ? 'high' : 'warning')}>
                                SP{student.latest_sp_level}
                              </Pill>
                            ) : (
                              <span className="tiny muted">Belum ada</span>
                            )}
                          </td>
                          <td className="actions-cell">
                            <button type="button" className="btn btn-sm" onClick={() => openCase(student)}>
                              Buka kasus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

          </div>
        </>
      )}

      {risk.loading && !risk.data && <LoadingState label="Memuat radar kedisiplinan…" />}

      {risk.error && !risk.data &&
        (riskErrorIsPermission ? (
          <InlineAlert tone="warn">
            <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <strong>Radar risiko tidak tersedia untuk peran Anda</strong>
              <span>
                Halaman ini memerlukan izin earlywarning.view. Ledger pelanggaran dan tindak lanjut
                bolos tetap tersedia di bawah.
              </span>
            </div>
          </InlineAlert>
        ) : (
          <ErrorState message={risk.error} onRetry={risk.reload} />
        ))}

      <section className="table-wrap mt-6">
              <div className="between px-5 pb-3 pt-5">
                <div>
                  <div className="card-title">Ledger pelanggaran</div>
                  <h3 className="mt-0.5">200 catatan terakhir, termasuk yang dibatalkan</h3>
                </div>
                {canManage && <Pill tone="info">Dapat mengelola</Pill>}
              </div>

              {ledger.loading && !ledger.data ? (
                <div className="p-5">
                  <LoadingState label="Memuat ledger pelanggaran…" />
                </div>
              ) : ledger.error && !ledger.data ? (
                <div className="p-5">
                  <ErrorState message={ledger.error} onRetry={ledger.reload} />
                </div>
              ) : (ledger.data?.data.length ?? 0) === 0 ? (
                <EmptyState title="Belum ada pelanggaran" description="Catatan pelanggaran akan muncul di sini." />
              ) : (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Waktu</th>
                        <th scope="col">Siswa</th>
                        <th scope="col">Pelanggaran</th>
                        <th scope="col" className="num">
                          Poin
                        </th>
                        <th scope="col">Sumber</th>
                        <th scope="col">Pencatat</th>
                        <th scope="col" className="actions-cell">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.data?.data.map((row) => (
                        <tr key={row.id}>
                          <td className="cell-primary mono">
                            {formatDateId(row.occurred_at)}
                            <div className="cell-sub">{formatTimeWib(row.occurred_at)}</div>
                          </td>
                          <td>
                            <span className="cell-name">{row.student_name}</span>
                            <div className="cell-sub">{row.classroom_name ?? '—'}</div>
                          </td>
                          <td>
                            <span className={row.is_voided ? 'text-[var(--muted)] line-through' : ''}>
                              {row.violation_name}
                            </span>
                            <div className="cell-sub mono">{row.violation_code}</div>
                            {row.note && <div className="cell-sub">{row.note}</div>}
                            {row.is_voided && (
                              <div className="mt-1">
                                <Pill tone="alpha">Dibatalkan</Pill>
                              </div>
                            )}
                          </td>
                          <td className="num font-semibold">{row.points}</td>
                          <td>{SOURCE_LABELS[row.source_type] ?? row.source_type}</td>
                          <td>
                            {row.recorded_by_name}
                            {row.voided_by_name && <div className="cell-sub">Void: {row.voided_by_name}</div>}
                          </td>
                          <td className="actions-cell">
                            {canManage && !row.is_voided && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => {
                                  setVoidTarget(row)
                                  setVoidReason('')
                                  setVoidError(null)
                                }}
                              >
                                Batalkan
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

      <Drawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.full_name ?? 'Kasus siswa'}
        sub={
          selected
            ? `${selected.classroom_name ?? 'Tanpa rombel'} · ${selected.identity_number}`
            : undefined
        }
      >
        {selected && (
          <div className="stack">
            <div className="row">
              <Pill tone={statusTone(selected.severity)}>
                {SEVERITY_LABELS[selected.severity] ?? selected.severity}
              </Pill>
              {selected.triggers.map((trigger) => (
                <Pill key={trigger} tone="neutral">
                  {TRIGGER_LABELS[trigger] ?? trigger}
                </Pill>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--line)] p-3">
                <div className="tiny muted">Poin disiplin</div>
                <div className="text-xl font-bold">{selected.breakdown.discipline_points}</div>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <div className="tiny muted">Alpha dalam rentang</div>
                <div className="text-xl font-bold">{selected.breakdown.alpha_count} hari</div>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <div className="tiny muted">Terlambat</div>
                <div className="text-xl font-bold">{selected.breakdown.late_count} kali</div>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <div className="tiny muted">Bolos JP</div>
                <div className="text-xl font-bold">{selected.breakdown.bolos_count} JP</div>
              </div>
            </div>

            <hr className="hr" />

            <div>
              <div className="between mb-2">
                <h3 className="flex items-center gap-1.5">
                  <ScrollText className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Bukti pelanggaran
                </h3>
                {canManage && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setViolationTypeId('')
                      setViolationNote('')
                      setViolationError(null)
                      setViolationOpen(true)
                    }}
                  >
                    Catat pelanggaran
                  </button>
                )}
              </div>

              {selectedViolations.length === 0 ? (
                <p className="tiny muted">
                  Belum ada pelanggaran tercatat untuk siswa ini. Bukti alpha dan keterlambatan tetap
                  terlihat pada ringkasan radar.
                </p>
              ) : (
                <ul className="stack">
                  {selectedViolations.map((row) => (
                    <li key={row.id} className="rounded-xl border border-[var(--line)] p-3">
                      <div className="between items-start gap-2">
                        <div className="grow">
                          <div className="cell-name">
                            {row.violation_name}{' '}
                            <span className="tiny muted">+{row.points} poin</span>
                          </div>
                          <div className="cell-sub">
                            {formatDateId(row.occurred_at)} {formatTimeWib(row.occurred_at)} ·{' '}
                            {SOURCE_LABELS[row.source_type] ?? row.source_type} · {row.recorded_by_name}
                          </div>
                          {row.note && <div className="tiny mt-1">{row.note}</div>}
                        </div>
                        {row.is_voided ? (
                          <Pill tone="alpha">Dibatalkan</Pill>
                        ) : (
                          canManage && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                setVoidTarget(row)
                                setVoidReason('')
                                setVoidError(null)
                              }}
                            >
                              Batalkan
                            </button>
                          )
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <hr className="hr" />

            <div>
              <div className="between mb-2">
                <h3 className="flex items-center gap-1.5">
                  <Gavel className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Surat Peringatan
                </h3>
                {canIssueSp && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      setSpLevel(String(Math.min(3, selected.latest_sp_level + 1)))
                      setSpNote('')
                      setSpError(null)
                      setIssuedLetter(null)
                      setSpOpen(true)
                    }}
                  >
                    Terbitkan SP
                  </button>
                )}
              </div>

              {selectedLetters.length === 0 ? (
                <p className="tiny muted">Belum ada Surat Peringatan untuk siswa ini.</p>
              ) : (
                <div className="stack">
                  {selectedLetters.map((letter) => (
                    <div key={letter.id} className="rounded-xl border border-[var(--line)] p-3">
                      <div className="between">
                        <Pill tone={statusTone(letter.level >= 2 ? 'high' : 'warning')}>
                          SP{letter.level}
                        </Pill>
                        <span className="tiny muted">{formatDateId(letter.issued_at)}</span>
                      </div>
                      <div className="cell-sub mt-1 mono">{letter.verification_code}</div>
                      <div className="row mt-2 gap-2">
                        <a
                          className="btn btn-ghost btn-sm"
                          href={`/app/print/sp?id=${encodeURIComponent(letter.id)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Cetak
                        </a>
                        <a
                          className="btn btn-ghost btn-sm"
                          href={letter.verify_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Verifikasi
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canFollowUp && (
              <>
                <hr className="hr" />
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5">
                    <UserRoundX className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    Tindak lanjut bolos hari ini
                  </h3>

                  {bolosLoading && <p className="tiny muted">Memuat kasus bolos…</p>}
                  {bolosError && <InlineAlert tone="warn">{bolosError}</InlineAlert>}
                  {!bolosLoading && !bolosError && selectedBolos.length === 0 && (
                    <p className="tiny muted">Tidak ada kasus bolos JP untuk siswa ini hari ini.</p>
                  )}

                  <div className="stack">
                    {selectedBolos.map((row) => (
                      <div key={row.lesson_attendance_id} className="rounded-xl border border-[var(--line)] p-3">
                        <div className="between items-start gap-2">
                          <div>
                            <div className="cell-name">
                              {row.subject_name} · JP {row.jp_start}–{row.jp_end}
                            </div>
                            <div className="cell-sub">
                              {formatDateId(`${row.session_date}T12:00:00`)} · {row.classroom_name}
                            </div>
                            {row.note && <div className="tiny mt-1">{row.note}</div>}
                          </div>
                          <Pill tone={row.followup_status === 'FOLLOWED_UP' ? 'hadir' : 'alpha'}>
                            {row.followup_status === 'FOLLOWED_UP'
                              ? `Ditindaklanjuti (${row.followup_count})`
                              : 'Belum ditindaklanjuti'}
                          </Pill>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm mt-2"
                          onClick={() => {
                            setFollowupTarget(row)
                            setFollowupAction('KONSELING_TINDAK_LANJUT')
                            setFollowupNote('')
                            setFollowupViolationType('')
                            setFollowupError(null)
                          }}
                        >
                          Tindak lanjut
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        open={violationOpen}
        onClose={() => (violationSaving ? undefined : setViolationOpen(false))}
        title="Catat pelanggaran"
        sub={selected ? `${selected.full_name} · ${selected.classroom_name ?? 'Tanpa rombel'}` : undefined}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setViolationOpen(false)}
              disabled={violationSaving}
            >
              Batal
            </button>
            <button
              type="submit"
              form="violation-form"
              className="btn btn-primary"
              disabled={violationSaving}
            >
              {violationSaving ? 'Menyimpan…' : 'Simpan pelanggaran'}
            </button>
          </>
        }
      >
        <form id="violation-form" onSubmit={submitViolation} className="stack">
          {violationError && (
            <InlineAlert tone="error" live>
              <strong>Gagal menyimpan</strong>
              <span>{violationError}</span>
            </InlineAlert>
          )}
          <div className="field">
            <label htmlFor="violationType">Jenis pelanggaran</label>
            <select
              id="violationType"
              className="select"
              required
              value={violationTypeId}
              onChange={(event) => setViolationTypeId(event.target.value)}
            >
              <option value="">Pilih jenis pelanggaran</option>
              {violationTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} (+{type.points} poin)
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="violationNote">Catatan (opsional)</label>
            <textarea
              id="violationNote"
              className="textarea"
              rows={3}
              maxLength={1000}
              value={violationNote}
              onChange={(event) => setViolationNote(event.target.value)}
              placeholder="Kronologi singkat kejadian."
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={voidTarget !== null}
        onClose={() => (voidSaving ? undefined : setVoidTarget(null))}
        title="Batalkan pelanggaran?"
        sub={
          voidTarget
            ? `${voidTarget.student_name} · ${voidTarget.violation_name} (+${voidTarget.points} poin)`
            : undefined
        }
        footer={
          <>
            <button type="button" className="btn" onClick={() => setVoidTarget(null)} disabled={voidSaving}>
              Batal
            </button>
            <button type="submit" form="void-form" className="btn btn-danger" disabled={voidSaving}>
              {voidSaving ? 'Menyimpan…' : 'Batalkan pelanggaran'}
            </button>
          </>
        }
      >
        <form id="void-form" onSubmit={submitVoid} className="stack">
          {voidError && (
            <InlineAlert tone="error" live>
              <strong>Gagal membatalkan</strong>
              <span>{voidError}</span>
            </InlineAlert>
          )}
          <div className="alert warn">
            <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <strong>Tidak menghapus riwayat</strong>
              <span>Pelanggaran ditandai batal dan poin dikurangi. Catatan tetap tampil di ledger.</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="voidReason">Alasan pembatalan</label>
            <textarea
              id="voidReason"
              className="textarea"
              rows={3}
              minLength={5}
              maxLength={500}
              required
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Contoh: salah input siswa."
            />
            <span className="hint">Minimal 5 karakter.</span>
          </div>
        </form>
      </Modal>

      <Modal
        open={spOpen}
        onClose={() => (spSaving ? undefined : setSpOpen(false))}
        title={issuedLetter ? 'Surat Peringatan terbit' : 'Terbitkan Surat Peringatan'}
        sub={selected ? `${selected.full_name} · ${selected.classroom_name ?? 'Tanpa rombel'}` : undefined}
        footer={
          issuedLetter ? (
            <>
              <a
                className="btn"
                href={`/app/print/sp?id=${encodeURIComponent(issuedLetter.id)}`}
                target="_blank"
                rel="noreferrer"
              >
                Cetak SP
              </a>
              <a className="btn" href={issuedLetter.verify_url} target="_blank" rel="noreferrer">
                Buka verifikasi
              </a>
              <button type="button" className="btn btn-primary" onClick={() => setSpOpen(false)}>
                Tutup
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => setSpOpen(false)} disabled={spSaving}>
                Batal
              </button>
              <button type="submit" form="sp-form" className="btn btn-primary" disabled={spSaving}>
                {spSaving ? 'Menerbitkan…' : 'Terbitkan SP'}
              </button>
            </>
          )
        }
      >
        {issuedLetter ? (
          <div className="stack">
            <InlineAlert tone="info">
              <strong>SP{issuedLetter.level} diterbitkan</strong>
              <span>
                Kode verifikasi {issuedLetter.verification_code}. Notifikasi WhatsApp diantrekan ke wali murid
                bila nomor tersedia.
              </span>
            </InlineAlert>
            <div className="tiny muted">
              Terbit {formatDateId(issuedLetter.issued_at)} {formatTimeWib(issuedLetter.issued_at)}. QR pada
              surat memverifikasi keaslian dokumen, bukan TTE tersertifikasi.
            </div>
          </div>
        ) : (
          <form id="sp-form" onSubmit={submitSp} className="stack">
            {spError && (
              <InlineAlert tone="error" live>
                <strong>Gagal menerbitkan</strong>
                <span>{spError}</span>
              </InlineAlert>
            )}
            <div className="field">
              <label htmlFor="spLevel">Level</label>
              <select
                id="spLevel"
                className="select"
                value={spLevel}
                onChange={(event) => setSpLevel(event.target.value)}
              >
                <option value="1">SP1</option>
                <option value="2">SP2</option>
                <option value="3">SP3</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="spNote">Catatan (opsional)</label>
              <textarea
                id="spNote"
                className="textarea"
                rows={3}
                maxLength={1000}
                value={spNote}
                onChange={(event) => setSpNote(event.target.value)}
                placeholder="Ringkasan kronologi untuk surat."
              />
            </div>
            <p className="hint">
              Level yang dipilih tidak dihitung otomatis oleh server. Periksa riwayat SP siswa sebelum
              menerbitkan.
            </p>
          </form>
        )}
      </Modal>

      <Modal
        open={followupTarget !== null}
        onClose={() => (followupSaving ? undefined : setFollowupTarget(null))}
        title="Tindak lanjut bolos"
        sub={
          followupTarget
            ? `${followupTarget.student_name} · ${followupTarget.subject_name} JP ${followupTarget.jp_start}–${followupTarget.jp_end}`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setFollowupTarget(null)}
              disabled={followupSaving}
            >
              Batal
            </button>
            <button
              type="submit"
              form="followup-form"
              className="btn btn-primary"
              disabled={followupSaving}
            >
              {followupSaving ? 'Menyimpan…' : 'Simpan tindak lanjut'}
            </button>
          </>
        }
      >
        <form id="followup-form" onSubmit={submitFollowup} className="stack">
          {followupError && (
            <InlineAlert tone="error" live>
              <strong>Gagal menyimpan</strong>
              <span>{followupError}</span>
            </InlineAlert>
          )}
          <div className="field">
            <label htmlFor="followupAction">Tindakan</label>
            <select
              id="followupAction"
              className="select"
              value={followupAction}
              onChange={(event) => setFollowupAction(event.target.value)}
            >
              {FOLLOWUP_ACTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="followupNote">Catatan</label>
            <textarea
              id="followupNote"
              className="textarea"
              rows={3}
              minLength={5}
              maxLength={1000}
              required
              value={followupNote}
              onChange={(event) => setFollowupNote(event.target.value)}
              placeholder="Contoh: orang tua dihubungi, siswa sakit tanpa surat."
            />
            <span className="hint">Minimal 5 karakter. Tersimpan di catatan presensi JP.</span>
          </div>
          <div className="field">
            <label htmlFor="followupViolationType">Tambahkan pelanggaran (opsional)</label>
            <select
              id="followupViolationType"
              className="select"
              value={followupViolationType}
              onChange={(event) => setFollowupViolationType(event.target.value)}
            >
              <option value="">Tidak menambah pelanggaran</option>
              {violationTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} (+{type.points} poin)
                </option>
              ))}
            </select>
          </div>
        </form>
      </Modal>
    </TatapLayout>
  )
}
