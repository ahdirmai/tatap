import { ArrowDownRight, Building2, CheckCircle2, Cloud, Server } from 'lucide-react';
import { SERVICE_MODES, type ServiceModeId } from '../data/content';
import { Reveal } from './Reveal';

interface ServiceModesProps {
  selectedMode?: ServiceModeId;
  onSelectMode: (modeId: ServiceModeId) => void;
}

function getModeIcon(id: ServiceModeId) {
  switch (id) {
    case 'saas':
      return Cloud;
    case 'whitelabel':
      return Building2;
    case 'onpremise':
      return Server;
  }
}

export function ServiceModes({ selectedMode, onSelectMode }: ServiceModesProps) {
  return (
    <section
      id="layanan"
      aria-labelledby="service-modes-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-[680px]">
              <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
                Tiga mode layanan terkelola
              </span>
              <h2
                id="service-modes-heading"
                className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
              >
                Pilih topologi layanan sesuai skala dan kebijakan data sekolah
              </h2>
              <p className="mt-4 text-base text-[#475569] leading-relaxed">
                Seluruh mode berada di bawah pengelolaan penuh tim TATAP. Rancangan biaya disusun transparan berdasarkan jumlah siswa, titik gerbang, dan jalur pengadaan saat sesi konsultasi.
              </p>
            </div>
          </div>
        </Reveal>

        <div className="mt-8 md:mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {SERVICE_MODES.map((mode, idx) => {
            const Icon = getModeIcon(mode.id);
            const isFeatured = Boolean(mode.featured);
            const isSelected = selectedMode === mode.id;

            return (
              <Reveal key={mode.id} delayMs={idx * 60}>
                <article
                  className={`h-full rounded-3xl border p-6 md:p-8 bento-shadow flex flex-col justify-between gap-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                    isFeatured
                      ? 'bg-[#0F172A] text-white border-slate-800'
                      : 'bg-white text-[#0F172A] border-slate-200'
                  } ${isSelected ? 'ring-2 ring-[#BEF264] ring-offset-2 ring-offset-[#F4F5F7]' : ''}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${
                          isFeatured
                            ? 'bg-slate-900 border-slate-700 text-[#BEF264]'
                            : 'bg-[#F4F5F7] border-slate-200 text-[#0F172A]'
                        }`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      {mode.badge ? (
                        <span className="rounded-full bg-[#BEF264] px-3 py-1 text-xs font-bold text-[#0F172A]">
                          {mode.badge}
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            isFeatured
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-[#F4F5F7] text-[#64748B]'
                          }`}
                        >
                          Layanan terkelola
                        </span>
                      )}
                    </div>

                    <h3
                      className={`mt-6 text-2xl font-bold tracking-tight ${
                        isFeatured ? 'text-white' : 'text-[#0F172A]'
                      }`}
                    >
                      {mode.name}
                    </h3>

                    <div
                      className={`mt-3 inline-flex items-center rounded-xl border px-3 py-2 text-xs font-semibold ${
                        isFeatured
                          ? 'bg-slate-900 border-slate-700 text-[#BEF264]'
                          : 'bg-[#F4F5F7] border-slate-200 text-[#0F172A]'
                      }`}
                    >
                      {mode.domainLabel}
                    </div>

                    <p
                      className={`mt-4 text-sm leading-relaxed ${
                        isFeatured ? 'text-slate-300' : 'text-[#475569]'
                      }`}
                    >
                      {mode.idealFor}
                    </p>

                    <div
                      className={`mt-6 rounded-2xl border p-4 flex flex-col gap-3 ${
                        isFeatured
                          ? 'bg-slate-900 border-slate-800'
                          : 'bg-[#F4F5F7] border-slate-200'
                      }`}
                    >
                      <div>
                        <p
                          className={`text-xs font-semibold ${
                            isFeatured ? 'text-slate-400' : 'text-[#64748B]'
                          }`}
                        >
                          Infrastruktur server
                        </p>
                        <p
                          className={`mt-1 text-xs font-semibold ${
                            isFeatured ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          {mode.infraSummary}
                        </p>
                      </div>
                      <div>
                        <p
                          className={`text-xs font-semibold ${
                            isFeatured ? 'text-slate-400' : 'text-[#64748B]'
                          }`}
                        >
                          Identitas sekolah
                        </p>
                        <p
                          className={`mt-1 text-xs font-semibold ${
                            isFeatured ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          {mode.identitySummary}
                        </p>
                      </div>
                    </div>

                    <ul className="mt-6 flex flex-col gap-3" role="list">
                      {mode.highlights.map((item) => (
                        <li
                          key={item}
                          className={`flex items-start gap-3 text-sm leading-relaxed ${
                            isFeatured ? 'text-slate-200' : 'text-[#334155]'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 mt-1 shrink-0 ${
                              isFeatured ? 'text-[#BEF264]' : 'text-[#166534]'
                            }`}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMode(mode.id)}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${
                      isFeatured
                        ? 'bg-[#BEF264] text-[#0F172A] hover:bg-[#D9F99D]'
                        : 'bg-[#0F172A] text-white hover:bg-slate-800'
                    }`}
                  >
                    <span>{mode.ctaLabel}</span>
                    <ArrowDownRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
