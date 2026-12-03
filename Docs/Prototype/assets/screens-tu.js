(function () {
  const T = window.TATAP;
  T.screens = T.screens || {};
  const A = function () { return T.app; };

  function fmtDay(iso) {
    const d = new Date(iso);
    return d.getDate() + " " + (d.getMonth() === 10 ? "Nov" : "Des");
  }

  function dotMatrix() {
    return '<div class="dotmatrix">' + A().D.trend.map(function (day, idx) {
      const filled = Math.round(day.hadir / 100 * 8);
      const amber = day.late > 4 ? 1 : 0;
      const red = day.alpha > 3 ? 1 : 0;
      const green = Math.min(filled, 8 - amber - red);
      let dots = "";
      for (let i = 0; i < 8; i++) {
        let cls = "dot";
        if (i < green) cls += " on";
        else if (i < green + amber) cls += " late";
        else if (i < green + amber + red) cls += " alpha";
        dots += '<span class="' + cls + '"></span>';
      }
      return '<div class="dotcol" title="' + fmtDay(day.date) + ": " + day.hadir + "% hadir, " + day.late + " terlambat, " + day.alpha + ' alpha">' + dots + "</div>";
    }).join("") + "</div>" +
      '<div class="dotmatrix-axis"><span>4 Nov</span><span>18 Nov</span><span>3 Des</span></div>';
  }

  function legend() {
    return '<div class="segbar-legend"><span><i style="background:var(--lime-strong);box-shadow:0 0 0 1px var(--chart-green)"></i>Hadir</span><span><i style="background:#facc15;box-shadow:0 0 0 1px var(--chart-amber)"></i>Terlambat</span><span><i style="background:#f87171;box-shadow:0 0 0 1px var(--chart-red)"></i>Alpha</span></div>';
  }

  function trendStats() {
    const t = A().D.trend;
    const avg = (t.reduce(function (a, b) { return a + b.hadir; }, 0) / t.length).toFixed(1).replace(".", ",");
    const alpha = t.filter(function (d) { return d.alpha > 3; }).length;
    const late = t.filter(function (d) { return d.late > 4; }).length;
    return '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:16px">' +
      '<div class="m-stat"><strong>' + avg + '%</strong><span>rata-rata hadir</span></div>' +
      '<div class="m-stat"><strong>' + late + '</strong><span>hari terlambat tinggi</span></div>' +
      '<div class="m-stat"><strong>' + alpha + '</strong><span>hari alpha tinggi</span></div>' +
      "</div>";
  }

  // T10 Dashboard TU
  T.screens.T10 = {
    render: function () {
      const D = A().D;
      const s = D.summary;
      const pct = Math.round(s.present / s.students * 100);
      const isSupport = A().role === "super_admin";
      return T.pageHead({
        kicker: isSupport ? "Dukungan vendor · time-limited" : "Kamis, 3 Desember 2026 · Semester Ganjil",
        title: isSupport ? "Health dan lisensi sekolah" : "Selamat pagi, Bu Lina",
        sub: isSupport ? "Sesi dukungan read-only sampai 3 Des 2026, 17.00. Semua aktivitas dicatat di audit." : "Kesiapan sistem dan kehadiran hari ini. Data diperbarui 06.58 WIB.",
        actions: isSupport ? '<button class="btn" data-go="T9">' + T.icon("key") + 'Lisensi & backup</button><button class="btn btn-primary" data-go="T1">' + T.icon("lock") + "Aktivasi lisensi</button>" : '<button class="btn" data-go="T3">' + T.icon("upload") + 'Impor Dapodik</button><button class="btn btn-primary" data-go="T8">' + T.icon("download") + "Ekspor rekap</button>"
      }) +
        (isSupport ? '<div class="alert warn" style="margin-bottom:16px">' + T.icon("shield") + "<div><strong>Mode dukungan vendor</strong>Tidak ada akses tulis ke data harian. Perubahan konfigurasi dan aktivasi lisensi tercatat atas nama Vendor Support.</div></div>" : "") +
        '<div class="bento">' +
          '<div class="card span-3"><div class="card-title">Siswa aktif</div><div class="kpi">' + s.students + '</div><div class="card-sub">24 rombel, tahun ajaran ' + D.school.year + "</div></div>" +
          '<div class="card span-3"><div class="card-title">Hadir hari ini</div><div class="kpi">' + pct + '%</div><div class="delta good">' + T.icon("check") + s.present + " dari " + s.students + " siswa</div></div>" +
          '<div class="card span-3"><div class="card-title">Terlambat</div><div class="kpi">' + s.late + '</div><div class="delta warn">' + T.icon("clock") + "2 belum dicatat alasannya</div></div>" +
          '<div class="card span-3"><div class="card-title">Alpha atau bolos</div><div class="kpi">' + s.alpha + '</div><div class="delta bad">' + T.icon("alert") + "2 perlu tindak lanjut BK</div></div>" +

          '<div class="card span-8"><div class="card-head"><div><div class="card-title">Tren kehadiran 30 hari</div><h2>Stabil di atas 90 persen</h2></div><a class="card-link" href="#tu/T8" data-go="T8">Lihat rekap ' + T.icon("chevronRight") + "</a></div>" +
            dotMatrix() + legend() + trendStats() +
            '<p class="card-sub" style="margin-top:10px">Titik terisi menunjukkan proporsi hadir. Titik kuning dan merah menandai hari dengan keterlambatan atau alpha di atas ambang.</p></div>' +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Status sistem</div><h2>Semua layanan normal</h2><div class="card-sub">Antrean kiosk 0 · lisensi aktif</div></div>' + T.pill("AKTIF", "Online") + "</div>" +
            '<div class="stack">' +
              '<div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Server aplikasi</div><div class="cell-sub">LAN, latensi 8 ms</div></div><span class="tiny muted">Online</span></div>' +
              '<div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Rust biometric engine</div><div class="cell-sub">Rata-rata 42 ms per scan</div></div><span class="tiny muted">Siap</span></div>' +
              '<div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Backup harian</div><div class="cell-sub">' + D.school.lastBackup + " · lisensi 0842</div></div><span class=\"tiny muted\">23.00</span></div>" +
            "</div>" +
          "</div>" +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Cakupan wajah</div><h2>' + s.coverage + "%</h2></div>" + T.pill("PENDING", "18 perlu tinjau") + "</div>" +
            '<div class="progress"><span style="width:' + s.coverage + '%"></span></div>' +
            '<p class="card-sub" style="margin-top:8px">' + s.enrolled + " dari " + s.students + " siswa memiliki minimal satu embedding berkualitas baik.</p>" +
            '<button class="btn btn-block" style="margin-top:14px" data-go="T5">Tinjau enrollment</button></div>' +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Antrean tindakan</div><h2>3 kategori</h2></div></div>' +
            '<div class="stack">' +
              '<button class="list-row" style="border:0;background:none;text-align:left;padding:8px 0;cursor:pointer" data-go="W1"><span class="pill pending">2</span><div class="grow"><div class="cell-name">Izin menunggu verifikasi</div><div class="cell-sub">Wali Kelas XI IPA 2</div></div>' + T.icon("chevronRight") + "</button>" +
              '<button class="list-row" style="border:0;background:none;text-align:left;padding:8px 0;cursor:pointer" data-go="T3"><span class="pill pending">2</span><div class="grow"><div class="cell-name">Baris Dapodik gagal</div><div class="cell-sub">NISN duplikat dan kosong</div></div>' + T.icon("chevronRight") + "</button>" +
              '<button class="list-row" style="border:0;background:none;text-align:left;padding:8px 0;cursor:pointer" data-go="T5"><span class="pill pending">18</span><div class="grow"><div class="cell-name">Foto wajah perlu tinjau</div><div class="cell-sub">Buram atau wajah ganda</div></div>' + T.icon("chevronRight") + "</button>" +
            "</div></div>" +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Aktivitas gerbang</div><h2>5 scan terakhir</h2></div></div>' +
            '<div class="stack">' + D.gateLogs.slice(0, 4).map(function (g) {
              return '<div class="list-row">' + T.avatar(g.name, "sage") + '<div class="grow"><div class="cell-name">' + T.esc(g.name) + '</div><div class="cell-sub">' + T.esc(g.cls) + " · " + g.method + '</div></div><span class="tiny mono">' + g.time + "</span></div>";
            }).join("") + "</div></div>" +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Perlu perhatian</div><h3 style="margin-top:2px">Siswa dengan poin atau alpha tertinggi</h3></div><button class="btn btn-sm" data-go="B1">Buka radar BK</button></div>' +
            '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Siswa</th><th>Kelas</th><th>Poin</th><th>Alpha berturut</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
            D.radar.slice(0, 4).map(function (r) {
              return "<tr><td data-label=\"Siswa\" class=\"cell-primary\"><div class=\"cell-main\">" + T.avatar(r.name) + '<div><div class="cell-name">' + T.esc(r.name) + '</div><div class="cell-sub">' + T.esc(r.last) + "</div></div></div></td>" +
                '<td data-label="Kelas">' + T.esc(r.cls) + "</td><td data-label=\"Poin\">" + r.points + "</td><td data-label=\"Alpha\">" + r.alpha + " hari</td>" +
                '<td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-toast="Kasus diteruskan ke Guru BK." data-type="ok">Teruskan ke BK</button></td></tr>';
            }).join("") +
            "</tbody></table></div></div>" +
        "</div>";
    },
    init: function () {}
  };

  // T3 Import Dapodik
  T.screens.T3 = {
    render: function () {
      const st = A().import || (A().import = { file: null, progress: 0, done: false, running: false });
      const failed = A().D.importRows.filter(function (r) { return r.status !== "VALID"; }).length;
      let uploadBody = "";
      if (!st.file) {
        uploadBody = '<div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Unggah file Dapodik">' +
          '<span class="drop-icon">' + T.icon("upload") + "</span><strong>Letakkan file Dapodik di sini</strong>" +
          "<p>Format .xlsx atau .csv, maksimal 5 MB. Data siswa, guru, rombel, dan jadwal dibaca sekaligus.</p>" +
          '<button type="button" class="btn btn-sm btn-primary" style="margin-top:6px">Pilih file</button>' +
          '<input type="file" id="importFile" accept=".xlsx,.csv" hidden></div>';
      } else {
        uploadBody = '<div class="file-row">' + T.icon("file") + '<span class="grow"><span class="name">' + T.esc(st.file) + '</span><span class="cell-sub">Siap divalidasi sebelum impor</span></span>' +
          '<button class="btn btn-sm" data-import-reset>Ganti</button></div>';
        if (st.running || st.progress > 0) {
          uploadBody += '<div style="margin-top:14px"><div class="between" style="margin-bottom:6px"><span class="tiny">Memproses baris</span><span class="tiny mono" id="importPct">' + st.progress + "%</span></div><div class=\"progress\" id=\"importBar\"><span style=\"width:" + st.progress + '%"></span></div></div>';
        }
        if (!st.done) {
          uploadBody += '<div class="row" style="margin-top:16px"><button class="btn btn-primary" id="startImport"' + (st.running ? " disabled" : "") + ">" + T.icon("play") + (st.running ? "Memproses..." : "Mulai impor") + '</button><span class="hint">Validasi NISN dan NIP dilakukan otomatis.</span></div>';
        }
      }
      if (st.done) {
        uploadBody = '<div class="alert info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg><div><strong>Impor selesai: 4 dari 6 baris masuk</strong>' + failed + " baris perlu diperbaiki. Data yang valid sudah tersimpan.</div></div>" +
          '<div class="file-row" style="margin-top:12px">' + T.icon("file") + '<span class="grow"><span class="name">dapodik-semester-ganjil.xlsx</span><span class="cell-sub">Selesai diproses</span></span><span class="pill hadir">Selesai</span></div>' +
          '<div class="row" style="margin-top:16px"><button class="btn" data-import-failed>' + T.icon("download") + 'Unduh baris gagal</button><button class="btn btn-ghost" data-import-reset>Impor file lain</button></div>';
      }
      return T.pageHead({
        kicker: "Data master · Sumber tunggal",
        title: "Impor Dapodik",
        sub: "Buat akun siswa, guru, rombel, dan jadwal dari file Excel sekolah. Jangan input manual jika file Dapodik tersedia.",
        actions: '<button class="btn" data-import-template>' + T.icon("download") + 'Unduh template</button><button class="btn" data-go="T4">Lihat data master</button>'
      }) +
        '<div class="bento"><div class="card span-8"><div class="card-head"><div><h2>Unggah file</h2><p class="card-sub">Baris dengan NISN duplikat atau kosong tidak akan masuk.</p></div>' + T.pill("PENDING", "Wajib validasi") + "</div>" + uploadBody + "</div>" +
          '<div class="card span-4"><div class="card-head"><div><h2>Aturan impor</h2></div></div><ul class="list-clean">' +
          ["Format mengikuti ekspor Dapodik terbaru.", "NISN dan NIP menjadi kunci unik.", "Rombel dan jadwal dibuat bila belum ada.", "Kenaikan kelas dilakukan terpisah setelah impor.", "File tidak disimpan di server setelah diproses."].map(function (x) { return "<li class=\"row\" style=\"align-items:flex-start\"><span class=\"pill hadir\">" + T.icon("check") + "</span><span class=\"tiny\">" + x + "</span></li>"; }).join("") +
          '</ul><div class="hr"></div><div class="card-sub">Impor terakhir</div><div class="row" style="margin-top:6px">' + T.icon("history") + '<span class="tiny">2 Des 2026, 16.20 · 842 baris</span></div></div>' +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Pratinjau validasi</div><h3 style="margin-top:2px">6 baris pertama</h3></div><span class="pill pending">2 perlu perbaikan</span></div>' +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Baris</th><th>NISN</th><th>Nama</th><th>Kelas</th><th>Status</th></tr></thead><tbody>' +
          A().D.importRows.map(function (r) {
            return "<tr><td data-label=\"Baris\">" + r.row + '</td><td data-label="NISN" class="mono">' + (r.nisn || "kosong") + "</td><td data-label=\"Nama\" class=\"cell-name\">" + T.esc(r.name) + "</td><td data-label=\"Kelas\">" + T.esc(r.cls) + "</td><td data-label=\"Status\">" + T.pill(r.status) + "</td></tr>";
          }).join("") + "</tbody></table></div></div></div>";
    },
    init: function (root) {
      const st = A().import;
      const input = root.querySelector("#importFile");
      const drop = root.querySelector("#dropzone");
      function choose() { if (input) input.click(); }
      if (drop) {
        drop.addEventListener("click", choose);
        drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } });
        drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("drag"); });
        drop.addEventListener("dragleave", function () { drop.classList.remove("drag"); });
        drop.addEventListener("drop", function (e) {
          e.preventDefault();
          drop.classList.remove("drag");
          if (e.dataTransfer.files[0]) { st.file = e.dataTransfer.files[0].name; T.refresh(); }
        });
      }
      if (input) input.addEventListener("change", function () {
        if (input.files[0]) { st.file = input.files[0].name; st.progress = 0; st.done = false; T.refresh(); }
      });
      const start = root.querySelector("#startImport");
      if (start) start.addEventListener("click", function () {
        st.running = true;
        st.progress = 0;
        start.disabled = true;
        start.textContent = "Memproses...";
        const bar = root.querySelector("#importBar span");
        const pct = root.querySelector("#importPct");
        const timer = setInterval(function () {
          st.progress = Math.min(100, st.progress + 12);
          if (bar) bar.style.width = st.progress + "%";
          if (pct) pct.textContent = st.progress + "%";
          if (st.progress >= 100) {
            clearInterval(timer);
            st.running = false;
            st.done = true;
            T.refresh();
            T.toast("Impor selesai. 4 baris masuk, 2 gagal.", "ok");
          }
        }, 130);
      });
      root.querySelectorAll("[data-import-reset]").forEach(function (b) {
        b.addEventListener("click", function () { st.file = null; st.progress = 0; st.done = false; st.running = false; T.refresh(); });
      });
      root.querySelectorAll("[data-import-template]").forEach(function (b) {
        b.addEventListener("click", function () {
          T.download("template-dapodik.csv", "nisn,nama,jenis_kelamin,kelas,nip\n0078123456,Budi Santoso,L,XI IPA 2,\n", "text/csv");
          T.toast("Template diunduh.", "ok");
        });
      });
      root.querySelectorAll("[data-import-failed]").forEach(function (b) {
        b.addEventListener("click", function () {
          const rows = A().D.importRows.filter(function (r) { return r.status !== "VALID"; });
          T.download("baris-gagal.csv", "baris,nisn,nama,kelas,status\n" + rows.map(function (r) { return [r.row, r.nisn, r.name, r.cls, r.status].join(","); }).join("\n"), "text/csv");
          T.toast("Baris gagal diunduh.", "ok");
        });
      });
    }
  };

  // T4 Data Master
  function t4Timetable() {
    return A().D.timetable || [];
  }

  function t4Conflicts(rows) {
    const map = {};
    rows.forEach(function (a) {
      rows.forEach(function (b) {
        if (a.id !== b.id && a.day === b.day && a.jpStart === b.jpStart && (a.teacher === b.teacher || a.cls === b.cls)) map[a.id] = b;
      });
    });
    return map;
  }

  function t4TeacherLoad(name) {
    return t4Timetable().filter(function (r) { return r.teacher === name; }).reduce(function (sum, r) {
      return sum + (r.jpEnd - r.jpStart + 1);
    }, 0);
  }

  function t4Subject(name) {
    const map = {
      Matematika: { code: "MAT", tone: "lime" },
      "Bahasa Indonesia": { code: "BIN", tone: "sage" },
      Biologi: { code: "BIO", tone: "amber" },
      Fisika: { code: "FIS", tone: "neutral" },
      Sejarah: { code: "SEJ", tone: "coral" },
      PJOK: { code: "PJOK", tone: "neutral" },
      "Bimbingan Konseling": { code: "BK", tone: "sage" }
    };
    return map[name] || { code: String(name || "?").slice(0, 3).toUpperCase(), tone: "neutral" };
  }

  const T4_JP = {
    "1-2": { start: 1, end: 2, time: "07.00 - 08.20" },
    "3-4": { start: 3, end: 4, time: "08.30 - 09.50" },
    "5-6": { start: 5, end: 6, time: "10.10 - 11.30" },
    "7-8": { start: 7, end: 8, time: "12.30 - 13.50" }
  };

  T.screens.T4 = {
    render: function () {
      const D = A().D;
      const tab = A().masterTab || "siswa";
      const tt = t4Timetable();
      const conflicts = t4Conflicts(tt);
      const tabs = [["siswa", "Siswa", D.students.length], ["guru", "Guru", D.teachers.length], ["rombel", "Rombel", D.classes.length], ["mapel", "Mapel", (D.subjects || []).length], ["jadwal", "Jadwal", tt.length]];
      const subjects = D.subjects || [];
      const activeStudents = D.students.filter(function (s) { return s.active !== false; });
      const hadir = activeStudents.filter(function (s) { return s.status === "HADIR"; }).length;
      const telat = activeStudents.filter(function (s) { return s.status === "TERLAMBAT"; }).length;
      const alpha = activeStudents.filter(function (s) { return s.status === "ALPHA" || s.status === "BOLOS_JP"; }).length;
      const totalJp = tt.reduce(function (n, r) { return n + (r.jpEnd - r.jpStart + 1); }, 0);
      const teacherCount = Object.keys(tt.reduce(function (m, r) { m[r.teacher] = 1; return m; }, {})).length;
      const classCount = Object.keys(tt.reduce(function (m, r) { m[r.cls] = 1; return m; }, {})).length;
      const seenConflicts = {};
      let conflictPairs = 0;
      Object.keys(conflicts).forEach(function (id) {
        const other = conflicts[id].id;
        const key = [id, other].sort().join("|");
        if (!seenConflicts[key]) { seenConflicts[key] = 1; conflictPairs++; }
      });
      const stats = [];
      function stat(label, value, hint) {
        return '<div class="master-stat"><span class="master-stat-label">' + label + '</span><strong class="master-stat-value">' + value + '</strong><span class="master-stat-hint">' + hint + "</span></div>";
      }
      let content = "";
      let searchPlaceholder = "Cari nama, NISN, atau kelas";
      if (tab === "siswa") {
        stats.push(stat("Siswa", D.students.length, "record contoh"));
        stats.push(stat("Hadir hari ini", hadir, "dari " + activeStudents.length + " aktif"));
        stats.push(stat("Terlambat", telat, "perlu alasan"));
        stats.push(stat("Alpha / bolos", alpha, "perlu tindak lanjut"));
        const head = "<tr><th style=\"width:36px\"><input type=\"checkbox\" class=\"check\" id=\"checkAll\" aria-label=\"Pilih semua\"></th><th>Siswa</th><th>Kelas</th><th>Status hari ini</th><th>Poin</th><th style=\"text-align:right\">Aksi</th></tr>";
        const body = D.students.map(function (s) {
          const inactive = s.active === false;
          return '<tr data-id="' + s.id + '" data-search="' + T.esc(s.name + " " + s.nisn + " " + s.cls) + '">' +
            '<td data-label="Pilih"><input type="checkbox" class="check row-check" value="' + s.id + '" aria-label="Pilih ' + T.esc(s.name) + '"></td>' +
            '<td class="cell-primary" data-label="Siswa"><div class="cell-main">' + T.avatar(s.name, inactive ? "" : "sage") + '<div><div class="cell-name">' + T.esc(s.name) + (inactive ? ' <span class="pill neutral">Nonaktif</span>' : "") + '</div><div class="cell-sub mono">NISN ' + s.nisn + "</div></div></div></td>" +
            '<td data-label="Kelas">' + T.esc(s.cls) + "</td>" +
            '<td data-label="Status">' + (inactive ? T.pill("NEUTRAL", "Nonaktif") : T.pill(s.status)) + "</td>" +
            '<td data-label="Poin">' + s.points + "</td>" +
            '<td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-detail="' + s.id + '">Detail</button></td></tr>';
        }).join("");
        content = '<div class="table-wrap"><div class="between master-table-head"><div><div class="card-title">Daftar siswa</div><span class="tiny muted">Data contoh, bukan data sekolah sebenarnya</span></div><span class="pill neutral">2500+ target</span></div><div class="table-scroll"><table class="table responsive-table"><thead>' + head + "</thead><tbody id=\"masterBody\">" + body + "</tbody></table></div>" +
          '<div class="empty" id="masterEmpty" hidden><span class="empty-icon">' + T.icon("search") + "</span><strong>Tidak ada hasil</strong><p>Ubah kata kunci atau filter. Data lain tetap aman.</p></div></div>" +
          '<div class="between bulk-bar" id="bulkBar" hidden style="padding:12px 16px;border-top:1px solid var(--line);background:var(--surface-muted)"><span class="tiny"><strong id="bulkCount">0</strong> dipilih</span><div class="row"><button class="btn btn-sm" id="bulkExport">Ekspor terpilih</button><button class="btn btn-sm btn-danger" id="bulkDeactivate">Nonaktifkan</button></div></div>';
      } else if (tab === "guru") {
        searchPlaceholder = "Cari nama, NIP, atau mapel";
        const withSchedule = D.teachers.filter(function (t) { return t4TeacherLoad(t.name) > 0; }).length;
        stats.push(stat("Guru & staf", D.teachers.length, "akun aktif"));
        stats.push(stat("Mengajar", withSchedule, "punya slot JP"));
        stats.push(stat("Total JP", totalJp, "per minggu"));
        stats.push(stat("Tanpa jadwal", D.teachers.length - withSchedule, "perlu dicek"));
        content = '<div class="entity-grid" id="masterBody">' + D.teachers.map(function (t) {
          const load = t4TeacherLoad(t.name);
          const tone = t.role === "Kepala Sekolah" ? "amber" : "lime";
          return '<article class="entity-card master-card" data-search="' + T.esc(t.name + " " + t.nip + " " + t.subject + " " + t.role) + '">' +
            '<div class="entity-top"><div class="cell-main">' + T.avatar(t.name, tone) + '<div><div class="entity-name">' + T.esc(t.name) + '</div><div class="entity-sub mono">NIP ' + t.nip + "</div></div></div>" + T.pill("AKTIF", t.status) + "</div>" +
            '<div class="entity-meta"><span>' + T.esc(t.subject) + "</span><span>" + T.esc(t.role) + "</span></div>" +
            '<div class="entity-load"><div class="between"><span class="entity-load-label">Beban mengajar</span><strong>' + load + ' JP</strong></div><div class="entity-bar"><span style="width:' + Math.min(100, load / 24 * 100) + '%"></span></div></div>' +
            '<div class="entity-foot"><span class="tiny muted">' + (load ? "Jadwal mingguan aktif" : "Belum ada slot jadwal") + '</span><button class="btn btn-sm" data-toast="Form edit guru disimulasikan.">Edit</button></div></article>';
        }).join("") + "</div>" +
          '<div class="empty" id="masterEmpty" hidden><span class="empty-icon">' + T.icon("search") + '</span><strong>Tidak ada guru</strong><p>Ubah kata kunci pencarian.</p></div>';
      } else if (tab === "rombel") {
        searchPlaceholder = "Cari rombel atau wali kelas";
        const totalStudents = D.classes.reduce(function (n, c) { return n + c.count; }, 0);
        stats.push(stat("Rombel", D.classes.length, "kelas aktif"));
        stats.push(stat("Siswa", totalStudents, "di semua rombel"));
        stats.push(stat("Rata-rata", Math.round(totalStudents / D.classes.length), "siswa per rombel"));
        stats.push(stat("Wali terisi", D.classes.filter(function (c) { return c.homeroom; }).length + "/" + D.classes.length, "rombel"));
        content = '<div class="entity-grid" id="masterBody">' + D.classes.map(function (c) {
          const fill = Math.min(100, Math.round(c.count / 36 * 100));
          return '<article class="entity-card class-card master-card" data-search="' + T.esc(c.name + " " + c.homeroom + " " + c.room) + '">' +
            '<div class="entity-top"><div><div class="entity-kicker">Rombel</div><div class="class-title">' + T.esc(c.name) + '</div><div class="entity-sub">Tingkat ' + c.grade + '</div></div><span class="class-room">' + T.esc(c.room) + "</span></div>" +
            '<div class="class-metrics"><div><strong>' + c.count + '</strong><span>siswa</span></div><div><strong>' + fill + '%</strong><span>kapasitas</span></div></div>' +
            '<div class="entity-bar class-bar"><span style="width:' + fill + '%"></span></div>' +
            '<div class="entity-foot"><span class="tiny">Wali <strong>' + T.esc(c.homeroom) + '</strong></span><button class="btn btn-sm" data-toast="Form edit rombel disimulasikan.">Edit</button></div></article>';
        }).join("") + "</div>" +
          '<div class="empty" id="masterEmpty" hidden><span class="empty-icon">' + T.icon("search") + '</span><strong>Tidak ada rombel</strong><p>Ubah kata kunci pencarian.</p></div>';
      } else if (tab === "mapel") {
        searchPlaceholder = "Cari mapel atau guru pengampu";
        stats.push(stat("Mapel", subjects.length, "Kurikulum Merdeka"));
        stats.push(stat("Total JP", subjects.reduce(function (n, s) { return n + s.jp; }, 0), "per minggu"));
        stats.push(stat("Guru pengampu", teacherCount, "guru mapel"));
        stats.push(stat("Kelas", classCount, "terjadwal"));
        content = '<div class="entity-grid" id="masterBody">' + subjects.map(function (s) {
          const meta = t4Subject(s.name);
          return '<article class="entity-card subject-card master-card" data-search="' + T.esc(s.name + " " + s.teacher) + '">' +
            '<div class="entity-top"><span class="subject-mark ' + meta.tone + '">' + meta.code + '</span><span class="pill neutral">' + s.jp + " JP</span></div>" +
            '<div class="subject-name">' + T.esc(s.name) + "</div><div class=\"entity-sub\">" + T.esc(s.teacher) + "</div>" +
            '<div class="subject-facts"><span>' + s.classes + " kelas</span><span>Kurikulum Merdeka</span></div>" +
            '<div class="entity-foot"><span class="tiny muted">Guru pengampu</span><button class="btn btn-sm" data-toast="Form edit mapel disimulasikan.">Edit</button></div></article>';
        }).join("") + "</div>" +
          '<div class="empty" id="masterEmpty" hidden><span class="empty-icon">' + T.icon("search") + '</span><strong>Tidak ada mapel</strong><p>Ubah kata kunci pencarian.</p></div>';
      } else {
        const onlyConflict = !!A().scheduleConflictOnly;
        const classFilter = A().scheduleClass || "all";
        const teacherFilter = A().scheduleTeacher || "all";
        const view = A().scheduleView || (window.matchMedia("(max-width: 760px)").matches ? "list" : "board");
        const selectedId = A().scheduleSelected;
        const filtered = tt.filter(function (r) {
          if (classFilter !== "all" && r.cls !== classFilter) return false;
          if (teacherFilter !== "all" && r.teacher !== teacherFilter) return false;
          if (onlyConflict && !conflicts[r.id]) return false;
          return true;
        });
        const selected = tt.find(function (r) { return r.id === selectedId; });
        const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
        stats.push(stat("Slot", tt.length, "per minggu"));
        stats.push(stat("Guru", teacherCount, "terjadwal"));
        stats.push(stat("Kelas", classCount, "terjadwal"));
        stats.push(stat("Bentrok", conflictPairs, "guru / kelas"));
        function scheduleCard(r) {
          const meta = t4Subject(r.subject);
          const conflict = conflicts[r.id];
          return '<button type="button" class="schedule-card ' + (conflict ? "is-conflict" : "") + (r.id === selectedId ? " selected" : "") + '" data-slot="' + r.id + '" aria-pressed="' + (r.id === selectedId) + '" data-search="' + T.esc(r.day + " " + r.cls + " " + r.subject + " " + r.teacher + " " + r.room) + '">' +
            '<span class="schedule-card-top"><span class="schedule-time">' + T.esc(r.time) + "</span>" + (conflict ? '<span class="conflict-flag">Bentrok</span>' : "") + "</span>" +
            '<span class="schedule-subject"><span class="subject-dot ' + meta.tone + '"></span>' + T.esc(r.subject) + "</span>" +
            '<span class="schedule-class">' + T.esc(r.cls) + " · JP " + r.jpStart + "-" + r.jpEnd + "</span>" +
            '<span class="schedule-meta">' + T.esc(r.teacher) + " · " + T.esc(r.room) + "</span></button>";
        }
        const board = '<div class="schedule-board-scroll"><div class="schedule-board">' + days.map(function (day) {
          const rows = filtered.filter(function (r) { return r.day === day; });
          return '<section class="schedule-day"><header class="schedule-day-head"><strong>' + day + '</strong><span class="tiny muted">' + rows.length + " slot</span></header><div class=\"schedule-day-body\">" + (rows.length ? rows.map(scheduleCard).join("") : '<div class="schedule-slot-empty">Tidak ada JP</div>') + "</div></section>";
        }).join("") + "</div></div>";
        const list = '<div class="schedule-list">' + days.map(function (day) {
          const rows = filtered.filter(function (r) { return r.day === day; });
          if (!rows.length) return "";
          return '<div class="schedule-list-day"><div class="schedule-list-head">' + day + "</div>" + rows.map(function (r) {
            const meta = t4Subject(r.subject);
            return '<button type="button" class="schedule-row ' + (conflicts[r.id] ? "is-conflict" : "") + (r.id === selectedId ? " selected" : "") + '" data-slot="' + r.id + '" aria-pressed="' + (r.id === selectedId) + '" data-search="' + T.esc(r.day + " " + r.cls + " " + r.subject + " " + r.teacher + " " + r.room) + '"><span class="schedule-row-time">' + T.esc(r.time) + '</span><span class="schedule-row-main"><span class="schedule-subject"><span class="subject-dot ' + meta.tone + '"></span>' + T.esc(r.subject) + '</span><span class="tiny muted">' + T.esc(r.cls) + " · " + T.esc(r.teacher) + '</span></span><span class="schedule-row-room">' + T.esc(r.room) + "</span></button>";
          }).join("") + "</div>";
        }).join("") + "</div>";
        const selectedConflict = selected && conflicts[selected.id];
        const side = selected ? '<div class="schedule-side-kicker">Slot terpilih</div><div class="schedule-side-title">' + T.esc(selected.subject) + '</div><div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px"><span class="pill neutral">' + T.esc(selected.day) + '</span><span class="pill neutral">JP ' + selected.jpStart + "-" + selected.jpEnd + '</span><span class="pill neutral">' + T.esc(selected.time) + "</span></div>" +
          '<dl class="schedule-detail"><div><dt>Kelas</dt><dd>' + T.esc(selected.cls) + '</dd></div><div><dt>Guru</dt><dd>' + T.esc(selected.teacher) + '</dd></div><div><dt>Ruang</dt><dd>' + T.esc(selected.room) + "</dd></div></dl>" +
          (selectedConflict ? '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Bentrok jadwal</strong>' + T.esc(selectedConflict.teacher) + " juga mengajar " + T.esc(selectedConflict.cls) + " pada " + T.esc(selectedConflict.day) + " JP " + selectedConflict.jpStart + "-" + selectedConflict.jpEnd + ".</div></div>" : "") +
          '<div class="row" style="margin-top:14px"><button class="btn btn-sm" id="editSlot">Edit slot</button><button class="btn btn-sm" data-toast="Kelas dibuka di Data Master.">Lihat kelas</button></div>' :
          '<div class="schedule-side-kicker">Minggu ini</div><div class="schedule-side-title">' + tt.length + ' slot</div><p class="tiny muted" style="margin-bottom:14px">Pilih kartu untuk melihat detail, guru, dan ruang. Slot bentrok ditandai amber.</p><div class="schedule-legend"><span><i class="subject-dot lime"></i>Matematika</span><span><i class="subject-dot sage"></i>Bahasa</span><span><i class="subject-dot amber"></i>Biologi</span><span><i class="subject-dot coral"></i>Sejarah</span></div>';
        const classOptions = Object.keys(tt.reduce(function (m, r) { m[r.cls] = 1; return m; }, {})).sort();
        const teacherOptions = Object.keys(tt.reduce(function (m, r) { m[r.teacher] = 1; return m; }, {})).sort();
        const noSlots = '<div class="empty"><span class="empty-icon">' + T.icon("search") + '</span><strong>Tidak ada slot</strong><p>Ubah filter kelas atau guru.</p></div>';
        const noSearch = '<div class="empty" id="scheduleSearchEmpty" hidden><span class="empty-icon">' + T.icon("search") + '</span><strong>Tidak ada hasil</strong><p>Ubah kata kunci pencarian.</p></div>';
        content = '<div class="schedule-wrap"><div class="schedule-toolbar"><div class="schedule-filters">' +
          '<select class="select" id="scheduleClass" aria-label="Filter kelas"><option value="all">Semua kelas</option>' + classOptions.map(function (c) { return '<option value="' + T.esc(c) + '"' + (classFilter === c ? " selected" : "") + ">" + T.esc(c) + "</option>"; }).join("") + "</select>" +
          '<select class="select" id="scheduleTeacher" aria-label="Filter guru"><option value="all">Semua guru</option>' + teacherOptions.map(function (t) { return '<option value="' + T.esc(t) + '"' + (teacherFilter === t ? " selected" : "") + ">" + T.esc(t) + "</option>"; }).join("") + "</select>" +
          '<div class="search">' + T.icon("search") + '<input class="input" id="scheduleSearch" placeholder="Cari kelas, mapel, atau guru" aria-label="Cari jadwal"></div>' +
          '</div><div class="row schedule-actions"><button class="chip ' + (onlyConflict ? "active" : "") + '" id="scheduleConflict" aria-pressed="' + onlyConflict + '">Bentrok <span>' + conflictPairs + '</span></button><div class="segmented" role="group" aria-label="Tampilan jadwal"><button class="segment ' + (view === "board" ? "active" : "") + '" data-schedule-view="board" aria-pressed="' + (view === "board") + '">Papan</button><button class="segment ' + (view === "list" ? "active" : "") + '" data-schedule-view="list" aria-pressed="' + (view === "list") + '">Daftar</button></div></div></div>' +
          '<div class="schedule-layout"><div class="schedule-surface">' + (filtered.length ? (view === "list" ? list : board) : noSlots) + noSearch + '</div><aside class="schedule-side">' + side + "</aside></div></div>";
      }
      const actions = [];
      if (tab === "siswa") {
        actions.push('<button class="btn" id="promoteBtn">' + T.icon("arrowRight") + 'Kenaikan kelas</button>');
        actions.push('<button class="btn btn-primary" id="addMaster">' + T.icon("plus") + "Tambah siswa</button>");
      } else if (tab === "guru" || tab === "rombel" || tab === "mapel") {
        actions.push('<button class="btn btn-primary" id="addMaster">' + T.icon("plus") + "Tambah " + (tab === "guru" ? "guru" : tab === "rombel" ? "rombel" : "mapel") + "</button>");
      } else if (tab === "jadwal") {
        actions.push('<button class="btn" id="exportSchedule">' + T.icon("download") + 'Ekspor CSV</button>');
        actions.push('<button class="btn btn-primary" id="addSlot">' + T.icon("plus") + "Tambah slot</button>");
      }
      return T.pageHead({
        kicker: "Data master · T4",
        title: "Data master sekolah",
        sub: "Siswa, guru, rombel, mapel, dan jadwal dalam satu workspace. Nonaktifkan data; jangan hapus riwayat.",
        actions: actions.join("")
      }) +
        '<div class="master-toolbar"><div class="tabs" role="tablist">' +
        tabs.map(function (t) { return '<button class="tab ' + (tab === t[0] ? "active" : "") + '" data-tab="' + t[0] + '" role="tab" aria-selected="' + (tab === t[0]) + '">' + t[1] + " <span class=\"tiny muted\">" + t[2] + "</span></button>"; }).join("") +
        '</div>' + (tab === "jadwal" ? '<span class="master-toolbar-note">Papan mingguan · 5 hari</span>' : '<div class="search">' + T.icon("search") + '<input class="input" id="masterSearch" placeholder="' + searchPlaceholder + '" aria-label="Cari data"></div>') + '</div>' +
        '<div class="master-stats">' + stats.join("") + "</div>" + content;
    },
    init: function (root) {
      const D = A().D;
      root.querySelectorAll("[data-tab]").forEach(function (b) {
        b.addEventListener("click", function () { A().masterTab = b.dataset.tab; T.refresh(); });
      });
      const search = root.querySelector("#masterSearch");
      if (search) search.addEventListener("input", function () {
        const q = search.value.toLowerCase().trim();
        let visible = 0;
        root.querySelectorAll("#masterBody tr, #masterBody .master-card").forEach(function (el) {
          const ok = (el.dataset.search || "").toLowerCase().indexOf(q) > -1;
          el.hidden = !ok;
          if (ok) visible++;
        });
        const empty = root.querySelector("#masterEmpty");
        if (empty) empty.hidden = visible > 0;
      });
      const checkAll = root.querySelector("#checkAll");
      if (checkAll) checkAll.addEventListener("change", function () {
        root.querySelectorAll(".row-check").forEach(function (c) { c.checked = checkAll.checked; c.dispatchEvent(new Event("change", { bubbles: true })); });
      });
      root.querySelectorAll(".row-check").forEach(function (c) {
        c.addEventListener("change", function () {
          c.closest("tr").classList.toggle("row-selected", c.checked);
          const n = root.querySelectorAll(".row-check:checked").length;
          const bar = root.querySelector("#bulkBar");
          if (bar) { bar.hidden = n === 0; }
          const count = root.querySelector("#bulkCount");
          if (count) count.textContent = n;
        });
      });
      root.querySelectorAll("[data-detail]").forEach(function (b) {
        b.addEventListener("click", function () {
          const s = D.students.find(function (x) { return x.id === b.dataset.detail; });
          if (!s) return;
          T.modal({
            title: s.name,
            sub: "NISN " + s.nisn + " · " + s.cls,
            body: '<div class="row" style="gap:16px;margin-bottom:16px">' + T.avatar(s.name, "lime", "lg") + '<div><div class="cell-name">Status hari ini</div><div style="margin-top:4px">' + T.pill(s.status) + "</div></div><div style=\"margin-left:auto;text-align:right\"><div class=\"cell-name\">Poin</div><div class=\"kpi-md\" style=\"font-size:32px\">" + s.points + "</div></div></div>" +
              '<div class="form-grid"><div><div class="tiny muted">Kehadiran 30 hari</div><strong>28 hari</strong></div><div><div class="tiny muted">Terlambat</div><strong>1 hari</strong></div><div><div class="tiny muted">Alpha</div><strong>1 hari</strong></div><div><div class="tiny muted">Gate pass aktif</div><strong>Tidak ada</strong></div>' + (["tu", "kepsek", "wali"].indexOf(A().role) > -1 ? '<div><div class="tiny muted">Consent biometrik</div><strong>Aktif</strong></div>' : "") + '<div><div class="tiny muted">Foto siswa</div><strong>Tersedia</strong></div></div>' +
              '<div class="alert info" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Riwayat lengkap ada di layar perwalian</strong>Wali kelas melihat timeline gerbang, JP, dan poin tanpa berpindah aplikasi.</div></div>',
            footer: '<button class="btn" data-close>Tutup</button><button class="btn" data-toast="Riwayat siswa dibuka di layar perwalian.">Lihat riwayat</button>'
          });
        });
      });
      const add = root.querySelector("#addMaster");
      if (add) add.addEventListener("click", function () {
        const tabNow = A().masterTab || "siswa";
        if (tabNow === "guru") {
          const d = T.modal({
            title: "Tambah guru",
            sub: "Akun guru langsung aktif setelah disimpan.",
            body: '<div id="addError"></div><div class="form-grid"><div class="field full"><label for="newTeacher">Nama lengkap</label><input class="input" id="newTeacher" placeholder="Nama sesuai Dapodik"></div><div class="field"><label for="newNip">NIP</label><input class="input" id="newNip" inputmode="numeric" placeholder="18 digit"></div><div class="field"><label for="newSubject">Mata pelajaran</label><select class="select" id="newSubject"><option>Matematika</option><option>Bahasa Indonesia</option><option>Biologi</option><option>Fisika</option><option>Sejarah</option><option>PJOK</option></select></div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveTeacher">Simpan guru</button>'
          });
          d.querySelector("#saveTeacher").addEventListener("click", function () {
            const name = d.querySelector("#newTeacher").value.trim();
            const nip = d.querySelector("#newNip").value.trim();
            if (!name || !/^\d{8,20}$/.test(nip)) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Data belum valid</strong>Nama wajib diisi dan NIP harus 8 sampai 20 digit angka.</div></div>';
              return;
            }
            if (D.teachers.some(function (t) { return t.nip === nip; })) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>NIP sudah terdaftar</strong>Gunakan NIP unik.</div></div>';
              return;
            }
            D.teachers.push({ id: "t" + Date.now(), nip: nip, name: name, subject: d.querySelector("#newSubject").value, role: "Guru Mapel", status: "Aktif" });
            d.close();
            T.refresh();
            T.toast("Guru baru ditambahkan.", "ok");
          });
          return;
        }
        if (tabNow === "rombel") {
          const d = T.modal({
            title: "Tambah rombel",
            sub: "Wali kelas dapat diubah setelah rombel dibuat.",
            body: '<div id="addError"></div><div class="form-grid"><div class="field full"><label for="newRombel">Nama rombel</label><input class="input" id="newRombel" placeholder="Contoh: X IPA 4"></div><div class="field"><label for="newGrade">Tingkat</label><select class="select" id="newGrade"><option>X</option><option>XI</option><option>XII</option></select></div><div class="field"><label for="newHomeroom">Wali kelas</label><select class="select" id="newHomeroom">' + D.teachers.map(function (t) { return "<option>" + T.esc(t.name) + "</option>"; }).join("") + '</select></div><div class="field"><label for="newCount">Jumlah siswa</label><input class="input" id="newCount" type="number" min="1" max="60" value="32"></div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveRombel">Simpan rombel</button>'
          });
          d.querySelector("#saveRombel").addEventListener("click", function () {
            const name = d.querySelector("#newRombel").value.trim();
            if (!name) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Nama rombel kosong</strong>Isi nama sesuai struktur sekolah.</div></div>';
              return;
            }
            if (D.classes.some(function (c) { return c.name === name; })) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Rombel sudah ada</strong>Gunakan nama lain.</div></div>';
              return;
            }
            D.classes.push({ id: "c" + Date.now(), name: name, grade: d.querySelector("#newGrade").value, homeroom: d.querySelector("#newHomeroom").value, count: Number(d.querySelector("#newCount").value) || 0, room: "-" });
            d.close();
            T.refresh();
            T.toast("Rombel baru ditambahkan.", "ok");
          });
          return;
        }
        if (tabNow === "mapel") {
          const d = T.modal({
            title: "Tambah mapel",
            sub: "Mapel baru langsung tersedia untuk penjadwalan.",
            body: '<div id="addError"></div><div class="form-grid"><div class="field full"><label for="newSubjectName">Nama mata pelajaran</label><input class="input" id="newSubjectName" placeholder="Contoh: Informatika"></div><div class="field"><label for="newSubjectTeacher">Guru pengampu</label><select class="select" id="newSubjectTeacher">' + D.teachers.filter(function (t) { return t.role !== "Operator TU"; }).map(function (t) { return "<option>" + T.esc(t.name) + "</option>"; }).join("") + '</select></div><div class="field"><label for="newSubjectJp">JP per minggu</label><input class="input" id="newSubjectJp" type="number" min="1" max="40" value="2"></div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveSubject">Simpan mapel</button>'
          });
          d.querySelector("#saveSubject").addEventListener("click", function () {
            const name = d.querySelector("#newSubjectName").value.trim();
            const teacher = d.querySelector("#newSubjectTeacher").value;
            const jp = Number(d.querySelector("#newSubjectJp").value);
            if (!name) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Nama mapel kosong</strong>Isi nama mata pelajaran.</div></div>';
              return;
            }
            if (D.subjects.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Mapel sudah ada</strong>Gunakan nama lain.</div></div>';
              return;
            }
            if (!jp || jp < 1 || jp > 40) {
              d.querySelector("#addError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>JP tidak valid</strong>Isi 1 sampai 40 JP per minggu.</div></div>';
              return;
            }
            D.subjects.push({ name: name, teacher: teacher, jp: jp, classes: 0, tone: "neutral" });
            d.close();
            T.refresh();
            T.toast("Mapel baru ditambahkan.", "ok");
          });
          return;
        }
        const d = T.modal({
          title: "Tambah siswa",
          sub: "Akun siswa langsung aktif setelah disimpan.",
          body: '<div id="addError"></div><div class="form-grid"><div class="field full"><label for="newName">Nama lengkap</label><input class="input" id="newName" placeholder="Nama sesuai Dapodik"></div>' +
            '<div class="field"><label for="newNisn">NISN</label><input class="input" id="newNisn" inputmode="numeric" placeholder="10 digit"></div>' +
            '<div class="field"><label for="newClass">Kelas</label><select class="select" id="newClass">' + D.classes.map(function (c) { return "<option>" + T.esc(c.name) + "</option>"; }).join("") + "</select></div></div>",
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveStudent">Simpan siswa</button>'
        });
        d.querySelector("#saveStudent").addEventListener("click", function () {
          const name = d.querySelector("#newName").value.trim();
          const nisn = d.querySelector("#newNisn").value.trim();
          const cls = d.querySelector("#newClass").value;
          const err = d.querySelector("#addError");
          if (!name || !/^\d{6,12}$/.test(nisn)) {
            err.innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Data belum valid</strong>Nama wajib diisi dan NISN harus 6 sampai 12 digit angka.</div></div>';
            return;
          }
          if (D.students.some(function (s) { return s.nisn === nisn; })) {
            err.innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>NISN sudah terdaftar</strong>Periksa data sebelum menyimpan. Gunakan NISN unik.</div></div>';
            return;
          }
          D.students.unshift({ id: "s" + Date.now(), nisn: nisn, name: name, cls: cls, grade: cls.slice(0, 2), initials: T.initials(name), status: "HADIR", gate: "06.50", points: 0, alphaStreak: 0, active: true });
          d.close();
          T.refresh();
          T.toast("Siswa baru ditambahkan ke data master.", "ok");
        });
      });
      const promote = root.querySelector("#promoteBtn");
      if (promote) promote.addEventListener("click", function () {
        T.modal({
          title: "Kenaikan kelas",
          sub: "Pratinjau sebelum menjalankan batch promote.",
          body: '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Perubahan massal</strong>Pastikan tahun ajaran baru sudah dibuat. Tindakan ini memindahkan seluruh siswa sesuai pemetaan.</div></div>' +
            '<div class="table-wrap" style="margin-top:14px"><table class="table"><thead><tr><th>Dari</th><th>Ke</th><th class="num">Siswa</th></tr></thead><tbody><tr><td>X</td><td>XI</td><td class="num">99</td></tr><tr><td>XI</td><td>XII</td><td class="num">94</td></tr><tr><td>XII</td><td>Lulus</td><td class="num">91</td></tr></tbody></table></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="runPromote">Jalankan promote</button>'
        }).querySelector("#runPromote").addEventListener("click", function () {
          T.toast("Batch promote demo dijalankan untuk 284 siswa.", "ok");
          document.querySelector("dialog.modal[open]").close();
        });
      });
      const bulkExport = root.querySelector("#bulkExport");
      if (bulkExport) bulkExport.addEventListener("click", function () {
        const ids = Array.from(root.querySelectorAll(".row-check:checked")).map(function (c) { return c.value; });
        const rows = D.students.filter(function (s) { return ids.indexOf(s.id) > -1; });
        if (!rows.length) { T.toast("Pilih siswa terlebih dahulu.", "err"); return; }
        T.download("siswa-terpilih.csv", "nisn,nama,kelas\n" + rows.map(function (s) { return [s.nisn, s.name, s.cls].join(","); }).join("\n"), "text/csv");
        T.toast(rows.length + " baris diekspor.", "ok");
      });
      const bulkDeactivate = root.querySelector("#bulkDeactivate");
      if (bulkDeactivate) bulkDeactivate.addEventListener("click", function () {
        const ids = Array.from(root.querySelectorAll(".row-check:checked")).map(function (c) { return c.value; });
        if (!ids.length) { T.toast("Pilih siswa terlebih dahulu.", "err"); return; }
        T.modal({
          title: "Nonaktifkan " + ids.length + " siswa?",
          sub: "Riwayat kehadiran tetap tersimpan. Akun tidak bisa memakai QR sampai diaktifkan kembali.",
          body: '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Tindakan ini tidak menghapus data</strong>Hanya menonaktifkan akses siswa.</div></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="confirmDeactivate">Nonaktifkan</button>'
        }).querySelector("#confirmDeactivate").addEventListener("click", function () {
          D.students.forEach(function (s) { if (ids.indexOf(s.id) > -1) s.active = false; });
          document.querySelector("dialog.modal[open]").close();
          T.refresh();
          T.toast(ids.length + " siswa dinonaktifkan.", "ok");
        });
      });

      // T4 schedule workspace
      const scheduleRoot = root.querySelector(".schedule-wrap");
      if (scheduleRoot) {
        const classSelect = root.querySelector("#scheduleClass");
        if (classSelect) classSelect.addEventListener("change", function () {
          A().scheduleClass = classSelect.value;
          T.refresh();
        });
        const teacherSelect = root.querySelector("#scheduleTeacher");
        if (teacherSelect) teacherSelect.addEventListener("change", function () {
          A().scheduleTeacher = teacherSelect.value;
          T.refresh();
        });
        const conflictToggle = root.querySelector("#scheduleConflict");
        if (conflictToggle) conflictToggle.addEventListener("click", function () {
          A().scheduleConflictOnly = !A().scheduleConflictOnly;
          T.refresh();
        });
        root.querySelectorAll("[data-schedule-view]").forEach(function (b) {
          b.addEventListener("click", function () {
            A().scheduleView = b.dataset.scheduleView;
            T.refresh();
          });
        });
        root.querySelectorAll("[data-slot]").forEach(function (b) {
          b.addEventListener("click", function () {
            A().scheduleSelected = b.dataset.slot;
            T.refresh();
          });
        });
        const scheduleSearch = root.querySelector("#scheduleSearch");
        if (scheduleSearch) scheduleSearch.addEventListener("input", function () {
          const q = scheduleSearch.value.toLowerCase().trim();
          let visible = 0;
          root.querySelectorAll(".schedule-card, .schedule-row").forEach(function (el) {
            const ok = (el.dataset.search || "").toLowerCase().indexOf(q) > -1;
            el.hidden = !ok;
            if (ok) visible++;
          });
          const empty = root.querySelector("#scheduleSearchEmpty");
          if (empty) empty.hidden = visible > 0;
        });
        const exportSchedule = root.querySelector("#exportSchedule");
        if (exportSchedule) exportSchedule.addEventListener("click", function () {
          const rows = t4Timetable();
          T.download("jadwal-mingguan.csv", "hari,jp,mulai,selesai,waktu,kelas,mapel,guru,ruang\n" + rows.map(function (r) {
            return [r.day, "JP " + r.jpStart + "-" + r.jpEnd, r.jpStart, r.jpEnd, r.time, r.cls, r.subject, r.teacher, r.room].join(",");
          }).join("\n"), "text/csv");
          T.toast(rows.length + " slot diekspor.", "ok");
        });

        function openSlot(slot) {
          let jpValue = "1-2";
          if (slot) {
            Object.keys(T4_JP).forEach(function (k) {
              if (T4_JP[k].start === slot.jpStart && T4_JP[k].end === slot.jpEnd) jpValue = k;
            });
          }
          const day = slot ? slot.day : "Senin";
          const cls = slot ? slot.cls : D.classes[0].name;
          const teacher = slot ? slot.teacher : D.teachers[0].name;
          const subject = slot ? slot.subject : "Matematika";
          const room = slot ? slot.room : "R-101";
          const d = T.modal({
            title: slot ? "Edit slot jadwal" : "Tambah slot jadwal",
            sub: slot ? "Perubahan dicek bentrok sebelum disimpan." : "Slot baru langsung masuk papan mingguan.",
            body: '<div id="slotError"></div><div class="form-grid">' +
              '<div class="field"><label for="slotDay">Hari</label><select class="select" id="slotDay">' + ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"].map(function (x) { return "<option" + (x === day ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></div>" +
              '<div class="field"><label for="slotJp">Jam pelajaran</label><select class="select" id="slotJp">' + Object.keys(T4_JP).map(function (k) { return '<option value="' + k + '"' + (k === jpValue ? " selected" : "") + ">JP " + k + " · " + T4_JP[k].time + "</option>"; }).join("") + "</select></div>" +
              '<div class="field"><label for="slotClass">Kelas</label><select class="select" id="slotClass">' + D.classes.map(function (c) { return '<option value="' + T.esc(c.name) + '"' + (c.name === cls ? " selected" : "") + ">" + T.esc(c.name) + "</option>"; }).join("") + "</select></div>" +
              '<div class="field"><label for="slotSubject">Mata pelajaran</label><select class="select" id="slotSubject">' + ["Matematika", "Bahasa Indonesia", "Biologi", "Fisika", "Sejarah", "PJOK", "Bimbingan Konseling"].map(function (x) { return '<option value="' + T.esc(x) + '"' + (x === subject ? " selected" : "") + ">" + T.esc(x) + "</option>"; }).join("") + "</select></div>" +
              '<div class="field"><label for="slotTeacher">Guru</label><select class="select" id="slotTeacher">' + D.teachers.map(function (t) { return '<option value="' + T.esc(t.name) + '"' + (t.name === teacher ? " selected" : "") + ">" + T.esc(t.name) + "</option>"; }).join("") + "</select></div>" +
              '<div class="field"><label for="slotRoom">Ruang</label><input class="input" id="slotRoom" value="' + T.esc(room) + '" placeholder="R-101"></div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveSlot">Simpan slot</button>'
          });
          d.querySelector("#saveSlot").addEventListener("click", function () {
            const dayVal = d.querySelector("#slotDay").value;
            const jp = T4_JP[d.querySelector("#slotJp").value];
            const clsVal = d.querySelector("#slotClass").value;
            const subjectVal = d.querySelector("#slotSubject").value;
            const teacherVal = d.querySelector("#slotTeacher").value;
            const roomVal = d.querySelector("#slotRoom").value.trim();
            const err = d.querySelector("#slotError");
            if (!roomVal) {
              err.innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Ruang kosong</strong>Isi ruang atau lokasi pembelajaran.</div></div>';
              return;
            }
            const clash = D.timetable.find(function (r) {
              return (!slot || r.id !== slot.id) && r.day === dayVal && r.jpStart === jp.start && (r.teacher === teacherVal || r.cls === clsVal);
            });
            if (clash) {
              err.innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Bentrok jadwal</strong>' + T.esc(clash.teacher) + " / " + T.esc(clash.cls) + " sudah memakai " + T.esc(clash.day) + " JP " + jp.start + "-" + jp.end + ".</div></div>";
              return;
            }
            if (slot) {
              slot.day = dayVal; slot.jpStart = jp.start; slot.jpEnd = jp.end; slot.time = jp.time; slot.cls = clsVal; slot.subject = subjectVal; slot.teacher = teacherVal; slot.room = roomVal;
            } else {
              const id = "tt" + Date.now();
              D.timetable.push({ id: id, day: dayVal, jpStart: jp.start, jpEnd: jp.end, time: jp.time, cls: clsVal, subject: subjectVal, teacher: teacherVal, room: roomVal });
              A().scheduleSelected = id;
              A().scheduleClass = clsVal;
              A().scheduleTeacher = "all";
              A().scheduleConflictOnly = false;
            }
            d.close();
            T.refresh();
            T.toast(slot ? "Slot diperbarui." : "Slot baru ditambahkan.", "ok");
          });
        }

        const addSlot = root.querySelector("#addSlot");
        if (addSlot) addSlot.addEventListener("click", function () { openSlot(null); });
        const editSlot = root.querySelector("#editSlot");
        if (editSlot) editSlot.addEventListener("click", function () {
          const current = t4Timetable().find(function (r) { return r.id === A().scheduleSelected; });
          if (current) openSlot(current);
        });
      }
    }
  };

  // T5 Enrollment
  T.screens.T5 = {
    render: function () {
      const D = A().D;
      const st = A().enroll || (A().enroll = { files: [], progress: 0, running: false });
      const rows = D.enrollmentRecent;
      return T.pageHead({
        kicker: "Biometrik · Batch enrollment",
        title: "Rekam wajah siswa",
        sub: "Ekstraksi vektor 128 dimensi berjalan di server. Foto buram, wajah ganda, atau consent hilang ditandai untuk ditinjau.",
        actions: '<button class="btn" data-go="T10">Kembali ke dashboard</button><button class="btn btn-primary" id="recordBtn">' + T.icon("camera") + "Rekam cepat</button>"
      }) +
        '<div class="bento">' +
          '<div class="card span-3"><div class="card-title">Sudah terdaftar</div><div class="kpi">812</div><div class="card-sub">dari 842 siswa</div></div>' +
          '<div class="card span-3"><div class="card-title">Kualitas baik</div><div class="kpi">96%</div><div class="delta good">' + T.icon("check") + "di atas ambang 0,80</div></div>" +
          '<div class="card span-3"><div class="card-title">Perlu tinjau</div><div class="kpi">18</div><div class="delta warn">' + T.icon("alert") + "buram atau wajah ganda</div></div>" +
          '<div class="card span-3"><div class="card-title">Latensi ekstraksi</div><div class="kpi">142<span style="font-size:24px"> ms</span></div><div class="card-sub">target di bawah 150 ms per foto</div></div>' +

          '<div class="card span-4"><div class="card-head"><div><h2>Rekam lewat webcam</h2><p class="card-sub">Siswa baru tanpa pas foto rapor.</p></div></div>' +
            '<div style="height:190px;border-radius:16px;background:linear-gradient(160deg,#243044,#0b1220);display:grid;place-items:center;position:relative;overflow:hidden">' +
            '<div style="width:110px;height:140px;border:2px solid var(--lime-strong);border-radius:46%;opacity:.85"></div>' +
            '<span class="tiny" style="position:absolute;bottom:10px;color:#cbd5e1">Pratinjau kamera, bukan rekaman asli</span></div>' +
            '<button class="btn btn-primary btn-block" style="margin-top:14px" id="recordBtn2">Rekam 3 detik</button>' +
            '<p class="hint" style="margin-top:6px">Wajah harus menghadap kamera, tanpa masker. Kualitas di bawah 0,80 akan ditandai.</p></div>' +

          '<div class="card span-8"><div class="card-head"><div><h2>Unggah folder pas foto</h2><p class="card-sub">Nama file sebaiknya memakai NISN agar cocok otomatis.</p></div><span class="pill info">JPG atau PNG</span></div>' +
            '<div class="alert warn" style="margin-bottom:12px">' + T.icon("lock") + "<div><strong>3 baris belum memiliki consent biometrik</strong>Baris tanpa consent aktif akan ditolak. Minta orang tua memberi consent lewat Portal Orang Tua.</div></div>" +
            '<div class="dropzone" id="enrollDrop" tabindex="0" role="button"><span class="drop-icon">' + T.icon("upload") + '</span><strong>Letakkan folder atau pilih beberapa foto</strong><p>Maksimal 500 file per proses. Setiap file diperiksa kualitasnya.</p><input type="file" id="enrollFiles" accept="image/*" multiple hidden></div>' +
            '<label class="checkbox-row" style="margin-top:12px"><input type="checkbox" id="consentCheck" checked> Saya memastikan consent biometrik aktif untuk seluruh siswa pada batch ini.</label>' +
            (st.files.length ? '<div class="stack" style="margin-top:12px">' + st.files.slice(0, 5).map(function (f, i) {
              return '<div class="file-row">' + T.icon("file") + '<span class="grow"><span class="name">' + T.esc(f) + '</span><span class="cell-sub">' + (i % 5 === 2 ? "Kualitas rendah, akan ditandai" : "Siap diproses") + "</span></span></div>";
            }).join("") + (st.files.length > 5 ? '<span class="hint">dan ' + (st.files.length - 5) + " file lainnya</span>" : "") + "</div>" +
              '<div class="row" style="margin-top:12px"><button class="btn btn-primary" id="processEnroll"' + (st.running ? " disabled" : "") + ">" + T.icon("play") + (st.running ? "Memproses..." : "Proses " + st.files.length + " foto") + '</button><button class="btn btn-ghost" id="clearEnroll">Batal</button></div>' : "") +
          "</div>" +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Hasil terakhir</div><h3 style="margin-top:2px">6 foto terakhir</h3></div><button class="btn btn-sm" id="reviewBtn">Tinjau 18 gagal</button></div>' +
            '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>File</th><th>Siswa</th><th>Kelas</th><th>Kualitas</th><th>Status</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
            rows.map(function (r) {
              return '<tr><td data-label="File" class="cell-primary"><div class="cell-main">' + T.icon("file") + '<span class="cell-name">' + T.esc(r.file) + "</span></div></td>" +
                '<td data-label="Siswa">' + T.esc(r.name) + '</td><td data-label="Kelas">' + T.esc(r.cls) + "</td>" +
                '<td data-label="Kualitas"><div class="row" style="gap:8px"><span class="mono tiny">' + (r.quality || 0).toFixed(2) + '</span><div class="progress" style="width:70px"><span style="width:' + Math.round((r.quality || 0) * 100) + '%"></span></div></div></td>' +
                '<td data-label="Status">' + T.pill(r.status) + '</td><td class="actions-cell" data-label="Aksi">' + (r.status === "OK" ? '<button class="btn btn-sm" data-toast="Embedding 128-d tersimpan di server.">Lihat</button>' : '<button class="btn btn-sm" data-retry="' + T.esc(r.name) + '">Rekam ulang</button>') + "</td></tr>";
            }).join("") + "</tbody></table></div></div></div>";
    },
    init: function (root) {
      const D = A().D;
      const st = A().enroll;
      function consentOk() {
        const c = root.querySelector("#consentCheck");
        if (c && !c.checked) {
          T.toast("Centang pernyataan consent sebelum enrollment.", "err");
          c.focus();
          return false;
        }
        return true;
      }
      const input = root.querySelector("#enrollFiles");
      const drop = root.querySelector("#enrollDrop");
      function choose() { if (input) input.click(); }
      if (drop) drop.addEventListener("click", choose);
      if (input) input.addEventListener("change", function () {
        st.files = Array.from(input.files).map(function (f) { return f.name; });
        T.refresh();
      });
      function record() {
        if (!consentOk()) return;
        const btn = root.querySelector("#recordBtn2") || root.querySelector("#recordBtn");
        if (!btn) return;
        let n = 3;
        btn.disabled = true;
        btn.textContent = "Merekam... " + n;
        const t = setInterval(function () {
          n--;
          if (n === 0) {
            clearInterval(t);
            D.enrollmentRecent.unshift({ file: "webcam-" + Date.now() + ".jpg", name: "Siswa baru", cls: "X IPA 1", quality: 0.93, status: "OK" });
            T.refresh();
            T.toast("Rekaman selesai. Embedding tersimpan.", "ok");
          } else {
            btn.textContent = "Merekam... " + n;
          }
        }, 1000);
      }
      root.querySelectorAll("#recordBtn, #recordBtn2").forEach(function (b) { b.addEventListener("click", record); });
      const processBtn = root.querySelector("#processEnroll");
      if (processBtn) processBtn.addEventListener("click", function () {
        if (!consentOk()) return;
        st.running = true;
        processBtn.disabled = true;
        processBtn.textContent = "Memproses...";
        setTimeout(function () {
          st.files.slice(0, 8).forEach(function (f, i) {
            const bad = i === 2 || i === 6;
            D.enrollmentRecent.unshift({ file: f, name: "File " + (i + 1), cls: "XI IPA 2", quality: bad ? 0.72 : 0.9, status: bad ? "BLUR" : "OK" });
          });
          st.files = [];
          st.running = false;
          T.refresh();
          T.toast("Batch selesai. 6 berhasil, 2 perlu tinjau.", "ok");
        }, 1200);
      });
      const clear = root.querySelector("#clearEnroll");
      if (clear) clear.addEventListener("click", function () { st.files = []; T.refresh(); });
      root.querySelectorAll("[data-retry]").forEach(function (b) {
        b.addEventListener("click", function () {
          T.modal({
            title: "Rekam ulang",
            sub: "Tahan wajah di dalam bingkai selama 3 detik.",
            body: '<div style="height:220px;border-radius:16px;background:#0f172a;display:grid;place-items:center"><div style="width:120px;height:150px;border:2px solid var(--lime-strong);border-radius:46%"></div></div><div class="progress" style="margin-top:14px"><span style="width:40%"></span></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="finishRetry">Selesaikan rekaman</button>'
          }).querySelector("#finishRetry").addEventListener("click", function () {
            const row = D.enrollmentRecent.find(function (r) { return r.name === b.dataset.retry; });
            if (row) { row.status = "OK"; row.quality = 0.91; }
            document.querySelector("dialog.modal[open]").close();
            T.refresh();
            T.toast("Rekaman ulang berhasil.", "ok");
          });
        });
      });
      const review = root.querySelector("#reviewBtn");
      if (review) review.addEventListener("click", function () {
        T.modal({
          title: "Foto perlu tinjau",
          sub: "18 foto gagal deteksi atau kualitas rendah.",
          wide: true,
          body: '<div class="alert warn" style="margin-bottom:12px">' + T.icon("alert") + "<div><strong>2 pasangan wajah mirip antar-siswa</strong>Periksa manual sebelum menyimpan embedding. Duplikat lintas siswa tidak diterima otomatis.</div></div><div class=\"stack\">" + D.enrollmentRecent.filter(function (r) { return r.status !== "OK"; }).map(function (r) {
            return '<div class="file-row">' + T.icon("alert") + '<span class="grow"><span class="name">' + T.esc(r.file) + '</span><span class="cell-sub">' + T.statusLabel(r.status) + " · kualitas " + (r.quality || 0).toFixed(2) + '</span></span><span class="pill ' + (r.status === "BLUR" ? "late" : "alpha") + '">' + T.statusLabel(r.status) + "</span></div>";
          }).join("") + "</div>",
          footer: '<button class="btn" data-close>Tutup</button><button class="btn btn-primary" data-toast="18 foto dimasukkan ke antrean rekam ulang.">Rekam ulang semua</button>'
        });
      });
    }
  };

  // T6 Calendar
  T.screens.T6 = {
    render: function () {
      const app = A();
      if (!app.calendar) {
        app.calendar = {
          "2026-12-01": { type: "Upacara", label: "Upacara bulanan", in: "06.30", late: "06.45", out: "14.00", note: "" },
          "2026-12-18": { type: "Jumat", label: "Pulang cepat", in: "06.45", late: "07.00", out: "11.30", note: "" },
          "2026-12-25": { type: "Libur", label: "Natal", in: "", late: "", out: "", note: "Libur nasional" }
        };
      }
      const cal = app.calendar;
      const first = new Date(2026, 11, 1);
      const start = first.getDay();
      const days = 31;
      let cells = "";
      for (let i = 0; i < start; i++) cells += '<div class="cal-day outside"></div>';
      for (let d = 1; d <= days; d++) {
        const key = "2026-12-" + String(d).padStart(2, "0");
        const o = cal[key];
        const cls = ["cal-day", d === 3 ? "today" : "", !o ? "normal" : o.type === "Libur" ? "holiday" : "special"].filter(Boolean).join(" ");
        cells += '<button type="button" class="' + cls + '" data-day="' + key + '"><span class="d">' + d + "</span>" +
          (o ? '<span class="tag ' + (o.type === "Libur" ? "holiday" : "special") + '">' + T.esc(o.label || o.type) + "</span>" : '<span class="tag normal">Normal</span>') +
          "</button>";
      }
      const overrides = Object.keys(cal).sort().map(function (k) {
        const o = cal[k];
        return '<div class="list-row"><div class="grow"><div class="cell-name">' + fmtDay(k) + " · " + T.esc(o.label || o.type) + '</div><div class="cell-sub">' + (o.type === "Libur" ? "Libur, tidak ada presensi" : "Masuk " + o.in + " · batas " + o.late + " · pulang " + o.out) + '</div></div><button class="btn btn-sm" data-day="' + k + '">Ubah</button></div>';
      }).join("");
      return T.pageHead({
        kicker: "Kalender akademik · Semester Ganjil",
        title: "Kalender dan shift jam",
        sub: "Override per tanggal tanpa merusak roster mingguan. Batas terlambat mengikuti jendela waktu hari itu.",
        actions: '<button class="btn" data-go="T10">Kembali</button><button class="btn btn-primary" id="addOverride">' + T.icon("plus") + "Tambah override</button>"
      }) +
        '<div class="bento"><div class="card span-8"><div class="cal-head"><div><h2>Desember 2026</h2><p class="card-sub">Klik tanggal untuk mengubah jendela waktu.</p></div><div class="row"><span class="pill info">3 Des, hari ini</span></div></div>' +
          '<div class="cal-grid"><div class="cal-dow">Sen</div><div class="cal-dow">Sel</div><div class="cal-dow">Rab</div><div class="cal-dow">Kam</div><div class="cal-dow">Jum</div><div class="cal-dow">Sab</div><div class="cal-dow">Min</div>' + cells + "</div>" +
          '<div class="cal-legend"><span><i style="background:#86efac"></i>Normal</span><span><i style="background:#fde047"></i>Khusus</span><span><i style="background:#fca5a5"></i>Libur</span></div></div>' +
          '<div class="card span-4"><div class="card-head"><div><h2>Override aktif</h2><p class="card-sub">' + Object.keys(cal).length + " tanggal diubah</p></div></div><div class=\"stack\">" + overrides + '</div><div class="alert info" style="margin-top:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Jadwal reguler tetap aman</strong>Override hanya berlaku pada tanggal yang dipilih.</div></div></div></div>';
    },
    init: function (root) {
      const cal = A().calendar;
      function openDay(key) {
        const o = cal[key] || { type: "Normal", label: "", in: "06.45", late: "07.00", out: "14.00", note: "" };
        const d = T.modal({
          title: fmtDay(key) + " 2026",
          sub: "Atur jenis hari dan jendela waktu. Kosongkan bila memakai jadwal reguler.",
          body: '<div id="calError"></div><div class="form-grid">' +
            '<div class="field full"><label for="calType">Jenis hari</label><select class="select" id="calType">' + ["Normal", "Upacara", "Jumat", "Ramadan", "Libur", "Ujian"].map(function (t) { return '<option ' + (o.type === t ? "selected" : "") + ">" + t + "</option>"; }).join("") + "</select></div>" +
            '<div class="field full"><label for="calLabel">Label</label><input class="input" id="calLabel" value="' + T.esc(o.label) + '" placeholder="Contoh: Upacara HUT sekolah"></div>' +
            '<div class="field"><label for="calIn">Jam masuk</label><input class="input" id="calIn" type="time" value="' + (o.in ? o.in.replace(".", ":") : "06:45") + '"></div>' +
            '<div class="field"><label for="calLate">Batas terlambat</label><input class="input" id="calLate" type="time" value="' + (o.late ? o.late.replace(".", ":") : "07:00") + '"></div>' +
            '<div class="field"><label for="calOut">Jam pulang</label><input class="input" id="calOut" type="time" value="' + (o.out ? o.out.replace(".", ":") : "14:00") + '"></div>' +
            '<div class="field"><label for="calNote">Catatan</label><input class="input" id="calNote" value="' + T.esc(o.note) + '" placeholder="Opsional"></div></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="delOverride">Hapus override</button><button class="btn btn-primary" id="saveOverride">Simpan</button>'
        });
        d.querySelector("#calType").addEventListener("change", function () {
          const libur = d.querySelector("#calType").value === "Libur";
          d.querySelectorAll("#calIn, #calLate, #calOut").forEach(function (i) { i.disabled = libur; });
        });
        d.querySelector("#saveOverride").addEventListener("click", function () {
          const type = d.querySelector("#calType").value;
          const label = d.querySelector("#calLabel").value.trim();
          const get = function (id) { return d.querySelector(id).value.replace(":", "."); };
          if (type !== "Libur" && (!label || !get("#calIn") || !get("#calLate") || !get("#calOut"))) {
            d.querySelector("#calError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Jendela waktu belum lengkap</strong>Isi label, jam masuk, batas terlambat, dan jam pulang.</div></div>';
            return;
          }
          cal[key] = { type: type, label: label || type, in: get("#calIn"), late: get("#calLate"), out: get("#calOut"), note: d.querySelector("#calNote").value.trim() };
          d.close();
          T.refresh();
          T.toast("Kalender " + fmtDay(key) + " diperbarui.", "ok");
        });
        d.querySelector("#delOverride").addEventListener("click", function () {
          delete cal[key];
          d.close();
          T.refresh();
          T.toast("Override dihapus. Tanggal kembali ke jadwal reguler.", "ok");
        });
      }
      root.querySelectorAll("[data-day]").forEach(function (b) { b.addEventListener("click", function () { openDay(b.dataset.day); }); });
      const add = root.querySelector("#addOverride");
      if (add) add.addEventListener("click", function () { openDay("2026-12-04"); });
    }
  };

  // T7 Inval
  T.screens.T7 = {
    render: function () {
      const D = A().D;
      return T.pageHead({
        kicker: "Operasional · Guru pengganti",
        title: "Penugasan Inval",
        sub: "Sesi JP tetap bisa dibuka saat guru mapel berhalangan. Akses pengganti dibatasi ke kelas dan jam tersebut.",
        actions: '<button class="btn" data-go="T10">Kembali ke dashboard</button>'
      }) +
        '<div class="bento"><div class="card span-5"><div class="card-head"><div><h2>Tugaskan pengganti</h2><p class="card-sub">Periksa konflik jadwal sebelum menyimpan.</p></div></div>' +
          '<div class="form-grid">' +
          '<div class="field full"><label for="ivDate">Tanggal</label><input class="input" type="date" id="ivDate" value="2026-12-03"></div>' +
          '<div class="field"><label for="ivAbsent">Guru berhalangan</label><select class="select" id="ivAbsent">' + D.teachers.map(function (t) { return "<option>" + T.esc(t.name) + "</option>"; }).join("") + "</select></div>" +
          '<div class="field"><label for="ivClass">Kelas</label><select class="select" id="ivClass">' + D.classes.map(function (c) { return "<option>" + T.esc(c.name) + "</option>"; }).join("") + "</select></div>" +
          '<div class="field"><label for="ivJp">Jam pelajaran</label><select class="select" id="ivJp"><option>JP 1-2</option><option>JP 3-4</option><option>JP 5-6</option><option>JP 7-8</option></select></div>' +
          '<div class="field"><label for="ivSub">Guru pengganti</label><select class="select" id="ivSub">' + D.teachers.map(function (t) { return "<option>" + T.esc(t.name) + "</option>"; }).join("") + "</select></div>" +
          '<div class="full" id="ivConflict"></div></div>' +
          '<div class="row" style="margin-top:16px"><button class="btn btn-primary" id="assignInval">' + T.icon("check") + 'Tugaskan</button><button class="btn btn-ghost" id="resetInval">Reset</button></div>' +
          '<div class="alert info" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Notifikasi otomatis</strong>Guru pengganti menerima pemberitahuan dan akses sementara ke sesi JP terkait.</div></div></div>' +

          '<div class="card span-7"><div class="card-head"><div><h2>Inval aktif hari ini</h2><p class="card-sub">Cabut akses jika guru asli sudah hadir.</p></div><span class="pill info">' + A().invals.length + " penugasan</span></div>" +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>JP</th><th>Kelas</th><th>Guru asli</th><th>Pengganti</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
          (A().invals.length ? A().invals.map(function (iv) {
            return '<tr><td data-label="JP" class="cell-primary"><div class="cell-name">' + iv.jp + '</div><div class="cell-sub">' + iv.date + "</div></td><td data-label=\"Kelas\">" + T.esc(iv.cls) + "</td><td data-label=\"Guru asli\">" + T.esc(iv.absent) + "</td><td data-label=\"Pengganti\">" + T.esc(iv.substitute) + '</td><td class="actions-cell" data-label="Aksi"><button class="btn btn-sm btn-danger" data-revoke="' + iv.id + '">Cabut</button></td></tr>';
          }).join("") : '<tr><td colspan="5">' + T.emptyState("swap", "Belum ada inval", "Semua sesi hari ini dipegang guru aslinya.") + "</td></tr>") +
          "</tbody></table></div></div></div>";
    },
    init: function (root) {
      const D = A().D;
      const sub = root.querySelector("#ivSub");
      const jp = root.querySelector("#ivJp");
      const conflict = root.querySelector("#ivConflict");
      const btn = root.querySelector("#assignInval");
      function check() {
        const same = sub.value === root.querySelector("#ivAbsent").value;
        const bad = same || (sub.value === "Ratna Kusuma" && jp.value === "JP 3-4");
        conflict.innerHTML = same ? '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Guru tidak boleh menggantikan dirinya</strong>Pilih guru lain yang tidak mengajar pada JP tersebut.</div></div>' : bad ? '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Konflik jadwal</strong>' + T.esc(sub.value) + " sudah mengajar JP 3-4 di XI IPA 2. Pilih pengganti lain.</div></div>" : "";
        action();
      }
      function action() {
        const same = sub.value === root.querySelector("#ivAbsent").value;
        const bad = same || (sub.value === "Ratna Kusuma" && jp.value === "JP 3-4");
        btn.disabled = bad;
      }
      sub.addEventListener("change", check);
      jp.addEventListener("change", check);
      root.querySelector("#ivAbsent").addEventListener("change", check);
      btn.addEventListener("click", function () {
        const date = root.querySelector("#ivDate").value;
        if (!date) { T.toast("Tanggal wajib diisi.", "err"); return; }
        A().invals.push({ id: "iv" + Date.now(), date: fmtDay(date), jp: jp.value, cls: root.querySelector("#ivClass").value, absent: root.querySelector("#ivAbsent").value, substitute: sub.value });
        T.refresh();
        T.toast("Guru pengganti ditugaskan. Akses sementara aktif.", "ok");
      });
      root.querySelector("#resetInval").addEventListener("click", function () {
        root.querySelector("#ivDate").value = "2026-12-03";
        root.querySelector("#ivAbsent").selectedIndex = 0;
        root.querySelector("#ivClass").selectedIndex = 0;
        jp.selectedIndex = 0;
        sub.selectedIndex = 0;
        conflict.innerHTML = "";
        action();
      });
      root.querySelectorAll("[data-revoke]").forEach(function (b) {
        b.addEventListener("click", function () {
          A().invals = A().invals.filter(function (x) { return x.id !== b.dataset.revoke; });
          T.refresh();
          T.toast("Akses pengganti dicabut.", "ok");
        });
      });
    }
  };

  // T8 Export
  T.screens.T8 = {
    render: function () {
      const D = A().D;
      const ready = A().exportReady;
      return T.pageHead({
        kicker: "Rekap semester · Siap e-Rapor",
        title: "Rekap dan ekspor kehadiran",
        sub: "Sakit, izin, dan alpha per siswa dalam format Excel yang bisa disalin ke e-Rapor Kemendikbud.",
        actions: '<button class="btn" data-go="T10">Kembali</button><button class="btn btn-primary" id="exportBtn">' + T.icon("download") + "Ekspor XLSX</button>"
      }) +
        '<div class="bento"><div class="card span-5"><div class="card-head"><div><h2>Parameter ekspor</h2><p class="card-sub">Satu file per rombel atau gabungan.</p></div></div>' +
          '<div class="form-grid"><div class="field full"><label for="expSemester">Semester</label><select class="select" id="expSemester"><option>Ganjil 2026/2027</option><option>Genap 2025/2026</option></select></div>' +
          '<div class="field"><label for="expClass">Rombel</label><select class="select" id="expClass"><option>Semua rombel</option>' + D.classes.map(function (c) { return "<option>" + T.esc(c.name) + "</option>"; }).join("") + "</select></div>" +
          '<div class="field"><label for="expFormat">Format</label><select class="select" id="expFormat"><option>XLSX</option><option>CSV</option></select></div>' +
          '<div class="field full"><label class="checkbox-row"><input type="checkbox" id="expDetail" checked> Sertakan rekap per jam pelajaran</label></div></div>' +
          '<div id="exportState" style="margin-top:16px">' + (ready ?
            '<div class="alert info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg><div><strong>File siap diunduh</strong>rekap-ganjil-2026.xlsx, 842 baris siswa.</div></div>' +
            '<div class="row" style="margin-top:12px"><button class="btn btn-primary" id="downloadExport">' + T.icon("download") + 'Unduh file</button><button class="btn btn-ghost" id="resetExport">Ekspor baru</button></div>'
            : '<div class="alert"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Belum ada file</strong>Pilih parameter lalu tekan Ekspor XLSX. Proses berjalan di latar belakang.</div></div>') +
          '</div><div class="progress" id="exportProgress" hidden><span style="width:0%"></span></div></div>' +

          '<div class="card span-7"><div class="card-head"><div><h2>Pratinjau rekap</h2><p class="card-sub">Angka diambil dari presensi gerbang dan JP.</p></div></div>' +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Rombel</th><th class="num">Siswa</th><th class="num">Hadir</th><th class="num">Sakit</th><th class="num">Izin</th><th class="num">Alpha</th></tr></thead><tbody>' +
          D.classes.map(function (c, i) {
            const alpha = 1 + (i % 3);
            const izin = 1 + (i % 2);
            const sakit = i % 2;
            const hadir = c.count - alpha - izin - sakit;
            return "<tr><td data-label=\"Rombel\" class=\"cell-primary\">" + T.esc(c.name) + "</td><td data-label=\"Siswa\" class=\"num\">" + c.count + '</td><td data-label="Hadir" class="num">' + hadir + '</td><td data-label="Sakit" class="num">' + sakit + '</td><td data-label="Izin" class="num">' + izin + '</td><td data-label="Alpha" class="num">' + alpha + "</td></tr>";
          }).join("") + "</tbody></table></div>" +
          '<div class="segbar" style="margin-top:18px"><span class="s-hadir" style="width:91%"></span><span class="s-late" style="width:5%"></span><span class="s-alpha" style="width:4%"></span></div>' +
          '<div class="segbar-legend"><span><i style="background:var(--chart-green)"></i>Hadir 91%</span><span><i style="background:var(--chart-amber)"></i>Sakit atau izin 5%</span><span><i style="background:var(--chart-red)"></i>Alpha 4%</span></div></div>' +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Riwayat ekspor</div><h3 style="margin-top:2px">3 file terakhir</h3></div></div>' +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>File</th><th>Periode</th><th>Dibuat</th><th>Status</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
          '<tr><td data-label="File" class="cell-primary"><div class="cell-main">' + T.icon("file") + '<span class="cell-name">rekap-ganjil-2026.xlsx</span></div></td><td data-label="Periode">Ganjil 2026/2027</td><td data-label="Dibuat">3 Des 2026, 07.10</td><td data-label="Status">' + T.pill("AKTIF", "Selesai") + '</td><td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-toast="File demo diunduh ulang.">Unduh</button></td></tr>' +
          '<tr><td data-label="File" class="cell-primary"><div class="cell-main">' + T.icon("file") + '<span class="cell-name">rekap-november.xlsx</span></div></td><td data-label="Periode">November 2026</td><td data-label="Dibuat">1 Des 2026, 08.02</td><td data-label="Status">' + T.pill("AKTIF", "Selesai") + '</td><td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-toast="File demo diunduh ulang.">Unduh</button></td></tr>' +
          "</tbody></table></div></div></div>";
    },
    init: function (root) {
      const D = A().D;
      const exportBtn = root.querySelector("#exportBtn");
      if (exportBtn) exportBtn.addEventListener("click", function () {
        if (A().exportReady) { T.toast("File sudah siap. Gunakan tombol Unduh file.", "warn"); return; }
        const prog = root.querySelector("#exportProgress");
        exportBtn.disabled = true;
        exportBtn.textContent = "Menyiapkan...";
        prog.hidden = false;
        let p = 0;
        const t = setInterval(function () {
          p += 15;
          prog.querySelector("span").style.width = p + "%";
          if (p >= 100) {
            clearInterval(t);
            A().exportReady = true;
            T.refresh();
            T.toast("File rekap siap diunduh.", "ok");
          }
        }, 140);
      });
      const dl = root.querySelector("#downloadExport");
      if (dl) dl.addEventListener("click", function () {
        const rows = D.classes.map(function (c, i) {
          return [c.name, c.count, c.count - 3, 1, 1, 1].join(",");
        }).join("\n");
        T.download("rekap-ganjil-2026.csv", "rombel,siswa,hadir,sakit,izin,alpha\n" + rows, "text/csv");
        T.toast("Rekap diunduh sebagai CSV demo.", "ok");
      });
      const reset = root.querySelector("#resetExport");
      if (reset) reset.addEventListener("click", function () { A().exportReady = false; T.refresh(); });
    }
  };

  // T9 Settings
  T.screens.T9 = {
    render: function () {
      const D = A().D;
      const isSupport = A().role === "super_admin";
      return T.pageHead({
        kicker: "Pengaturan · Single tenant",
        title: "Sekolah, lisensi, dan backup",
        sub: isSupport ? "Sesi dukungan vendor read-only. Perubahan konfigurasi dinonaktifkan dan aktivitas diaudit." : "Identitas sekolah dipakai di kop laporan dan halaman login. Lisensi terikat fingerprint perangkat, bukan akun.",
        actions: '<button class="btn" data-go="T10">Kembali ke dashboard</button>'
      }) +
        (isSupport ? '<div class="alert warn" style="margin-bottom:16px">' + T.icon("shield") + "<div><strong>Mode dukungan read-only</strong>Vendor hanya dapat memeriksa status lisensi, backup, dan health. Aktivasi lisensi lewat T1 dan tercatat di audit.</div></div>" : "") +
        '<div class="bento">' +
          '<div class="card span-7"><div class="card-head"><div><h2>Profil sekolah</h2><p class="card-sub">Perubahan langsung memengaruhi kop PDF setelah disimpan.</p></div></div>' +
          '<div class="form-grid"><div class="field full"><label for="setName">Nama sekolah</label><input class="input" id="setName" value="' + T.esc(D.school.name) + '"></div>' +
          '<div class="field"><label for="setNpsn">NPSN</label><input class="input" id="setNpsn" value="' + T.esc(D.school.npsn) + '"></div>' +
          '<div class="field"><label for="setPrincipal">Kepala sekolah</label><input class="input" id="setPrincipal" value="' + T.esc(D.school.principal) + '"></div>' +
          '<div class="field full"><label for="setAddress">Alamat</label><input class="input" id="setAddress" value="' + T.esc(D.school.address) + '"></div>' +
          '<div class="field"><label for="setPhone">Telepon</label><input class="input" id="setPhone" value="' + T.esc(D.school.phone) + '"></div>' +
          '<div class="field"><label for="setYear">Tahun ajaran</label><input class="input" id="setYear" value="' + D.school.year + '"></div></div>' +
          '<div class="row" style="margin-top:16px"><button class="btn btn-primary" id="saveSchool"' + (isSupport ? " disabled" : "") + '>Simpan profil</button><span class="hint">Kop laporan memakai data ini, tanpa hardcode.</span></div></div>' +

          '<div class="card span-5"><div class="card-head"><div><h2>Lisensi</h2><p class="card-sub">Status lisensi dan fingerprint perangkat.</p></div>' + T.pill("AKTIF") + "</div>" +
          '<div class="field"><label for="setProductUuid">Product UUID</label><input class="input mono" id="setProductUuid" readonly value="' + D.school.hardwareUuid + '"></div>' +
          '<div class="field" style="margin-top:8px"><label for="setFingerprint">Fingerprint 2 dari 3</label><input class="input mono" id="setFingerprint" readonly value="machine-id b0e4... · disk NVME-S4X9..."></div>' +
          '<div class="row" style="margin-top:10px"><button class="btn btn-sm" id="copyUuid2">' + T.icon("copy") + 'Salin fingerprint</button><button class="btn btn-sm" data-toast="Hubungi vendor untuk penerbitan ulang file lisensi.">Bantuan lisensi</button></div>' +
          '<div class="hr"></div><div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Status aktivasi</div><div class="cell-sub">Cocok dengan perangkat ini</div></div><span class="pill hadir">Aktif</span></div>' +
          '<div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Kuota siswa</div><div class="cell-sub">842 dari 1.000</div></div><span class="tiny mono">84%</span></div>' +
          '<div class="alert info" style="margin-top:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Dukungan vendor time-limited</strong>Super Admin hanya membuka sesi read-only. Aktivasi lisensi dan perubahan data tercatat di audit.</div></div></div>' +

          '<div class="card span-12"><div class="card-head"><div><h2>Backup dan pemulihan</h2><p class="card-sub">Dump PostgreSQL terkompresi setiap malam, diunggah ke penyimpanan sekolah.</p></div><span class="pill hadir">Terjadwal 23.00</span></div>' +
          '<div class="row" style="justify-content:space-between;gap:18px;flex-wrap:wrap"><div><div class="card-sub">Backup terakhir</div><strong>' + D.school.lastBackup + '</strong><div class="hint">Ukuran 184 MB, terverifikasi</div></div>' +
          '<div class="row"><button class="btn" id="backupNow"' + (isSupport ? " disabled" : "") + '>' + T.icon("refresh") + 'Backup sekarang</button><button class="btn btn-danger" id="restoreBtn"' + (isSupport ? " disabled" : "") + '>Restore</button></div></div>' +
          '<div class="hr"></div><label class="checkbox-row"><input type="checkbox" id="autoBackup" checked' + (isSupport ? " disabled" : "") + '> Jalankan backup otomatis setiap hari pukul 23.00</label>' +
          '<div class="alert warn" style="margin-top:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Restore menimpa data aktif</strong>Lakukan hanya saat pemulihan bencana dan setelah backup terbaru diverifikasi.</div></div></div></div>';
    },
    init: function (root) {
      const D = A().D;
      root.querySelector("#saveSchool").addEventListener("click", function () {
        D.school.name = root.querySelector("#setName").value.trim() || D.school.name;
        D.school.npsn = root.querySelector("#setNpsn").value.trim();
        D.school.principal = root.querySelector("#setPrincipal").value.trim();
        D.school.address = root.querySelector("#setAddress").value.trim();
        D.school.phone = root.querySelector("#setPhone").value.trim();
        D.school.year = root.querySelector("#setYear").value.trim();
        T.toast("Profil sekolah disimpan. Kop laporan ikut diperbarui.", "ok");
      });
      root.querySelector("#copyUuid2").addEventListener("click", function () {
        const fp = D.school.hardwareUuid + " | machine-id b0e4c9d2a7f14c3e9a11 | disk NVME-S4X9-2210-8842";
        navigator.clipboard && navigator.clipboard.writeText(fp);
        T.toast("Fingerprint perangkat disalin.", "ok");
      });
      root.querySelector("#backupNow").addEventListener("click", function () {
        const b = root.querySelector("#backupNow");
        b.disabled = true;
        b.textContent = "Menyiapkan backup...";
        setTimeout(function () {
          D.school.lastBackup = "3 Des 2026, 11.24";
          T.refresh();
          T.toast("Backup demo selesai dan terverifikasi.", "ok");
        }, 1000);
      });
      root.querySelector("#autoBackup").addEventListener("change", function (e) {
        T.toast(e.target.checked ? "Backup otomatis diaktifkan." : "Backup otomatis dimatikan.", "ok");
      });
      root.querySelector("#restoreBtn").addEventListener("click", function () {
        const d = T.modal({
          title: "Restore database",
          sub: "Tindakan ini menimpa data aktif dengan snapshot pilihan.",
          body: '<div id="restoreError"></div><div class="field"><label>Snapshot</label><select class="select"><option>2 Des 2026, 23.00 (184 MB)</option><option>1 Des 2026, 23.00 (181 MB)</option></select></div><div class="field" style="margin-top:14px"><label for="restoreWord">Ketik RESTORE untuk melanjutkan</label><input class="input" id="restoreWord" autocomplete="off"></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="doRestore">Restore data</button>'
        });
        d.querySelector("#doRestore").addEventListener("click", function () {
          if (d.querySelector("#restoreWord").value !== "RESTORE") {
            d.querySelector("#restoreError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Konfirmasi tidak cocok</strong>Ketik RESTORE dengan huruf kapital.</div></div>';
            return;
          }
          d.close();
          T.toast("Simulasi restore: data prototype tidak diubah.", "warn");
        });
      });
    }
  };
})();
