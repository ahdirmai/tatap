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

export const NAV_LINKS: NavLinkItem[] = [
  { id: 'manfaat', label: 'Manfaat', href: '#manfaat' },
  { id: 'layanan', label: 'Mode Layanan', href: '#layanan' },
  { id: 'advisor', label: 'Tanya AI', href: '#advisor' },
  { id: 'faq', label: 'FAQ', href: '#faq' },
];

export const HERO_PROOF_STATS = [
  { value: '< 2 dtk', label: 'Pindai wajah gerbang' },
  { value: '< 10 dtk', label: 'WhatsApp ke orang tua' },
  { value: '0 aplikasi', label: 'Wajib unduh bagi wali' },
  { value: 'Dapodik', label: 'Impor Excel dan eRapor' },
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
    title: 'Antrean panjang di gerbang pagi',
    detail:
      'Mesin sidik jari basah, kartu pelajar tertinggal, atau absen tulis membuat 10 hingga 15 menit jam pertama habis di gerbang.',
  },
  {
    title: 'Hadir pagi lalu menghilang di jam ketiga',
    detail:
      'Tanpa validasi silang antara gerbang dan kelas, siswa yang keluar tanpa izin baru ketahuan saat rekap akhir bulan.',
  },
  {
    title: 'Orang tua bertanya manual lewat pesan kelas',
    detail:
      'Wali kelas kewalahan membalas satu per satu pertanyaan orang tua yang ingin memastikan anaknya sudah tiba di sekolah.',
  },
  {
    title: 'Rekap bulanan Dapodik dan eRapor menyita waktu',
    detail:
      'Operator TU dan wali kelas menyalin ulang catatan hadir, sakit, izin, dan alpha dari tumpukan kertas setiap akhir semester.',
  },
];

export const SOLUTION_LAYERS = [
  {
    step: 'Lapis 1',
    title: 'Gerbang wajah di bawah 2 detik',
    detail:
      'Siswa menatap Kiosk tanpa sentuh dengan deteksi wajah hidup serta cadangan QR dinamis yang berganti setiap 10 detik.',
    tag: 'Kiosk K1',
  },
  {
    step: 'Lapis 2',
    title: 'Validasi silang setiap jam pelajaran',
    detail:
      'Guru mengisi kehadiran kelas dan jurnal singkat 2 baris; sistem menandai status BOLOS_JP seketika jika siswa absen di kelas.',
    tag: 'Piket dan BK',
  },
  {
    step: 'Lapis 3',
    title: 'WhatsApp Magic Link tanpa aplikasi',
    detail:
      'Dalam kurang dari 10 detik, orang tua menerima foto stempel waktu kedatangan dan tautan ajuan izin tanpa perlu login.',
    tag: 'Orang Tua O1',
  },
  {
    step: 'Lapis 4',
    title: 'Ringkasan eksekutif dan ekspor eRapor',
    detail:
      'Kepala sekolah memantau angka disiplin harian dalam 5 detik, sementara Operator TU mengunduh rekap siap salin ke eRapor.',
    tag: 'Dasbor P1 dan TU',
  },
];

