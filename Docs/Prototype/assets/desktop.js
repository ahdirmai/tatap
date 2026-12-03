(function () {
  const T = window.TATAP;
  const D = JSON.parse(JSON.stringify(window.DEMO));

  const ROLES = {
    tu: {
      label: "Operator TU",
      user: "tu",
      default: "T10",
      nav: [
        ["T10", "Dashboard", "grid"],
        ["T4", "Data Master", "users"],
        ["T3", "Dapodik", "upload"],
        ["T5", "Biometrik", "camera"],
        ["T6", "Kalender", "calendar"],
        ["T7", "Inval", "swap"],
        ["T8", "Rekap", "download"],
        ["T9", "Pengaturan", "settings"]
      ]
    },
    kepsek: {
      label: "Kepala Sekolah",
      user: "kepsek",
      default: "P1",
      nav: [
        ["P1", "Dashboard", "grid"],
        ["P2", "Persetujuan", "clipboard"],
        ["G3", "Koreksi Historis", "edit"]
      ]
    },
    piket: {
      label: "Guru Piket",
      user: "piket",
      default: "G1",
      nav: [
        ["G1", "Monitor Gerbang", "door"],
        ["G2", "Gate Pass", "qr"],
        ["G3", "Koreksi & Konflik", "edit"],
        ["T7", "Inval", "swap"]
      ]
    },
    bk: {
      label: "Guru BK",
      user: "bk",
      default: "B1",
      nav: [["B1", "Radar Kedisiplinan", "target"]]
    },
    wali: {
      label: "Wali Kelas",
      user: "wali",
      default: "W2",
      nav: [
        ["W2", "Perwalian", "users"],
        ["W1", "Persetujuan Izin", "clipboard"]
      ]
    },
    satpam: {
      label: "Satpam",
      user: "satpam",
      default: "G2",
      nav: [
        ["G2", "Validasi Gate Pass", "qr"],
        ["G1", "Monitor Gerbang", "door"]
      ]
    },
    super_admin: {
      label: "Super Admin",
      user: "superadmin",
      default: "T10",
      nav: [
        ["T10", "Health & Lisensi", "shield"],
        ["T9", "Lisensi & Backup", "key"],
        ["T1", "Aktivasi", "lock"]
      ]
    }
  };

  const SCREEN_ROLE = {
    T3: "tu", T4: "tu", T5: "tu", T6: "tu", T7: "tu", T8: "tu", T9: "tu", T10: "tu",
    P1: "kepsek", P2: "kepsek",
    G1: "piket", G2: "piket", G3: "piket",
    B1: "bk",
    W1: "wali", W2: "wali",
    T1: "tu", T2: "tu", X1: "tu"
  };

  const app = (T.app = {
    role: "tu",
    screen: "T10",
    D: D,
    wizardStep: 1,
    licenseGrace: false,
    wizard: {
      license: "",
      name: D.school.name,
      npsn: D.school.npsn,
      principal: D.school.principal,
      address: D.school.address,
      radius: 100,
      accent: D.school.accent,
      timezone: "Asia/Jakarta",
      gateOpen: "06.30",
      lateAfter: "07.00",
      dismissal: "14.00"
    },
    masterTab: "siswa",
    selected: {},
    approvalId: "a1",
    leaveTab: "PENDING",
    errorVariant: "403",
    cases: {},
    invals: [
      { id: "iv1", date: "3 Des 2026", jp: "JP 1-2", cls: "XI IPA 1", absent: "Maya Sari", substitute: "Hendra Wijaya" }
    ]
  });

  const el = {
    loginRoot: document.getElementById("loginRoot"),
    appRoot: document.getElementById("appRoot"),
    nav: document.getElementById("nav"),
    view: document.getElementById("view"),
    role: document.getElementById("protoRole"),
    screen: document.getElementById("protoScreen")
  };

  const user = function () { return D.user[ROLES[app.role].user]; };

  function go(screen, opts) {
    if (!screen) return;
    document.querySelectorAll("dialog[open]").forEach(function (d) { d.close(); });
    app.screen = screen;
    const inNav = ROLES[app.role] && ROLES[app.role].nav.some(function (n) { return n[0] === screen; });
    if (!inNav && SCREEN_ROLE[screen]) app.role = SCREEN_ROLE[screen];
    if (!opts || !opts.keepHash) {
      try { history.replaceState(null, "", "#" + app.role + "/" + screen); } catch (e) { /* file protocol */ }
    }
    render();
  }
  T.go = go;

  function syncProto() {
    if (el.role) el.role.value = app.role;
    if (el.screen) el.screen.value = app.screen;
  }

  function renderNav() {
    const role = ROLES[app.role];
    const u = user();
    el.nav.innerHTML = role.nav.map(function (n) {
      return '<button type="button" class="nav-item ' + (app.screen === n[0] ? "active" : "") + '" data-go="' + n[0] + '">' +
        T.icon(n[2]) + "<span>" + n[1] + "</span></button>";
    }).join("") +
      '<span class="nav-sep"></span>' +
      '<span class="role-chip"><span class="dot"></span>' + T.esc(u.name) + (app.role === "wali" ? ' <span class="tiny muted">+ Guru Mapel</span>' : "") + "</span>" +
      '<button type="button" class="icon-btn" data-act="logout" aria-label="Keluar" title="Keluar">' + T.icon("logout") + "</button>";
  }

  function render() {
    syncProto();
    if (app.screen === "T1") {
      el.appRoot.hidden = true;
      el.loginRoot.hidden = false;
      renderLogin(false);
      return;
    }
    if (app.screen === "T2") {
      el.appRoot.hidden = true;
      el.loginRoot.hidden = false;
      renderWizard();
      return;
    }
    el.loginRoot.hidden = true;
    el.appRoot.hidden = false;
    renderNav();
    const screen = T.screens[app.screen];
    if (!screen) {
      el.view.innerHTML = '<div class="card">' + T.emptyState("alert", "Layar belum tersedia", "Screen id " + T.esc(app.screen) + " tidak terdaftar di prototype.") + "</div>";
      return;
    }
    el.view.innerHTML = (app.licenseGrace ? '<div class="alert warn" style="margin-bottom:16px">' + T.icon("key") + '<div class="grow"><strong>Mode read-only · grace 14 hari</strong>Absensi gerbang tetap berjalan. Perubahan konfigurasi dan data master dikunci sampai lisensi diperbarui.</div><button class="btn btn-sm" data-go="T1">Aktivasi</button></div>' : "") + screen.render();
    if (screen.init) screen.init(el.view);
    window.scrollTo(0, 0);
  }
  T.refresh = render;

  function renderLogin(mismatch) {
    if (mismatch) {
      el.loginRoot.innerHTML =
        '<div class="login-shell">' +
          '<aside class="login-brand">' +
            '<div class="login-logo"><span class="mark">TT</span> TATAP</div>' +
            '<div class="login-quote"><h1>Lisensi perlu diverifikasi ulang.</h1>' +
            '<p>Fingerprint perangkat tidak cocok dengan lisensi aktif. Aplikasi masuk mode grace 14 hari dan read-only: absensi gerbang tetap berjalan, konfigurasi dikunci.</p></div>' +
            '<div class="login-meta"><span>Grace 14 hari</span><span>Mode read-only</span><span>Tanpa hard-brick</span></div>' +
          "</aside>" +
          '<section class="login-panel"><div class="login-card">' +
            "<h2>Aktivasi lisensi</h2><p class=\"sub\">Cocokkan fingerprint 2 dari 3, lalu unggah file lisensi Ed25519 dari vendor.</p>" +
            '<div class="alert warn" style="margin-bottom:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Mode grace aktif</strong>Absensi gerbang dan antrean offline tetap berjalan. Fitur tulis dan pengaturan dikunci sampai lisensi aktif.</div></div>' +
            '<div class="card" style="padding:14px;box-shadow:none;border:1px solid var(--line)"><div class="card-title">Fingerprint perangkat</div>' +
            '<div class="field" style="margin-top:8px"><label for="fpProduct">Product UUID</label><input class="input mono" id="fpProduct" readonly value="' + D.school.hardwareUuid + '"></div>' +
            '<div class="field" style="margin-top:8px"><label for="fpMachine">Machine ID</label><input class="input mono" id="fpMachine" readonly value="b0e4c9d2a7f14c3e9a11"></div>' +
            '<div class="field" style="margin-top:8px"><label for="fpDisk">Serial disk</label><input class="input mono" id="fpDisk" readonly value="NVME-S4X9-2210-8842"></div></div>' +
            '<div class="field" style="margin-top:14px"><label for="licenseKey">License file atau key</label><input class="input" id="licenseKey" placeholder="license-ed25519.json atau TATAP-SCH-2026-0842" autocomplete="off"><span class="hint">Demo: TATAP-SCH-2026-0842</span></div>' +
            '<div id="activateError" style="margin-top:10px"></div>' +
            '<button type="button" class="btn btn-primary btn-block" id="activateBtn">Aktifkan lisensi</button>' +
            '<div class="login-foot"><button type="button" class="linklike" id="copyUuid">Salin fingerprint</button><button type="button" class="linklike" id="readOnlyLogin">Lanjut ke login (read-only)</button></div>' +
          "</div></section>" +
        "</div>";
      document.getElementById("copyUuid").addEventListener("click", function () {
        const fp = D.school.hardwareUuid + " | b0e4c9d2a7f14c3e9a11 | NVME-S4X9-2210-8842";
        navigator.clipboard && navigator.clipboard.writeText(fp);
        T.toast("Fingerprint perangkat disalin.", "ok");
      });
      document.getElementById("readOnlyLogin").addEventListener("click", function () {
        app.licenseGrace = true;
        renderLogin(false);
        T.toast("Mode read-only aktif. Fitur tulis dikunci sampai lisensi diperbarui.", "warn");
      });
      document.getElementById("activateBtn").addEventListener("click", function () {
        const key = document.getElementById("licenseKey").value.trim();
        const err = document.getElementById("activateError");
        if (!key) {
          err.innerHTML = '<div class="alert error"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>License key kosong</strong>Masukkan kunci yang diterbitkan vendor untuk UUID ini.</div></div>';
          return;
        }
        if (key !== "TATAP-SCH-2026-0842") {
          err.innerHTML = '<div class="alert error"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>License key tidak cocok</strong>Kunci ini tidak terikat ke fingerprint perangkat. Hubungi vendor.</div></div>';
          return;
        }
        app.licenseGrace = false;
        T.toast("Lisensi aktif. Mode read-only dicabut.", "ok");
        setTimeout(function () { renderLogin(false); }, 450);
      });
      return;
    }

    el.loginRoot.innerHTML =
      '<div class="login-shell">' +
        '<aside class="login-brand">' +
          '<div class="login-logo"><span class="mark">TT</span> TATAP</div>' +
          '<div class="login-quote"><h1>Gerbang cepat, data yang bisa ditelusuri.</h1>' +
          '<p>Kehadiran gerbang, jam pelajaran, izin, dan tindak lanjut kedisiplinan dalam satu alur. Dipasang di server sekolah, tidak bergantung internet.</p></div>' +
          '<div class="login-meta"><span>NPSN ' + D.school.npsn + "</span><span>Tahun ajaran " + D.school.year + "</span><span>" + D.school.name + "</span></div>" +
        "</aside>" +
        '<section class="login-panel"><div class="login-card">' +
          "<h2>Masuk ke TATAP</h2><p class=\"sub\">Gunakan akun staf sekolah. Orang tua tidak perlu login, cukup Magic Link dari WhatsApp.</p>" +
          '<form id="loginForm" novalidate>' +
            '<div id="loginError"></div>' +
            '<div class="field"><label for="identity">NIP atau email</label><input class="input" id="identity" autocomplete="username" placeholder="nama@sekolah.id"></div>' +
            '<div class="field" style="margin-top:14px"><label for="password">Kata sandi</label><input class="input" id="password" type="password" autocomplete="current-password" placeholder="Masukkan kata sandi"></div>' +
            '<button type="submit" class="btn btn-primary btn-block">Masuk</button>' +
          "</form>" +
          '<div class="login-hint">Demo: <strong>tu@sekolah.id</strong> dengan kata sandi <strong>demo123</strong>. Pilih role lewat toolbar prototype.</div>' +
          '<div class="login-foot"><button type="button" class="linklike" id="showActivation">Simulasikan lisensi tidak cocok</button>' +
          '<button type="button" class="linklike" data-go="T2">Setup awal sekolah</button></div>' +
        "</div></section>" +
      "</div>";

    document.getElementById("showActivation").addEventListener("click", function () { renderLogin(true); });
    document.getElementById("loginForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const identity = document.getElementById("identity");
      const password = document.getElementById("password");
      const err = document.getElementById("loginError");
      const idv = identity.value.trim();
      const pw = password.value;
      if (!idv || !pw) {
        err.innerHTML = '<div class="alert error" style="margin-bottom:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Data belum lengkap</strong>Isi identitas dan kata sandi sebelum masuk.</div></div>';
        identity.closest(".field").classList.toggle("invalid", !idv);
        password.closest(".field").classList.toggle("invalid", !pw);
        (!idv ? identity : password).focus();
        return;
      }
      if (idv !== "tu@sekolah.id" || pw !== "demo123") {
        err.innerHTML = '<div class="alert error" style="margin-bottom:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Kredensial tidak cocok</strong>Periksa email dan kata sandi. Gunakan kredensial demo pada halaman ini.</div></div>';
        password.focus();
        return;
      }
      T.toast("Selamat datang, " + user().name + ".", "ok");
      go(ROLES[app.role].default);
    });
  }

  function renderWizard() {
    const steps = ["Lisensi", "Identitas", "Jam & Geofence", "Dapodik", "Biometrik", "Selesai"];
    const s = app.wizardStep;
    let body = "";

    if (s === 1) {
      body = '<div class="wizard-panel">' +
        '<div class="card"><div class="card-head"><div><h2>Masukkan license key</h2><p class="card-sub">Lisensi mengikat aplikasi ke perangkat server ini.</p></div>' + T.pill("PENDING", "Langkah wajib") + "</div>" +
        '<div class="field"><label for="wLicense">License key</label><input class="input" id="wLicense" value="' + T.esc(app.wizard.license) + '" placeholder="TATAP-SCH-2026-0842"><span class="hint">Demo: TATAP-SCH-2026-0842</span></div>' +
        '<div class="field" style="margin-top:14px"><label for="wMachine">Machine UUID</label><input class="input" id="wMachine" value="' + D.school.hardwareUuid + '" readonly></div>' +
        '<div class="alert info" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Tanpa internet</strong>License key dapat dimasukkan manual dari file yang dibawa vendor.</div></div>' +
        "</div></div>";
    } else if (s === 2) {
      body = '<div class="wizard-panel"><div class="card"><div class="card-head"><div><h2>Identitas sekolah</h2><p class="card-sub">Dipakai di kop PDF, halaman login, dan kartu pelajar.</p></div></div>' +
        '<div class="form-grid">' +
        '<div class="field full"><label for="wName">Nama sekolah</label><input class="input" id="wName" value="' + T.esc(app.wizard.name) + '"></div>' +
        '<div class="field"><label for="wNpsn">NPSN</label><input class="input" id="wNpsn" value="' + T.esc(app.wizard.npsn) + '"></div>' +
        '<div class="field"><label for="wPrincipal">Nama kepala sekolah</label><input class="input" id="wPrincipal" value="' + T.esc(app.wizard.principal) + '"></div>' +
        '<div class="field full"><label for="wAddress">Alamat</label><input class="input" id="wAddress" value="' + T.esc(app.wizard.address) + '"></div>' +
        '<div class="field full"><label>Logo sekolah</label><div class="file-row">' + T.icon("file") + '<span class="grow"><span class="name">logo-sekolah.png</span><span class="cell-sub">PNG maksimal 2 MB, latar transparan</span></span><button type="button" class="btn btn-sm" data-act="wizardLogo">Ganti</button></div></div>' +
        '<div class="field full"><label>Warna aksen</label><div class="row">' +
        ["#BEF264", "#DCFCE7", "#FEF08A", "#FEE2E2"].map(function (c) {
          return '<button type="button" class="icon-btn" style="background:' + c + ';border-color:rgba(15,23,42,.12)" aria-label="Warna ' + c + '" data-accent="' + c + '"></button>';
        }).join("") +
        '</div><span class="hint">Dipakai untuk tombol utama dan grafik. Teks tetap memakai ink untuk kontras.</span></div>' +
        "</div></div></div>";
    } else if (s === 3) {
      body = '<div class="wizard-panel"><div class="card"><div class="card-head"><div><h2>Zona waktu, jam gerbang, dan geofence</h2><p class="card-sub">State machine memakai jendela waktu ini setiap hari, kecuali ada override kalender.</p></div></div>' +
        '<div class="form-grid">' +
        '<div class="field full"><label for="wTimezone">Zona waktu</label><select class="select" id="wTimezone"><option' + (app.wizard.timezone === "Asia/Jakarta" ? " selected" : "") + '>Asia/Jakarta</option><option>Asia/Makassar</option><option>Asia/Jayapura</option></select></div>' +
        '<div class="field"><label for="wGateOpen">Gerbang buka</label><input class="input" type="time" id="wGateOpen" value="' + (app.wizard.gateOpen || "06:30").replace(".", ":") + '"></div>' +
        '<div class="field"><label for="wLateAfter">Batas terlambat</label><input class="input" type="time" id="wLateAfter" value="' + (app.wizard.lateAfter || "07:00").replace(".", ":") + '"></div>' +
        '<div class="field"><label for="wDismissal">Jam pulang</label><input class="input" type="time" id="wDismissal" value="' + (app.wizard.dismissal || "14:00").replace(".", ":") + '"></div>' +
        '<div class="field"><label for="wLat">Latitude</label><input class="input" id="wLat" value="-6.200000"></div>' +
        '<div class="field"><label for="wLng">Longitude</label><input class="input" id="wLng" value="106.816666"></div>' +
        '<div class="field full"><label for="wRadius">Radius geofence: <span id="radiusValue">' + app.wizard.radius + '</span> meter</label><input type="range" id="wRadius" min="50" max="300" step="10" value="' + app.wizard.radius + '"></div>' +
        '<div class="field full"><div style="height:200px;border-radius:16px;border:1px solid var(--line);background:var(--surface-muted);display:grid;place-items:center;position:relative;overflow:hidden">' +
        '<div class="map-preview" style="width:150px;height:150px;border-radius:50%;border:2px dashed #475569;background:rgba(190,242,100,.18);display:grid;place-items:center">' + T.icon("mapPin") + "</div>" +
        '<span class="hint" style="position:absolute;bottom:10px;left:12px">Pratinjau radius, bukan peta sebenarnya</span></div></div>' +
        "</div></div></div>";
    } else if (s === 4) {
      body = '<div class="wizard-panel"><div class="card"><div class="card-head"><div><h2>Impor data Dapodik</h2><p class="card-sub">Membuat akun siswa, guru, rombel, dan jadwal tanpa input manual.</p></div>' + T.pill("PENDING", "Opsional") + "</div>" +
        '<div class="row" style="gap:24px;flex-wrap:wrap"><div><div class="kpi-md">842</div><div class="kpi-label">siswa pada file terakhir</div></div><div><div class="kpi-md">58</div><div class="kpi-label">guru</div></div><div><div class="kpi-md">24</div><div class="kpi-label">rombel</div></div></div>' +
        '<div class="alert warn" style="margin-top:18px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Dua baris perlu perbaikan</strong>NISN duplikat dan satu baris tanpa NISN. Bisa diperbaiki setelah impor.</div></div>' +
        '<div class="row" style="margin-top:18px"><button type="button" class="btn btn-primary" data-go="T3">Buka impor</button><button type="button" class="btn btn-ghost" data-act="wizardSkip">Lewati dulu</button></div>' +
        "</div></div>";
    } else if (s === 5) {
      body = '<div class="wizard-panel"><div class="card"><div class="card-head"><div><h2>Rekam wajah siswa</h2><p class="card-sub">Minimal satu foto jelas per siswa. Consent biometrik wajib aktif.</p></div></div>' +
        '<div class="row" style="gap:24px;flex-wrap:wrap"><div><div class="kpi-md">812</div><div class="kpi-label">sudah terdaftar</div></div><div><div class="kpi-md">96,4%</div><div class="kpi-label">cakupan</div></div><div><div class="kpi-md">18</div><div class="kpi-label">perlu tinjau</div></div></div>' +
        '<div class="progress" style="margin-top:18px"><span style="width:96.4%"></span></div>' +
        '<div class="row" style="margin-top:18px"><button type="button" class="btn btn-primary" data-go="T5">Buka biometrik</button><span class="hint">Bisa dilanjutkan setelah setup.</span></div>' +
        "</div></div>";
    } else {
      body = '<div class="wizard-panel"><div class="card"><div class="card-head"><div><h2>Setup selesai</h2><p class="card-sub">Periksa ringkasan sebelum membuka dashboard.</p></div>' + T.pill("AKTIF", "Siap") + "</div>" +
        '<div class="form-grid"><div><div class="tiny muted">Sekolah</div><strong>' + T.esc(app.wizard.name) + '</strong></div><div><div class="tiny muted">NPSN</div><strong>' + T.esc(app.wizard.npsn) + '</strong></div>' +
        '<div><div class="tiny muted">Zona waktu</div><strong>' + T.esc(app.wizard.timezone) + '</strong></div><div><div class="tiny muted">Jendela gerbang</div><strong>' + app.wizard.gateOpen + " sampai " + app.wizard.dismissal + '</strong></div>' +
        '<div><div class="tiny muted">Batas terlambat</div><strong>' + app.wizard.lateAfter + '</strong></div><div><div class="tiny muted">Geofence</div><strong>' + app.wizard.radius + " meter</strong></div>" +
        '<div><div class="tiny muted">Impor Dapodik</div><strong>4 dari 6 baris</strong></div><div><div class="tiny muted">Enrollment wajah</div><strong>812 dari 842 siswa</strong></div></div>' +
        '<div class="alert info" style="margin-top:16px">' + T.icon("check") + "<div><strong>Siap menerima operasional</strong>Kiosk dapat dipasangkan setelah Operator TU menyelesaikan pairing perangkat.</div></div>" +
        "</div></div>";
    }

    el.loginRoot.innerHTML =
      '<div class="page" style="max-width:980px;padding-top:32px">' +
        '<div class="between" style="margin-bottom:20px"><div class="login-logo"><span class="mark">TT</span> Setup ' + D.school.short + '</div><button type="button" class="btn btn-sm" data-go="T1">Keluar</button></div>' +
        '<div class="steps wizard-panel">' + steps.map(function (label, i) {
          const n = i + 1;
          return '<div class="step ' + (n === s ? "active" : n < s ? "done" : "") + '"><span class="n">' + (n < s ? "✓" : n) + "</span>" + label + "</div>";
        }).join("") + "</div>" +
        body +
        '<div class="between wizard-panel" style="margin-top:18px"><span class="tiny muted">Langkah ' + s + " dari 6</span>" +
        '<div class="row"><button type="button" class="btn" data-act="wizardBack"' + (s === 1 ? " disabled" : "") + ">Kembali</button>" +
        (s === 6 ? '<button type="button" class="btn btn-primary" data-act="wizardFinish">Selesai</button>' : '<button type="button" class="btn btn-primary" data-act="wizardNext">Lanjut</button>') +
        "</div></div>" +
      "</div>";

    el.loginRoot.querySelectorAll("[data-accent]").forEach(function (b) {
      b.style.outline = b.dataset.accent === app.wizard.accent ? "3px solid var(--ink)" : "none";
      b.style.outlineOffset = "2px";
      b.addEventListener("click", function () {
        app.wizard.accent = b.dataset.accent;
        el.loginRoot.querySelectorAll("[data-accent]").forEach(function (x) {
          x.style.outline = x === b ? "3px solid var(--ink)" : "none";
        });
        T.toast("Warna aksen demo dipilih.", "ok");
      });
    });
    const range = document.getElementById("wRadius");
    if (range) range.addEventListener("input", function () { document.getElementById("radiusValue").textContent = range.value; });
  }

  function collectWizard() {
    const get = function (id) { const n = document.getElementById(id); return n ? n.value : null; };
    if (document.getElementById("wLicense")) app.wizard.license = get("wLicense").trim();
    if (document.getElementById("wName")) {
      app.wizard.name = get("wName").trim();
      app.wizard.npsn = get("wNpsn").trim();
      app.wizard.principal = get("wPrincipal").trim();
      app.wizard.address = get("wAddress").trim();
    }
    if (document.getElementById("wRadius")) app.wizard.radius = Number(get("wRadius"));
    if (document.getElementById("wTimezone")) {
      app.wizard.timezone = get("wTimezone");
      app.wizard.gateOpen = get("wGateOpen").replace(":", ".");
      app.wizard.lateAfter = get("wLateAfter").replace(":", ".");
      app.wizard.dismissal = get("wDismissal").replace(":", ".");
    }
  }

  function wizardNext() {
    collectWizard();
    if (app.wizardStep === 1 && !app.wizard.license) {
      T.toast("License key wajib diisi.", "err");
      return;
    }
    if (app.wizardStep === 2 && (!app.wizard.name || !app.wizard.npsn)) {
      T.toast("Nama sekolah dan NPSN wajib diisi.", "err");
      return;
    }
    if (app.wizardStep < 6) {
      app.wizardStep++;
      render();
    }
  }

  function errorHtml() {
    const variants = {
      "403": { icon: "lock", title: "Akses ditolak", desc: "Role akun ini tidak memiliki izin untuk membuka halaman tersebut. Hubungi Operator TU jika akses diperlukan.", action: '<button class="btn btn-primary" data-go="T10">Kembali ke dashboard</button>' },
      "404": { icon: "search", title: "Halaman tidak ditemukan", desc: "Alamat yang dibuka tidak ada atau sudah dipindahkan. Periksa tautan, lalu kembali ke dashboard.", action: '<button class="btn btn-primary" data-go="T10">Kembali ke dashboard</button>' },
      "500": { icon: "alert", title: "Terjadi gangguan server", desc: "Permintaan gagal diproses. Data yang sudah tersimpan tidak berubah. Coba lagi beberapa saat.", action: '<button class="btn btn-primary" data-act="retryError">Coba lagi</button>' },
      offline: { icon: "wifiOff", title: "Koneksi ke server terputus", desc: "Perangkat masih bisa menampilkan data terakhir. Transaksi baru akan disimpan dan disinkronkan setelah koneksi pulih.", action: '<button class="btn btn-primary" data-act="retryError">Coba sambungkan</button>' },
      maintenance: { icon: "settings", title: "Pemeliharaan terjadwal", desc: "Aplikasi sedang diperbarui. Operasional gerbang tetap berjalan dengan antrean offline.", action: '<button class="btn" data-act="retryError">Muat ulang</button>' },
      license: { icon: "key", title: "Lisensi tidak cocok", desc: "Fingerprint perangkat tidak sesuai. Aplikasi berada di mode grace 14 hari dan read-only; absensi tetap berjalan.", action: '<button class="btn btn-primary" data-go="T1">Buka aktivasi</button>' }
    };
    const v = variants[app.errorVariant] || variants["403"];
    return T.pageHead({
      kicker: "X1 Status sistem",
      title: "Halaman status dan error",
      sub: "State yang harus tersedia untuk setiap kegagalan yang bisa dilihat pengguna.",
      actions: '<button class="btn" data-go="T10">Kembali ke dashboard</button>'
    }) +
      '<div class="filter-chips" style="margin-bottom:18px">' +
      Object.keys(variants).map(function (k) {
        return '<button type="button" class="chip ' + (k === app.errorVariant ? "active" : "") + '" data-error="' + k + '">' + k + "</button>";
      }).join("") + "</div>" +
      '<div class="card" style="max-width:720px;margin:40px auto;text-align:center;padding:48px 32px">' +
        '<div class="status-icon" style="width:64px;height:64px;border-radius:20px;background:var(--surface-muted);display:grid;place-items:center;margin:0 auto 18px">' + T.icon(v.icon) + "</div>" +
        '<div class="kpi-md" style="font-size:52px;margin-bottom:6px">' + (app.errorVariant === "license" ? "LISENSI" : app.errorVariant.toUpperCase()) + "</div>" +
        "<h2>" + v.title + "</h2><p class=\"muted\" style=\"margin:10px auto 22px;max-width:460px\">" + v.desc + "</p>" +
        '<div class="row" style="justify-content:center">' + v.action + "</div>" +
      "</div>";
  }

  T.screens = T.screens || {};
  T.screens.X1 = {
    render: errorHtml,
    init: function (root) {
      root.querySelectorAll("[data-error]").forEach(function (b) {
        b.addEventListener("click", function () {
          app.errorVariant = b.dataset.error;
          render();
        });
      });
    }
  };

  document.addEventListener("click", function (e) {
    const goBtn = e.target.closest("[data-go]");
    if (goBtn) {
      if (goBtn.tagName === "A") e.preventDefault();
      go(goBtn.dataset.go);
      return;
    }
    const printBtn = e.target.closest("[data-print]");
    if (printBtn) {
      window.open("print.html" + (printBtn.dataset.print || ""), "_blank");
      return;
    }
    const toastBtn = e.target.closest("[data-toast]");
    if (toastBtn) {
      T.toast(toastBtn.dataset.toast, toastBtn.dataset.type || "ok");
      return;
    }
    const act = e.target.closest("[data-act]");
    if (!act) return;
    if (act.dataset.act === "logout") {
      go("T1");
      return;
    }
    if (act.dataset.act === "wizardNext") { wizardNext(); return; }
    if (act.dataset.act === "wizardBack") { collectWizard(); app.wizardStep = Math.max(1, app.wizardStep - 1); render(); return; }
    if (act.dataset.act === "wizardSkip") { collectWizard(); app.wizardStep = 5; render(); return; }
    if (act.dataset.act === "wizardFinish") { collectWizard(); T.toast("Setup demo selesai. Sekolah siap dipakai.", "ok"); go("T10"); return; }
    if (act.dataset.act === "wizardLogo") { T.toast("Unggah logo disimulasikan pada prototype.", "warn"); return; }
    if (act.dataset.act === "retryError") {
      T.toast("Mencoba menghubungkan ulang...", "warn");
      setTimeout(function () { T.toast("Server belum merespons. Periksa jaringan sekolah.", "err"); }, 900);
      return;
    }
  });

  if (el.role) {
    el.role.addEventListener("change", function () {
      app.role = el.role.value;
      app.screen = ROLES[app.role].default;
      go(app.screen);
    });
  }
  if (el.screen) {
    el.screen.addEventListener("change", function () {
      app.screen = el.screen.value;
      if (SCREEN_ROLE[app.screen]) app.role = SCREEN_ROLE[app.screen];
      go(app.screen);
    });
  }

  (function initRoute() {
    const hash = (location.hash || "").replace("#", "");
    if (hash && hash.indexOf("/") > -1) {
      const parts = hash.split("/");
      if (ROLES[parts[0]] && T.screens[parts[1]]) {
        app.role = parts[0];
        app.screen = parts[1];
      }
    } else if (hash === "login") {
      app.screen = "T1";
    }
    render();
  })();
})();
