(function () {
  const T = window.TATAP;
  const D = window.DEMO;
  const view = document.getElementById("mView");
  const nav = document.getElementById("mNav");
  const roleSel = document.getElementById("mRole");
  const screenSel = document.getElementById("mScreen");
  const offlineInput = document.getElementById("mOffline");

  const st = (T.mobile = {
    role: "guru",
    screen: "M1",
    offline: false,
    sessionOpen: true,
    journal: "",
    closed: false,
    att: null,
    qrSeed: 7,
    qrLeft: 10,
    qrTimer: null,
    gpsDone: false,
    gpsDenied: false,
    mock: false,
    leaveType: "Sakit",
    leaveSubmitted: false,
    leaveFile: "",
    leaveNote: "",
    leaveFrom: "2026-12-03",
    leaveTo: "2026-12-03"
  });

  const NAVS = {
    guru: [["M1", "Jadwal", "calendar"], ["M2", "Presensi", "clipboard"], ["M3", "Jurnal", "book"]],
    siswa: [["S1", "Kartu", "qr"], ["S2", "Absen", "mapPin"], ["S3", "Izin", "file"], ["S4", "Riwayat", "history"]]
  };

  function fmtDate(iso) {
    const d = new Date(iso + "T00:00:00");
    return d.getDate() + " " + (d.getMonth() === 11 ? "Des" : d.getMonth() === 10 ? "Nov" : d.toLocaleString("id-ID", { month: "short" })) + " " + d.getFullYear();
  }

  function roster() {
    return D.students.filter(function (s) { return s.cls === "XI IPA 2"; });
  }

  function ensureAtt() {
    if (st.att) return;
    st.att = {};
    roster().forEach(function (s) {
      st.att[s.id] = s.status === "ALPHA" ? "ALPHA" : s.status === "IZIN" ? "IZIN" : "HADIR";
    });
  }

  function counts() {
    ensureAtt();
    const out = { HADIR: 0, SAKIT: 0, IZIN: 0, ALPHA: 0, DISPENSASI: 0 };
    Object.keys(st.att).forEach(function (k) { if (out[st.att[k]] != null) out[st.att[k]]++; });
    return out;
  }

  function go(screen) {
    st.screen = screen;
    if (screen.charAt(0) === "M") st.role = "guru";
    if (screen.charAt(0) === "S") st.role = "siswa";
    try { history.replaceState(null, "", "#" + st.role + "/" + screen); } catch (e) { /* file protocol */ }
    render();
  }

  function topLine() {
    return '<div class="between tiny muted" style="margin-bottom:10px"><span class="mono">06.47</span><span>' + T.esc(D.school.short) + "</span></div>";
  }

  function head(title, sub, back) {
    return topLine() + '<div class="screen-head"><div>' +
      (back ? '<button type="button" class="btn btn-ghost btn-sm" style="padding:0 6px;min-height:28px;margin-bottom:4px" data-mscreen="' + back + '" aria-label="Kembali">' + T.icon("arrowLeft") + "</button>" : "") +
      "<h1>" + title + "</h1>" + (sub ? '<div class="sub">' + sub + "</div>" : "") +
      "</div></div>";
  }

  function banner() {
    if (!st.offline) return "";
    return '<div class="m-banner">' + T.icon("wifiOff") + "<span>Mode offline: data disimpan di perangkat dan dikirim saat koneksi pulih.</span></div>";
  }

  function renderNav() {
    nav.innerHTML = NAVS[st.role].map(function (n) {
      return '<button type="button" class="bnav-item ' + (st.screen === n[0] ? "active" : "") + '" data-mscreen="' + n[0] + '">' + T.icon(n[2]) + "<span>" + n[1] + "</span></button>";
    }).join("");
  }

  function render() {
    if (st.qrTimer) { clearInterval(st.qrTimer); st.qrTimer = null; }
    const openSheet = document.querySelector(".phone .m-sheet");
    if (openSheet) openSheet.remove();
    roleSel.value = st.role;
    screenSel.value = st.screen;
    offlineInput.checked = st.offline;
    renderNav();
    view.innerHTML = banner() + screens[st.screen].render();
    if (screens[st.screen].init) screens[st.screen].init();
    view.scrollTop = 0;
  }

  function sheet(title, sub, body, footer) {
    const phone = document.querySelector(".phone");
    const old = phone.querySelector(".m-sheet");
    if (old) old.remove();
    const wrap = document.createElement("div");
    wrap.className = "m-sheet";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-label", title);
    wrap.innerHTML = '<div class="m-sheet-panel"><div class="m-sheet-head"><div><h2>' + title + "</h2>" + (sub ? "<p>" + sub + "</p>" : "") + '</div><button type="button" class="icon-btn" data-sheet-close aria-label="Tutup">' + T.icon("x") + "</button></div>" + body + (footer || "") + "</div>";
    phone.appendChild(wrap);
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || e.target.closest("[data-sheet-close]")) wrap.remove();
    });
    wrap.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      const f = Array.from(wrap.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    const focus = wrap.querySelector("[data-sheet-close]");
    if (focus) focus.focus();
    return wrap;
  }

  const screens = {};

  // M1 Schedule
  screens.M1 = {
    render: function () {
      const sch = D.schedules;
      const open = st.sessionOpen;
      return head("Selamat pagi, Pak Hendra", "Kamis, 3 Des 2026 · Guru Matematika") +
        '<div class="m-card m-hero">' +
          '<div class="between"><span class="pill" style="background:rgba(255,255,255,.14);color:#fff">' + (open ? "Sedang berlangsung" : "Siap dibuka") + "</span><span class=\"tiny\">JP 1-2</span></div>" +
          '<div class="kpi-md" style="margin-top:10px">XI IPA 2</div>' +
          '<div class="tiny" style="margin-top:2px">Matematika · 07.00 sampai 08.20 · R-202</div>' +
          '<button class="btn btn-block" style="margin-top:14px" data-mscreen="' + (open ? "M2" : "M1") + '" ' + (open ? "" : 'data-open-session="JP 1-2"') + ">" + (open ? T.icon("clipboard") + "Buka presensi" : T.icon("scanFace") + "Buka sesi") + "</button>" +
        "</div>" +
        '<div class="m-stat-row" style="margin-top:12px"><div class="m-stat"><strong>4</strong><span>JP hari ini</span></div><div class="m-stat"><strong>' + (open ? "1" : "0") + "</strong><span>sesi aktif</span></div><div class=\"m-stat\"><strong>8</strong><span>siswa per kelas</span></div></div>" +
        '<div class="m-section-title" style="margin-top:16px">Jadwal hari ini</div>' +
        '<div class="m-stack">' + sch.map(function (s, i) {
          const active = i === 0 && open;
          return '<div class="m-card" style="padding:14px"><div class="between"><div><div style="font-size:13px;font-weight:700">' + s.jp + " · " + T.esc(s.cls) + '</div><div class="tiny muted">' + s.time + " · " + T.esc(s.subject) + " · " + s.room + "</div></div>" +
            (active ? T.pill("AKTIF", "Aktif") : '<button class="btn btn-sm" data-open-session="' + s.jp + '">Buka</button>') + "</div></div>";
        }).join("") + "</div>" +
        '<div class="alert warn" style="margin-top:14px">' + T.icon("swap") + '<div><strong>Inval tersedia</strong>JP 5-6 X IPA 3 dipegang Bu Maya. Presensi tetap tercatat atas nama jadwal.</div></div>' +
        '<div class="m-section-title" style="margin-top:16px">Akses cepat</div>' +
        '<div class="m-actions"><button class="btn" data-mscreen="M3">' + T.icon("book") + 'Jurnal mengajar</button><button class="btn" data-toast="Riwayat sesi bulan ini dibuka.">' + T.icon("history") + "Riwayat sesi</button></div>";
    },
    init: function () {
      document.querySelectorAll("[data-open-session]").forEach(function (b) {
        b.addEventListener("click", function () {
          const w = sheet("Buka sesi " + b.dataset.openSession, "Verifikasi kehadiran guru sebelum siswa diabsen.",
            '<div class="stack"><button class="btn btn-primary btn-block" id="faceCheck">' + T.icon("scanFace") + 'Pindai wajah saya</button><button class="btn btn-block" id="qrCheck">' + T.icon("qr") + 'Pindai QR ruang kelas</button></div>' +
            '<p class="hint" style="margin-top:10px">Sesi hanya bisa dibuka sesuai roster atau penugasan inval. Waktu buka tercatat presisi.</p>',
            "");
          function verify() {
            const panel = w.querySelector(".m-sheet-panel");
            panel.innerHTML = '<div style="text-align:center;padding:26px 10px"><div class="spinner" style="width:40px;height:40px;border:3px solid var(--line);border-top-color:var(--ink);border-radius:50%;margin:0 auto 14px;animation:spin 900ms linear infinite"></div><strong>Memverifikasi...</strong><p class="hint">Mencocokkan identitas dan jadwal mengajar.</p></div>';
            setTimeout(function () {
              w.remove();
              st.sessionOpen = true;
              T.toast("Sesi dibuka. Presensi siswa siap diisi.", "ok");
              go("M2");
            }, 900);
          }
          w.querySelector("#faceCheck").addEventListener("click", verify);
          w.querySelector("#qrCheck").addEventListener("click", verify);
        });
      });
    }
  };

  // M2 Attendance
  screens.M2 = {
    render: function () {
      ensureAtt();
      const c = counts();
      return head("Presensi kelas", "XI IPA 2 · JP 1-2 · 07.00 sampai 08.20", "M1") +
        '<div class="m-card" style="padding:12px"><div class="row" style="justify-content:space-between"><span class="pill hadir">' + T.icon("check") + c.HADIR + ' hadir</span><span class="pill late">' + c.IZIN + ' izin</span><span class="pill alpha">' + c.ALPHA + ' alpha</span><span class="tiny muted" id="attSummary">' + roster().length + " siswa</span></div></div>" +
        '<div class="alert warn" style="margin-top:10px">' + T.icon("alert") + '<div class="grow"><strong>Indikasi bolos jam tengah</strong>Nadia Putri hadir gerbang 06.55 tetapi belum masuk JP 1-2.</div><button class="btn btn-sm" id="reportBolos">Laporkan</button></div>' +
        '<div class="search" style="margin-top:12px">' + T.icon("search") + '<input class="input" id="attSearch" placeholder="Cari siswa" aria-label="Cari siswa"></div>' +
        '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="tiny muted">H Hadir · S Sakit · I Izin · A Alpha</span><button class="btn btn-sm" id="allPresent">Semua hadir</button></div>' +
        '<div class="m-card" style="margin-top:8px;padding:4px 14px" id="attList">' + roster().map(function (s) {
          const cur = st.att[s.id] || "HADIR";
          return '<div class="m-student" data-search="' + T.esc(s.name + " " + s.nisn) + '">' + T.avatar(s.name, cur === "ALPHA" ? "coral" : cur === "IZIN" ? "amber" : "sage") +
            '<div class="grow"><div class="name">' + T.esc(s.name) + '</div><div class="sub">Gerbang ' + s.gate + " · " + s.nisn + "</div></div>" +
            '<div class="status-set" role="group" aria-label="Status ' + T.esc(s.name) + '">' +
            ["HADIR", "SAKIT", "IZIN", "ALPHA"].map(function (k) {
              return '<button type="button" class="st-btn ' + (cur === k ? "active" : "") + '" data-status="' + k + '" data-id="' + s.id + '" aria-label="' + k + '" aria-pressed="' + (cur === k) + '">' + k.charAt(0) + "</button>";
            }).join("") + "</div></div>";
        }).join("") + "</div>" +
        '<div class="empty" id="attEmpty" hidden><span class="empty-icon">' + T.icon("search") + "</span><strong>Tidak ada siswa</strong><p>Ubah kata kunci pencarian.</p></div>" +
        '<button class="btn btn-primary btn-block" style="margin-top:14px" id="saveAtt">' + T.icon("check") + "Simpan presensi</button>" +
        '<p class="hint" style="text-align:center;margin-top:6px">Draft disimpan otomatis saat offline.</p>';
    },
    init: function () {
      ensureAtt();
      function updateCounts() {
        const c = counts();
        const pills = document.querySelectorAll(".m-card .pill");
        if (pills.length >= 3) {
          pills[0].innerHTML = T.icon("check") + c.HADIR + " hadir";
          pills[1].innerHTML = c.IZIN + " izin";
          pills[2].innerHTML = c.ALPHA + " alpha";
        }
      }
      document.querySelectorAll("[data-status]").forEach(function (b) {
        b.addEventListener("click", function () {
          st.att[b.dataset.id] = b.dataset.status;
          b.parentElement.querySelectorAll(".st-btn").forEach(function (x) {
            x.classList.toggle("active", x === b);
            x.setAttribute("aria-pressed", x === b ? "true" : "false");
          });
          const av = b.closest(".m-student").querySelector(".avatar");
          av.className = "avatar " + (b.dataset.status === "ALPHA" ? "coral" : b.dataset.status === "IZIN" || b.dataset.status === "SAKIT" ? "amber" : "sage");
          updateCounts();
        });
      });
      const search = document.querySelector("#attSearch");
      search.addEventListener("input", function () {
        const q = search.value.toLowerCase().trim();
        let n = 0;
        document.querySelectorAll("#attList .m-student").forEach(function (row) {
          const ok = row.dataset.search.toLowerCase().indexOf(q) > -1;
          row.hidden = !ok;
          if (ok) n++;
        });
        document.querySelector("#attEmpty").hidden = n > 0;
      });
      document.querySelector("#allPresent").addEventListener("click", function () {
        roster().forEach(function (s) { st.att[s.id] = "HADIR"; });
        T.refreshMobile();
        T.toast("Semua siswa ditandai hadir. Sesuaikan yang perlu.", "ok");
      });
      document.querySelector("#reportBolos").addEventListener("click", function () {
        const nadia = roster().find(function (s) { return s.name === "Nadia Putri"; });
        if (nadia) st.att[nadia.id] = "ALPHA";
        T.refreshMobile();
        T.toast("Indikasi bolos dilaporkan ke Piket dan BK.", "ok");
      });
      document.querySelector("#saveAtt").addEventListener("click", function () {
        roster().forEach(function (s) {
          const status = st.att[s.id];
          s.status = status === "HADIR" ? "HADIR" : status === "SAKIT" ? "IZIN" : status;
        });
        if (st.offline) T.toast("Draf presensi tersimpan di perangkat. Akan disinkronkan saat online.", "warn");
        else T.toast("Presensi tersimpan. Jurnal mengajar belum diisi.", "ok");
      });
    }
  };

  // M3 Journal
  screens.M3 = {
    render: function () {
      const c = counts();
      if (st.closed) {
        return head("Sesi ditutup", "JP 1-2 · XI IPA 2", "M1") +
          '<div class="m-card" style="text-align:center;padding:28px 18px"><div class="ok-ring" style="width:64px;height:64px;border-radius:50%;background:var(--sage);color:var(--on-sage);display:grid;place-items:center;margin:0 auto 14px">' + T.icon("check") + '</div><h2>Jurnal terkirim</h2><p class="hint" style="margin-top:6px">Presensi dan jurnal tersimpan. Bukti mengajar lengkap.</p><div class="row" style="justify-content:center;margin-top:16px">' + T.pill("AKTIF", "Selesai") + '</div></div>' +
          '<button class="btn btn-primary btn-block" style="margin-top:14px" data-mscreen="M1">Kembali ke jadwal</button>';
      }
      return head("Tutup sesi", "JP 1-2 · XI IPA 2 · 07.00 sampai 08.20", "M2") +
        '<div class="m-card"><div class="m-stat-row"><div class="m-stat"><strong>' + c.HADIR + "</strong><span>Hadir</span></div><div class=\"m-stat\"><strong>" + (c.IZIN + c.SAKIT) + "</strong><span>Izin</span></div><div class=\"m-stat\"><strong>" + c.ALPHA + "</strong><span>Alpha</span></div></div></div>" +
        '<div class="m-section-title" style="margin-top:16px">Jurnal mengajar</div>' +
        '<div class="m-card"><div class="field"><label for="journal">Ringkasan materi</label><textarea class="textarea" id="journal" placeholder="Tulis 2 sampai 3 baris: topik, aktivitas, dan catatan kelas.">' + T.esc(st.journal) + '</textarea><span class="hint">Wajib diisi, 10 sampai 1000 karakter. Menjadi bukti kinerja dan syarat tunjangan.</span></div><div id="journalError" style="margin-top:8px"></div></div>' +
        '<div class="alert ' + (st.offline ? "warn" : "info") + '" style="margin-top:12px">' + T.icon(st.offline ? "wifiOff" : "info") + "<div><strong>" + (st.offline ? "Offline" : "Sinkron otomatis") + "</strong>" + (st.offline ? "Draft jurnal disimpan lokal, dikirim saat online." : "Jurnal dan presensi langsung tersimpan di server sekolah.") + "</div></div>" +
        '<button class="btn btn-primary btn-block" style="margin-top:14px" id="closeSession">' + T.icon("lock") + "Tutup sesi dan kirim</button>" +
        '<button class="btn btn-ghost btn-block" style="margin-top:6px" data-mscreen="M2">Kembali ke presensi</button>';
    },
    init: function () {
      const area = document.querySelector("#journal");
      area.addEventListener("input", function () { st.journal = area.value; });
      document.querySelector("#closeSession").addEventListener("click", function () {
        const val = area.value.trim();
        if (val.length < 10) {
          document.querySelector("#journalError").innerHTML = '<div class="error-text">' + T.icon("alert") + "Jurnal minimal 10 karakter agar bisa diaudit.</div>";
          area.focus();
          return;
        }
        st.journal = val;
        if (st.offline) {
          T.toast("Draft jurnal tersimpan. Sesi ditutup saat koneksi pulih.", "warn");
          return;
        }
        st.closed = true;
        T.refreshMobile();
        T.toast("Sesi ditutup. Jurnal mengajar tersimpan.", "ok");
      });
    }
  };

  // S1 Digital card
  screens.S1 = {
    render: function () {
      const s = D.student;
      const paused = st.offline;
      const qr = paused
        ? '<div class="qr-live qr-offline" style="display:grid;place-items:center;background:var(--surface-muted)"><div style="text-align:center">' + T.icon("wifiOff") + '<div class="tiny" style="margin-top:8px;color:var(--muted-strong)">QR butuh koneksi</div></div></div>'
        : '<div class="qr-live">' + T.qrSvg(st.qrSeed, "QR kartu pelajar Budi Santoso") + "</div>";
      return head("Kartu pelajar", "Kartu digital · XI IPA 2") +
        '<div class="m-card" style="padding:14px"><div class="row" style="gap:12px">' + T.avatar(s.name, "lime", "lg") +
          '<div class="grow"><div style="font-size:16px;font-weight:700">' + T.esc(s.name) + '</div><div class="tiny muted">NISN ' + s.nisn + " · " + T.esc(s.cls) + '</div><div style="margin-top:4px">' + T.pill("AKTIF", "Aktif") + "</div></div></div></div>" +
        '<div class="m-card" style="margin-top:12px"><div class="qr-card">' +
          '<div class="qr-frame" id="qrFrame">' + qr +
            '<div class="qr-bar"><span id="qrBar" style="width:' + (paused ? 0 : st.qrLeft * 10) + '%"></span></div>' +
            '<div class="qr-timer" id="qrSeconds">' + (paused ? "Offline" : st.qrLeft + " detik tersisa") + "</div>" +
          "</div>" +
          '<div class="qr-warning">' + T.icon("alert") + "Jangan screenshot. Kode berubah setiap 10 detik; server menolak kode lebih dari 12 detik.</div>" +
          '<div class="qr-token" id="qrToken">' + (paused ? "TOTP tidak tersedia offline" : "TOTP " + String(st.qrSeed * 137).padStart(6, "0")) + "</div>" +
          '<button class="btn btn-sm" id="zoomQr"' + (paused ? " disabled" : "") + ">" + T.icon("eye") + "Perbesar QR</button>" +
        "</div></div>" +
        '<div class="alert ' + (paused ? "warn" : "info") + '" style="margin-top:12px">' + T.icon(paused ? "wifiOff" : "check") + "<div><strong>" + (paused ? "QR dinamis tidak tersedia offline" : "Terakhir dipakai 06.47") + "</strong>" + (paused ? "Tunjukkan kartu fisik atau gunakan jalur manual di gerbang." : "Masuk gerbang via wajah. Kartu ini untuk cadangan.") + "</div></div>" +
        '<div class="m-actions" style="margin-top:12px"><button class="btn" data-mscreen="S2">' + T.icon("mapPin") + 'Absen GPS</button><button class="btn" data-mscreen="S3">' + T.icon("file") + "Ajukan izin</button></div>";
    },
    init: function () {
      if (st.offline) return;
      const s = D.student;
      st.qrTimer = setInterval(function () {
        st.qrLeft--;
        if (st.qrLeft <= 0) {
          st.qrLeft = 10;
          st.qrSeed++;
          const live = document.querySelector("#qrFrame .qr-live");
          if (live) live.innerHTML = T.qrSvg(st.qrSeed, "QR kartu pelajar Budi Santoso");
          const tok = document.querySelector("#qrToken");
          if (tok) tok.textContent = "TOTP " + String(st.qrSeed * 137).padStart(6, "0");
        }
        const bar = document.querySelector("#qrBar");
        const sec = document.querySelector("#qrSeconds");
        if (bar) {
          bar.style.width = st.qrLeft * 10 + "%";
          bar.classList.toggle("low", st.qrLeft <= 3);
        }
        if (sec) sec.textContent = st.qrLeft + " detik tersisa";
      }, 1000);
      const zoom = document.querySelector("#zoomQr");
      if (zoom) zoom.addEventListener("click", function () {
        sheet("QR kartu pelajar", s.name + " · " + s.cls,
          '<div style="display:grid;place-items:center;padding:8px 0"><div style="width:280px;height:280px;background:#fff;border:1px solid var(--line);border-radius:20px;padding:14px">' + T.qrSvg(st.qrSeed, "QR besar") + '</div><p class="hint" style="margin-top:10px">Berlaku ' + st.qrLeft + ' detik lagi.</p></div>',
          "");
      });
    }
  };

  // S2 GPS attendance
  screens.S2 = {
    render: function () {
      const radius = 100;
      const distance = st.mock ? 1240 : 68;
      const status = st.mock ? "alpha" : st.gpsDone ? "hadir" : "info";
      return head("Absen GPS", "Di dalam area sekolah") +
        '<div class="m-card" style="padding:14px"><div style="height:210px;border-radius:16px;background:radial-gradient(60% 60% at 50% 45%, rgba(190,242,100,.3), transparent 70%), var(--surface-muted);border:1px solid var(--line);display:grid;place-items:center;position:relative">' +
          '<div style="width:150px;height:150px;border-radius:50%;border:2px dashed #475569;display:grid;place-items:center;background:rgba(190,242,100,.18)"><div style="width:18px;height:18px;border-radius:50%;background:var(--ink);border:4px solid #fff;box-shadow:0 0 0 1px var(--line)"></div></div>' +
          '<span class="tiny muted" style="position:absolute;bottom:8px;left:10px">Pratinjau area, bukan peta sebenarnya</span></div>' +
          '<div class="between" style="margin-top:12px"><div><div class="cell-name">' + T.esc(D.school.short) + '</div><div class="cell-sub">Radius ' + radius + ' m · akurasi 8 m</div></div><span class="pill ' + status + '">' + (st.mock ? "Mock terdeteksi" : st.gpsDone ? "Tercatat" : "Di dalam area") + "</span></div>" +
          '<div class="between" style="margin-top:10px"><span class="tiny muted">Jarak ke titik sekolah</span><strong class="mono">' + distance + " m</strong></div></div>" +
        (st.gpsDenied ? '<div class="alert error" style="margin-top:12px">' + T.icon("alert") + '<div><strong>Izin lokasi ditolak</strong>Aktifkan izin lokasi untuk aplikasi ini, lalu coba lagi.</div></div>' :
          st.mock ? '<div class="alert error" style="margin-top:12px">' + T.icon("alert") + '<div><strong>Mock location terdeteksi</strong>Absen ditolak. Matikan aplikasi lokasi palsu dan gunakan perangkat asli.</div></div>' :
          st.gpsDone ? '<div class="alert info" style="margin-top:12px;background:var(--sage);border-color:#bbf7d0;color:var(--on-sage)">' + T.icon("check") + '<div><strong>Absen tercatat 06.52</strong>Status masuk tercatat via GPS. Notifikasi dikirim ke orang tua.</div></div>' :
          '<div class="alert info" style="margin-top:12px">' + T.icon("mapPin") + "<div><strong>Di dalam radius</strong>Pastikan GPS aktif dan akurasi di bawah 30 meter.</div></div>") +
        '<button class="btn btn-primary btn-block" style="margin-top:14px" id="gpsBtn"' + (st.gpsDone || st.mock || st.gpsDenied ? " disabled" : "") + ">" + T.icon("mapPin") + (st.gpsDone ? "Sudah absen" : "Absen sekarang") + "</button>" +
        '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn btn-ghost btn-sm" id="mockToggle">' + (st.mock ? "Matikan lokasi palsu" : "Simulasikan lokasi palsu") + "</button>" +
        (st.gpsDenied ? '<button class="btn btn-ghost btn-sm" id="retryPerm">Coba izin lagi</button>' : '<button class="btn btn-ghost btn-sm" id="denyPerm">Simulasikan izin ditolak</button>') + "</div>" +
        '<p class="hint" style="text-align:center;margin-top:6px">Di luar radius atau mock location akan ditolak server.</p>';
    },
    init: function () {
      const btn = document.querySelector("#gpsBtn");
      if (btn) btn.addEventListener("click", function () {
        if (st.offline) { T.toast("Absen disimpan di antrean offline. Menunggu sinkronisasi.", "warn"); return; }
        st.gpsDone = true;
        T.refreshMobile();
        T.toast("Absen GPS tercatat. Orang tua menerima notifikasi.", "ok");
      });
      document.querySelector("#mockToggle").addEventListener("click", function () {
        st.mock = !st.mock;
        if (st.mock) st.gpsDone = false;
        T.refreshMobile();
      });
      const deny = document.querySelector("#denyPerm");
      if (deny) deny.addEventListener("click", function () { st.gpsDenied = true; T.refreshMobile(); });
      const retry = document.querySelector("#retryPerm");
      if (retry) retry.addEventListener("click", function () { st.gpsDenied = false; T.refreshMobile(); T.toast("Izin lokasi aktif.", "ok"); });
    }
  };

  // S3 Leave request
  screens.S3 = {
    render: function () {
      if (st.leaveSubmitted) {
        return head("Pengajuan terkirim", "Menunggu verifikasi wali kelas") +
          '<div class="m-card" style="text-align:center;padding:28px 18px"><div class="ok-ring" style="width:64px;height:64px;border-radius:50%;background:var(--amber);color:var(--on-amber);display:grid;place-items:center;margin:0 auto 14px">' + T.icon("clock") + "</div>" +
          "<h2>Menunggu wali kelas</h2><p class=\"hint\" style=\"margin-top:6px\">" + st.leaveType + " pada " + fmtDate(st.leaveFrom) + " sudah diajukan. Status kehadiran diperbarui setelah disetujui.</p>" +
          '<div class="row" style="justify-content:center;margin-top:12px">' + T.pill("PENDING", "Menunggu") + "</div></div>" +
          '<button class="btn btn-primary btn-block" style="margin-top:14px" data-mscreen="S1">Kembali ke kartu</button>' +
          '<button class="btn btn-ghost btn-block" style="margin-top:6px" id="newLeave">Ajukan izin lain</button>';
      }
      return head("Ajukan izin", "Sakit, izin, atau dispensasi") +
        '<div class="tabs" style="margin-bottom:12px">' + ["Sakit", "Izin", "Dispensasi"].map(function (t) {
          return '<button class="tab ' + (st.leaveType === t ? "active" : "") + '" data-leave-type="' + t + '">' + t + "</button>";
        }).join("") + "</div>" +
        '<div class="m-card"><div class="form-grid" style="grid-template-columns:1fr"><div class="field"><label for="leaveFrom">Tanggal mulai</label><input class="input" type="date" id="leaveFrom" value="' + st.leaveFrom + '"></div>' +
        '<div class="field"><label for="leaveTo">Tanggal selesai</label><input class="input" type="date" id="leaveTo" value="' + st.leaveTo + '"></div>' +
        '<div class="field"><label for="leaveNote">Keterangan</label><textarea class="textarea" id="leaveNote" placeholder="Contoh: demam, surat dokter terlampir.">' + T.esc(st.leaveNote) + "</textarea></div>" +
        '<div class="field"><label>Lampiran</label><label class="file-row" style="cursor:pointer"><input type="file" id="leaveFile" accept="image/*,.pdf" hidden>' + T.icon("file") + '<span class="grow"><span class="name" id="leaveFileName">' + (st.leaveFile || "Pilih foto surat atau PDF") + '</span><span class="cell-sub">Satu file, maksimal 5 MB</span></span>' + T.icon("upload") + "</label></div></div>" +
        '<div id="leaveError" style="margin-top:10px"></div>' +
        '<button class="btn btn-primary btn-block" style="margin-top:12px" id="submitLeave">Kirim pengajuan</button></div>' +
        '<div class="alert info" style="margin-top:12px">' + T.icon("info") + "<div><strong>Orang tua bisa mengajukan lewat Magic Link</strong>Pengajuan dari siswa tetap diteruskan ke wali kelas yang sama.</div></div>";
    },
    init: function () {
      if (st.leaveSubmitted) {
        const nl = document.querySelector("#newLeave");
        if (nl) nl.addEventListener("click", function () { st.leaveSubmitted = false; st.leaveFile = ""; st.leaveNote = ""; T.refreshMobile(); });
        return;
      }
      document.querySelectorAll("[data-leave-type]").forEach(function (b) {
        b.addEventListener("click", function () { st.leaveType = b.dataset.leaveType; T.refreshMobile(); });
      });
      const from = document.querySelector("#leaveFrom");
      const to = document.querySelector("#leaveTo");
      const note = document.querySelector("#leaveNote");
      const file = document.querySelector("#leaveFile");
      from.addEventListener("change", function () { st.leaveFrom = from.value; });
      to.addEventListener("change", function () { st.leaveTo = to.value; });
      note.addEventListener("input", function () { st.leaveNote = note.value; });
      file.addEventListener("change", function () {
        if (file.files[0]) {
          st.leaveFile = file.files[0].name;
          document.querySelector("#leaveFileName").textContent = st.leaveFile;
        }
      });
      document.querySelector("#submitLeave").addEventListener("click", function () {
        st.leaveFrom = from.value;
        st.leaveTo = to.value;
        st.leaveNote = note.value;
        const err = document.querySelector("#leaveError");
        if (!st.leaveFrom || !st.leaveTo || st.leaveTo < st.leaveFrom) {
          err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Rentang tanggal tidak valid.</div>";
          return;
        }
        if (st.leaveNote.trim().length < 5) {
          err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Keterangan minimal 5 karakter.</div>";
          note.focus();
          return;
        }
        if (st.leaveType === "Sakit" && !st.leaveFile) {
          err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Izin sakit wajib melampirkan surat atau foto bukti.</div>";
          return;
        }
        st.leaveSubmitted = true;
        T.refreshMobile();
        T.toast("Pengajuan terkirim ke wali kelas.", "ok");
      });
    }
  };

  // S4 History
  screens.S4 = {
    render: function () {
      const s = D.student;
      return head("Riwayat kehadiran", "Desember 2026") +
        '<div class="m-card" style="padding:14px"><div class="between"><div><div class="cell-sub">Saldo poin</div><div class="kpi-md" style="font-size:34px">' + s.points + '</div></div><div style="text-align:right">' + T.pill("AKTIF", "Baik") + '<div class="tiny muted" style="margin-top:4px">Tidak ada pelanggaran</div></div></div>' +
          '<div class="progress" style="margin-top:10px"><span style="width:0%"></span></div><div class="tiny muted" style="margin-top:4px">0 dari 100 poin</div></div>' +
        '<div class="m-section-title" style="margin-top:16px">3 hari terakhir</div>' +
        '<div class="m-card" style="padding:6px 14px"><ul class="timeline">' +
          [["3 Des 2026", "Masuk 06.47 · 10 JP · Pulang 14.03", "HADIR"], ["2 Des 2026", "Masuk 06.44 · 8 JP · Pulang 13.58", "HADIR"], ["1 Des 2026", "Masuk 06.51 · 10 JP · Pulang 14.01", "HADIR"]].map(function (r) {
            return '<li><span class="dot" style="background:var(--sage)"></span><div class="grow"><div class="between"><div class="t-title">' + r[0] + '</div>' + T.pill(r[2]) + '</div><div class="t-sub">' + r[1] + "</div></div></li>";
          }).join("") + "</ul></div>" +
        '<div class="m-section-title" style="margin-top:16px">Izin dan gate pass</div>' +
        '<div class="m-card">' + T.emptyState("qr", "Tidak ada pass aktif", "Gate Pass hanya muncul saat izin keluar disetujui piket.") + "</div>" +
        '<div class="m-card" style="margin-top:12px"><div class="between"><div><div class="cell-name">Izin sakit 3 Des</div><div class="cell-sub">Diajukan orang tua · surat dokter</div></div>' + T.pill("PENDING", "Menunggu") + "</div></div>" +
        '<button class="btn btn-ghost btn-block" style="margin-top:12px" data-toast="Rekap bulan ini diunduh sebagai PDF demo.">' + T.icon("download") + "Unduh rekap bulan ini</button>";
    },
    init: function () {}
  };

  T.refreshMobile = render;

  document.addEventListener("click", function (e) {
    const navBtn = e.target.closest("[data-mscreen]");
    if (navBtn) { go(navBtn.dataset.mscreen); return; }
    const toastBtn = e.target.closest("[data-toast]");
    if (toastBtn) { T.toast(toastBtn.dataset.toast, toastBtn.dataset.type || "ok"); return; }
    const sheetClose = e.target.closest("[data-sheet-close]");
    if (sheetClose) { const sh = sheetClose.closest(".m-sheet"); if (sh) sh.remove(); }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      const sh = document.querySelector(".phone .m-sheet");
      if (sh) sh.remove();
    }
  });

  roleSel.addEventListener("change", function () {
    st.role = roleSel.value;
    st.screen = st.role === "guru" ? "M1" : "S1";
    go(st.screen);
  });
  screenSel.addEventListener("change", function () {
    st.screen = screenSel.value;
    st.role = st.screen.charAt(0) === "M" ? "guru" : "siswa";
    go(st.screen);
  });
  offlineInput.addEventListener("change", function () {
    st.offline = offlineInput.checked;
    render();
  });

  (function init() {
    const hash = (location.hash || "").replace("#", "");
    if (hash === "guru") { st.role = "guru"; st.screen = "M1"; }
    else if (hash === "siswa") { st.role = "siswa"; st.screen = "S1"; }
    else if (hash.indexOf("/") > -1) {
      const p = hash.split("/");
      if ((p[0] === "guru" || p[0] === "siswa") && screens[p[1]]) {
        st.role = p[0];
        st.screen = p[1];
      }
    }
    render();
  })();
})();
