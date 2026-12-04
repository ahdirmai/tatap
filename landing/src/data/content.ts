export type ServiceModeId = 'saas' | 'whitelabel' | 'onpremise';

export interface NavLinkItem {
  id: string;
  label: string;
  href: string;
}

export interface PillarItem {
  id: string;
  code: string;
  role: string;
  headline: string;
  description: string;
  metricValue: string;
  metricLabel: string;
  statusText: string;
  statusTone: 'sage' | 'amber' | 'coral' | 'lime';
  bullets: string[];
  spanClass: string;
  surface: 'white' | 'dark';
}

export interface ServiceModeItem {
  id: ServiceModeId;
  name: string;
  badge?: string;
  domainLabel: string;
  infraSummary: string;
  identitySummary: string;
  idealFor: string;
  highlights: string[];
  ctaLabel: string;
  featured?: boolean;
}

export interface StepItem {
  number: string;
  duration: string;
  title: string;
  description: string;
  deliverable: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface TrendDay {
  label: string;
  hadir: number;
  late: number;
  alpha: number;
}

export const SHOW_DEMO_ACCESS =
  (import.meta.env.VITE_SHOW_DEMO_ACCESS ?? 'true') === 'true';

export const NAV_LINKS: NavLinkItem[] = [
  { id: 'manfaat', label: 'Manfaat', href: '#manfaat' },
  { id: 'layanan', label: 'Mode Layanan', href: '#layanan' },
  { id: 'advisor', label: 'Tanya AI', href: '#advisor' },
  ...(SHOW_DEMO_ACCESS ? [{ id: 'demo', label: 'Demo', href: '#demo' }] : []),
  { id: 'faq', label: 'FAQ', href: '#faq' },
];

export interface DemoAccount {
  role: string;
  identity: string;
  scope: string;
}

export const DEMO_PASSWORD = 'tatap2026!';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'Operator TU', identity: 'TU-001', scope: 'Data master, impor, kiosk' },
  { role: 'Kepala Sekolah', identity: 'KEPSEK-001', scope: 'Dasbor eksekutif, persetujuan' },
  { role: 'Siswa', identity: '0081234501', scope: 'Kartu QR, riwayat, izin' },
];

export const HERO_PROOF_STATS = [
  { value: '≤ 2 dtk', label: 'Pindai wajah' },
  { value: '≤ 10 dtk', label: 'WA orang tua' },
  { value: '0 unduhan', label: 'Untuk orang tua' },
  { value: 'Dapodik', label: 'Impor & ekspor' },
];

export const THIRTY_DAY_TREND: TrendDay[] = [
  { label: '4 Nov', hadir: 93, late: 3, alpha: 2 },
  { label: '5 Nov', hadir: 95, late: 2, alpha: 1 },
  { label: '6 Nov', hadir: 94, late: 3, alpha: 2 },
  { label: '7 Nov', hadir: 96, late: 2, alpha: 1 },
  { label: '8 Nov', hadir: 92, late: 5, alpha: 2 },
  { label: '11 Nov', hadir: 94, late: 3, alpha: 2 },
  { label: '12 Nov', hadir: 95, late: 2, alpha: 1 },
  { label: '13 Nov', hadir: 91, late: 5, alpha: 4 },
  { label: '14 Nov', hadir: 96, late: 2, alpha: 1 },
  { label: '15 Nov', hadir: 95, late: 3, alpha: 1 },
  { label: '18 Nov', hadir: 94, late: 3, alpha: 2 },
  { label: '19 Nov', hadir: 96, late: 2, alpha: 1 },
  { label: '20 Nov', hadir: 95, late: 2, alpha: 2 },
  { label: '21 Nov', hadir: 93, late: 5, alpha: 2 },
  { label: '22 Nov', hadir: 95, late: 2, alpha: 2 },
  { label: '25 Nov', hadir: 96, late: 2, alpha: 1 },
  { label: '26 Nov', hadir: 94, late: 3, alpha: 2 },
  { label: '27 Nov', hadir: 95, late: 3, alpha: 1 },
  { label: '28 Nov', hadir: 92, late: 4, alpha: 4 },
  { label: '29 Nov', hadir: 96, late: 2, alpha: 1 },
  { label: '2 Des', hadir: 95, late: 2, alpha: 1 },
  { label: '3 Des', hadir: 95, late: 3, alpha: 1 },
];

