import { Link, router, usePage } from '@inertiajs/react'
import { LogOut, ShieldAlert, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { apiRequest, formatInitials } from '../lib/api'
import { resolveNavigation, type NavItemId } from '../lib/navigation'
import type { SharedPageProps } from '../types/tatap'
import { TatapBrandMark } from '../components/TatapBrandMark'

interface TatapLayoutProps {
  active?: NavItemId
  children: ReactNode
  maxWidth?: 'default' | 'mobile'
}

/**
 * Production Glossy Bento Swiss Application Shell.
 * Visually mirrors Docs/Prototype/desktop.html (.appbar > .navpill > .page)
 * while strictly rendering only server-resolved navigation allowlist entries.
 */
export function TatapLayout({ active, children, maxWidth = 'default' }: TatapLayoutProps) {
  const { auth, nav, school, license } = usePage<SharedPageProps>().props
  const items = resolveNavigation(nav ?? [])
  const user = auth?.user

  const handleLogout = async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' })
    } finally {
      router.visit('/login')
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--canvas)] text-[var(--ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      <header className="appbar no-print">
        <nav className="navpill" aria-label="Navigasi aplikasi">
          <Link
            href={items[0]?.href ?? '/app'}
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold tracking-tight text-[var(--ink)] no-underline"
          >
            <TatapBrandMark logoPath={school?.logo_path} size={28} />
            <span className="hidden max-w-[150px] truncate sm:inline" title={school?.school_name ?? 'TATAP'}>{school?.school_name ?? 'TATAP'}</span>
          </Link>

          {items.length > 0 && <span className="nav-sep" aria-hidden="true" />}

          {items.map((item) => {
            const Icon = item.icon
            const isActive = item.id === active
            const isExternalEntry = item.href.startsWith('/kiosk')

            if (isExternalEntry) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon aria-hidden="true" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </a>
              )
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon aria-hidden="true" strokeWidth={1.75} />
                <span>{item.label}</span>
                {item.badge !== undefined && Number(item.badge) > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-[var(--lime-strong)] text-[var(--ink)]'
                        : 'bg-[var(--lime)] text-[var(--ink)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            )
          })}

          {user && (
            <>
              <span className="nav-sep" aria-hidden="true" />
              <Link
                href="/app/profile"
                className="role-chip no-underline"
                title={`${user.full_name} (${user.roles.join(', ')})`}
              >
                <span className="dot" aria-hidden="true" />
                <span className="inline-grid size-5 place-items-center rounded-full bg-[var(--lime)] text-[10px] font-bold text-[var(--ink)]">
                  {formatInitials(user.full_name)}
                </span>
                <span className="hidden max-w-[140px] truncate md:inline">{user.full_name}</span>
                <UserRound className="size-3.5 text-[var(--muted-strong)] md:hidden" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="icon-btn"
                title="Keluar"
                aria-label="Keluar dari sesi"
              >
                <LogOut strokeWidth={1.75} />
              </button>
            </>
          )}
        </nav>
      </header>

      {license && (license.state === 'GRACE' || license.state === 'READ_ONLY') && (
        <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-10 no-print">
          <div className={`alert ${license.state === 'READ_ONLY' ? 'error' : 'warn'}`}>
            <ShieldAlert className="size-5 shrink-0" />
            <div>
              <strong>
                {license.state === 'READ_ONLY'
                  ? 'Mode Baca Saja (Lisensi Kedaluwarsa)'
                  : `Masa Tenggang Lisensi (${license.grace_days_remaining ?? 0} hari tersisa)`}
              </strong>
              <span>
                Presensi gerbang tetap berjalan normal. Hubungi admin untuk aktivasi lisensi di Pengaturan.
              </span>
            </div>
            <Link href="/app/settings" className="btn btn-sm">
              Buka Pengaturan
            </Link>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className={maxWidth === 'mobile' ? 'mobile-shell' : 'page'}
      >
        {children}
      </main>
    </div>
  )
}
