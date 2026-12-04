import { ArrowUpRight, KeyRound, ShieldAlert } from 'lucide-react';
import { IS_EXTERNAL_PORTAL, PORTAL_URL } from '../config/env';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../data/content';
import { Reveal } from './Reveal';

export function DemoAccess() {
  const loginUrl = IS_EXTERNAL_PORTAL ? `${PORTAL_URL.replace(/\/+$/, '')}/login` : '#advisor';

  return (
    <section id="demo" aria-labelledby="demo-heading" className="py-16 md:py-20 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-800 p-6 md:p-10 bento-shadow">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5">
                <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 border border-slate-700 px-3 py-1 text-xs font-semibold text-[#BEF264]">
                  <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Akun demo
                </span>
                <h2
                  id="demo-heading"
                  className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-white"
                >
                  Coba aplikasinya sekarang
                </h2>
                <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                  Masuk dengan akun contoh di bawah. Sandbox berisi data fiktif untuk melihat
                  gerbang, presensi, dan portal orang tua.
                </p>
                <a
                  href={loginUrl}
                  target={IS_EXTERNAL_PORTAL ? '_blank' : undefined}
                  rel={IS_EXTERNAL_PORTAL ? 'noopener noreferrer' : undefined}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#BEF264] px-5 py-3 text-sm font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98] no-underline"
                >
                  <span>Buka aplikasi TATAP</span>
                  <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </a>
                <p className="mt-3 inline-flex items-start gap-2 text-xs text-slate-400">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Jangan memasukkan data siswa asli. Sandbox dapat direset berkala.</span>
                </p>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {DEMO_ACCOUNTS.map((account) => (
                  <div
                    key={account.identity}
                    className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col gap-2"
                  >
                    <p className="text-xs font-semibold text-[#BEF264]">{account.role}</p>
                    <p className="text-sm font-bold text-white font-mono">{account.identity}</p>
                    <p className="text-xs text-slate-400">Sandi: {DEMO_PASSWORD}</p>
                    <p className="mt-auto text-xs text-slate-400">{account.scope}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
