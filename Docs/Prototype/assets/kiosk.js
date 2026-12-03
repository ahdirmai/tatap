(function () {
  const T = window.TATAP;
  const D = window.DEMO;

  const state = {
    offline: false,
    direction: "IN",
    queue: [],
    scanned: new Set(),
    ticker: [],
    pin: "",
    unlocked: false,
    passCp: "OUT",
    pendingDir: null,
    pendingTimer: null,
    scanning: false,
    resultTimer: null
  };

  const el = {
    fit: document.getElementById("kioskFit"),
    viewport: document.getElementById("viewport"),
    clock: document.getElementById("clock"),
    dotServer: document.getElementById("dotServer"),
    dotEngine: document.getElementById("dotEngine"),
    latency: document.getElementById("latency"),
    banner: document.getElementById("offlineBanner"),
    queueLabel: document.getElementById("queueLabel"),
    faceFrame: document.getElementById("faceFrame"),
    scanline: document.getElementById("scanline"),
    camHint: document.getElementById("camHint"),
    camSub: document.getElementById("camSub"),
    result: document.getElementById("result"),
    ticker: document.getElementById("ticker"),
    qrError: document.getElementById("qrError"),
    pinDisplay: document.getElementById("pinDisplay"),
    pinError: document.getElementById("pinError"),
    pinView: document.getElementById("pinView"),
    syncView: document.getElementById("syncView"),
    syncAccepted: document.getElementById("syncAccepted"),
    syncDuplicate: document.getElementById("syncDuplicate"),
    syncFailed: document.getElementById("syncFailed"),
    syncList: document.getElementById("syncList"),
    syncNote: document.getElementById("syncNote"),
    syncNow: document.getElementById("syncNow"),
    passResult: document.getElementById("passResult"),
    offlineToggle: document.getElementById("offlineToggle")
  };

  const overlays = {
    qr: document.getElementById("overlayQr"),
    sync: document.getElementById("overlaySync"),
    pass: document.getElementById("overlayPass"),
    help: document.getElementById("overlayHelp")
  };

  function fit() {
    const maxW = window.innerWidth - 32;
    const maxH = window.innerHeight - 48 - 180;
    const scale = Math.max(0.2, Math.min(1, maxW / 1280, maxH / 800));
    el.viewport.style.transform = "scale(" + scale + ")";
    el.fit.style.width = 1280 * scale + "px";
    el.fit.style.height = 800 * scale + "px";
    const sim = document.querySelector(".sim-panel");
    if (sim) sim.style.maxWidth = 1280 * scale + "px";
  }
  window.addEventListener("resize", fit);
  fit();

  let seconds = 6 * 3600 + 47 * 60 + 32;
  function renderClock() {
    seconds++;
    const h = Math.floor(seconds / 3600) % 24;
    const m = Math.floor(seconds / 60) % 60;
    el.clock.textContent = String(h).padStart(2, "0") + "." + String(m).padStart(2, "0");
  }
  setInterval(renderClock, 1000);

  function speak(text) {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "id-ID";
      u.rate = 0.97;
      u.pitch = 1;
      window.speechSynthesis.speak(u);
    } catch (e) { /* audio optional */ }
  }

  function setFrame(kind) {
    el.faceFrame.className = "k-face-frame" + (kind ? " state-" + kind : "");
  }

  function baseHint() {
    if (state.offline) {
      el.camHint.firstChild.textContent = "Mode offline: absensi disimpan sementara";
      el.camSub.textContent = "Identitas diverifikasi setelah koneksi pulih. Gerbang dibuka manual oleh petugas.";
      return;
    }
    if (state.direction === "OUT") {
      el.camHint.firstChild.textContent = "Posisikan wajah untuk absen pulang";
      el.camSub.textContent = "Pastikan siswa berada di area gerbang sebelum keluar.";
      return;
    }
    el.camHint.firstChild.textContent = "Posisikan wajah di dalam bingkai";
    el.camSub.textContent = "Scan selesai dalam 0,5 detik. Masker tebal atau helm? Gunakan QR.";
  }

  function showOverlay(name) {
    Object.values(overlays).forEach(function (o) { o.classList.remove("show"); });
    if (name) {
      overlays[name].classList.add("show");
      const focusable = overlays[name].querySelector("button");
      if (focusable) focusable.focus();
      document.body.dataset.overlay = name;
    } else {
      delete document.body.dataset.overlay;
    }
  }

  function hideResult() {
    clearTimeout(state.resultTimer);
    el.result.className = "k-result";
    el.result.innerHTML = "";
    document.getElementById("kiosk").classList.remove("result-on");
  }

  function scheduleReset(ms) {
    clearTimeout(state.resultTimer);
    state.resultTimer = setTimeout(function () {
      hideResult();
      setFrame("");
      baseHint();
    }, ms || 1200);
  }

  function resultMarkup(o) {
    if (o.kind === "unknown") {
      return '<div class="avatar xl coral">?</div>' +
        '<div class="grow"><div class="r-name" style="font-size:30px">Wajah belum dikenali</div>' +
        '<div class="r-sub">Coba lagi dengan pencahayaan lebih baik, atau gunakan QR di kartu pelajar.</div>' +
        '<div class="r-status" style="color:var(--on-coral)">' + T.icon("alert") + "Tidak ada kecocokan di atas ambang</div></div>";
    }
    if (o.kind === "offline") {
      return '<div class="avatar xl" style="background:var(--pending);color:var(--ink)">' + T.icon("lock") + "</div>" +
        '<div class="grow"><div class="r-name" style="font-size:30px">Tersimpan, menunggu verifikasi</div>' +
        '<div class="r-sub">Antrean #' + o.queue + ". Identitas tidak ditampilkan saat offline dan akan diverifikasi setelah sinkronisasi.</div>" +
        '<div class="r-status" style="color:var(--muted-strong)">' + T.icon("clock") + "Mode offline</div></div>" +
        '<div class="r-time"><div class="big">' + o.time + '</div><div class="lbl">' + (state.direction === "IN" ? "DICATAT" : "DICATAT") + "</div></div>";
    }
    if (o.kind === "ambiguous") {
      return '<div class="avatar xl amber">?</div>' +
        '<div class="grow"><div class="r-name" style="font-size:30px">Perlu konfirmasi petugas</div>' +
        '<div class="r-sub">Dua kandidat memiliki kemiripan dekat. Tidak ada identitas yang ditampilkan di layar publik. Petugas memverifikasi manual atau siswa memakai QR.</div>' +
        '<div class="r-status" style="color:var(--on-amber)">' + T.icon("alert") + "Ambiguous · tidak dicatat otomatis</div></div>";
    }
    if (o.kind === "spoof") {
      return '<div class="avatar xl coral">!</div>' +
        '<div class="grow"><div class="r-name" style="font-size:30px">Gunakan wajah asli</div>' +
        '<div class="r-sub">Foto layar atau video replay terdeteksi. Hadapkan wajah langsung ke kamera. Percobaan ini tidak dicatat sebagai kehadiran.</div>' +
        '<div class="r-status" style="color:var(--on-coral)">' + T.icon("alert") + "Spoof suspect</div></div>";
    }
    const toneClass = o.kind === "late" ? "amber" : o.kind === "duplicate" ? "neutral" : "green";
    const av = o.kind === "late" ? "amber" : o.kind === "duplicate" ? "" : "lime";
    const statusIcon = o.kind === "late" ? "clock" : o.kind === "duplicate" ? "info" : "check";
    const statusColor = o.kind === "late" ? "var(--on-amber)" : o.kind === "duplicate" ? "var(--muted-strong)" : "var(--on-sage)";
    return T.avatar(o.name, av, "xl") +
      '<div class="grow"><div class="r-name">' + T.esc(o.name) + "</div>" +
      '<div class="r-meta">' + T.esc(o.cls) + " · NISN " + T.esc(o.nisn) + "</div>" +
      '<div class="r-status" style="color:' + statusColor + '">' + T.icon(statusIcon) + T.esc(o.status) + "</div></div>" +
      '<div class="r-time"><div class="big">' + o.time + '</div><div class="lbl">' + o.direction + "</div>" +
      '<div class="r-tts">' + T.icon("message") + "Suara aktif</div></div>";
  }

  function showResult(o) {
    hideResult();
    const tone = o.kind === "late" ? "amber" : o.kind === "unknown" ? "neutral" : o.kind === "offline" ? "neutral" : o.kind === "duplicate" ? "neutral" : o.kind === "spoof" ? "coral" : o.kind === "ambiguous" ? "amber" : "green";
    el.result.className = "k-result show " + tone;
    el.result.innerHTML = resultMarkup(o);
    document.getElementById("kiosk").classList.add("result-on");
    if (o.kind === "ambiguous") return;
    scheduleReset(o.kind === "unknown" ? 2000 : o.kind === "offline" ? 1500 : 1200);
  }

  function addTicker(name, time) {
    state.ticker.unshift({ name: name, time: time });
    state.ticker = state.ticker.slice(0, 3);
    el.ticker.innerHTML = state.ticker.map(function (t) {
      return '<div class="t-row">' + T.avatar(t.name, "sage") + "<strong>" + T.esc(t.name) + '</strong><span class="t-time">' + t.time + "</span></div>";
    }).join("");
    el.ticker.classList.add("show");
  }

  function liveness() {
    if (state.scanning) return;
    hideResult();
    setFrame("blue");
    el.scanline.classList.add("show");
    el.camHint.firstChild.textContent = "Kedipkan mata atau hadapkan wajah lurus";
    el.camSub.textContent = "Verifikasi liveness berjalan. Waktu 5 detik.";
    speak("Silakan kedipkan mata untuk verifikasi.");
    setTimeout(function () {
      el.scanline.classList.remove("show");
      setFrame("");
      baseHint();
    }, 5000);
  }

  function scan(kind) {
    if (state.scanning) return;
    state.scanning = true;
    hideResult();
    setFrame("scan");
    el.scanline.classList.add("show");
    el.camHint.firstChild.textContent = "Memindai wajah...";
    el.camSub.textContent = "Mohon diam sejenak dan melihat ke kamera.";
    const delay = kind === "unknown" ? 780 : 520;

    setTimeout(function () {
      state.scanning = false;
      el.scanline.classList.remove("show");

      if (state.offline) {
        state.queue.push({ time: "06.5" + (2 + state.queue.length), direction: state.direction });
        updateQueue();
        setFrame("neutral");
        showResult({ kind: "offline", queue: state.queue.length, time: "06.5" + (1 + state.queue.length) });
        speak("Absensi tersimpan. Menunggu verifikasi.");
        return;
      }

      if (kind === "ambiguous") {
        setFrame("amber");
        showResult({ kind: "ambiguous" });
        speak("Perlu konfirmasi petugas. Silakan gunakan kode QR atau hubungi petugas.");
        return;
      }

      if (kind === "spoof") {
        setFrame("red");
        showResult({ kind: "spoof" });
        speak("Gunakan wajah asli. Foto layar tidak diterima.");
        return;
      }

      if (kind === "unknown") {
        setFrame("neutral");
        showResult({ kind: "unknown" });
        speak("Maaf, wajah belum dikenali. Silakan coba lagi atau gunakan kode QR.");
        return;
      }

      if (kind === "budi") {
        if (state.scanned.has("budi")) {
          setFrame("neutral");
          showResult({ kind: "duplicate", name: "Budi Santoso", cls: "XI IPA 2", nisn: "0078123456", time: "06.47", direction: "MASUK", status: "Sudah tercatat hari ini" });
          speak("Absensi hari ini sudah tercatat.");
          return;
        }
        state.scanned.add("budi");
        const out = state.direction === "OUT";
        const payload = {
          kind: "ok", name: "Budi Santoso", cls: "XI IPA 2", nisn: "0078123456",
          time: out ? "14.03" : "06.47", direction: out ? "PULANG" : "MASUK",
          status: out ? "Pulang, hati-hati di jalan" : "Masuk tepat waktu"
        };
        setFrame("green");
        showResult(payload);
        addTicker(payload.name, payload.time);
        speak(out ? "Hati-hati di jalan, Budi Santoso." : "Selamat pagi, Budi Santoso. Kelas sebelas IPA dua.");
        return;
      }

      if (kind === "late") {
        const out = state.direction === "OUT";
        const payload = {
          kind: out ? "ok" : "late", name: "Fajar Nugroho", cls: "XI IPS 1", nisn: "0078123455",
          time: out ? "14.10" : "07.12", direction: out ? "PULANG" : "MASUK",
          status: out ? "Pulang" : "Terlambat 12 menit"
        };
        setFrame(out ? "green" : "amber");
        showResult(payload);
        addTicker(payload.name, payload.time);
        speak(out ? "Hati-hati di jalan, Fajar Nugroho." : "Selamat pagi, Fajar Nugroho. Tercatat terlambat pukul tujuh lewat dua belas.");
      }
    }, delay);
  }

  function updateQueue() {
    el.queueLabel.textContent = "Antrean: " + state.queue.length;
  }

  function setOffline(on) {
    state.offline = on;
    el.offlineToggle.checked = on;
    el.banner.classList.toggle("show", on);
    el.dotServer.classList.toggle("off", on);
    el.dotEngine.classList.toggle("off", on);
    el.latency.textContent = on ? "Antrean lokal" : "42 ms";
    el.queueLabel.textContent = "Antrean: " + state.queue.length;
    if (on) {
      state.ticker = [];
      el.ticker.innerHTML = "";
      el.ticker.classList.remove("show");
    }
    setFrame(on ? "neutral" : "");
    baseHint();
    hideResult();
    if (!on && state.queue.length) {
      setTimeout(function () {
        openSync(true);
      }, 450);
    }
  }

  function openSync(auto) {
    state.pin = "";
    renderPin();
    el.pinError.style.display = "none";
    if (state.unlocked) {
      el.pinView.hidden = true;
      el.syncView.hidden = false;
      renderSync();
    } else {
      el.pinView.hidden = false;
      el.syncView.hidden = true;
    }
    showOverlay("sync");
  }

  function renderSync() {
    const n = state.queue.length;
    el.syncAccepted.textContent = "0";
    el.syncDuplicate.textContent = "0";
    el.syncFailed.textContent = "0";
    el.syncNow.disabled = n === 0 || state.offline;
    if (n === 0) {
      el.syncList.innerHTML = "";
      el.syncNote.style.display = "flex";
      el.syncNote.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Tidak ada antrean</strong>Semua transaksi sudah tersinkron.</div>';
      return;
    }
    el.syncNote.style.display = "flex";
    el.syncNote.innerHTML = state.offline
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 9a15 15 0 0 1 18 0M6 12.5a10 10 0 0 1 12 0"/><path d="M12 20h.01M3 3l18 18"/></svg><div><strong>Masih offline</strong>Sambungkan jaringan sebelum sinkronisasi.</div>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>' + n + " item siap dikirim</strong>Kirim batch idempotent, maksimal 50 item per permintaan.</div>";
    el.syncList.innerHTML = state.queue.map(function (q, i) {
      return '<div class="k-sync-row"><span class="pill neutral">#' + (i + 1) + '</span><span class="grow">Scan wajah, arah ' + (q.direction === "IN" ? "masuk" : "pulang") + '</span><span class="mono">' + q.time + "</span></div>";
    }).join("");
  }

  function syncNow() {
    if (!state.queue.length || state.offline) return;
    el.syncNow.disabled = true;
    el.syncNow.textContent = "Menyinkronkan...";
    setTimeout(function () {
      const n = state.queue.length;
      el.syncAccepted.textContent = String(n);
      el.syncDuplicate.textContent = "0";
      el.syncFailed.textContent = "0";
      el.syncList.innerHTML = state.queue.map(function (q, i) {
        return '<div class="k-sync-row"><span class="pill hadir">#' + (i + 1) + "</span><span class=\"grow\">Diterima</span><span class=\"mono\">" + q.time + "</span></div>";
      }).join("");
      state.queue = [];
      updateQueue();
      el.syncNow.disabled = true;
      el.syncNow.textContent = "Selesai";
      el.syncNote.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg><div><strong>Sinkron selesai</strong>' + n + " transaksi diterima tanpa duplikasi.</div>";
      T.toast(n + " transaksi tersinkron tanpa duplikasi.", "ok");
    }, 900);
  }

  function renderPin() {
    el.pinDisplay.innerHTML = Array.from({ length: 6 }).map(function (_, i) {
      return "<span>" + (state.pin[i] ? "•" : "") + "</span>";
    }).join("");
  }

  function pinKey(key) {
    if (key === "clear") state.pin = "";
    else if (key === "back") state.pin = state.pin.slice(0, -1);
    else if (state.pin.length < 6) state.pin += key;
    renderPin();
    el.pinError.style.display = "none";
    if (state.pin.length === 6) {
      if (state.pin === "240108") {
        state.unlocked = true;
        el.pinView.hidden = true;
        el.syncView.hidden = false;
        renderSync();
        T.toast("Panel petugas dibuka.", "ok");
      } else {
        el.pinError.style.display = "flex";
        state.pin = "";
        renderPin();
        setTimeout(function () { el.pinDisplay.classList.remove("shake"); }, 300);
      }
    }
  }

  function validatePass() {
    const cp = state.passCp;
    const html = '<div class="alert info" style="background:var(--sage);border-color:#bbf7d0;color:var(--on-sage)">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg>' +
      "<div><strong>VALID, " + (cp === "OUT" ? "boleh keluar" : "sudah kembali") + "</strong>" +
      (cp === "OUT" ? "Nadia Putri, XI IPA 2. Kembali sebelum 10.30." : "Nadia Putri, XI IPA 2. Tercatat kembali pukul 10.12.") +
      "</div></div>";
    el.passResult.innerHTML = html;
    speak(cp === "OUT" ? "Izin keluar valid. Kembali sebelum pukul sepuluh tiga puluh." : "Izin kembali valid. Terima kasih.");
  }

  function confirmDirection(dir) {
    if (dir === state.direction) return;
    document.querySelectorAll("[data-dir]").forEach(function (b) {
      if (b.dataset.label) {
        b.textContent = b.dataset.label;
        delete b.dataset.label;
      }
      b.classList.remove("pending");
    });
    const btn = document.querySelector('[data-dir="' + dir + '"]');
    if (state.pendingDir !== dir) {
      clearTimeout(state.pendingTimer);
      state.pendingDir = dir;
      document.querySelectorAll("[data-dir]").forEach(function (b) { b.classList.remove("pending"); });
      btn.dataset.label = btn.textContent;
      btn.textContent = "Tap lagi";
      btn.classList.add("pending");
      state.pendingTimer = setTimeout(function () {
        btn.textContent = btn.dataset.label || dir;
        btn.classList.remove("pending");
        state.pendingDir = null;
        baseHint();
      }, 2200);
      el.camSub.textContent = "Tap sekali lagi untuk mengubah arah ke " + (dir === "OUT" ? "pulang" : "masuk") + ".";
      return;
    }
    clearTimeout(state.pendingTimer);
    state.pendingDir = null;
    state.direction = dir;
    document.querySelectorAll("[data-dir]").forEach(function (b) {
      const active = b.dataset.dir === dir;
      b.classList.toggle("active", active);
      if (b.dataset.label) {
        b.textContent = b.dataset.label;
        delete b.dataset.label;
      }
      b.classList.remove("pending");
    });
    hideResult();
    setFrame("");
    baseHint();
    T.toast(dir === "IN" ? "Arah diubah ke absen masuk." : "Arah diubah ke absen pulang.", "ok");
  }

  document.addEventListener("click", function (e) {
    const t = e.target.closest("[data-act], [data-sim], [data-dir], [data-key], [data-pass-cp]");
    if (!t) return;
    if (t.dataset.dir) { confirmDirection(t.dataset.dir); return; }
    if (t.dataset.sim) {
      switch (t.dataset.sim) {
        case "budi": scan("budi"); break;
        case "late": scan("late"); break;
        case "unknown": scan("unknown"); break;
        case "liveness": liveness(); break;
        case "ambiguous": scan("ambiguous"); break;
        case "spoof": scan("spoof"); break;
        case "pass": showOverlay("pass"); break;
        case "sync": openSync(); break;
      }
      return;
    }
    if (t.dataset.key) { pinKey(t.dataset.key); return; }
    if (t.dataset.passCp) {
      state.passCp = t.dataset.passCp;
      document.querySelectorAll("[data-pass-cp]").forEach(function (b) { b.classList.toggle("active", b === t); });
      el.passResult.innerHTML = "";
      return;
    }
    const act = t.dataset.act;
    if (act === "qr") { el.qrError.innerHTML = ""; showOverlay("qr"); }
    if (act === "closeQr" || act === "closeSync" || act === "closePass" || act === "closeHelp") showOverlay(null);
    if (act === "help") showOverlay("help");
    if (act === "syncNow") syncNow();
    if (act === "validatePass") validatePass();
    if (act === "qrValid") {
      showOverlay(null);
      if (state.scanned.has("budi")) {
        setFrame("neutral");
        showResult({ kind: "duplicate", name: "Budi Santoso", cls: "XI IPA 2", nisn: "0078123456", time: "06.47", direction: "MASUK", status: "Sudah tercatat hari ini" });
        speak("Absensi hari ini sudah tercatat.");
      } else {
        state.scanned.add("budi");
        setFrame("green");
        showResult({ kind: "ok", name: "Budi Santoso", cls: "XI IPA 2", nisn: "0078123456", time: "06.47", direction: "MASUK", status: "Masuk lewat QR" });
        addTicker("Budi Santoso", "06.47");
        speak("Selamat pagi, Budi Santoso. Kelas sebelas IPA dua.");
      }
    }
    if (act === "qrExpired") {
      el.qrError.innerHTML = '<div class="alert error"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>QR kedaluwarsa</strong>Kode berubah setiap 10 detik. Minta siswa membuka ulang kartu pelajar digital.</div></div>';
    }
    if (act === "qrReplay") {
      el.qrError.innerHTML = '<div class="alert error"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>QR sudah dipakai</strong>Replay ditolak. Kode yang sama tidak dapat dipakai dua kali untuk arah yang sama.</div></div>';
    }
  });

  document.addEventListener("change", function (e) {
    if (e.target === el.offlineToggle) setOffline(e.target.checked);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.body.dataset.overlay) showOverlay(null);
  });

  window.__kiosk = {
    scan: scan,
    setOffline: setOffline,
    openSync: openSync,
    openPass: function () { showOverlay("pass"); },
    direction: function () { return state.direction; },
    queue: function () { return state.queue.length; }
  };
})();
