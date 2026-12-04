import type { ServiceModeId } from '../data/content';

export interface AdvisorAnswers {
  schoolName: string;
  schoolLevel: string;
  studentScale: string;
  gateCount: string;
  brandingNeed: 'standard' | 'whitelabel' | 'foundation' | '';
  brandingRaw: string;
  serverPref: 'cloud_stable' | 'cloud_mixed' | 'onpremise' | '';
  serverRaw: string;
  primaryPain: string;
  primaryPains: string[];
  procurementPath: string;
  preselectedMode?: ServiceModeId;
}

export interface AdvisorRecommendation {
  recommendedMode: ServiceModeId;
  modeTitle: string;
  domainPreview: string;
  schoolName: string;
  schoolLevel: string;
  studentScale: string;
  gateCount: string;
  kioskEstimate: string;
  offlineNote: string;
  activationEstimate: string;
  primaryPain: string;
  procurementPath: string;
  reasons: string[];
  whatsappSummary: string;
}

export interface AdvisorStepConfig {
  id: number;
  label: string;
  question: string;
  placeholder: string;
  hint: string;
  chips: string[];
}

export const MODE_TITLES: Record<ServiceModeId, string> = {
  saas: 'SaaS Siap Pakai',
  whitelabel: 'Dedicated White Label',
  onpremise: 'Managed On Premise',
};

export const ADVISOR_STEPS: AdvisorStepConfig[] = [
  {
    id: 0,
    label: 'Identitas sekolah',
    question:
      'Halo, saya asisten konsultasi layanan TATAP. Boleh sebutkan nama sekolah dan jenjang pendidikan Anda saat ini?',
    placeholder: 'Contoh: SMA Harapan Nusantara Bandung',
    hint: 'Pilih jenjang cepat di atas atau langsung ketik nama lengkap sekolah Anda.',
    chips: ['SD ', 'SMP ', 'SMA ', 'SMK ', 'Yayasan '],
  },
  {
    id: 1,
    label: 'Skala siswa dan gerbang',
    question:
      'Berapa perkiraan jumlah siswa aktif saat ini dan berapa titik gerbang masuk yang digunakan setiap pagi?',
    placeholder: 'Contoh: sekitar 850 siswa dengan 2 gerbang utama',
    hint: 'Angka ini membantu menghitung kebutuhan unit Kiosk agar tidak terjadi antrean pagi.',
    chips: [
      'Di bawah 300 siswa · 1 gerbang',
      '300 sampai 700 siswa · 1 gerbang',
      '700 sampai 1.500 siswa · 2 gerbang',
      'Di atas 1.500 siswa · 3 gerbang',
    ],
  },
  {
    id: 2,
    label: 'Identitas dan domain',
    question:
      'Untuk tampilan portal dan kop laporan PDF, apakah cukup memakai app.tatapabsen.id atau membutuhkan subdomain serta identitas resmi sekolah?',
    placeholder: 'Tulis kebutuhan subdomain, logo, atau kop PDF sekolah',
    hint: 'Pada mode Dedicated White Label, seluruh kop PDF dan alamat web memakai identitas sekolah.',
    chips: [
      'Cukup standar app.tatapabsen.id agar cepat aktif',
      'Butuh subdomain, logo, dan kop PDF resmi sekolah',
      'Butuh identitas resmi untuk beberapa unit yayasan',
    ],
  },
  {
    id: 3,
    label: 'Server dan internet gerbang',
    question:
      'Bagaimana preferensi pengelolaan server dan kondisi koneksi internet di area gerbang sekolah setiap pagi?',
    placeholder: 'Ceritakan preferensi server dan kondisi jaringan gerbang',
    hint: 'Jika internet gerbang sering terputus atau data wajib di gedung sekolah, mode lokal sangat disarankan.',
    chips: [
      'Terima beres di server TATAP, internet gerbang stabil',
      'Ingin server TATAP, namun internet gerbang kadang lambat',
      'Wajib server lokal di gedung sekolah, data tetap di dalam sekolah',
    ],
  },
  {
    id: 4,
    label: 'Tantangan utama',
    question:
      'Tantangan harian apa yang paling ingin segera dibereskan di sekolah Anda?',
    placeholder: 'Contoh: antrean gerbang pagi dan siswa bolos jam pelajaran',
    hint: 'TATAP berfokus penuh pada gerbang, kehadiran jam pelajaran, kedisiplinan, dan notifikasi wali.',
    chips: [
      'Antrean gerbang pagi terlalu panjang',
      'Siswa hadir pagi lalu bolos jam pelajaran',
      'Orang tua sering menanyakan kehadiran anak',
      'Rekap bulanan Dapodik dan eRapor menyita waktu',
    ],
  },
  {
    id: 5,
    label: 'Jalur pengadaan',
    question:
      'Terakhir, rencana jalur pengadaan mana yang sesuai agar tim kami menyiapkan berkas demo dan penawaran yang tepat?',
    placeholder: 'Contoh: anggaran yayasan atau anggaran komite sekolah',
    hint: 'Setelah langkah ini selesai, kartu rekomendasi layanan dan tautan WhatsApp langsung siap dipakai.',
    chips: [
      'Anggaran mandiri sekolah swasta atau yayasan',
      'Anggaran sekolah, dana BOS, atau komite',
      'Masih penjajakan dan butuh demo 15 menit untuk pimpinan',
    ],
  },
];

