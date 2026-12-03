import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  ScanFace,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { RECENT_GATE_SCANS, THIRTY_DAY_TREND } from '../data/content';

export function HeroShowcase() {
  const [range, setRange] = useState<'today' | 'week'>('today');

  const kpiRate = range === 'today' ? '94,6%' : '93,8%';
  const kpiCount = range === 'today' ? '796 dari 842 siswa' : '5.518 kehadiran mingguan';
  const kpiLate = range === 'today' ? '34' : '41';
  const kpiBolos = range === 'today' ? '2' : '4';

  return (
    <div
      aria-label="Pratinjau antarmuka layanan TATAP"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 items-stretch"
    >
      <p className="lg:col-span-12 text-xs font-medium text-[#52606F]">
        Ilustrasi antarmuka dengan data contoh.
      </p>
      {/* Executive Dashboard P1 Miniature */}
      <article className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 bento-shadow flex flex-col justify-between gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/brand/tatap-icon-dark.svg"
              alt="Ikon TATAP"
              width={32}
              height={32}
              className="h-8 w-8 shrink-0"
            />
            <div>
              <p className="text-xs font-semibold text-[#52606F]">
                Dasbor Eksekutif P1 · SMA Harapan Nusantara
              </p>
              <p className="text-sm font-bold text-[#0F172A]">
                Ringkasan kedisiplinan hari ini
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Rentang pratinjau dasbor"
            className="inline-flex rounded-full bg-[#F4F5F7] border border-slate-200 p-1"
          >
            <button
              type="button"
              aria-pressed={range === 'today'}
              onClick={() => setRange('today')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                range === 'today'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Hari ini
            </button>
            <button
              type="button"
              aria-pressed={range === 'week'}
              onClick={() => setRange('week')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                range === 'week'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              7 hari
            </button>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
            <p className="text-xs font-semibold text-[#52606F]">Kehadiran siswa</p>
            <p className="mt-2 text-3xl md:text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {kpiRate}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-xs font-semibold text-[#166534]">
              <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              Di atas target 92%
            </span>
            <p className="mt-2 text-xs text-[#52606F] tabular-nums">{kpiCount}</p>
          </div>

          <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
            <p className="text-xs font-semibold text-[#52606F]">Terlambat</p>
            <p className="mt-2 text-3xl md:text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {kpiLate}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FEF08A] px-2 py-0.5 text-xs font-semibold text-[#854D0E]">
              <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              Setelah 07.00 WIB
            </span>
            <p className="mt-2 text-xs text-[#52606F]">Tercatat otomatis di piket</p>
          </div>

          <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
            <p className="text-xs font-semibold text-[#52606F]">Radar BOLOS_JP</p>
            <p className="mt-2 text-3xl md:text-4xl font-bold tracking-tight text-[#0F172A] tabular-nums">
              {kpiBolos}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2 py-0.5 text-xs font-semibold text-[#991B1B]">
              Perlu tindak lanjut BK
            </span>
            <p className="mt-2 text-xs text-[#52606F]">Hadir gerbang, absen JP 3</p>
          </div>
        </div>

        {/* 30-day Dot Matrix Chart */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <p className="text-xs font-semibold text-[#52606F]">Matriks tren 30 hari</p>
              <p className="text-sm font-bold text-[#0F172A]">Kehadiran stabil, alpha terkendali</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#BEF264] border border-[#65A30D]" />
                Hadir
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#FEF08A] border border-[#CA8A04]" />
                Terlambat
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#FEE2E2] border border-[#DC2626]" />
                Alpha
              </span>
            </div>
          </div>

          <div
            className="grid grid-cols-11 sm:grid-cols-22 gap-1 items-end pt-2"
            role="img"
            aria-label="Grafik matriks titik kehadiran 30 hari dengan rerata hadir 94,6 persen"
          >
            {THIRTY_DAY_TREND.map((day, colIndex) => {
              const filled = Math.round((day.hadir / 100) * 7);
              const hasAmber = day.late >= 4 ? 1 : 0;
              const hasCoral = day.alpha >= 3 ? 1 : 0;
              const greenDots = Math.min(filled, 7 - hasAmber - hasCoral);

              return (
                <div
                  key={day.label}
                  title={`${day.label}: ${day.hadir}% hadir`}
                  className={`flex flex-col-reverse gap-1 items-center ${
                    colIndex < 11 ? 'flex' : 'hidden sm:flex'
                  }`}
                >
                  {Array.from({ length: 7 }).map((_, rowIdx) => {
                    let dotClass = 'bg-slate-200';
                    if (rowIdx < greenDots) {
                      dotClass = 'bg-[#BEF264] border border-[#65A30D]';
                    } else if (rowIdx < greenDots + hasAmber) {
                      dotClass = 'bg-[#FEF08A] border border-[#CA8A04]';
                    } else if (rowIdx < greenDots + hasAmber + hasCoral) {
                      dotClass = 'bg-[#FEE2E2] border border-[#DC2626]';
                    }
                    return (
                      <span
                        key={rowIdx}
                        className={`h-2 w-2 rounded-full ${dotClass}`}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#52606F] tabular-nums">
            <span>4 Nov</span>
            <span>18 Nov</span>
            <span>3 Des</span>
          </div>
        </div>

        {/* Live gate feed strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {RECENT_GATE_SCANS.map((scan) => (
            <div
              key={scan.name}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#0F172A]">{scan.name}</p>
                <p className="text-xs text-[#52606F] tabular-nums">
                  {scan.kelas} · {scan.time}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  scan.tone === 'sage'
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#FEF08A] text-[#854D0E]'
                }`}
              >
                {scan.status}
              </span>
            </div>
          ))}
        </div>
      </article>

      {/* Right Column: Kiosk K1 + WA Magic Link O1 */}
      <div className="lg:col-span-5 flex flex-col gap-4 md:gap-6">
        {/* Kiosk K1 Frame */}
        <article className="rounded-3xl bg-[#0F172A] text-white border border-slate-800 p-6 bento-shadow flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#BEF264]" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-300">
                Kiosk Gerbang K1 · Masuk
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 border border-slate-700 px-3 py-1 text-xs font-semibold text-[#BEF264] tabular-nums">
              <Wifi className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              390 ms · Siap Luring
            </span>
          </div>

          <div className="relative rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col items-center justify-center overflow-hidden">
            <div className="relative h-24 w-24 flex items-center justify-center">
              <svg
                viewBox="0 0 96 96"
                fill="none"
                aria-hidden="true"
                className="absolute inset-0 h-full w-full"
              >
                <path
                  d="M4 22V10C4 6.686 6.686 4 10 4H22M74 4H86C89.314 4 92 6.686 92 10V22M4 74V86C4 89.314 6.686 92 10 92H22M74 92H86C89.314 92 92 89.314 92 86V74"
                  stroke="#BEF264"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <ScanFace className="h-12 w-12 text-slate-300" strokeWidth={1.5} aria-hidden="true" />
              <div
                aria-hidden="true"
                className="animate-kiosk-scan absolute inset-x-2 h-1 rounded-full bg-[#BEF264]"
              />
            </div>
            <p className="mt-4 text-xs font-semibold text-[#BEF264] tabular-nums">
              Wajah terverifikasi dalam 0,4 detik
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div>
              <p className="text-sm font-bold text-white">Nadia Rahmawati</p>
              <p className="text-xs text-slate-400 tabular-nums">
                XI IPA 2 · Tiba 06.42 WIB · Deteksi hidup valid
              </p>
            </div>
            <span className="rounded-full bg-[#BEF264] px-3 py-1 text-xs font-bold text-[#0F172A] tabular-nums shrink-0">
              &lt; 2 dtk
            </span>
          </div>
        </article>

        {/* Parent WA Magic Link O1 Card */}
        <article className="rounded-3xl bg-white border border-slate-200 p-6 bento-shadow flex-1 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
                <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#52606F]">WhatsApp Orang Tua O1</p>
                <p className="text-sm font-bold text-[#0F172A]">Notifikasi otomatis 6 detik</p>
              </div>
            </div>
            <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#166534]">
              Tanpa aplikasi
            </span>
          </div>

          <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
            <p className="text-xs font-semibold text-[#52606F] tabular-nums">
              06.42 WIB · Pesan resmi SMA Harapan Nusantara
            </p>
            <p className="mt-2 text-sm text-[#0F172A] leading-relaxed">
              Selamat pagi Bapak dan Ibu. Ananda Nadia Rahmawati telah tiba di gerbang sekolah pukul 06.42 WIB dalam status tepat waktu.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 text-[#166534]" strokeWidth={1.75} aria-hidden="true" />
                Tautan foto bukti dan ajuan izin
              </span>
              <span className="text-xs font-semibold text-[#475569]">1 ketukan</span>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
