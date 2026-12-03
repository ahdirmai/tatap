import { ArrowDownRight, ShieldCheck } from 'lucide-react';
import { HERO_PROOF_STATS } from '../data/content';
import { HeroShowcase } from './HeroShowcase';

export function Hero() {
  return (
    <section
      id="beranda"
      aria-labelledby="hero-heading"
      className="pt-24 md:pt-24 pb-16 md:pb-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="pt-6 md:pt-10 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-4 py-2 bento-shadow">
            <span className="h-2 w-2 rounded-full bg-[#16A34A]" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-semibold text-[#0F172A]">
              Layanan presensi wajah dan kedisiplinan gerbang sekolah modern
            </span>
          </div>

          <h1
            id="hero-heading"
            className="mt-6 max-w-[680px] text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight bg-linear-to-r from-[#0F172A] to-[#475569] bg-clip-text text-transparent"
          >
            Sekali tatap di gerbang,
            <br />
            hadir tercatat hingga kelas.
          </h1>

          <p className="mt-6 max-w-[680px] text-base sm:text-lg text-[#475569] leading-relaxed">
            Layanan presensi wajah di bawah 2 detik yang mengawasi kehadiran sampai setiap jam pelajaran, mengirim foto bukti langsung ke WhatsApp orang tua, dan terhubung rapi dengan Dapodik serta eRapor.
          </p>

          {/* Single Primary CTA above the fold */}
          <div className="mt-8 flex flex-col items-center gap-3">
            <a
              href="#advisor"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#BEF264] px-6 py-3 text-base font-semibold text-[#0F172A] bento-shadow transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <span>Cek rekomendasi layanan sekolah Anda</span>
              <ArrowDownRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </a>
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#64748B]">
              <ShieldCheck className="h-4 w-4 text-[#166534]" strokeWidth={1.75} aria-hidden="true" />
              <span>Demo langsung 15 menit tanpa komitmen · Pendamping resmi Dapodik dan eRapor</span>
            </p>
          </div>

          {/* Concise proof strip */}
          <div className="mt-10 w-full max-w-4xl grid grid-cols-2 md:grid-cols-4 gap-3">
            {HERO_PROOF_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-white border border-slate-200 px-4 py-4 text-left bento-shadow"
              >
                <p className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-[#64748B]">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Glossy Bento Live Preview Showcase */}
        <div className="mt-10 md:mt-12">
          <HeroShowcase />
        </div>
      </div>
    </section>
  );
}
