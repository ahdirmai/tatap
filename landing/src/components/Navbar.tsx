import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { IS_EXTERNAL_PORTAL, PORTAL_URL } from '../config/env';
import { NAV_LINKS } from '../data/content';
import { useActiveSection } from '../hooks/useActiveSection';

const SECTION_IDS = NAV_LINKS.map((item) => item.id);

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeSection = useActiveSection(SECTION_IDS);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <header className="fixed top-4 inset-x-0 z-50 px-4 pointer-events-none">
        <div className="mx-auto flex justify-center">
          <nav
            aria-label="Navigasi utama"
            className="pointer-events-auto flex items-center justify-between gap-3 md:gap-4 rounded-full bg-white/85 backdrop-blur-md border border-slate-200 px-3 py-2 md:px-4 pill-shadow w-full max-w-5xl"
          >
            <a
              href="#beranda"
              aria-label="TATAP kembali ke bagian atas"
              className="flex items-center shrink-0 rounded-full px-2 py-1 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-80"
            >
              <img
                src="/brand/tatap-lockup-dark.svg"
                alt="TATAP"
                width={112}
                height={36}
                className="h-8 w-auto"
              />
            </a>

            <ul className="hidden md:flex items-center gap-1" role="list">
              {NAV_LINKS.map((link) => {
                const isActive = activeSection === link.id;
                return (
                  <li key={link.id}>
                    <a
                      href={link.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isActive
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-100'
                      }`}
                    >
                      {link.label}
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="hidden md:flex items-center gap-2 shrink-0">
              <a
                href={PORTAL_URL}
                target={IS_EXTERNAL_PORTAL ? '_blank' : undefined}
                rel={IS_EXTERNAL_PORTAL ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] transition-[transform,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-100 active:scale-[0.98]"
              >
                <span>Masuk Sekolah</span>
                {IS_EXTERNAL_PORTAL && (
                  <ArrowUpRight className="h-4 w-4 text-[#475569]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </a>
              <a
                href="#advisor"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#BEF264] px-4 py-2 text-sm font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98]"
              >
                Cek Rekomendasi
              </a>
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="md:hidden relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0F172A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
            >
              <span className="sr-only">
                {menuOpen ? 'Tutup menu' : 'Buka menu'}
              </span>
              <span
                aria-hidden="true"
                className={`absolute h-0.5 w-5 rounded-full bg-[#0F172A] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? 'translate-y-0 rotate-45' : '-translate-y-2 rotate-0'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute h-0.5 w-5 rounded-full bg-[#0F172A] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute h-0.5 w-5 rounded-full bg-[#0F172A] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  menuOpen ? 'translate-y-0 -rotate-45' : 'translate-y-2 rotate-0'
                }`}
              />
            </button>
          </nav>
        </div>
      </header>

      <div
        id="mobile-nav-panel"
        aria-hidden={!menuOpen}
        className={`fixed inset-0 z-40 md:hidden bg-[#F4F5F7]/95 backdrop-blur-md transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex h-full flex-col justify-between px-6 pt-24 pb-8">
          <ul className="flex flex-col gap-4" role="list">
            {NAV_LINKS.map((link, idx) => {
              const isActive = activeSection === link.id;
              return (
                <li
                  key={link.id}
                  style={{ transitionDelay: menuOpen ? `${Math.min(idx * 60, 360)}ms` : '0ms' }}
                  className={`transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    menuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                  }`}
                >
                  <a
                    href={link.href}
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={closeMenu}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-4 text-2xl font-bold tracking-tight transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive
                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                        : 'bg-white border-slate-200 text-[#0F172A]'
                    }`}
                  >
                    <span>{link.label}</span>
                  </a>
                </li>
              );
            })}
          </ul>

          <div
            style={{ transitionDelay: menuOpen ? '240ms' : '0ms' }}
            className={`flex flex-col gap-3 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              menuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
            }`}
          >
            <a
              href="#advisor"
              tabIndex={menuOpen ? 0 : -1}
              onClick={closeMenu}
              className="flex items-center justify-center rounded-full bg-[#BEF264] px-6 py-3 text-base font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98]"
            >
              Cek Rekomendasi
            </a>
            <a
              href={PORTAL_URL}
              tabIndex={menuOpen ? 0 : -1}
              target={IS_EXTERNAL_PORTAL ? '_blank' : undefined}
              rel={IS_EXTERNAL_PORTAL ? 'noopener noreferrer' : undefined}
              onClick={closeMenu}
              className="flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-base font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-100 active:scale-[0.98]"
            >
              <span>Masuk Sekolah</span>
              {IS_EXTERNAL_PORTAL && (
                <ArrowUpRight className="h-4 w-4 text-[#475569]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