export const PILLARS: PillarItem[] = [
  {
    id: 'kepsek',
    code: 'Layar P1',
    role: 'Kepala Sekolah dan Yayasan',
    headline: 'Pantau 94,6% kehadiran dan jurnal guru dalam lima detik',
    description:
      'Satu layar eksekutif merangkum kehadiran siswa, ketepatan jurnal guru, kelas paling disiplin, hingga persetujuan surat tugas bertanda tangan QR digital.',
    metricValue: '5 dtk',
    metricLabel: 'Evaluasi disiplin harian',
    statusText: 'Dasbor Eksekutif P1',
    statusTone: 'lime',
    bullets: [
      'Tren matriks titik 30 hari langsung menyorot lonjakan keterlambatan',
      'Pengesahan surat dispensasi dan surat tugas memakai QR TTE sekolah',
      'Citra sekolah modern meningkat nyata di mata calon wali murid PPDB',
    ],
    spanClass: 'lg:col-span-7',
    surface: 'dark',
  },
  {
    id: 'piket-bk',
    code: 'Layar G1 dan B1',
    role: 'Guru Piket dan Guru BK',
    headline: 'Tutup celah bolos jam tengah secara otomatis',
    description:
      'Ketika siswa hadir di gerbang pagi tetapi tidak tercatat di jam pelajaran ketiga, radar kedisiplinan langsung menyalakan peringatan tanpa rekap manual.',
    metricValue: 'BOLOS_JP',
    metricLabel: 'Deteksi silang gerbang dan kelas',
    statusText: 'Radar Kedisiplinan B1',
    statusTone: 'coral',
    bullets: [
      'Gate Pass digital mencatat izin keluar sementara lengkap jam kembali',
      'Poin tata tertib terhitung otomatis dan siap cetak surat panggilan 1 klik',
    ],
    spanClass: 'lg:col-span-5',
    surface: 'white',
  },
  {
    id: 'operator-tu',
    code: 'Layar T3, T4, dan T8',
    role: 'Operator TU dan Dapodik',
    headline: 'Impor Excel Dapodik sekali, ekspor eRapor langsung rapi',
    description:
      'TATAP berperan sebagai pendamping resmi Dapodik dan eRapor agar staf tata usaha tidak mengetik ulang data ratusan siswa maupun menghitung rekap manual.',
    metricValue: '< 150 ms',
    metricLabel: 'Daftar wajah massal dari pas foto',
    statusText: 'Sahabat Dapodik T3 dan T8',
    statusTone: 'sage',
    bullets: [
      'Pendaftaran wajah massal langsung dari folder pas foto rapor sekolah',
      'Kalender shift dinamis untuk upacara Senin, Jumat singkat, dan jadwal Ramadan',
      'Penugasan guru pengganti inval dan ekspor rekap sakit, izin, alpha format eRapor',
    ],
    spanClass: 'lg:col-span-5',
    surface: 'white',
  },
  {
    id: 'orang-tua',
    code: 'Layar O1 hingga O4',
    role: 'Orang Tua dan Wali Murid',
    headline: 'Ketenangan tiba di WhatsApp tanpa unduh aplikasi',
    description:
      'Begitu anak melangkah melewati gerbang pagi atau pulang, orang tua menerima notifikasi WhatsApp lengkap foto bukti dan tautan aman satu sentuhan.',
    metricValue: '< 10 dtk',
    metricLabel: 'Notifikasi masuk ke WhatsApp',
    statusText: 'Magic Link Orang Tua O1',
    statusTone: 'amber',
    bullets: [
      'Tautan pribadi langsung terbuka di peramban ponsel tanpa akun dan tanpa sandi',
      'Kirim surat izin atau foto keterangan dokter langsung ke meja wali kelas',
      'Privasi anak terjaga: tautan kedaluwarsa tidak menampilkan nama maupun foto',
    ],
    spanClass: 'lg:col-span-7',
    surface: 'white',
  },
];

export const TAGLINE_TEXT =
  'Sekali tatap di gerbang pagi, hadir tercatat sampai ruang kelas, dan ketenangan langsung tiba di genggaman orang tua.';

