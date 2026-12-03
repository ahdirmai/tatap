import type { NavLink } from '../lib/navigation'

export interface AuthUser {
  id: string
  identity_number: string
  full_name: string
  photo_path?: string | null
  phone_wa?: string | null
  roles: string[]
  permissions: string[]
}

export interface SchoolContext {
  npsn: string
  school_name: string
  actual_school_name: string
  address?: string | null
  principal_name?: string | null
  principal_nip?: string | null
  logo_path?: string | null
  primary_color: string
  timezone: string
  gate_open_time: string
  late_after_time: string
  dismissal_time: string
  white_label: boolean
  deployment_mode: string
}

export interface LicenseSummary {
  state: 'ACTIVE' | 'GRACE' | 'READ_ONLY' | 'UNLICENSED'
  read_only: boolean
  grace_days_remaining?: number | null
  expires_at?: string | null
  fingerprint?: string | null
}

export interface SharedPageProps {
  auth: {
    user: AuthUser | null
  }
  nav: NavLink[]
  school: SchoolContext | null
  license: LicenseSummary | null
  csrf_token: string
  [key: string]: unknown
}
