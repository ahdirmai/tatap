import { ArrowLeft } from 'lucide-react';

interface NotFoundProps {
  onGoHome: () => void;
}

export function NotFound({ onGoHome }: NotFoundProps) {
  return (
    <main className="min-h-screen bg-[#F4F5F7] px-4 py-16 flex items-center justify-center">
      <article className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-8 bento-shadow text-center flex flex-col items-center gap-6">
        <img
          src="/brand/tatap-lockup-dark.svg"
          alt="TATAP"
          width={112}
          height={36}
          className="h-8 w-auto"
        />

        <span className="rounded-full bg-[#FEF08A] px-3 py-1 text-xs font-bold text-[#854D0E] tabular-nums">
          Halaman 404
        </span>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
          Halaman yang Anda cari tidak ditemukan
        </h1>

        <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
          Tautan yang Anda buka mungkin telah berpindah atau keliru ketik. Silakan kembali ke halaman utama TATAP untuk melihat mode layanan dan Asisten Kebutuhan AI.
        </p>

        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#BEF264] px-6 py-3 text-base font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Kembali ke beranda TATAP</span>
        </button>
      </article>
    </main>
  );
}