export const SERVICE_MODES: ServiceModeItem[] = [
  {
    id: 'saas',
    name: 'SaaS Siap Pakai',
    domainLabel: 'app.tatapabsen.id',
    infraSummary: 'Server terkelola penuh oleh tim TATAP',
    identitySummary: 'Tampilan standar TATAP tanpa white label',
    idealFor:
      'Sekolah yang ingin segera aktif dengan langkah paling ringkas dan tanpa mengurus perangkat server.',
    highlights: [
      'Langsung aktif di portal app.tatapabsen.id',
      'Pembaruan sistem dan pencadangan otomatis harian',
      'Kiosk tetap menyimpan antrean lokal saat internet melambat',
      'Impor Excel Dapodik dan ekspor eRapor langsung tersedia',
    ],
    ctaLabel: 'Cek kecocokan SaaS Siap Pakai',
  },
  {
    id: 'whitelabel',
    name: 'Dedicated White Label',
    badge: 'Paling Populer',
    domainLabel: '[namasekolah].tatapabsen.id',
    infraSummary: 'Instance server terisolasi dikelola penuh tim TATAP',
    identitySummary: 'Subdomain resmi, logo sekolah, aksen warna, dan kop PDF resmi',
    idealFor:
      'Sekolah swasta, sekolah Islam terpadu, yayasan, dan sekolah unggulan yang mengutamakan citra institusi.',
    highlights: [
      'Alamat khusus seperti smaharapan.tatapabsen.id',
      'Logo sekolah dan kop resmi pada seluruh PDF SP dan rekap TU',
      'Basis data terisolasi penuh tanpa perlu membeli Mini PC sendiri',
      'Pendampingan penuh tim TATAP dari impor data hingga hari pertama',
    ],
    ctaLabel: 'Cek kecocokan Dedicated White Label',
    featured: true,
  },
  {
    id: 'onpremise',
    name: 'Managed On Premise',
    domainLabel: 'Server dan domain lokal sekolah',
    infraSummary: 'Berjalan di Mini PC atau server lokal gedung sekolah, dikelola penuh tim TATAP',
    identitySummary: 'White label penuh dengan 100% data biometrik di dalam gedung sekolah',
    idealFor:
      'Sekolah negeri atau yayasan besar di atas 1.000 siswa yang mewajibkan data fisik di gedung sekolah dan kecepatan penuh LAN.',
    highlights: [
      'Kecepatan pindai wajah lokal 300 hingga 650 milidetik lewat jaringan LAN',
      'Operasional gerbang tetap normal 100% walau internet luar terputus',
      'Pemeliharaan, pemantauan kesehatan mesin, dan pencadangan tetap dikelola TATAP',
      'Kapasitas hingga 2.500 siswa pada satu Mini PC hemat daya',
    ],
    ctaLabel: 'Cek kecocokan Managed On Premise',
  },
];

