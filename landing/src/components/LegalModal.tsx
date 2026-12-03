import { useEffect, useRef } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { LegalDocType } from './Footer';

interface LegalModalProps {
  activeDoc: LegalDocType | null;
  onClose: () => void;
}

const LEGAL_CONTENT: Record<
  LegalDocType,
  { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
> = {
  privacy: {
    title: 'Kebijakan Privasi Biometrik TATAP',
    subtitle: 'Standar pengelolaan data wajah siswa, log gerbang, dan tautan orang tua.',
    sections: [
      {
        heading: '1. Bentuk penyimpanan data wajah siswa',
        body: 'TATAP mengonversi pas foto atau hasil pindai pendaftaran menjadi representasi vektor numerik terenkripsi di basis data terisolasi milik masing masing sekolah. Data wajah tidak pernah dijual, dibagikan ke pihak ketiga periklanan, atau digabungkan lintas sekolah.',
      },
      {
        heading: '2. Persetujuan orang tua dan kontrol sekolah',
        body: 'Sekolah dapat mengaktifkan alur persetujuan tertulis orang tua sebelum aktivasi biometrik siswa. Bagi siswa yang belum memakai pindai wajah atau dalam kondisi tertentu seperti memakai masker tebal, tersedia cadangan QR Dinamis yang berganti setiap 10 detik.',
      },
      {
        heading: '3. Isolasi akses delapan peran dan Magic Link',
        body: 'Portal staf dibatasi berdasarkan delapan peran resmi sekolah mulai dari Kepala Sekolah, Operator TU, Guru Piket, Guru BK, hingga Wali Kelas. Tautan WhatsApp orang tua hanya membuka kehadiran satu anak secara terbatas dan tidak menampilkan nama maupun foto saat masa berlaku tautan berakhir.',
      },
      {
        heading: '4. Pilihan penyimpanan lokal gedung sekolah',
        body: 'Untuk sekolah atau yayasan dengan kebijakan tata kelola data ketat, mode Managed On Premise menyimpan seluruh vektor biometrik dan riwayat gerbang 100% di Mini PC atau server fisik di dalam gedung sekolah.',
      },
    ],
  },
  terms: {
    title: 'Syarat Layanan Terkelola TATAP',
    subtitle: 'Ketentuan ruang lingkup layanan, kepemilikan mesin, dan dukungan operasional sekolah.',
    sections: [
      {
        heading: '1. Model layanan terkelola',
        body: 'Seluruh pilihan mode yakni SaaS Siap Pakai, Dedicated White Label, dan Managed On Premise merupakan kontrak layanan terkelola. Hak atas perangkat lunak inti dan mesin pemrosesan tetap menjadi milik TATAP, sedangkan seluruh data operasional dan catatan kehadiran tetap menjadi hak penuh sekolah.',
      },
      {
        heading: '2. Ruang lingkup pendamping Dapodik dan eRapor',
        body: 'TATAP berfokus penuh pada presensi gerbang wajah, kehadiran per jam pelajaran, pencegahan bolos, pencatatan poin kedisiplinan, jurnal mengajar ringkas, dan notifikasi WhatsApp orang tua. Layanan inti tidak dimaksudkan sebagai pengganti Dapodik, eRapor, aplikasi ujian daring, maupun modul perpustakaan.',
      },
      {
        heading: '3. Dukungan aktivasi dan pemeliharaan',
        body: 'Tim TATAP mendampingi proses impor Excel Dapodik, pendaftaran wajah massal, pelatihan peran pengguna, pemantauan kesehatan layanan, serta pencadangan rutin sesuai kesepakatan layanan yang disetujui sekolah.',
      },
      {
        heading: '4. Transparansi penawaran',
        body: 'Rincian biaya layanan disusun tertulis dalam dokumen penawaran resmi sesuai jumlah siswa aktif, jumlah titik gerbang, mode infrastruktur pilihan, dan jalur pengadaan sekolah setelah sesi konsultasi.',
      },
    ],
  },
};

export function LegalModal({ activeDoc, onClose }: LegalModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeDoc, onClose]);

  if (!activeDoc) return null;

  const doc = LEGAL_CONTENT[activeDoc];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white border border-slate-200 p-6 md:p-8 bento-shadow"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#166534]">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h2 id="legal-modal-title" className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                {doc.title}
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">{doc.subtitle}</p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela dokumen"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-[#F4F5F7] text-[#0F172A] transition-colors duration-300 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="my-6 h-px bg-slate-200" aria-hidden="true" />

        <div className="flex flex-col gap-4">
          {doc.sections.map((sec) => (
            <section
              key={sec.heading}
              className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4"
            >
              <h3 className="text-sm font-bold text-[#0F172A]">{sec.heading}</h3>
              <p className="mt-2 text-sm text-[#475569] leading-relaxed">{sec.body}</p>
            </section>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#0F172A] px-6 py-2 text-sm font-semibold text-white transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
          >
            Mengerti dan tutup
          </button>
        </div>
      </div>
    </div>
  );
}