export function createInitialAnswers(preselectedMode?: ServiceModeId): AdvisorAnswers {
  return {
    schoolName: '',
    schoolLevel: '',
    studentScale: '',
    gateCount: '',
    brandingNeed: '',
    brandingRaw: '',
    serverPref: '',
    serverRaw: '',
    primaryPain: '',
    primaryPains: [],
    procurementPath: '',
    preselectedMode,
  };
}

export function slugifySchoolSubdomain(schoolName: string): string {
  const cleaned = schoolName
    .toLowerCase()
    .replace(/\b(negeri|swasta|islam|terpadu|yayasan|pendidikan|kota|kabupaten)\b/g, (m) => {
      if (m === 'negeri') return 'n';
      if (m === 'islam') return 'i';
      if (m === 'terpadu') return 't';
      return '';
    })
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);

  return cleaned.length >= 3 ? `${cleaned}.tatapabsen.id` : 'sekolahanda.tatapabsen.id';
}

export function inferSchoolLevel(text: string): string {
  const upper = text.toUpperCase();
  if (/\bYAYASAN\b|MULTI\s*JENJANG/.test(upper)) return 'Yayasan Multi Jenjang';
  if (/\bSMK\b/.test(upper)) return 'SMK';
  if (/\bSMA\b|\bMA\b|\bMAN\b/.test(upper)) return 'SMA / MA';
  if (/\bSMP\b|\bMTS\b/.test(upper)) return 'SMP / MTs';
  if (/\bSD\b|\bSDIT\b|\bMI\b|\bMIN\b/.test(upper)) return 'SD / MI';
  return 'Sekolah';
}

function parseScaleAndGates(text: string): { studentScale: string; gateCount: string } {
  const lower = text.toLowerCase();

  let studentScale = '300 sampai 700 siswa';
  if (lower.includes('di bawah 300') || lower.includes('< 300') || /\b([1-2]\d{2})\b/.test(lower)) {
    studentScale = 'Di bawah 300 siswa';
  } else if (
    lower.includes('di atas 1.500') ||
    lower.includes('di atas 1500') ||
    lower.includes('> 1500') ||
    /\b([2-9]\d{3}|1[5-9]\d{2})\b/.test(lower.replace(/\./g, ''))
  ) {
    studentScale = 'Di atas 1.500 siswa';
  } else if (
    lower.includes('700') ||
    lower.includes('1.000') ||
    lower.includes('1000') ||
    lower.includes('1.200') ||
    /\b([7-9]\d{2}|1[0-4]\d{2})\b/.test(lower.replace(/\./g, ''))
  ) {
    studentScale = '700 sampai 1.500 siswa';
  } else if (lower.includes('300') || /\b([3-6]\d{2})\b/.test(lower)) {
    studentScale = '300 sampai 700 siswa';
  } else if (text.trim().length > 0) {
    studentScale = text.trim();
  }

  let gateCount = '1 gerbang';
  const gateMatch = lower.match(/(\d+)\s*(gerbang|pintu|titik)/);
  if (gateMatch) {
    const count = Math.min(Math.max(Number(gateMatch[1]), 1), 6);
    gateCount = `${count} gerbang`;
  } else if (studentScale === 'Di atas 1.500 siswa') {
    gateCount = '3 gerbang';
  } else if (studentScale === '700 sampai 1.500 siswa') {
    gateCount = '2 gerbang';
  }

  return { studentScale, gateCount };
}

