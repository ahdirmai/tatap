import {
  AlertTriangle,
  CircleCheck,
  CircleHelp,
  Info,
  OctagonX,
  type LucideIcon,
} from 'lucide-react'

const TONES = {
  present: { className: 'bg-status-present text-status-present-fg', icon: CircleCheck },
  warning: { className: 'bg-status-warning text-status-warning-fg', icon: AlertTriangle },
  danger: { className: 'bg-status-danger text-status-danger-fg', icon: OctagonX },
  info: { className: 'bg-status-info text-status-info-fg', icon: Info },
  neutral: { className: 'bg-status-neutral text-status-neutral-fg', icon: CircleHelp },
} satisfies Record<string, { className: string; icon: LucideIcon }>

export type StatusTone = keyof typeof TONES

type StatusBadgeProps = {
  tone: StatusTone
  children: string
}

export function StatusBadge({ tone, children }: StatusBadgeProps) {
  const { className, icon: Icon } = TONES[tone]

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${className}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
      {children}
    </span>
  )
}
