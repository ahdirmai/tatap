import type { ReactNode } from 'react'
import { TatapBrandMark } from '../components/TatapBrandMark'
import { resolveNavigation, type NavLink } from '../lib/navigation'

type AppShellProps = {
  children: ReactNode
  /** Server-resolved allowlist from 12 §2.1; never derived on the client. */
  nav?: NavLink[]
  active?: string
}

export function AppShell({ children, nav, active }: AppShellProps) {
  const items = resolveNavigation(nav ?? [])

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-card"
      >
        Lewati ke konten utama
      </a>

      <header className="bento-mesh">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <TatapBrandMark size={28} />
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-bold tracking-display">TATAP</span>
              <span className="text-xs font-medium text-ink-muted">Smart School Gate</span>
            </div>
          </div>

          {items.length > 0 && (
            <nav
              aria-label="Navigasi utama"
              className="fixed inset-x-0 bottom-0 z-40 border-t border-white/80 bg-surface/80 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none"
            >
              <ul className="flex items-center gap-1 overflow-x-auto sm:flex-wrap sm:justify-end">
                {items.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === active

                  return (
                    <li key={item.id} className="shrink-0">
                      <a
                        href={item.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={`inline-flex min-h-12 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors duration-150 ${
                          isActive ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                        <span>{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink">
                            {item.badge}
                          </span>
                        )}
                      </a>
                    </li>
                  )
                })}
              </ul>
            </nav>
          )}
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full max-w-[1280px] px-4 pt-6 sm:px-6 lg:px-8 ${
          items.length > 0 ? 'pb-28 sm:pb-16' : 'pb-16'
        }`}
      >
        {children}
      </main>
    </div>
  )
}
