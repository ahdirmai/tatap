(function () {
  const T = window.TATAP;
  const D = window.DEMO;
  const view = document.getElementById("pView");
  const tokenSel = document.getElementById("pToken");
  const screenSel = document.getElementById("pScreen");

  const st = (T.parent = {
    token: "valid",
    screen: "O1",
    submitted: false,
    type: "Sakit",
    from: "2026-12-03",
    to: "2026-12-03",
    note: "",
    file: "",
    consent: { biometric: true, wa: true, photo: true, req: null, reEnroll: false }
  });

  function fmtDate(iso) {
    const d = new Date(iso + "T00:00:00");
    return d.getDate() + " " + (d.getMonth() === 11 ? "Des" : d.getMonth() === 10 ? "Nov" : d.toLocaleString("id-ID", { month: "short" })) + " " + d.getFullYear();
  }

  function header(back, title, state) {
    const badge = state === "expired" ? '<span class="pill expired">Berakhir</span>' : '<span class="pill hadir">Tautan aktif</span>';
    return '<div class="portal-head"><span class="mark">TT</span><div class="grow"><div class="name">' + T.esc(D.school.short) + '</div><div class="sub">Portal Orang Tua</div></div>' +
      (back ? '<button type="button" class="btn btn-ghost btn-sm" data-pscreen="O1">' + T.icon("arrowLeft") + "Kembali</button>" : badge) +
      "</div>" + (title ? '<h1 style="font-size:24px;letter-spacing:-0.03em;margin-bottom:4px">' + title + '</h1><p class="tiny muted" style="margin-bottom:14px">Tautan aman, tanpa login.</p>' : "");
  }

  function render() {
    tokenSel.value = st.token;
    screenSel.value = st.screen;
    if (st.token !== "valid" || st.screen === "O3") {
      view.innerHTML = renderExpired();
      return;
    }
    if (st.screen === "O2") {
      view.innerHTML = st.submitted ? renderReceipt() : renderForm();
      if (!st.submitted) bindForm();
      return;
    }
    if (st.screen === "O4") {
      view.innerHTML = renderConsent();
      return;
    }
    view.innerHTML = renderProof();
  }

  function renderProof() {
    const s = D.child;
    return header(false) +
      '<div class="token-banner">' + T.icon("lock") + "Tautan aman untuk Bapak Santoso · berlaku 24 jam, sekali pakai</div>" +
      '<div class="m-card" style="padding:14px"><div class="row" style="gap:12px">' + T.avatar(s.name, "lime", "lg") +
        '<div class="grow"><div class="tiny muted">Ananda</div><div style="font-size:16px;font-weight:700">' + T.esc(s.name) + '</div><div class="tiny muted">' + T.esc(s.cls) + " · NISN " + s.nisn + "</div></div>" + T.pill("AKTIF", "Aktif") + "</div></div>" +
      '<div class="proof-card" style="margin-top:12px">' +
        '<div class="proof-media"><div class="proof-icon" style="width:74px;height:74px;border-radius:50%;background:var(--surface);border:1px solid var(--line);display:grid;place-items:center;color:var(--muted-strong)">' + T.icon("camera") + '</div><span class="stamp">3 Des 2026 · 06.47</span><span class="tiny muted" style="position:absolute;left:12px;top:12px">Foto bukti gerbang demo</span></div>' +
        '<div class="proof-body"><div class="tiny muted">Bukti masuk gerbang</div>' +
          '<div class="proof-time"><strong>06.47</strong><div><div class="tiny muted">Waktu masuk</div>' + T.pill("HADIR", "Tepat waktu") + "</div></div>" +
          '<div class="hr"></div><div class="list-row"><span class="tiny muted">Metode</span><span class="tiny">Pemindaian wajah</span></div><div class="list-row"><span class="tiny muted">Perangkat</span><span class="tiny mono">KIOSK-GERBANG-01</span></div><div class="list-row"><span class="tiny muted">Notifikasi</span><span class="tiny">WhatsApp terkirim</span></div>' +
        "</div></div>" +
      '<div class="portal-actions"><button class="btn btn-primary btn-block" data-pscreen="O2">' + T.icon("file") + 'Ajukan izin atau sakit</button><button class="btn btn-ghost btn-block" id="contactSchool">' + T.icon("phone") + 'Hubungi sekolah</button><button class="btn btn-ghost btn-block" data-pscreen="O4">' + T.icon("shield") + "Consent dan privasi</button></div>" +
      '<div class="m-card" style="margin-top:12px"><div class="between" style="margin-bottom:4px"><div class="cell-name">3 hari terakhir</div><button class="btn btn-ghost btn-sm" id="refreshProof">' + T.icon("refresh") + 'Perbarui</button></div><ul class="timeline">' +
        '<li><span class="dot" style="background:var(--sage)"></span><div class="grow"><div class="between"><div class="t-title">3 Des 2026</div>' + T.pill("HADIR") + '</div><div class="t-sub">Masuk 06.47 · pulang 14.03</div></div></li>' +
        '<li><span class="dot" style="background:var(--sage)"></span><div class="grow"><div class="between"><div class="t-title">2 Des 2026</div>' + T.pill("HADIR") + '</div><div class="t-sub">Masuk 06.44 · pulang 13.58</div></div></li>' +
        '<li><span class="dot" style="background:var(--sage)"></span><div class="grow"><div class="between"><div class="t-title">1 Des 2026</div>' + T.pill("HADIR") + '</div><div class="t-sub">Masuk 06.51 · pulang 14.01</div></div></li>' +
      "</ul></div>" +
      '<p class="tiny muted" style="text-align:center;margin-top:16px">Pesan ini dikirim otomatis oleh TATAP. Balas WhatsApp sekolah jika ada pertanyaan.</p>';
  }

  function renderForm() {
    const s = D.child;
    return header(true, "Ajukan izin") +
      '<div class="m-card" style="padding:12px"><div class="row" style="gap:10px">' + T.avatar(s.name, "lime") + '<div class="grow"><div class="tiny muted">Untuk ananda</div><div style="font-size:13px;font-weight:700">' + T.esc(s.name) + '</div><div class="tiny muted">' + T.esc(s.cls) + "</div></div>" + T.pill("AKTIF", "Terkunci") + "</div></div>" +
      '<div class="tabs" style="margin:12px 0">' + ["Sakit", "Izin", "Dispensasi"].map(function (t) {
        return '<button class="tab ' + (st.type === t ? "active" : "") + '" data-ptype="' + t + '">' + t + "</button>";
      }).join("") + "</div>" +
      '<div class="m-card"><div class="form-grid" style="grid-template-columns:1fr"><div class="field"><label for="pFrom">Tanggal mulai</label><input class="input" type="date" id="pFrom" value="' + st.from + '"></div>' +
      '<div class="field"><label for="pTo">Tanggal selesai</label><input class="input" type="date" id="pTo" value="' + st.to + '"></div>' +
      '<div class="field"><label for="pNote">Keterangan</label><textarea class="textarea" id="pNote" placeholder="Contoh: demam sejak semalam, surat dokter terlampir.">' + T.esc(st.note) + "</textarea></div>" +
      '<div class="field"><label>Lampiran</label><label class="file-row" style="cursor:pointer"><input type="file" id="pFile" accept="image/*,.pdf" hidden>' + T.icon("file") + '<span class="grow"><span class="name" id="pFileName">' + (st.file || "Pilih foto surat atau PDF") + '</span><span class="cell-sub">Satu file, maksimal 5 MB</span></span>' + T.icon("upload") + "</label></div></div>" +
      '<div id="pError" style="margin-top:10px"></div>' +
      '<button class="btn btn-primary btn-block" style="margin-top:12px" id="pSubmit">Kirim pengajuan</button></div>' +
      '<div class="alert info" style="margin-top:12px">' + T.icon("info") + "<div><strong>Wali kelas akan memverifikasi</strong>Status kehadiran pada tanggal tersebut berubah setelah disetujui.</div></div>" +
      '<p class="tiny muted" style="text-align:center;margin-top:14px">Data hanya dipakai untuk keperluan kehadiran di sekolah ini.</p>';
  }

  function renderReceipt() {
    return header(true, "Pengajuan terkirim") +
      '<div class="m-card" style="text-align:center;padding:30px 18px"><div class="ok-ring" style="width:64px;height:64px;border-radius:50%;background:var(--amber);color:var(--on-amber);display:grid;place-items:center;margin:0 auto 14px">' + T.icon("clock") + "</div>" +
      '<h2 style="font-size:20px">Menunggu wali kelas</h2><p class="hint" style="margin-top:6px">' + st.type + " untuk " + fmtDate(st.from) + (st.to !== st.from ? " sampai " + fmtDate(st.to) : "") + " sudah dikirim. Anda akan menerima WhatsApp saat status berubah.</p>" +
      '<div class="row" style="justify-content:center;margin-top:12px">' + T.pill("PENDING", "Menunggu verifikasi") + '</div><div class="hr"></div><div class="tiny muted" style="text-align:left">Lampiran: ' + T.esc(st.file || "tidak ada") + "</div></div>" +
      '<div class="portal-actions"><button class="btn btn-primary btn-block" data-pscreen="O1">Kembali ke bukti kehadiran</button><button class="btn btn-ghost btn-block" id="resetLeave">Ajukan izin lain</button></div>';
  }

  function renderConsent() {
    const c = st.consent;
    const s = D.child;
    const pill = function (on) { return on ? T.pill("AKTIF", "Aktif") : T.pill("NEUTRAL", "Dicabut"); };
    return header(true, "Consent & privasi", "valid") +
      '<div class="token-banner">' + T.icon("lock") + "Data consent untuk satu anak · tautan berlaku 24 jam</div>" +
      '<div class="m-card" style="padding:12px"><div class="row" style="gap:10px">' + T.avatar(s.name, "lime") + '<div class="grow"><div class="tiny muted">Ananda</div><div style="font-size:13px;font-weight:700">' + T.esc(s.name) + '</div><div class="tiny muted">' + T.esc(s.cls) + "</div></div>" + T.pill("AKTIF", "Terverifikasi") + "</div></div>" +
      (c.req ? '<div class="alert warn" style="margin-top:12px">' + T.icon("clock") + '<div><strong>Permintaan ' + (c.req === "delete" ? "hapus" : "ekspor") + ' data dicatat</strong>Diproses maksimal 14 hari. Nomor referensi PRV-2026-0842. Audit tersimpan.</div></div>' : "") +
      '<div class="m-card" style="margin-top:12px"><div class="between"><div class="row" style="gap:8px">' + T.icon("shield") + '<strong style="font-size:13px">Biometrik wajah</strong></div>' + pill(c.biometric) + "</div>" +
        '<p class="hint" style="margin-top:6px">Embedding 128 dimensi dipakai untuk presensi gerbang. Tanpa consent aktif, enrollment dan pemindaian baru ditolak. Foto mentah disimpan 30 hari.</p>' +
        (c.reEnroll ? '<div class="alert warn" style="margin-top:8px">' + T.icon("info") + "<div><strong>Enrollment ulang diperlukan</strong>Consent sudah dicatat. Operator TU perlu mengambil wajah baru.</div></div>" : "") +
        (c.biometric ? '<button class="btn btn-danger btn-block" style="margin-top:10px" id="revokeBio">Cabut consent biometrik</button>' : '<button class="btn btn-primary btn-block" style="margin-top:10px" id="grantBio">Beri consent biometrik</button>') +
      "</div>" +
      '<div class="m-card" style="margin-top:12px"><div class="between"><div class="row" style="gap:8px">' + T.icon("message") + '<strong style="font-size:13px">Notifikasi WhatsApp</strong></div>' + pill(c.wa) + "</div>" +
        '<p class="hint" style="margin-top:6px">Kirim bukti kehadiran dan status izin ke nomor wali terdaftar. Mematikan consent menghentikan seluruh notifikasi WA.</p>' +
        '<button class="btn btn-block" style="margin-top:10px" id="toggleWa">' + (c.wa ? "Hentikan notifikasi WA" : "Aktifkan notifikasi WA") + "</button></div>" +
      '<div class="m-card" style="margin-top:12px"><div class="between"><div class="row" style="gap:8px">' + T.icon("camera") + '<strong style="font-size:13px">Foto bukti gerbang</strong></div>' + pill(c.photo) + "</div>" +
        '<p class="hint" style="margin-top:6px">Foto diambil saat scan gerbang dan dipakai sebagai bukti kehadiran. Retensi 30 hari, lalu dihapus otomatis.</p>' +
        '<button class="btn btn-block" style="margin-top:10px" id="togglePhoto">' + (c.photo ? "Matikan penyimpanan foto" : "Aktifkan penyimpanan foto") + "</button></div>" +
      '<div class="m-card" style="margin-top:12px"><div class="cell-name">Retensi dan hak subjek data</div><div class="list-row"><span class="tiny muted">Foto gerbang</span><span class="tiny">30 hari</span></div><div class="list-row"><span class="tiny muted">Embedding wajah</span><span class="tiny">Lulus + 1 tahun</span></div><div class="list-row"><span class="tiny muted">Audit consent</span><span class="tiny">1 tahun</span></div><div class="hr"></div>' +
        '<div class="row"><button class="btn btn-sm" id="exportData">Ajukan ekspor data</button><button class="btn btn-sm btn-danger" id="deleteData">Ajukan hapus data</button></div></div>' +
      '<p class="tiny muted" style="text-align:center;margin-top:14px"><button class="linklike" id="policyLink">Kebijakan privasi sekolah</button> · permintaan diproses maksimal 14 hari.</p>';
  }

  function renderExpired() {
    const expired = st.token === "expired";
    return header(false, null, "expired") +
      '<div class="m-card" style="text-align:center;padding:30px 20px"><div class="ok-ring" style="width:64px;height:64px;border-radius:50%;background:var(--coral);color:var(--on-coral);display:grid;place-items:center;margin:0 auto 14px">' + T.icon("lock") + "</div>" +
      '<h2 style="font-size:20px">' + (expired ? "Tautan sudah kedaluwarsa" : "Tautan tidak valid") + "</h2>" +
      '<p class="hint" style="margin-top:8px">Demi keamanan, halaman ini tidak menampilkan nama, kelas, foto, atau data kehadiran anak. Tautan bukti kehadiran berlaku 24 jam dan hanya dapat dipakai sekali.</p>' +
      '<div class="alert" style="margin-top:16px;text-align:left"><div><strong>Kemungkinan penyebab</strong><ul style="margin:6px 0 0 16px;padding:0;font-size:12px;line-height:1.7"><li>Tautan sudah lewat 24 jam</li><li>Tautan sudah dipakai atau dicabut</li><li>Pesan diteruskan ke nomor lain</li></ul></div></div></div>' +
      '<div class="m-card" style="margin-top:12px"><div class="cell-name">Minta tautan baru</div><p class="hint" style="margin-top:4px">Hubungi Operator TU sekolah. Sebutkan nama dan kelas anak, lalu minta tautan baru dikirim ke nomor WhatsApp terdaftar.</p>' +
      '<div class="hr"></div><div class="list-row"><span class="tiny muted">Telepon TU</span><span class="tiny mono">' + T.esc(D.school.phone) + '</span></div><div class="list-row"><span class="tiny muted">Jam layanan</span><span class="tiny">07.00 sampai 15.00 WIB</span></div>' +
      '<button class="btn btn-primary btn-block" style="margin-top:12px" id="callSchool">' + T.icon("phone") + 'Hubungi Operator TU</button></div>' +
      '<p class="tiny muted" style="text-align:center;margin-top:16px">Tidak ada data anak yang ditampilkan pada halaman ini.</p>';
  }

  function bindForm() {
    document.querySelectorAll("[data-ptype]").forEach(function (b) {
      b.addEventListener("click", function () { st.type = b.dataset.ptype; render(); });
    });
    const from = document.querySelector("#pFrom");
    const to = document.querySelector("#pTo");
    const note = document.querySelector("#pNote");
    const file = document.querySelector("#pFile");
    from.addEventListener("change", function () { st.from = from.value; });
    to.addEventListener("change", function () { st.to = to.value; });
    note.addEventListener("input", function () { st.note = note.value; });
    file.addEventListener("change", function () {
      if (file.files[0]) {
        st.file = file.files[0].name;
        document.querySelector("#pFileName").textContent = st.file;
      }
    });
    document.querySelector("#pSubmit").addEventListener("click", function () {
      st.from = from.value;
      st.to = to.value;
      st.note = note.value;
      const err = document.querySelector("#pError");
      if (!st.from || !st.to || st.to < st.from) {
        err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Rentang tanggal tidak valid.</div>";
        return;
      }
      if (st.note.trim().length < 5) {
        err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Keterangan minimal 5 karakter.</div>";
        note.focus();
        return;
      }
      if (st.type === "Sakit" && !st.file) {
        err.innerHTML = '<div class="error-text">' + T.icon("alert") + "Izin sakit wajib melampirkan surat atau foto bukti.</div>";
        return;
      }
      st.submitted = true;
      render();
      T.toast("Pengajuan terkirim ke wali kelas.", "ok");
    });
  }

  document.addEventListener("click", function (e) {
    const nav = e.target.closest("[data-pscreen]");
    if (nav) {
      st.screen = nav.dataset.pscreen;
      if (st.screen !== "O2") st.submitted = false;
      try { history.replaceState(null, "", "#" + st.token + "/" + st.screen); } catch (err) { /* file protocol */ }
      render();
      return;
    }
    const toastBtn = e.target.closest("[data-toast]");
    if (toastBtn) { T.toast(toastBtn.dataset.toast, toastBtn.dataset.type || "ok"); return; }
    if (e.target.closest("#contactSchool") || e.target.closest("#callSchool")) {
      if (navigator.clipboard) navigator.clipboard.writeText(D.school.phone);
      T.toast("Nomor Operator TU disalin: " + D.school.phone, "ok");
      return;
    }
    if (e.target.closest("#refreshProof")) { T.toast("Bukti kehadiran diperbarui.", "ok"); return; }
    if (e.target.closest("#resetLeave")) { st.submitted = false; st.screen = "O2"; st.file = ""; st.note = ""; render(); }
    if (e.target.closest("#revokeBio")) {
      const d = T.modal({
        title: "Cabut consent biometrik?",
        sub: "Tindakan ini menghentikan enrollment dan pemindaian wajah baru.",
        body: '<div class="alert warn">' + T.icon("alert") + "<div><strong>Embedding aktif akan dihapus</strong>Kartu QR dan absen GPS tetap berfungsi. Untuk mengaktifkan wajah lagi, diperlukan consent baru dan enrollment ulang.</div></div>",
        footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="confirmRevokeBio">Cabut consent</button>'
      });
      d.querySelector("#confirmRevokeBio").addEventListener("click", function () {
        st.consent.biometric = false;
        st.consent.reEnroll = false;
        d.close();
        render();
        T.toast("Consent biometrik dicabut. Embedding dihapus dari sistem.", "ok");
      });
      return;
    }
    if (e.target.closest("#grantBio")) {
      st.consent.biometric = true;
      st.consent.reEnroll = true;
      render();
      T.toast("Consent dicatat. Enrollment ulang diperlukan di TU.", "ok");
      return;
    }
    if (e.target.closest("#toggleWa")) {
      st.consent.wa = !st.consent.wa;
      render();
      T.toast(st.consent.wa ? "Notifikasi WhatsApp diaktifkan." : "Notifikasi WhatsApp dihentikan.", st.consent.wa ? "ok" : "warn");
      return;
    }
    if (e.target.closest("#togglePhoto")) {
      st.consent.photo = !st.consent.photo;
      render();
      T.toast(st.consent.photo ? "Penyimpanan foto diaktifkan." : "Penyimpanan foto dimatikan. Bukti foto tidak lagi disimpan.", "ok");
      return;
    }
    if (e.target.closest("#exportData")) {
      st.consent.req = "export";
      render();
      T.toast("Permintaan ekspor data dicatat. Diproses maksimal 14 hari.", "ok");
      return;
    }
    if (e.target.closest("#deleteData")) {
      const d = T.modal({
        title: "Ajukan hapus data?",
        sub: "Permintaan akan diverifikasi Operator TU sebelum diproses.",
        body: '<div class="alert error">' + T.icon("alert") + "<div><strong>Data yang dihapus</strong>Foto, embedding, dan riwayat notifikasi. Data presensi akademik tetap disimpan sesuai kewajiban sekolah.</div></div><div class=\"field\" style=\"margin-top:12px\"><label for=\"deleteWord\">Ketik HAPUS untuk melanjutkan</label><input class=\"input\" id=\"deleteWord\" autocomplete=\"off\"></div>",
        footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="confirmDeleteData">Ajukan hapus</button>'
      });
      d.querySelector("#confirmDeleteData").addEventListener("click", function () {
        if (d.querySelector("#deleteWord").value !== "HAPUS") {
          T.toast("Ketik HAPUS dengan huruf kapital.", "err");
          return;
        }
        st.consent.biometric = false;
        st.consent.wa = false;
        st.consent.photo = false;
        st.consent.req = "delete";
        d.close();
        render();
        T.toast("Permintaan hapus data dicatat. Operator TU akan memverifikasi.", "ok");
      });
      return;
    }
    if (e.target.closest("#policyLink")) {
      T.toast("Kebijakan privasi sekolah dibuka pada prototype.", "ok");
      return;
    }
  });

  tokenSel.addEventListener("change", function () {
    st.token = tokenSel.value;
    st.screen = st.token === "valid" ? "O1" : "O3";
    render();
  });
  screenSel.addEventListener("change", function () {
    st.screen = screenSel.value;
    if (st.screen === "O3") st.token = "expired";
    if (st.screen === "O1" || st.screen === "O2" || st.screen === "O4") st.token = "valid";
    st.submitted = false;
    render();
  });

  (function init() {
    const hash = (location.hash || "").replace("#", "");
    if (hash.indexOf("/") > -1) {
      const p = hash.split("/");
      if (["valid", "expired", "invalid"].indexOf(p[0]) > -1 && ["O1", "O2", "O3", "O4"].indexOf(p[1]) > -1) {
        st.token = p[0];
        st.screen = p[1];
      }
    }
    render();
  })();
})();