export const HOW_IT_WORKS_STEPS: StepItem[] = [
  {
    number: '01',
    duration: '15 menit',
    title: 'Konsultasi kebutuhan dan demo langsung',
    description:
      'Gunakan Asisten AI di halaman ini lalu lanjutkan ke WhatsApp. Tim kami memperagakan pindai wajah, deteksi bolos, dan pesan orang tua secara langsung untuk pimpinan sekolah.',
    deliverable: 'Rekomendasi mode layanan dan estimasi unit Kiosk',
  },
  {
    number: '02',
    duration: '1 sampai 3 hari kerja',
    title: 'Aktivasi layanan dan impor Excel Dapodik',
    description:
      'Tim layanan TATAP menyiapkan portal atau Mini PC sekolah, mengimpor daftar rombel dari Excel Dapodik, dan memproses pas foto siswa secara massal.',
    deliverable: 'Portal siap pakai dan wajah siswa terdaftar rapi',
  },
  {
    number: '03',
    duration: 'Terus didampingi',
    title: 'Operasional gerbang dengan pendampingan penuh',
    description:
      'Pelatihan ringkas untuk delapan peran sekolah, pendampingan hari pertama di gerbang pagi, serta pemantauan rutin layanan oleh tim teknis TATAP.',
    deliverable: 'Sekolah berjalan tenang tanpa beban urus server',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question:
      'Apa perbedaan utama antara mode SaaS Siap Pakai, Dedicated White Label, dan Managed On Premise?',
    answer:
      'Ketiga mode menjalankan mesin presensi dan kedisiplinan TATAP yang sama dengan pengelolaan penuh dari tim layanan kami. Mode SaaS Siap Pakai langsung aktif di app.tatapabsen.id tanpa konfigurasi tambahan. Mode Dedicated White Label memberi alamat subdomain resmi seperti namasekolah.tatapabsen.id beserta logo dan kop PDF sekolah pada server terkelola TATAP. Mode Managed On Premise berjalan langsung di Mini PC lokal gedung sekolah agar seluruh data biometrik tetap berada di dalam jaringan internal sekolah.',
  },
  {
    question: 'Apakah Kiosk gerbang tetap berfungsi saat koneksi internet sekolah terputus?',
    answer:
      'Ya. Pada mode Managed On Premise, seluruh proses pemindaian wajah, verifikasi identitas, dan pencatatan log berlangsung penuh di jaringan lokal gedung sekolah tanpa bergantung pada internet luar. Pada mode server terkelola TATAP, perangkat Kiosk menyimpan antrean presensi secara lokal saat jaringan terputus dan menyinkronkannya otomatis begitu koneksi pulih.',
  },
  {
    question: 'Apakah TATAP menggantikan Dapodik atau eRapor Kemendikbud?',
    answer:
      'Tidak. TATAP adalah sistem pendamping yang berfokus penuh pada gerbang sekolah, presensi per jam pelajaran, deteksi bolos, dan kedisiplinan siswa. Operator TU cukup mengimpor data siswa dari berkas Excel Dapodik tanpa mengetik ulang, lalu mengekspor rekap sakit, izin, dan alpha akhir semester dalam format siap salin ke eRapor.',
  },
  {
    question: 'Bagaimana perlindungan privasi data biometrik wajah siswa?',
    answer:
      'TATAP menyimpan wajah siswa sebagai vektor numerik terenkripsi di basis data terisolasi sekolah, bukan sebagai kumpulan foto publik. Seluruh akses portal staf diatur ketat berdasarkan delapan peran sekolah, sementara orang tua hanya menerima tautan aman satu kali untuk melihat kehadiran anaknya sendiri. Sekolah juga dapat mengaktifkan persetujuan tertulis orang tua sebelum pendaftaran wajah dilakukan.',
  },
  {
    question: 'Apakah orang tua wajib mengunduh aplikasi atau menghafal kata sandi?',
    answer:
      'Tidak perlu. Setiap kali siswa menatap layar Kiosk di gerbang masuk atau pulang, sistem mengirim pesan WhatsApp otomatis dalam waktu kurang dari sepuluh detik berisi tautan aman pribadi. Orang tua cukup mengetuk tautan tersebut dari peramban ponsel untuk melihat foto bukti berstempel waktu atau mengirim surat izin dan sakit.',
  },
  {
    question: 'Bagaimana cara mendaftarkan ratusan hingga ribuan wajah siswa di awal penerapan?',
    answer:
      'Operator TU tidak perlu memotret siswa satu per satu dari awal. TATAP menyediakan fitur pendaftaran wajah massal langsung dari folder pas foto rapor atau kartu pelajar sekolah dengan kecepatan kurang dari 150 milidetik per foto, ditambah opsi pemindaian cepat tiga detik di kamera Kiosk bagi siswa baru.',
  },
  {
    question:
      'Apakah sekolah yang sudah memiliki aplikasi nilai atau pembayaran SPP tetap cocok memakai TATAP?',
    answer:
      'Sangat cocok, karena TATAP sengaja tidak bertumpuk dengan sistem nilai, ujian daring, atau aplikasi pembayaran yang sudah dipakai sekolah. Fokus kami menjaga presensi gerbang, pemantauan jam pelajaran, dan rekap kedisiplinan agar guru tidak bekerja dua kali. Untuk kebutuhan yayasan yang menginginkan integrasi pembayaran SPP, tersedia opsi penghubung khusus setelah layanan presensi inti berjalan stabil.',
  },
  {
    question: 'Bagaimana jalur pengadaan layanan TATAP untuk sekolah swasta maupun sekolah negeri?',
    answer:
      'Kami melayani skema pengadaan anggaran mandiri sekolah swasta atau yayasan maupun pengadaan anggaran sekolah dan komite dengan kelengkapan dokumen teknis siap audit. Setelah Anda menyelesaikan sesi singkat di Asisten Kebutuhan AI di atas, tim kami menyiapkan jadwal demo langsung 15 menit beserta rancangan layanan yang sesuai jumlah siswa dan titik gerbang sekolah Anda.',
  },
];
