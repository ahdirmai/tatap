import { AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import { PROBLEM_ITEMS, SOLUTION_LAYERS } from '../data/content';
import { Reveal } from './Reveal';

export function ProblemSolution() {
  return (
    <section
      id="masalah"
      aria-labelledby="problem-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="max-w-[680px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
              Dari masalah harian ke alur terpadu
            </span>
            <h2
              id="problem-heading"
              className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            >
              Hentikan antrean gerbang dan kebocoran jam pelajaran sekaligus
            </h2>
            <p className="mt-4 text-base text-[#475569] leading-relaxed">
              Sekolah tidak kekurangan alat absen biasa, melainkan sistem terpadu yang menyambungkan gerbang pagi, ruang kelas, guru BK, operator TU, dan orang tua dalam satu alur rapi.
            </p>
          </div>
        </Reveal>

        <div className="mt-8 md:mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Problem Bento Card */}
          <Reveal>
            <article className="h-full rounded-3xl bg-white border border-slate-200 p-6 md:p-8 bento-shadow flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-semibold text-[#991B1B]">
                    <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Pola konvensional
                  </span>
                  <span className="text-xs font-semibold text-[#64748B]">Terputus antar ruang</span>
                </div>

                <h3 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A]">
                  Ketika presensi gerbang dan kelas berjalan terpisah
                </h3>

                <ul className="mt-6 flex flex-col gap-4" role="list">
                  {PROBLEM_ITEMS.map((item) => (
                    <li
                      key={item.title}
                      className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4"
                    >
                      <p className="text-sm font-bold text-[#0F172A]">{item.title}</p>
                      <p className="mt-1 text-sm text-[#475569] leading-relaxed">{item.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </Reveal>

          {/* Solution 4-Layer Bento Card */}
          <Reveal delayMs={80}>
            <article className="h-full rounded-3xl bg-[#0F172A] text-white border border-slate-800 p-6 md:p-8 bento-shadow flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#BEF264] px-3 py-1 text-xs font-semibold text-[#0F172A]">
                    <Layers className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Alur 4 lapis TATAP
                  </span>
                  <span className="text-xs font-semibold text-slate-300">Tersambung seketika</span>
                </div>

                <h3 className="mt-4 text-2xl font-bold tracking-tight text-white">
                  Satu tatapan pagi mengalir utuh sampai rekap akhir semester
                </h3>

                <ol className="mt-6 flex flex-col gap-4">
                  {SOLUTION_LAYERS.map((layer) => (
                    <li
                      key={layer.step}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#BEF264]">
                          {layer.step}
                        </span>
                        <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs font-medium text-slate-300">
                          {layer.tag}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-white flex items-center gap-2">
                        <CheckCircle2
                          className="h-4 w-4 text-[#BEF264] shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{layer.title}</span>
                      </p>
                      <p className="mt-1 text-sm text-slate-300 leading-relaxed">{layer.detail}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
