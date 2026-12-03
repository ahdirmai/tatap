(function () {
  const T = (window.TATAP = window.TATAP || {});

  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
    camera: '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="4"/><path d="M8 6l1.5-2h5L16 6"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8M12 8v8"/>',
    scanFace: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M9 10v1M15 10v1M9.5 15a4 4 0 0 0 5 0"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
    settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>',
    shield: '<path d="M12 3l7 3v6c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    door: '<path d="M4 21h16M6 21V4h9v17"/><path d="M15 12h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14h1M14 20h2M19 19h2v2h-2z"/>',
    wifiOff: '<path d="M3 9a15 15 0 0 1 18 0M6 12.5a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><path d="M12 20h.01M3 3l18 18"/>',
    wifi: '<path d="M3 9a15 15 0 0 1 18 0M6 12.5a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><path d="M12 20h.01"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14 5l3-3"/><path d="M21 20v-5h-5"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M8 17h8v4H8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    alert: '<path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronDown: '<path d="m5 9 7 7 7-7"/>',
    arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    play: '<path d="m8 5 12 7-12 7z"/>',
    filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="m13 5 4 4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    phone: '<path d="M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    mapPin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    message: '<path d="M21 12a8 8 0 0 1-8 8H5l-2 2v-9a8 8 0 1 1 18 0z"/><path d="M8 11h8M8 15h5"/>',
    send: '<path d="M21 3 10 14"/><path d="M21 3 14 21l-4-7-7-4z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2z"/><path d="M4 17h15"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
    award: '<circle cx="12" cy="9" r="5"/><path d="m8.5 13-2 8 5.5-3 5.5 3-2-8"/>',
    server: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
    creditCard: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 8v5l3 2"/>',
    pin: '<circle cx="12" cy="10" r="3"/><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11z"/>',
    sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>'
  };

  T.icon = function (name, cls) {
    const p = paths[name] || paths.info;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' +
      (cls ? ' class="' + cls + '"' : "") + ">" + p + "</svg>";
  };

  T.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  T.initials = function (name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
  };

  T.avatar = function (name, variant, extra) {
    return '<span class="avatar ' + (variant || "") + " " + (extra || "") + '" aria-hidden="true">' + T.esc(T.initials(name)) + "</span>";
  };

  const pillMap = {
    HADIR: ["hadir", "Hadir", "check"],
    TEPAT: ["hadir", "Tepat waktu", "check"],
    ON_TIME: ["hadir", "Tepat waktu", "check"],
    APPROVED: ["approved", "Disetujui", "check"],
    DISETUJUI: ["approved", "Disetujui", "check"],
    AKTIF: ["active", "Aktif", "check"],
    VALID: ["valid", "Valid", "check"],
    OK: ["hadir", "Baik", "check"],
    TERLAMBAT: ["late", "Terlambat", "clock"],
    LATE: ["late", "Terlambat", "clock"],
    IZIN: ["izin", "Izin", "file"],
    SAKIT: ["izin", "Sakit", "file"],
    PENDING: ["pending", "Menunggu", "clock"],
    MENUNGGU: ["pending", "Menunggu", "clock"],
    DRAFT: ["draft", "Draf", "file"],
    ALPHA: ["alpha", "Alpha", "x"],
    BOLOS: ["bolos", "Bolos JP", "alert"],
    BOLOS_JP: ["bolos", "Bolos JP", "alert"],
    DITOLAK: ["rejected", "Ditolak", "x"],
    REJECTED: ["rejected", "Ditolak", "x"],
    EXPIRED: ["expired", "Kedaluwarsa", "clock"],
    KEDALUWARSA: ["expired", "Kedaluwarsa", "clock"],
    OFFLINE: ["offline", "Offline", "wifiOff"],
    NEUTRAL: ["neutral", "Netral", "info"],
    INFO: ["info", "Info", "info"],
    BLUR: ["late", "Foto buram", "alert"],
    NO_FACE: ["alpha", "Wajah tidak terdeteksi", "alert"],
    DUPLICATE: ["late", "Duplikat", "alert"],
    INVALID: ["alpha", "Tidak valid", "alert"],
    NORMAL_LEAVE: ["hadir", "Pulang", "check"],
    EARLY_LEAVE: ["late", "Pulang cepat", "clock"],
    DISPENSASI: ["info", "Dispensasi", "award"]
  };

  T.statusLabel = function (status) {
    return pillMap[status] ? pillMap[status][1] : status;
  };

  T.pill = function (status, label) {
    const m = pillMap[status] || ["neutral", status, "info"];
    return '<span class="pill ' + m[0] + '">' + T.icon(m[2]) + T.esc(label || m[1]) + "</span>";
  };

  T.toast = function (message, type) {
    let host = document.querySelector(".toasts");
    if (!host) {
      host = document.createElement("div");
      host.className = "toasts";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const t = document.createElement("div");
    t.className = "toast " + (type || "ok");
    const icon = type === "err" ? "alert" : type === "warn" ? "alert" : "check";
    t.innerHTML = T.icon(icon) + "<span>" + T.esc(message) + "</span>";
    if (host.children.length >= 2) host.firstElementChild.remove();
    host.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity 160ms";
      t.style.opacity = "0";
      setTimeout(function () { t.remove(); }, 180);
    }, 3600);
  };

  let modalCounter = 0;
  T.modal = function (opts) {
    opts = opts || {};
    const id = "modal-title-" + ++modalCounter;
    const d = document.createElement("dialog");
    d.className = "modal" + (opts.drawer ? " drawer-host" : "");
    d.setAttribute("aria-labelledby", id);
    d.innerHTML =
      '<div class="modal-card' + (opts.wide ? " wide" : "") + (opts.drawer ? " drawer" : "") + '">' +
        '<div class="modal-head">' +
          "<div><h2 id=\"" + id + "\">" + (opts.title || "") + "</h2>" +
          (opts.sub ? "<p>" + opts.sub + "</p>" : "") + "</div>" +
          '<button class="icon-btn" data-close type="button" aria-label="Tutup">' + T.icon("x") + "</button>" +
        "</div>" +
        '<div class="modal-body">' + (opts.body || "") + "</div>" +
        (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "") +
      "</div>";
    document.body.appendChild(d);
    d.addEventListener("click", function (e) {
      if (e.target === d || e.target.closest("[data-close]")) close();
    });
    function close() {
      d.close();
      setTimeout(function () { d.remove(); }, 0);
    }
    d.showModal();
    if (opts.onOpen) opts.onOpen(d, close);
    d.addEventListener("close", function () { setTimeout(function () { d.remove(); }, 0); });
    return d;
  };

  T.qrSvg = function (seed, label) {
    let s = (seed || 1) * 7919 + 104729;
    const rnd = function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const n = 25;
    const on = [];
    const finder = function (x0, y0) {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        const border = x === 0 || y === 0 || x === 6 || y === 6;
        const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        if (border || center) on.push([x0 + x, y0 + y]);
      }
    };
    const finderSet = {};
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) finderSet[(x) + "," + (y)] = 1;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) finderSet[(18 + x) + "," + (y)] = 1;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) finderSet[(x) + "," + (18 + y)] = 1;
    const cells = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (finderSet[x + "," + y]) continue;
        if (rnd() > 0.53) cells.push([x, y]);
      }
    }
    finder(0, 0); finder(18, 0); finder(0, 18);
    const rects = on.concat(cells).map(function (p) {
      return '<rect x="' + p[0] + '" y="' + p[1] + '" width="1" height="1"/>';
    }).join("");
    return '<svg viewBox="-2 -2 29 29" shape-rendering="crispEdges" role="img" aria-label="' +
      (label || "Kode QR simulasi") + '"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/><g fill="#0f172a">' +
      rects + "</g></svg>";
  };

  T.download = function (filename, content, mime) {
    const blob = new Blob(["\ufeff" + content], { type: mime || "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  };

  T.csrf = "prototype";
  T.byId = function (id) { return document.getElementById(id); };
  T.qs = function (sel, root) { return (root || document).querySelector(sel); };
  T.qsa = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };

  T.pageHead = function (o) {
    return '<div class="page-head"><div>' +
      (o.kicker ? '<div class="kicker">' + o.kicker + "</div>" : "") +
      "<h1>" + o.title + "</h1>" +
      (o.sub ? "<p>" + o.sub + "</p>" : "") +
      '</div><div class="actions">' + (o.actions || "") + "</div></div>";
  };

  T.emptyState = function (icon, title, desc, action) {
    return '<div class="empty"><span class="empty-icon">' + T.icon(icon || "info") + "</span>" +
      "<strong>" + T.esc(title) + "</strong><p>" + T.esc(desc) + "</p>" + (action || "") + "</div>";
  };

  T.countUp = function (el, to, duration) {
    const start = performance.now();
    const from = 0;
    const d = duration || 700;
    function tick(now) {
      const p = Math.min(1, (now - start) / d);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (to - from) * eased).toLocaleString("id-ID");
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };
})();
