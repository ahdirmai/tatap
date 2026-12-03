import {
  BookOpen,
  CalendarDays,
  CalendarRange,
  FileText,
  GraduationCap,
  MonitorSmartphone,
  School,
  ShieldAlert,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { StatusBadge, type StatusTone } from '../ui/StatusBadge'

export const MASTER_GROUPS = [
  { id: 'sekolah', label: 'Sekolah & Tahun Ajaran' },
  { id: 'rombel', label: 'Rombel & Siswa' },
  { id: 'guru', label: 'Guru & Staf' },
  { id: 'mapel', label: 'Mapel & Ruang' },
  { id: 'jadwal', label: 'Jadwal' },
  { id: 'kalender', label: 'Kalender' },
  { id: 'pelanggaran', label: 'Jenis Pelanggaran' },
  { id: 'dokumen', label: 'Dokumen & Template WA' },
  { id: 'perangkat', label: 'Perangkat' },
] as const

export type MasterGroupId = (typeof MASTER_GROUPS)[number]['id']

const GROUP_ICONS: Record<MasterGroupId, LucideIcon> = {
  sekolah: School,
  rombel: Users,
  guru: GraduationCap,
  mapel: BookOpen,
  jadwal: CalendarDays,
  kalender: CalendarRange,
  pelanggaran: ShieldAlert,
  dokumen: FileText,
  perangkat: MonitorSmartphone,
}

export type MasterHealthChip = {
  id: string
  label: string
  count: number
  tone: Extract<StatusTone, 'warning' | 'danger' | 'info' | 'neutral'>
}

type DataMasterWorkspaceProps = {
  activeGroup: MasterGroupId
  onGroupChange: (group: MasterGroupId) => void
  children: ReactNode
  counts?: Partial<Record<MasterGroupId, number>>
  health?: MasterHealthChip[]
  onHealthFilter?: (id: string) => void
  readOnly?: boolean
  detail?: ReactNode
}

export function DataMasterWorkspace({
  activeGroup,
  onGroupChange,
  children,
  counts,
  health,
  onHealthFilter,
  readOnly = false,
  detail,
}: DataMasterWorkspaceProps) {
  const activeLabel =
    MASTER_GROUPS.find((group) => group.id === activeGroup)?.label ?? MASTER_GROUPS[0].label
  const visibleHealth = (health ?? []).filter((chip) => chip.count > 0).slice(0, 5)

  return (
    <div>
      <label htmlFor="master-group" className="mb-1 block text-xs font-medium text-ink-muted lg:hidden">
        Grup Data Master
      </label>
      <select
        id="master-group"
        value={activeGroup}
        onChange={(event) => onGroupChange(event.target.value as MasterGroupId)}
        className="mb-4 w-full rounded-control border border-ink/10 bg-surface px-3 py-3 text-sm lg:hidden"
      >
        {MASTER_GROUPS.map((group) => (
          <option key={group.id} value={group.id}>
            {group.label}
          </option>
        ))}
      </select>

      <div className="lg:flex lg:items-start lg:gap-6">
        <nav aria-label="Grup Data Master" className="hidden lg:block lg:w-60 lg:shrink-0">
          <ul className="space-y-1">
            {MASTER_GROUPS.map((group) => {
              const isActive = group.id === activeGroup
              const Icon = GROUP_ICONS[group.id]
              const count = counts?.[group.id]

              return (
                <li key={group.id}>
                  <button
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onGroupChange(group.id)}
                    className={`flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm transition-colors duration-150 ${
                      isActive
                        ? 'bg-ink font-semibold text-white'
                        : 'text-ink-muted hover:bg-surface'
                    }`}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate">{group.label}</span>
                    {typeof count === 'number' && (
                      <span className="text-xs tabular-nums">{count}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <section aria-labelledby="master-heading" className="mt-6 min-w-0 flex-1 lg:mt-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="master-heading" className="text-lg font-bold tracking-tight">
              {activeLabel}
            </h2>
            {readOnly && <StatusBadge tone="neutral">Hanya lihat</StatusBadge>}
          </div>

          {health && (
            <div className="mb-4 flex flex-wrap gap-2">
              {visibleHealth.length === 0 ? (
                <StatusBadge tone="neutral">Data sehat</StatusBadge>
              ) : (
                visibleHealth.map((chip) =>
                  onHealthFilter ? (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onHealthFilter(chip.id)}
                      className="rounded-full"
                    >
                      <StatusBadge tone={chip.tone}>{`${chip.label} ${chip.count}`}</StatusBadge>
                    </button>
                  ) : (
                    <StatusBadge key={chip.id} tone={chip.tone}>
                      {`${chip.label} ${chip.count}`}
                    </StatusBadge>
                  ),
                )
              )}
            </div>
          )}

          {children}
        </section>

        {detail && (
          <aside
            aria-label="Detail baris"
            className="mt-6 rounded-card border border-white/80 bg-surface p-6 shadow-card lg:mt-0 lg:w-[480px] lg:shrink-0"
          >
            {detail}
          </aside>
        )}
      </div>
    </div>
  )
}
