import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQ_ITEMS } from '../data/content';
import { Reveal } from './Reveal';

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleIndex = (idx: number) => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <Reveal className="lg:col-span-4 lg:sticky lg:top-24">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
              Pertanyaan umum
            </span>
            <h2
              id="faq-heading"
              className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            >
              Jawaban lugas untuk pimpinan dan operator sekolah
            </h2>
            <p className="mt-4 text-base text-[#475569] leading-relaxed">
              Seluruh pertanyaan yang paling sering diajukan oleh Kepala Sekolah, Yayasan, Guru BK, dan Operator Dapodik sebelum menjadwalkan demo langsung.
            </p>
          </Reveal>

          <div className="lg:col-span-8 flex flex-col gap-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              const panelId = `faq-panel-${idx}`;
              const buttonId = `faq-button-${idx}`;

              return (
                <Reveal key={item.question} delayMs={Math.min(idx * 40, 240)}>
                  <article className="rounded-3xl bg-white border border-slate-200 bento-shadow overflow-hidden">
                    <h3>
                      <button
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleIndex(idx)}
                        className="w-full flex items-center justify-between gap-4 p-6 text-left cursor-pointer transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#F8FAFC]"
                      >
                        <span className="text-base font-bold text-[#0F172A] leading-snug">
                          {item.question}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-[#F4F5F7] text-[#0F172A] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isOpen ? 'rotate-180 bg-[#BEF264] border-[#BEF264]' : 'rotate-0'
                          }`}
                        >
                          <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      hidden={!isOpen}
                      className="px-6 pb-6"
                    >
                      <div className="h-px bg-slate-200 mb-4" aria-hidden="true" />
                      <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                        {item.answer}
                      </p>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