export const RECENT_GATE_SCANS = [
  {
    name: 'Nadia Rahmawati',
    kelas: 'XI IPA 2',
    time: '06.42',
    method: 'Wajah 390 ms',
    status: 'Hadir',
    tone: 'sage' as const,
  },
  {
    name: 'Bagas Prakoso',
    kelas: 'XII IPS 1',
    time: '06.43',
    method: 'Wajah 410 ms',
    status: 'Hadir',
    tone: 'sage' as const,
  },
  {
    name: 'Rafi Alamsyah',
    kelas: 'X IPA 3',
    time: '07.08',
    method: 'QR Dinamis',
    status: 'Terlambat',
    tone: 'amber' as const,
  },
];

export const PROBLEM_ITEMS = [
  {
    title: 'Antre di gerbang pagi',
    detail: 'Sidik jari basah atau kartu tertinggal memakan 10–15 menit jam pertama.',
  },
  {
    title: 'Bolos jam tengah',
    detail: 'Hadir di gerbang, hilang di jam ketiga, baru ketahuan saat rekap bulanan.',
  },
  {
    title: 'Orang tua menanyakan manual',
    detail: 'Wali kelas membalas satu per satu: “Anak saya sudah masuk?”',
  },
  {
    title: 'Rekap menyita waktu',
    detail: 'TU dan wali kelas menyalin ulang S/I/A dari tumpukan kertas.',
  },
];

export const SOLUTION_LAYERS = [
  {
    step: 'Lapis 1',
    title: 'Gerbang wajah < 2 detik',
    detail: 'Tanpa sentuh, dengan deteksi wajah hidup dan QR cadangan 10 detik.',
    tag: 'Kiosk K1',
  },
  {
    step: 'Lapis 2',
    title: 'Cek tiap jam pelajaran',
    detail: 'Guru isi presensi dan jurnal; sistem menandai BOLOS_JP otomatis.',
    tag: 'Piket & BK',
  },
  {
    step: 'Lapis 3',
    title: 'Kabar ke WhatsApp',
    detail: 'Orang tua menerima tautan aman tanpa aplikasi atau kata sandi.',
    tag: 'Orang tua O1',
  },
  {
    step: 'Lapis 4',
    title: 'Rekap siap eRapor',
    detail: 'Kepala sekolah melihat ringkasan; TU mengunduh rekap siap salin.',
    tag: 'Dasbor P1 & TU',
  },
];

export const PILLARS: PillarItem[] = [
  {
    id: 'kepsek',
    code: 'P1',
    role: 'Kepala Sekolah & Yayasan',
    headline: 'Kehadiran sekolah dalam satu layar',
    description: 'KPI harian, tren 30 hari, dan persetujuan surat dalam satu dasbor.',
    metricValue: '1 layar',
    metricLabel: 'Ringkasan eksekutif',
    statusText: 'Dasbor Eksekutif P1',
    statusTone: 'lime',
    bullets: [
      'Tren kehadiran dan keterlambatan 30 hari',
      'Setujui dispensasi dengan QR verifikasi',
    ],
    spanClass: 'lg:col-span-7',
    surface: 'dark',
  },
  {
    id: 'piket-bk',
    code: 'G1 · B1',
    role: 'Guru Piket & BK',
    headline: 'Bolos jam tengah ketahuan hari itu',
    description: 'Radar mencocokkan gerbang dan presensi kelas, bukan rekap akhir bulan.',
    metricValue: 'BOLOS_JP',
    metricLabel: 'Deteksi silang gerbang & kelas',
    statusText: 'Radar Kedisiplinan B1',
    statusTone: 'coral',
    bullets: [
      'Gate Pass digital dengan jam kembali',
      'SP 1–3 terbit satu klik',
    ],
    spanClass: 'lg:col-span-5',
    surface: 'white',
  },
  {
    id: 'operator-tu',
    code: 'T3 · T4 · T8',
    role: 'Operator TU & Dapodik',
    headline: 'Impor Dapodik sekali, rekap rapi',
    description: 'Data siswa masuk dari Excel; rekap S/I/A keluar siap eRapor.',
    metricValue: '2 arah',
    metricLabel: 'Impor Excel, ekspor rekap',
    statusText: 'Sahabat Dapodik',
    statusTone: 'sage',
    bullets: [
      'Pendaftaran wajah massal dari pas foto',
      'Kalender upacara, Jumat singkat, Ramadan',
    ],
    spanClass: 'lg:col-span-5',
    surface: 'white',
  },
  {
    id: 'orang-tua',
    code: 'O1–O4',
    role: 'Orang Tua & Wali',
    headline: 'Kabar anak tanpa aplikasi',
    description: 'Notifikasi WhatsApp berisi waktu dan status, plus ajukan izin dari ponsel.',
    metricValue: '0 unduh',
    metricLabel: 'Notifikasi & izin lewat WhatsApp',
    statusText: 'Magic Link Orang Tua',
    statusTone: 'amber',
    bullets: [
      'Tautan aman sekali pakai, tanpa kata sandi',
      'Izin dan sakit langsung ke wali kelas',
    ],
    spanClass: 'lg:col-span-7',
    surface: 'white',
  },
];

