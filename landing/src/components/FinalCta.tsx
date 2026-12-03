import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Reveal } from './Reveal';

const RISK_REVERSALS = [
  'Demo langsung 15 menit tanpa biaya dan tanpa komitmen',
  'Impor Excel Dapodik dan pas foto dibantu tim layanan',
  'Pendamping penuh tanpa mengganti eRapor maupun aplikasi nilai',
];

export function FinalCta() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-800 p-8 md:p-12 bento-shadow">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8">
                <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 border border-slate-700 px-3 py-1 text-xs font-semibold text-[#BEF264]">
                  Siap diterapkan di sekolah Anda
                </span>
                <h2
                  id="final-cta-heading"
                  className="mt-4 max-w-[680px] text-3xl sm:text-4xl font-bold tracking-tight text-white"
                >
                  Uji kecepatan gerbang TATAP dan dapatkan rekomendasi layanan sekolah Anda hari ini
                </h2>
                <p className="mt-4 max-w-[680px] text-base text-slate-300 leading-relaxed">
                  Mulai dari sesi 60 detik di Asisten AI untuk menyusun profil kebutuhan siswa, gerbang, dan preferensi server, lalu jadwalkan demo langsung bersama tim TATAP di WhatsApp.
                </p>

                <ul className="mt-6 flex flex-col sm:flex-row flex-wrap gap-4" role="list">
                  {RISK_REVERSALS.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-200"
                    >
                      <CheckCircle2
                        className="h-4 w-4 text-[#BEF264] shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-4 flex flex-col gap-3 lg:items-end">
                <a
                  href="#advisor"
                  className="w-full lg:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#BEF264] px-6 py-3 text-base font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98]"
                >
                  <span>Cek rekomendasi layanan sekolah Anda</span>
                  <ArrowUpRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </a>
                <p className="text-xs text-slate-400 lg:text-right">
                  Tersedia mode app.tatapabsen.id, subdomain sekolah, dan On Premise.
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
