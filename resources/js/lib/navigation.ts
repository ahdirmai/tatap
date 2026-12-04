import {
  ArrowLeftRight,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Database,
  DoorOpen,
  FileDown,
  FilePen,
  FileText,
  Gauge,
  History,
  IdCard,
  LayoutDashboard,
  MessageCircle,
  MonitorSmartphone,
  ScanFace,
  Settings,
  ShieldAlert,
  Ticket,
  UserRound,
  type LucideIcon,
} from 'lucide-react'

// Approved page routes only: 12_ROUTE_AND_API_MAP.md §2. The server resolves
// which entries a session sees (10 §2 allowlist, UI-ADR-012); this catalog never
// infers access from roles or permissions, and an unknown id or href is dropped.
const NAV_CATALOG = {
  operations: { label: 'Operasional', href: '/app/operations', icon: LayoutDashboard },
  dashboard: { label: 'Dashboard', href: '/app/dashboard', icon: Gauge },
  master: { label: 'Data Master', href: '/app/master', icon: Database },
  enrollment: { label: 'Biometrik', href: '/app/enrollment', icon: ScanFace },
  calendar: { label: 'Kalender', href: '/app/calendar', icon: CalendarDays },
  inval: { label: 'Inval', href: '/app/inval', icon: ArrowLeftRight },
  reports: { label: 'Rekap', href: '/app/reports', icon: FileDown },
  settings: { label: 'Pengaturan', href: '/app/settings', icon: Settings },
  devices: { label: 'Perangkat', href: '/app/devices', icon: MonitorSmartphone },
  gate: { label: 'Monitor Gerbang', href: '/app/gate', icon: DoorOpen },
  'gate-passes': { label: 'Gate Pass', href: '/app/gate-passes', icon: Ticket },
  corrections: { label: 'Koreksi', href: '/app/corrections', icon: FilePen },
  teaching: { label: 'Jadwal', href: '/app/teaching', icon: BookOpen },
  leave: { label: 'Izin', href: '/app/leave', icon: CalendarCheck },
  'early-warning': { label: 'Perwalian', href: '/app/early-warning', icon: ShieldAlert },
  discipline: { label: 'Radar Kedisiplinan', href: '/app/discipline', icon: ShieldAlert },
  documents: { label: 'Persetujuan', href: '/app/documents', icon: FileText },
  card: { label: 'Kartu Digital', href: '/app/card', icon: IdCard },
  history: { label: 'Riwayat', href: '/app/history', icon: History },
  'leave-new': { label: 'Ajukan Izin', href: '/app/leave/new', icon: CalendarPlus },
  kiosk: { label: 'Kiosk', href: '/kiosk', icon: ScanFace },
  'platform-wa': { label: 'WhatsApp TATAP', href: '/app/platform/whatsapp', icon: MessageCircle },
  profile: { label: 'Profil', href: '/app/profile', icon: UserRound },
} satisfies Record<string, { label: string; href: string; icon: LucideIcon }>

export type NavItemId = keyof typeof NAV_CATALOG

export type NavLink = {
  id: string
  href: string
  badge?: string | number
}

export type NavItem = {
  id: NavItemId
  label: string
  href: string
  icon: LucideIcon
  badge?: string | number
}

const isNavItemId = (id: string): id is NavItemId => Object.hasOwn(NAV_CATALOG, id)

// Allows the documented sub-routes and shareable query state, e.g.
// /app/master/siswa?q=…, /app/teaching/42, /app/settings?tab=audit.
const isApprovedHref = (id: NavItemId, href: string) => {
  const canonical = NAV_CATALOG[id].href
  if (href === canonical) return true
  if (!href.startsWith(canonical)) return false
  const next = href.charAt(canonical.length)
  return next === '/' || next === '?'
}

export function resolveNavigation(links: readonly NavLink[]): NavItem[] {
  const seen = new Set<NavItemId>()
  const items: NavItem[] = []

  for (const link of links) {
    if (!isNavItemId(link.id) || seen.has(link.id)) continue
    if (!isApprovedHref(link.id, link.href)) continue
    seen.add(link.id)
    items.push({ ...NAV_CATALOG[link.id], id: link.id, href: link.href, badge: link.badge })
  }

  return items
}