export const SERVICE_MODES: ServiceModeItem[] = [
  {
    id: 'saas',
    name: 'SaaS Siap Pakai',
    domainLabel: 'app.tatapabsen.id',
    infraSummary: 'Server TATAP',
    identitySummary: 'Tampilan standar',
    idealFor: 'Aktif cepat; server dan pembaruan kami yang urus.',
    highlights: [
      'Langsung aktif di app.tatapabsen.id',
      'Backup dan pembaruan otomatis',
      'Kiosk mengantre saat internet putus',
    ],
    ctaLabel: 'Cek kecocokan SaaS',
  },
  {
    id: 'whitelabel',
    name: 'Dedicated White Label',
    badge: 'Paling Populer',
    domainLabel: '[sekolah].tatapabsen.id',
    infraSummary: 'Server terisolasi',
    identitySummary: 'Domain, logo, kop PDF',
    idealFor: 'Untuk sekolah dengan citra dan domain sendiri.',
    highlights: [
      'Subdomain sekolah, logo, dan kop PDF',
      'Basis data terisolasi',
      'Pendampingan hari pertama',
    ],
    ctaLabel: 'Cek kecocokan White Label',
    featured: true,
  },
  {
    id: 'onpremise',
    name: 'Managed On Premise',
    domainLabel: 'Server lokal sekolah',
    infraSummary: 'Mini PC di gedung sekolah',
    identitySummary: 'White label penuh',
    idealFor: 'Data biometrik tetap di dalam gedung sekolah.',
    highlights: [
      'Mini PC lokal, kecepatan LAN penuh',
      'Tetap jalan tanpa internet luar',
      'Dikelola dan dipantau TATAP',
    ],
    ctaLabel: 'Cek kecocokan On Premise',
  },
];

export const HOW_IT_WORKS_STEPS: StepItem[] = [
  {
    number: '01',
    duration: '15 menit',
    title: 'Demo langsung',
    description: 'Lihat pindai wajah, deteksi bolos, dan pesan WhatsApp orang tua.',
    deliverable: 'Rekomendasi mode dan jumlah kiosk',
  },
  {
    number: '02',
    duration: '1–3 hari kerja',
    title: 'Aktivasi dan impor',
    description: 'Kami siapkan server, impor Excel Dapodik, dan daftarkan wajah massal.',
    deliverable: 'Portal siap dan siswa terdaftar',
  },
  {
    number: '03',
    duration: 'Berkelanjutan',
    title: 'Pendampingan',
    description: 'Pelatihan delapan peran sekolah dan pemantauan rutin.',
    deliverable: 'Gerbang berjalan tanpa urus server',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Apa bedanya tiga mode layanan?',
    answer:
      'Fitur sama; bedanya lokasi server dan identitas. SaaS memakai server TATAP, White Label menambah domain dan logo sekolah, On Premise berjalan di Mini PC sekolah.',
  },
  {
    question: 'Apakah kiosk tetap jalan tanpa internet?',
    answer:
      'On Premise berjalan penuh di jaringan lokal. Pada mode server TATAP, kiosk menyimpan antrean lokal dan menyinkronkan saat koneksi pulih.',
  },
  {
    question: 'Apakah TATAP menggantikan Dapodik atau eRapor?',
    answer:
      'Tidak. TATAP pendamping: impor siswa dari Excel Dapodik, lalu ekspor rekap sakit, izin, dan alpha siap salin ke eRapor.',
  },
  {
    question: 'Bagaimana data biometrik siswa dilindungi?',
    answer:
      'Wajah disimpan sebagai vektor terenkripsi di basis data sekolah, akses dibatasi per peran, dan pendaftaran menunggu persetujuan orang tua.',
  },
  {
    question: 'Apakah orang tua perlu aplikasi?',
    answer:
      'Tidak. Notifikasi dan tautan izin dikirim lewat WhatsApp; tautan berlaku sekali dan tidak menampilkan data anak setelah kedaluwarsa.',
  },
  {
    question: 'Berapa lama penerapannya?',
    answer:
      'Demo 15 menit, aktivasi 1–3 hari kerja untuk impor data dan pendaftaran wajah, lalu pendampingan hari pertama di gerbang.',
  },
];
