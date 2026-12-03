import { Head } from '@inertiajs/react'
import { Download, RefreshCw, ShieldAlert, UserRoundSearch } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingState,
  PageHead,
  Pill,
  statusTone,
  useApi,
} from '../components/ops/ui'
import { TatapLayout } from '../layouts/TatapLayout'
import { formatDateId } from '../lib/api'

interface RiskStudent {
  student_id: string
  identity_number: string
  full_name: string
  classroom_id: number | null
  classroom_name: string | null
  grade_level: string | null
  severity: string
  triggers: string[]
  breakdown: {
    alpha_count: number
    late_count: number
    bolos_count: number
    discipline_points: number
  }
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

interface EarlyWarningProps {
  canExport: boolean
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

export default function EarlyWarning({ canExport }: EarlyWarningProps) {
  const warning = useApi<EarlyWarningResponse>('/api/v1/early-warning')
  const data = warning.data

  const students = data?.data ?? []
  const alphaRepeated = students.filter(
    (student) => student.triggers.includes('ALPHA') && student.breakdown.alpha_count >= 2
  )
  const critical = students.filter((student) => student.severity === 'CRITICAL').length
  const triggerCounts = {
    ALPHA: students.filter((student) => student.triggers.includes('ALPHA')).length,
    LATE: students.filter((student) => student.triggers.includes('LATE')).length,
    BOLOS_JP: students.filter((student) => student.triggers.includes('BOLOS_JP')).length,
    DISCIPLINE_POINTS: students.filter((student) => student.triggers.includes('DISCIPLINE_POINTS'))
      .length,
  }

  const exportHref = data
    ? `/api/v1/reports/attendance/export?format=csv&from=${encodeURIComponent(
        data.meta.from
      )}&to=${encodeURIComponent(data.meta.to)}`
    : null

  return (
    <TatapLayout active="early-warning">
      <Head title="Perwalian" />

      <PageHead
        kicker="Perwalian · Peringatan dini"
        title="Peringatan dini siswa"
        sub="Poin, alpha, keterlambatan, dan bolos JP dibandingkan dengan ambang semester. Cakupan mengikuti perwalian Anda."
        actions={
          <>
            <button
              type="button"
              className="btn"
              onClick={warning.reload}
              disabled={warning.loading}
            >
              <RefreshCw
                className={`size-4 ${warning.loading ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              Muat ulang
            </button>
            {canExport && exportHref && (
              <a className="btn btn-primary" href={exportHref}>
                <Download className="size-4" strokeWidth={1.75} />
                Ekspor rekap CSV
              </a>
            )}
          </>
        }
      />

      {warning.error && !data && <ErrorState message={warning.error} onRetry={warning.reload} />}
      {warning.loading && !data && <LoadingState label="Memuat peringatan dini…" />}

      {data && (
        <>
          <div className="mb-4">
            <InlineAlert tone="info">
              <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div className="grow">
                <strong>
                  {data.meta.scope === 'SCHOOL' ? 'Cakupan sekolah' : 'Cakupan perwalian'}
                  {data.meta.read_only ? ' · hanya baca' : ''}
                </strong>
                <span>
                  Rentang {formatDateId(`${data.meta.from}T12:00:00`)} — {formatDateId(`${data.meta.to}T12:00:00`)}. Ambang: alpha ≥{' '}
                  {data.meta.thresholds.alpha}, terlambat ≥ {data.meta.thresholds.late}, bolos ≥{' '}
                  {data.meta.thresholds.bolos}, poin ≥ {data.meta.thresholds.discipline_points}.
                  {canExport ? '' : ' Ekspor rekap memerlukan izin report.export.'}
                </span>
              </div>
            </InlineAlert>
          </div>

          <div className="bento mb-6">
            <div className="card span-3">
              <div className="card-title">Siswa terpantau</div>
              <div className="kpi">{data.meta.total}</div>
              <div className="card-sub">memenuhi minimal satu ambang</div>
            </div>
            <div className="card span-3">
              <div className="card-title">Alpha berulang</div>
              <div className="kpi">{alphaRepeated.length}</div>
              <div className={`delta ${alphaRepeated.length > 0 ? 'warn' : 'good'} mt-1`}>
                <ShieldAlert className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {alphaRepeated.length > 0 ? 'alpha dua hari atau lebih' : 'tidak ada alpha berulang'}
              </div>
            </div>
            <div className="card span-3">
              <div className="card-title">Kasus kritis</div>
              <div className="kpi">{critical}</div>
              <div className={`delta ${critical > 0 ? 'bad' : 'good'} mt-1`}>
                {critical > 0 ? 'perlu tindak lanjut segera' : 'tidak ada kasus kritis'}
              </div>
            </div>
            <div className="card span-3">
              <div className="card-title">Bolos JP</div>
              <div className="kpi">{triggerCounts.BOLOS_JP}</div>
              <div className="card-sub">siswa dengan minimal satu JP bolos</div>
            </div>
          </div>

          {alphaRepeated.length > 0 && (
            <div className="alert warn mb-4">
              <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Alpha dua hari atau lebih dalam rentang semester</strong>
                <span>
                  {alphaRepeated
                    .slice(0, 5)
                    .map(
                      (student) =>
                        `${student.full_name} (${student.classroom_name ?? 'tanpa rombel'}, ${student.breakdown.alpha_count} hari)`
                    )
                    .join('; ')}
                  {alphaRepeated.length > 5 ? `; dan ${alphaRepeated.length - 5} siswa lain.` : '.'}{' '}
                  Tindak lanjut dicatat melalui Radar Kedisiplinan.
                </span>
              </div>
            </div>
          )}

          <section className="table-wrap">
            <div className="between px-5 pb-3 pt-5">
              <div>
                <div className="card-title">Roster risiko</div>
                <h3 className="mt-0.5">Diurutkan dari tingkat keparahan</h3>
              </div>
              <Pill tone="info">{students.length} siswa</Pill>
            </div>

            {students.length === 0 ? (
              <EmptyState
                icon={UserRoundSearch}
                title="Tidak ada siswa berisiko"
                description="Belum ada siswa di rombel Anda yang melewati ambang pada rentang semester ini."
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
                      <th scope="col">Terlambat</th>
                      <th scope="col">Bolos</th>
                      <th scope="col">SP terakhir</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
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
                        <td className="mono">{student.breakdown.late_count} kali</td>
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="mt-4">
            <InlineAlert tone="info">
              <div>
                <strong>Ringkasan pemicu</strong>
                <span>
                  Alpha {triggerCounts.ALPHA} siswa · terlambat {triggerCounts.LATE} siswa · bolos JP{' '}
                  {triggerCounts.BOLOS_JP} siswa · poin {triggerCounts.DISCIPLINE_POINTS} siswa.
                </span>
              </div>
            </InlineAlert>
          </div>
        </>
      )}
    </TatapLayout>
  )
}
