window.DEMO = (function () {
  const students = [
    { id: "s1", nisn: "0078123456", name: "Budi Santoso", cls: "XI IPA 2", grade: "XI", initials: "BS", status: "HADIR", gate: "06.47", points: 0, alphaStreak: 0, phone: "0812 3456 7890" },
    { id: "s2", nisn: "0078123499", name: "Siti Rahma", cls: "X IPS 1", grade: "X", initials: "SR", status: "IZIN", gate: "06.52", points: 5, alphaStreak: 0, phone: "0812 3456 7891" },
    { id: "s3", nisn: "0078123411", name: "Andi Pratama", cls: "XII IPA 1", grade: "XII", initials: "AP", status: "HADIR", gate: "06.40", points: 10, alphaStreak: 0, phone: "0812 3456 7892" },
    { id: "s4", nisn: "0078123422", name: "Nadia Putri", cls: "XI IPA 2", grade: "XI", initials: "NP", status: "ALPHA", gate: "06.55", points: 35, alphaStreak: 2, phone: "0812 3456 7893" },
    { id: "s5", nisn: "0078123433", name: "Rizky Maulana", cls: "X IPA 3", grade: "X", initials: "RM", status: "BOLOS_JP", gate: "06.30", points: 68, alphaStreak: 3, phone: "0812 3456 7894" },
    { id: "s6", nisn: "0078123444", name: "Dewi Lestari", cls: "XII IPS 2", grade: "XII", initials: "DL", status: "HADIR", gate: "06.58", points: 0, alphaStreak: 0, phone: "0812 3456 7895" },
    { id: "s7", nisn: "0078123455", name: "Fajar Nugroho", cls: "XI IPS 1", grade: "XI", initials: "FN", status: "TERLAMBAT", gate: "07.12", points: 15, alphaStreak: 0, phone: "0812 3456 7896" },
    { id: "s8", nisn: "0078123466", name: "Aisyah Zahra", cls: "X IPA 1", grade: "X", initials: "AZ", status: "HADIR", gate: "06.44", points: 0, alphaStreak: 0, phone: "0812 3456 7897" },
    { id: "s9", nisn: "0078123477", name: "Bayu Saputra", cls: "XII IPA 3", grade: "XII", initials: "BY", status: "HADIR", gate: "06.36", points: 5, alphaStreak: 0, phone: "0812 3456 7898" },
    { id: "s10", nisn: "0078123488", name: "Intan Permata", cls: "XI IPA 1", grade: "XI", initials: "IP", status: "HADIR", gate: "06.41", points: 0, alphaStreak: 0, phone: "0812 3456 7899" },
    { id: "s11", nisn: "0078123501", name: "Raka Pradana", cls: "XI IPA 2", grade: "XI", initials: "RP", status: "HADIR", gate: "06.38", points: 0, alphaStreak: 0, phone: "0812 3456 7901" },
    { id: "s12", nisn: "0078123502", name: "Mutiara Sari", cls: "XI IPA 2", grade: "XI", initials: "MS", status: "HADIR", gate: "06.42", points: 0, alphaStreak: 0, phone: "0812 3456 7902" },
    { id: "s13", nisn: "0078123503", name: "Yoga Pratama", cls: "XI IPA 2", grade: "XI", initials: "YP", status: "TERLAMBAT", gate: "07.08", points: 5, alphaStreak: 0, phone: "0812 3456 7903" },
    { id: "s14", nisn: "0078123504", name: "Salma Aulia", cls: "XI IPA 2", grade: "XI", initials: "SA", status: "HADIR", gate: "06.45", points: 0, alphaStreak: 0, phone: "0812 3456 7904" },
    { id: "s15", nisn: "0078123505", name: "Dimas Saputra", cls: "XI IPA 2", grade: "XI", initials: "DS", status: "HADIR", gate: "06.49", points: 0, alphaStreak: 0, phone: "0812 3456 7905" },
    { id: "s16", nisn: "0078123506", name: "Kirana Maharani", cls: "XI IPA 2", grade: "XI", initials: "KM", status: "IZIN", gate: "06.51", points: 0, alphaStreak: 0, phone: "0812 3456 7906" }
  ];

  const teachers = [
    { id: "t1", nip: "198704122010011003", name: "Hendra Wijaya", subject: "Matematika", role: "Guru Mapel", status: "Aktif" },
    { id: "t2", nip: "198209182008012005", name: "Ratna Kusuma", subject: "Bahasa Indonesia", role: "Wali Kelas XI IPA 2", status: "Aktif" },
    { id: "t3", nip: "199001102015031004", name: "Joko Susilo", subject: "PJOK", role: "Guru Piket", status: "Aktif" },
    { id: "t4", nip: "198511052011012008", name: "Sari Wulandari", subject: "Bimbingan Konseling", role: "Guru BK", status: "Aktif" },
    { id: "t5", nip: "197812242003121001", name: "Dedi Kurniawan", subject: "Fisika", role: "Kepala Sekolah", status: "Aktif" },
    { id: "t6", nip: "199203172018012006", name: "Lina Marlina", subject: "Administrasi", role: "Operator TU", status: "Aktif" },
    { id: "t7", nip: "198906222014022003", name: "Maya Sari", subject: "Biologi", role: "Guru Mapel", status: "Aktif" },
    { id: "t8", nip: "198401112009011007", name: "Agus Setiawan", subject: "Sejarah", role: "Wali Kelas X IPS 1", status: "Aktif" }
  ];

  const classes = [
    { id: "c1", name: "X IPA 1", grade: "X", homeroom: "Maya Sari", count: 34, room: "R-101" },
    { id: "c2", name: "X IPA 2", grade: "X", homeroom: "Agus Setiawan", count: 33, room: "R-102" },
    { id: "c3", name: "X IPA 3", grade: "X", homeroom: "Ratna Kusuma", count: 32, room: "R-103" },
    { id: "c4", name: "XI IPA 1", grade: "XI", homeroom: "Hendra Wijaya", count: 32, room: "R-201" },
    { id: "c5", name: "XI IPA 2", grade: "XI", homeroom: "Ratna Kusuma", count: 32, room: "R-202" },
    { id: "c6", name: "XI IPS 1", grade: "XI", homeroom: "Agus Setiawan", count: 30, room: "R-203" },
    { id: "c7", name: "XII IPA 1", grade: "XII", homeroom: "Maya Sari", count: 31, room: "R-301" },
    { id: "c8", name: "XII IPS 2", grade: "XII", homeroom: "Ratna Kusuma", count: 29, room: "R-302" }
  ];

  const schedules = [
    { id: "sc1", day: "Kamis", jp: "JP 1-2", time: "07.00 - 08.20", cls: "XI IPA 2", subject: "Matematika", room: "R-202", status: "active" },
    { id: "sc2", day: "Kamis", jp: "JP 3-4", time: "08.30 - 09.50", cls: "XI IPA 1", subject: "Matematika", room: "R-201", status: "next" },
    { id: "sc3", day: "Kamis", jp: "JP 5-6", time: "10.10 - 11.30", cls: "X IPA 3", subject: "Matematika", room: "R-103", status: "next" },
    { id: "sc4", day: "Kamis", jp: "JP 7-8", time: "12.30 - 13.50", cls: "XII IPA 1", subject: "Matematika", room: "R-301", status: "next" }
  ];

  const timetable = [
    { id: "tt1", day: "Senin", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XI IPA 2", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-202" },
    { id: "tt2", day: "Senin", jpStart: 3, jpEnd: 4, time: "08.30 - 09.50", cls: "X IPA 1", subject: "Biologi", teacher: "Maya Sari", room: "R-101" },
    { id: "tt3", day: "Senin", jpStart: 5, jpEnd: 6, time: "10.10 - 11.30", cls: "XII IPA 1", subject: "Fisika", teacher: "Dedi Kurniawan", room: "R-301" },
    { id: "tt4", day: "Senin", jpStart: 7, jpEnd: 8, time: "12.30 - 13.50", cls: "XI IPS 1", subject: "Sejarah", teacher: "Agus Setiawan", room: "R-203" },
    { id: "tt5", day: "Selasa", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XI IPA 2", subject: "Bahasa Indonesia", teacher: "Ratna Kusuma", room: "R-202" },
    { id: "tt6", day: "Selasa", jpStart: 3, jpEnd: 4, time: "08.30 - 09.50", cls: "X IPA 2", subject: "Sejarah", teacher: "Agus Setiawan", room: "R-102" },
    { id: "tt7", day: "Selasa", jpStart: 5, jpEnd: 6, time: "10.10 - 11.30", cls: "XI IPS 1", subject: "PJOK", teacher: "Joko Susilo", room: "Lapangan" },
    { id: "tt8", day: "Selasa", jpStart: 7, jpEnd: 8, time: "12.30 - 13.50", cls: "XII IPS 2", subject: "Bahasa Indonesia", teacher: "Ratna Kusuma", room: "R-302" },
    { id: "tt9", day: "Rabu", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XII IPA 1", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-301" },
    { id: "tt10", day: "Rabu", jpStart: 3, jpEnd: 4, time: "08.30 - 09.50", cls: "XI IPA 1", subject: "Biologi", teacher: "Maya Sari", room: "R-201" },
    { id: "tt11", day: "Rabu", jpStart: 5, jpEnd: 6, time: "10.10 - 11.30", cls: "X IPA 3", subject: "Bahasa Indonesia", teacher: "Ratna Kusuma", room: "R-103" },
    { id: "tt12", day: "Rabu", jpStart: 7, jpEnd: 8, time: "12.30 - 13.50", cls: "X IPA 1", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-101" },
    { id: "tt13", day: "Kamis", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XI IPA 2", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-202" },
    { id: "tt14", day: "Kamis", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XII IPA 1", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-301" },
    { id: "tt15", day: "Kamis", jpStart: 3, jpEnd: 4, time: "08.30 - 09.50", cls: "XI IPA 1", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-201" },
    { id: "tt16", day: "Kamis", jpStart: 5, jpEnd: 6, time: "10.10 - 11.30", cls: "X IPA 3", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-103" },
    { id: "tt17", day: "Kamis", jpStart: 7, jpEnd: 8, time: "12.30 - 13.50", cls: "XII IPA 1", subject: "Matematika", teacher: "Hendra Wijaya", room: "R-301" },
    { id: "tt18", day: "Jumat", jpStart: 1, jpEnd: 2, time: "07.00 - 08.20", cls: "XI IPS 1", subject: "Sejarah", teacher: "Agus Setiawan", room: "R-203" },
    { id: "tt19", day: "Jumat", jpStart: 3, jpEnd: 4, time: "08.30 - 09.50", cls: "X IPA 1", subject: "PJOK", teacher: "Joko Susilo", room: "Lapangan" },
    { id: "tt20", day: "Jumat", jpStart: 5, jpEnd: 6, time: "10.10 - 11.30", cls: "XII IPS 2", subject: "Bimbingan Konseling", teacher: "Sari Wulandari", room: "R-302" }
  ];

  const subjects = [
    { name: "Matematika", teacher: "Hendra Wijaya", jp: 24, classes: 8, tone: "lime" },
    { name: "Bahasa Indonesia", teacher: "Ratna Kusuma", jp: 24, classes: 8, tone: "sage" },
    { name: "Biologi", teacher: "Maya Sari", jp: 16, classes: 6, tone: "amber" },
    { name: "Fisika", teacher: "Dedi Kurniawan", jp: 16, classes: 5, tone: "neutral" },
    { name: "Sejarah", teacher: "Agus Setiawan", jp: 12, classes: 5, tone: "coral" },
    { name: "PJOK", teacher: "Joko Susilo", jp: 12, classes: 6, tone: "neutral" },
    { name: "Bimbingan Konseling", teacher: "Sari Wulandari", jp: 8, classes: 4, tone: "sage" }
  ];

  const gateLogs = [
    { time: "06.30", name: "Rizky Maulana", cls: "X IPA 3", method: "Wajah", status: "TEPAT" },
    { time: "06.36", name: "Bayu Saputra", cls: "XII IPA 3", method: "QR", status: "TEPAT" },
    { time: "06.41", name: "Intan Permata", cls: "XI IPA 1", method: "Wajah", status: "TEPAT" },
    { time: "06.47", name: "Budi Santoso", cls: "XI IPA 2", method: "Wajah", status: "TEPAT" },
    { time: "06.55", name: "Nadia Putri", cls: "XI IPA 2", method: "Wajah", status: "TEPAT" },
    { time: "07.12", name: "Fajar Nugroho", cls: "XI IPS 1", method: "QR", status: "TERLAMBAT" }
  ];

  const lateStudents = [
    { name: "Fajar Nugroho", cls: "XI IPS 1", time: "07.12", reason: "" },
    { name: "Dewi Lestari", cls: "XII IPS 2", time: "07.06", reason: "Ban sepeda bocor" },
    { name: "Andi Pratama", cls: "XII IPA 1", time: "07.03", reason: "" },
    { name: "Siti Rahma", cls: "X IPS 1", time: "07.01", reason: "Antre servis sepeda motor" }
  ];

  const approvals = [
    { id: "a1", title: "Surat Tugas Olimpiade Sains", type: "Surat Tugas", requester: "Hendra Wijaya", created: "2 Des 2026", date: "5 Des 2026", status: "PENDING", summary: "Pendampingan siswa pada Olimpiade Sains Provinsi di Universitas Cendekia." },
    { id: "a2", title: "Dispensasi Lomba Robotik", type: "Dispensasi", requester: "Ratna Kusuma", created: "2 Des 2026", date: "4 Des 2026", status: "PENDING", summary: "3 siswa XI IPA 2 mengikuti lomba robotik tingkat kota." },
    { id: "a3", title: "Surat Tugas Workshop Kurikulum", type: "Surat Tugas", requester: "Maya Sari", created: "1 Des 2026", date: "3 Des 2026", status: "APPROVED", summary: "Workshop penyusunan modul ajar di Dinas Pendidikan." }
  ];

  const leaveRequests = [
    { id: "l1", student: "Siti Rahma", cls: "X IPS 1", type: "Sakit", from: "3 Des 2026", to: "4 Des 2026", note: "Demam tinggi. Surat dokter terlampir.", file: "surat-dokter-siti.jpg", status: "PENDING", submittedBy: "Ibu Rahma" },
    { id: "l2", student: "Nadia Putri", cls: "XI IPA 2", type: "Izin", from: "3 Des 2026", to: "3 Des 2026", note: "Kontrol dokter gigi pukul 09.00.", file: "jadwal-kontrol.pdf", status: "PENDING", submittedBy: "Bapak Putra" },
    { id: "l3", student: "Fajar Nugroho", cls: "XI IPS 1", type: "Dispensasi", from: "5 Des 2026", to: "5 Des 2026", note: "Mewakili sekolah pada turnamen futsal.", file: "surat-turnamen.pdf", status: "APPROVED", submittedBy: "Ibu Nugroho" }
  ];

  const radar = [
    { id: "r1", name: "Rizky Maulana", cls: "X IPA 3", points: 68, alpha: 3, last: "Bolos JP 3, 2 Des 2026", level: "SP2" },
    { id: "r2", name: "Nadia Putri", cls: "XI IPA 2", points: 35, alpha: 2, last: "Alpha JP 1-2, 2 Des 2026", level: "SP1" },
    { id: "r3", name: "Fajar Nugroho", cls: "XI IPS 1", points: 15, alpha: 0, last: "Terlambat 07.12, 3 Des 2026", level: "Pembinaan" },
    { id: "r4", name: "Dewi Lestari", cls: "XII IPS 2", points: 22, alpha: 1, last: "Terlambat 07.06, 3 Des 2026", level: "Pembinaan" }
  ];

  const gatePasses = [
    { id: "gp1", student: "Nadia Putri", cls: "XI IPA 2", reason: "Kontrol dokter gigi", valid: "10.30", status: "AKTIF", issued: "09.40" },
    { id: "gp2", student: "Andi Pratama", cls: "XII IPA 1", reason: "Mengantar orang tua ke klinik", valid: "11.00", status: "AKTIF", issued: "09.55" }
  ];

  const trend = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(2026, 10, 4 + i);
    const wave = Math.sin(i / 3.2) * 3.2 + Math.cos(i / 5.1) * 1.8;
    const hadir = Math.max(84, Math.min(99, 94 + wave));
    const late = Math.max(1, Math.round(3 + Math.sin(i / 2.4) * 2.4));
    const alpha = Math.max(1, Math.round(2 + Math.cos(i / 3.7) * 1.6));
    trend.push({ date: d, hadir: Math.round(hadir * 10) / 10, late, alpha });
  }

  const enrollmentRecent = [
    { file: "budi-santoso.jpg", name: "Budi Santoso", cls: "XI IPA 2", quality: 0.94, status: "OK" },
    { file: "siti-rahma.jpg", name: "Siti Rahma", cls: "X IPS 1", quality: 0.91, status: "OK" },
    { file: "andi-pratama.jpg", name: "Andi Pratama", cls: "XII IPA 1", quality: 0.88, status: "OK" },
    { file: "nadia-putri.jpg", name: "Nadia Putri", cls: "XI IPA 2", quality: 0.72, status: "BLUR" },
    { file: "img_0421.jpg", name: "Tidak terdeteksi", cls: "-", quality: 0, status: "NO_FACE" },
    { file: "fajar-nugroho.jpg", name: "Fajar Nugroho", cls: "XI IPS 1", quality: 0.9, status: "OK" }
  ];

  const importRows = [
    { row: 2, nisn: "0078123456", name: "Budi Santoso", cls: "XI IPA 2", status: "VALID" },
    { row: 3, nisn: "0078123499", name: "Siti Rahma", cls: "X IPS 1", status: "VALID" },
    { row: 4, nisn: "0078123411", name: "Andi Pratama", cls: "XII IPA 1", status: "VALID" },
    { row: 5, nisn: "0078123422", name: "Nadia Putri", cls: "XI IPA 2", status: "DUPLICATE" },
    { row: 6, nisn: "0078123433", name: "Rizky Maulana", cls: "X IPA 3", status: "VALID" },
    { row: 7, nisn: "", name: "Tanpa NISN", cls: "X IPA 1", status: "INVALID" }
  ];

  return {
    school: {
      name: "SMA Negeri 1 Cendekia",
      short: "SMAN 1 Cendekia",
      npsn: "20219876",
      address: "Jl. Pendidikan No. 12, Kota Cendekia",
      principal: "Drs. Dedi Kurniawan, M.Pd.",
      principalNip: "197812242003121001",
      phone: "(021) 555 0142",
      year: "2026/2027",
      semester: "Ganjil",
      dateLong: "Kamis, 3 Desember 2026",
      accent: "#BEF264",
      hardwareUuid: "4C4C4544-0047-3510-8051-B7C04F4E4E32",
      license: "TATAP-SCH-2026-0842",
      backup: "23.00 WIB",
      lastBackup: "2 Des 2026, 23.00"
    },
    user: {
      tu: { name: "Lina Marlina", role: "Operator TU", initials: "LM" },
      kepsek: { name: "Dedi Kurniawan", role: "Kepala Sekolah", initials: "DK" },
      piket: { name: "Joko Susilo", role: "Guru Piket", initials: "JS" },
      bk: { name: "Sari Wulandari", role: "Guru BK", initials: "SW" },
      wali: { name: "Ratna Kusuma", role: "Wali Kelas XI IPA 2", initials: "RK" },
      guru: { name: "Hendra Wijaya", role: "Guru Matematika", initials: "HW" },
      siswa: { name: "Budi Santoso", role: "Siswa XI IPA 2", initials: "BS" },
      ortu: { name: "Bapak Santoso", role: "Orang Tua Budi", initials: "BS" },
      satpam: { name: "Slamet Riyadi", role: "Satpam Gerbang", initials: "SR" },
      superadmin: { name: "Vendor Support", role: "Super Admin", initials: "VS" }
    },
    summary: { students: 842, present: 793, late: 37, alpha: 12, teachers: 58, teacherPresent: 57, enrolled: 812, coverage: 96.4, queue: 0 },
    students,
    teachers,
    classes,
    schedules,
    timetable,
    subjects,
    gateLogs,
    lateStudents,
    approvals,
    leaveRequests,
    radar,
    gatePasses,
    trend,
    enrollmentRecent,
    importRows,
    student: students[0],
    child: students[0]
  };
})();
