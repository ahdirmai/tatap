import { CheckCircle2, FileSpreadsheet, HeartHandshake, LayoutDashboard, ShieldAlert } from 'lucide-react';
import { PILLARS, type PillarItem } from '../data/content';
import { Reveal } from './Reveal';

function getPillarIcon(id: string) {
  switch (id) {
    case 'kepsek':
      return LayoutDashboard;
    case 'piket-bk':
      return ShieldAlert;
    case 'operator-tu':
      return FileSpreadsheet;
    default:
      return HeartHandshake;
  }
}

function getBadgeClasses(tone: PillarItem['statusTone']) {
  switch (tone) {
    case 'lime':
      return 'bg-[#BEF264] text-[#0F172A]';
    case 'coral':
      return 'bg-[#FEE2E2] text-[#991B1B]';
    case 'sage':
      return 'bg-[#DCFCE7] text-[#166534]';
    case 'amber':
      return 'bg-[#FEF08A] text-[#854D0E]';
  }
}

export function PillarsSection() {
  return (
    <section
      id="manfaat"
      aria-labelledby="pillars-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="max-w-[680px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
              Empat pilar manfaat nyata
            </span>
            <h2
              id="pillars-heading"
              className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            >
              Dirancang presisi untuk setiap peran di ekosistem sekolah
            </h2>
            <p className="mt-4 text-base text-[#475569] leading-relaxed">
              Setiap ruang kerja menampilkan tepat angka dan aksi yang dibutuhkan hari itu tanpa menambah beban input ganda bagi guru maupun tata usaha.
            </p>
          </div>
        </Reveal>

        <div className="mt-8 md:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {PILLARS.map((pillar, idx) => {
            const Icon = getPillarIcon(pillar.id);
            const isDark = pillar.surface === 'dark';

            return (
              <Reveal key={pillar.id} delayMs={idx * 60} className={pillar.spanClass}>
                <article
                  className={`h-full rounded-3xl border p-6 md:p-8 bento-shadow flex flex-col justify-between gap-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                    isDark
                      ? 'bg-[#0F172A] text-white border-slate-800'
                      : 'bg-white text-[#0F172A] border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClasses(
                          pillar.statusTone
                        )}`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>{pillar.statusText}</span>
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isDark ? 'text-slate-400' : 'text-[#64748B]'
                        }`}
                      >
                        {pillar.code} · {pillar.role}
                      </span>
                    </div>

                    <h3
                      className={`mt-6 text-2xl font-bold tracking-tight ${
                        isDark ? 'text-white' : 'text-[#0F172A]'
                      }`}
                    >
                      {pillar.headline}
                    </h3>
                    <p
                      className={`mt-3 text-sm sm:text-base leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-[#475569]'
                      }`}
                    >
                      {pillar.description}
                    </p>

                    <ul className="mt-6 flex flex-col gap-3" role="list">
                      {pillar.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className={`flex items-start gap-3 text-sm leading-relaxed ${
                            isDark ? 'text-slate-200' : 'text-[#334155]'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 mt-1 shrink-0 ${
                              isDark ? 'text-[#BEF264]' : 'text-[#166534]'
                            }`}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`rounded-2xl border p-4 flex items-center justify-between gap-4 ${
                      isDark
                        ? 'bg-slate-900 border-slate-800'
                        : 'bg-[#F4F5F7] border-slate-200'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-xs font-semibold ${
                          isDark ? 'text-slate-400' : 'text-[#64748B]'
                        }`}
                      >
                        Bukti operasional
                      </p>
                      <p
                        className={`mt-1 text-sm font-semibold ${
                          isDark ? 'text-white' : 'text-[#0F172A]'
                        }`}
                      >
                        {pillar.metricLabel}
                      </p>
                    </div>
                    <p
                      className={`text-2xl sm:text-3xl font-bold tracking-tight tabular-nums shrink-0 ${
                        isDark ? 'text-[#BEF264]' : 'text-[#0F172A]'
                      }`}
                    >
                      {pillar.metricValue}
                    </p>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
