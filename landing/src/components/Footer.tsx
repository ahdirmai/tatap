import { ArrowUpRight } from 'lucide-react';
import { IS_EXTERNAL_PORTAL, PORTAL_URL } from '../config/env';
import { NAV_LINKS } from '../data/content';

export type LegalDocType = 'privacy' | 'terms';

interface FooterProps {
  onOpenLegal: (doc: LegalDocType) => void;
}

export function Footer({ onOpenLegal }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="pb-12 pt-4 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl rounded-3xl bg-white border border-slate-200 p-6 md:p-10 bento-shadow">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 flex flex-col gap-4">
            <a
              href="#beranda"
              aria-label="Kembali ke bagian atas TATAP"
              className="inline-flex w-fit"
            >
              <img
                src="/brand/tatap-lockup-dark.svg"
                alt="TATAP"
                width={112}
                height={36}
                className="h-8 w-auto"
              />
            </a>
            <p className="text-sm text-[#475569] leading-relaxed max-w-sm">
              Layanan presensi wajah gerbang sekolah modern, deteksi bolos jam pelajaran, dan notifikasi WhatsApp Magic Link orang tua sebagai pendamping resmi Dapodik dan eRapor.
            </p>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-bold text-[#0F172A] mb-4">Navigasi halaman</p>
            <ul className="flex flex-col gap-3" role="list">
              {NAV_LINKS.map((link) => (
                <li key={link.id}>
                  <a
                    href={link.href}
                    className="text-sm font-medium text-[#475569] transition-colors duration-300 hover:text-[#0F172A]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <p className="text-xs font-bold text-[#0F172A] mb-4">Portal dan kepatuhan</p>
            <ul className="flex flex-col gap-3" role="list">
              <li>
                <a
                  href={PORTAL_URL}
                  target={IS_EXTERNAL_PORTAL ? '_blank' : undefined}
                  rel={IS_EXTERNAL_PORTAL ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#0F172A] transition-colors duration-300 hover:text-[#475569]"
                >
                  <span>Masuk Portal Sekolah</span>
                  {IS_EXTERNAL_PORTAL && (
                    <ArrowUpRight className="h-4 w-4 text-[#475569]" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="text-sm font-medium text-[#475569] transition-colors duration-300 hover:text-[#0F172A] cursor-pointer text-left"
                >
                  Kebijakan Privasi Biometrik
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="text-sm font-medium text-[#475569] transition-colors duration-300 hover:text-[#0F172A] cursor-pointer text-left"
                >
                  Syarat Layanan Terkelola
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="my-8 h-px bg-slate-200" aria-hidden="true" />

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748B]">
          <p className="tabular-nums">
            Hak cipta {year} TATAP (tatapabsen.id). Seluruh hak dilindungi.
          </p>
          <p>
            Cepat di gerbang · Akurat di kelas · Tenang di rumah
          </p>
        </div>
      </div>
    </footer>
  );
}
