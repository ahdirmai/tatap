import { CalendarClock, CheckCircle2, FileUp, ShieldCheck } from 'lucide-react';
import { HOW_IT_WORKS_STEPS } from '../data/content';
import { Reveal } from './Reveal';

const STEP_ICONS = [CalendarClock, FileUp, ShieldCheck];

export function HowItWorks() {
  return (
    <section
      id="cara-kerja"
      aria-labelledby="how-it-works-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="max-w-[680px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
              Cara kerja layanan
            </span>
            <h2
              id="how-it-works-heading"
              className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            >
              Tiga langkah terukur dari demo hingga gerbang beroperasi penuh
            </h2>
            <p className="mt-4 text-base text-[#475569] leading-relaxed">
              Sekolah tidak perlu menyusun tim teknis tambahan. Seluruh proses persiapan data, pemasangan Kiosk, hingga pendampingan hari pertama ditangani bersama tim layanan TATAP.
            </p>
          </div>
        </Reveal>

        <ol className="mt-8 md:mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {HOW_IT_WORKS_STEPS.map((step, idx) => {
            const Icon = STEP_ICONS[idx] ?? ShieldCheck;
            return (
              <li key={step.number} className="flex">
                <Reveal delayMs={idx * 60} className="w-full">
                  <article className="h-full rounded-3xl bg-white border border-slate-200 p-6 md:p-8 bento-shadow flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0F172A] text-sm font-bold text-[#BEF264] tabular-nums">
                          {step.number}
                        </span>
                        <span className="inline-flex items-center gap-2 rounded-full bg-[#F4F5F7] border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
                          <Icon className="h-3.5 w-3.5 text-[#0F172A]" strokeWidth={1.75} aria-hidden="true" />
                          <span>{step.duration}</span>
                        </span>
                      </div>

                      <h3 className="mt-6 text-xl font-bold tracking-tight text-[#0F172A]">
                        {step.title}
                      </h3>
                      <p className="mt-3 text-sm text-[#475569] leading-relaxed">
                        {step.description}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4 flex items-start gap-2">
                      <CheckCircle2
                        className="h-4 w-4 mt-0.5 text-[#166534] shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-[#0F172A] leading-relaxed">
                        {step.deliverable}
                      </p>
                    </div>
                  </article>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