export function applyStepAnswer(
  current: AdvisorAnswers,
  stepIndex: number,
  input: string
): AdvisorAnswers {
  const trimmed = input.trim();
  const next = { ...current };

  switch (stepIndex) {
    case 0: {
      next.schoolName = trimmed;
      next.schoolLevel = inferSchoolLevel(trimmed);
      break;
    }
    case 1: {
      const parsed = parseScaleAndGates(trimmed);
      next.studentScale = parsed.studentScale;
      next.gateCount = parsed.gateCount;
      break;
    }
    case 2: {
      const lower = trimmed.toLowerCase();
      next.brandingRaw = trimmed;
      if (lower.includes('yayasan') || lower.includes('beberapa unit') || lower.includes('multi')) {
        next.brandingNeed = 'foundation';
      } else if (
        lower.includes('subdomain') ||
        lower.includes('logo') ||
        lower.includes('kop') ||
        lower.includes('white') ||
        lower.includes('identitas')
      ) {
        next.brandingNeed = 'whitelabel';
      } else {
        next.brandingNeed = 'standard';
      }
      break;
    }
    case 3: {
      const lower = trimmed.toLowerCase();
      next.serverRaw = trimmed;
      if (
        lower.includes('lokal') ||
        lower.includes('gedung') ||
        lower.includes('premise') ||
        lower.includes('mini pc') ||
        lower.includes('putus') ||
        lower.includes('lan')
      ) {
        next.serverPref = 'onpremise';
      } else if (lower.includes('lambat') || lower.includes('kadang')) {
        next.serverPref = 'cloud_mixed';
      } else {
        next.serverPref = 'cloud_stable';
      }
      break;
    }
    case 4: {
      const pains = trimmed
        .split(/[;\n]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .filter((item, index, list) => list.indexOf(item) === index);
      next.primaryPains = pains;
      next.primaryPain = pains.join('; ');
      break;
    }
    case 5: {
      next.procurementPath = trimmed;
      break;
    }
    default:
      break;
  }

  return next;
}

export function buildDeterministicRecommendation(
  answers: AdvisorAnswers
): AdvisorRecommendation {
  const schoolName = answers.schoolName || 'Sekolah Anda';
  const schoolLevel = answers.schoolLevel || inferSchoolLevel(schoolName);
  const studentScale = answers.studentScale || '300 sampai 700 siswa';
  const gateCount = answers.gateCount || '1 gerbang';
  const primaryPain =
    answers.primaryPain || 'Antrean gerbang pagi dan pemantauan kehadiran jam pelajaran';
  const procurementPath =
    answers.procurementPath || 'Penjajakan dan jadwal demo 15 menit untuk pimpinan';

  const isLarge =
    studentScale.includes('1.500') || studentScale.includes('1500');
  const isMediumLarge = studentScale.includes('700');

  let recommendedMode: ServiceModeId = 'whitelabel';

  if (answers.serverPref === 'onpremise') {
    recommendedMode = 'onpremise';
  } else if (
    answers.preselectedMode === 'onpremise' &&
    (isLarge || answers.serverPref === 'cloud_mixed')
  ) {
    recommendedMode = 'onpremise';
  } else if (
    answers.brandingNeed === 'whitelabel' ||
    answers.brandingNeed === 'foundation'
  ) {
    recommendedMode = 'whitelabel';
  } else if (answers.brandingNeed === 'standard' && !isLarge) {
    recommendedMode = 'saas';
  } else if (isLarge && answers.serverPref === 'cloud_mixed') {
    recommendedMode = 'onpremise';
  } else if (answers.preselectedMode) {
    recommendedMode = answers.preselectedMode;
  }

  const gateNumeric = Number((gateCount.match(/\d+/) || ['1'])[0]) || 1;
  const minKioskByStudents = isLarge ? 3 : isMediumLarge ? 2 : 1;
  const kioskUnits = Math.max(gateNumeric, minKioskByStudents);
  const kioskEstimate = `${kioskUnits} unit Kiosk gerbang (rata pindai di bawah 2 detik per siswa)`;

  const slugDomain = slugifySchoolSubdomain(schoolName);
  const domainPreview =
    recommendedMode === 'saas'
      ? 'app.tatapabsen.id'
      : recommendedMode === 'whitelabel'
        ? slugDomain
        : `Server lokal gedung ${schoolName}`;

  const offlineNote =
    recommendedMode === 'onpremise'
      ? 'Seluruh pindai wajah dan validasi berjalan 100% di jaringan lokal LAN meski internet luar padam.'
      : 'Perangkat Kiosk menyimpan antrean lokal saat jaringan melambat lalu menyinkronkan otomatis begitu koneksi stabil.';

  const activationEstimate =
    recommendedMode === 'saas'
      ? '1 hari kerja setelah berkas Excel Dapodik dan pas foto diterima.'
      : recommendedMode === 'whitelabel'
        ? '2 sampai 3 hari kerja termasuk penyiapan subdomain, logo, dan kop PDF resmi sekolah.'
        : '3 sampai 5 hari kerja termasuk penyiapan Mini PC lokal dan uji jaringan gerbang.';

  const reasons: string[] = [];

  if (recommendedMode === 'onpremise') {
    reasons.push(
      'Data biometrik wajah dan log kehadiran tersimpan penuh di Mini PC lokal gedung sekolah dengan pengelolaan teknis tetap ditangani tim TATAP.'
    );
    reasons.push(
      `Skala ${studentScale.toLowerCase()} pada ${gateCount} tetap lancar tanpa antrean dengan kecepatan pindai lokal 300 hingga 650 milidetik.`
    );
    reasons.push(
      'Impor Excel Dapodik, deteksi BOLOS_JP, dan ekspor format eRapor berjalan sebagai sistem pendamping tanpa mengganti aplikasi nilai sekolah.'
    );
  } else if (recommendedMode === 'whitelabel') {
    reasons.push(
      `Identitas ${schoolName} tampil profesional lewat alamat ${slugDomain}, logo institusi, dan kop resmi di seluruh dokumen PDF.`
    );
    reasons.push(
      'Server terisolasi dikelola penuh tim TATAP sehingga sekolah terima beres tanpa perlu membeli maupun merawat server lokal.'
    );
    reasons.push(
      `Menjawab langsung kebutuhan utama (${primaryPain.toLowerCase()}) lengkap notifikasi WhatsApp orang tua tanpa instal aplikasi.`
    );
  } else {
    reasons.push(
      'Aktivasi paling cepat di app.tatapabsen.id tanpa konfigurasi server tambahan sehingga sekolah dapat langsung memulai operasional gerbang.'
    );
    reasons.push(
      `Cocok untuk skala ${studentScale.toLowerCase()} dengan ${kioskUnits} titik Kiosk serta pembaruan sistem dan pencadangan otomatis harian.`
    );
    reasons.push(
      'Tetap dilengkapi pendaftaran wajah massal dari pas foto, deteksi bolos jam pelajaran, dan ekspor rekap format eRapor.'
    );
  }

  const modeTitle = MODE_TITLES[recommendedMode];

  const whatsappSummary = [
    'Halo Tim TATAP, saya telah mengisi Asisten Kebutuhan Layanan di tatapabsen.id.',
    '',
    `Sekolah: ${schoolName} (${schoolLevel})`,
    `Skala: ${studentScale} | Titik masuk: ${gateCount}`,
    `Rekomendasi mode: ${modeTitle} (${domainPreview})`,
    `Estimasi Kiosk: ${kioskUnits} unit Kiosk gerbang`,
    `Prioritas utama: ${primaryPain}`,
    `Jalur pengadaan: ${procurementPath}`,
    '',
    'Mohon jadwalkan demo langsung 15 menit dan diskusi rincian layanan untuk sekolah kami.',
  ].join('\n');

  return {
    recommendedMode,
    modeTitle,
    domainPreview,
    schoolName,
    schoolLevel,
    studentScale,
    gateCount,
    kioskEstimate,
    offlineNote,
    activationEstimate,
    primaryPain,
    procurementPath,
    reasons,
    whatsappSummary,
  };
}

export function buildStepAcknowledgment(
  stepIndex: number,
  answers: AdvisorAnswers
): string {
  switch (stepIndex) {
    case 0:
      return `Terima kasih, data untuk ${answers.schoolName} kami catat. ${ADVISOR_STEPS[1].question}`;
    case 1:
      return `Baik, skala ${answers.studentScale.toLowerCase()} pada ${answers.gateCount} sudah jelas. ${ADVISOR_STEPS[2].question}`;
    case 2:
      return `Dipahami mengenai kebutuhan tampilan identitas sekolah. ${ADVISOR_STEPS[3].question}`;
    case 3:
      return `Catatan infrastruktur dan koneksi gerbang kami simpan. ${ADVISOR_STEPS[4].question}`;
    case 4:
      return `Prioritas tersebut memang menjadi fokus utama TATAP. ${ADVISOR_STEPS[5].question}`;
    default:
      return 'Seluruh kebutuhan sekolah sudah kami rangkum. Berikut rekomendasi mode layanan TATAP yang paling sesuai.';
  }
}
