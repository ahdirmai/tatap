(function () {
  const T = window.TATAP;
  T.screens = T.screens || {};
  const A = function () { return T.app; };

  function fmtDay(iso) {
    const d = new Date(iso);
    return d.getDate() + " " + (d.getMonth() === 10 ? "Nov" : "Des");
  }

  function dotMatrix() {
    return '<div class="dotmatrix">' + A().D.trend.map(function (day) {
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
      return '<div class="dotcol" title="' + fmtDay(day.date) + ": " + day.hadir + '% hadir">' + dots + "</div>";
    }).join("") + "</div>" +
      '<div class="dotmatrix-axis"><span>4 Nov</span><span>18 Nov</span><span>3 Des</span></div>';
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

  function docPreview(title, file) {
    return '<div style="background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px;min-height:280px;position:relative">' +
      '<div class="between" style="align-items:flex-start"><div><div style="font-weight:800;font-size:13px">' + T.esc(A().D.school.name) + '</div><div class="tiny muted">' + T.esc(A().D.school.address) + '</div></div><span class="pill neutral">Demo</span></div>' +
      '<div class="hr"></div>' +
      '<div style="text-align:center;font-weight:700;font-size:13px;margin-bottom:12px">' + T.esc(title) + '</div>' +
      '<div class="skeleton" style="width:88%;height:8px;margin-bottom:8px"></div><div class="skeleton" style="width:96%;height:8px;margin-bottom:8px"></div><div class="skeleton" style="width:72%;height:8px;margin-bottom:8px"></div>' +
      '<div class="skeleton" style="width:92%;height:8px;margin-bottom:8px"></div><div class="skeleton" style="width:64%;height:8px"></div>' +
      '<div class="row" style="margin-top:24px;justify-content:flex-end"><div style="width:90px;height:46px;border:1px dashed #cbd5e1;border-radius:8px;display:grid;place-items:center;font-size:9px;color:#64748b;text-align:center">Tanda tangan<br>demo</div></div>' +
      '<div class="tiny muted" style="position:absolute;bottom:10px;left:20px">Lampiran contoh: ' + T.esc(file || "dokumen.pdf") + "</div></div>";
  }

  function qrBlock(seed, label) {
    return '<div style="width:120px;height:120px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff">' + T.qrSvg(seed || 11, label) + "</div>";
  }

  // P1 Executive dashboard
  T.screens.P1 = {
    render: function () {
      const D = A().D;
      const range = A().execRange || "today";
      const week = range === "week";
      const pct = week ? 93 : 94;
      const late = week ? 41 : 37;
      const alpha = week ? 15 : 12;
      return T.pageHead({
        kicker: "Kepala Sekolah · " + D.school.year,
        title: "Selamat pagi, Pak Dedi",
        sub: "Ringkasan kedisiplinan dan kehadiran. Angka besar menjawab pertanyaan dalam lima detik.",
        actions: '<select class="select" id="execRange" aria-label="Rentang laporan" style="width:auto"><option value="today"' + (!week ? " selected" : "") + '>Hari ini</option><option value="week"' + (week ? " selected" : "") + '>7 hari terakhir</option></select><button class="btn btn-primary" data-print="#exec">' + T.icon("print") + "Cetak laporan</button>"
      }) +
        '<div class="bento">' +
          '<div class="card span-3"><div class="card-title">Kehadiran siswa</div><div class="kpi">' + pct + '%</div><div class="delta good">' + T.icon("check") + "di atas target 92%" + '</div><div class="card-sub">' + (week ? "5.489" : "793") + " dari 842 siswa</div></div>" +
          '<div class="card span-3"><div class="card-title">Terlambat</div><div class="kpi">' + late + '</div><div class="delta warn">' + T.icon("clock") + (week ? "28 guru sudah mencatat alasan" : "2 belum dicatat") + '</div><div class="card-sub">gerbang masuk setelah 07.00</div></div>' +
          '<div class="card span-3"><div class="card-title">Alpha atau bolos</div><div class="kpi">' + alpha + '</div><div class="delta bad">' + T.icon("alert") + "2 siswa perlu tindak lanjut</div><div class=\"card-sub\">tanpa izin dan tanpa gate pass</div></div>" +
          '<div class="card span-3"><div class="card-title">Kehadiran guru</div><div class="kpi">98%</div><div class="delta good">' + T.icon("check") + "57 dari 58 guru</div><div class=\"card-sub\">1 guru cuti tercatat</div></div>" +

          '<div class="card span-8"><div class="card-head"><div><div class="card-title">Tren 30 hari</div><h2>Kehadiran stabil, alpha terkendali</h2></div><a class="card-link" data-go="T8">Lihat rekap ' + T.icon("chevronRight") + "</a></div>" + dotMatrix() +
            '<div class="segbar-legend"><span><i style="background:var(--lime-strong);box-shadow:0 0 0 1px var(--chart-green)"></i>Hadir</span><span><i style="background:#facc15;box-shadow:0 0 0 1px var(--chart-amber)"></i>Terlambat</span><span><i style="background:#f87171;box-shadow:0 0 0 1px var(--chart-red)"></i>Alpha</span></div>' + trendStats() + '</div>' +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Perbandingan</div><h2>Siswa vs guru</h2></div></div>' +
            '<div style="margin-top:8px"><div class="between"><span class="tiny">Siswa</span><span class="tiny mono">' + pct + '%</span></div><div class="segbar" style="margin-top:6px"><span class="s-hadir" style="width:' + pct + '%"></span><span class="s-late" style="width:' + (100 - pct) + '%"></span></div></div>' +
            '<div style="margin-top:16px"><div class="between"><span class="tiny">Guru</span><span class="tiny mono">98%</span></div><div class="segbar" style="margin-top:6px"><span class="s-hadir" style="width:98%"></span><span class="s-late" style="width:2%"></span></div></div>' +
            '<div class="hr"></div><div class="list-row"><span class="dot" style="background:#22c55e"></span><div class="grow"><div class="cell-name">Kelas paling disiplin</div><div class="cell-sub">XII IPA 1, 98% hadir</div></div></div>' +
            '<div class="list-row"><span class="dot" style="background:#f59e0b"></span><div class="grow"><div class="cell-name">Perlu perhatian</div><div class="cell-sub">X IPA 3, 3 alpha berturut</div></div></div></div>' +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Per tingkat</div><h2>Rata-rata hari ini</h2></div></div>' +
            '<div class="stack">' + [["X", 93.1, 11], ["XI", 94.6, 14], ["XII", 95.2, 12]].map(function (g) {
              return '<div><div class="between"><span class="tiny"><strong>' + g[0] + '</strong> · ' + g[1] + '%</span><span class="tiny muted">' + g[2] + " terlambat</span></div><div class=\"progress\" style=\"margin-top:5px\"><span style=\"width:" + g[1] + '%"></span></div></div>';
            }).join("") + "</div>" +
            '<div class="alert warn" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>3 guru belum mengisi jurnal</strong>Buka daftar di kartu sebelah.</div></div></div>' +

          '<div class="card span-4"><div class="card-head"><div><div class="card-title">Gerbang langsung</div><h2>5 scan terakhir</h2></div><span class="pill hadir">Live</span></div>' +
            '<div class="stack">' + D.gateLogs.slice(-5).reverse().map(function (g) {
              return '<div class="list-row">' + T.avatar(g.name, "sage") + '<div class="grow"><div class="cell-name">' + T.esc(g.name) + '</div><div class="cell-sub">' + T.esc(g.cls) + " · " + g.method + '</div></div><span class="tiny mono">' + g.time + "</span></div>";
            }).join("") + "</div></div>" +

          '<div class="card span-8"><div class="card-head"><div><div class="card-title">Guru belum mengisi jurnal</div><h2>3 dari 58 guru</h2></div><button class="btn btn-sm" id="remindTeachers">' + T.icon("bell") + "Ingatkan semua</button></div>" +
            '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Guru</th><th>Mapel</th><th>JP terakhir</th><th>Batas jurnal</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
            [["Maya Sari", "Biologi", "JP 5-6, XII IPA 1", "Hari ini, 14.00"], ["Agus Setiawan", "Sejarah", "JP 3-4, X IPS 1", "Hari ini, 12.00"], ["Joko Susilo", "PJOK", "JP 7-8, X IPA 2", "Hari ini, 15.00"]].map(function (r) {
              return '<tr><td data-label="Guru" class="cell-primary"><div class="cell-main">' + T.avatar(r[0], "amber") + '<span class="cell-name">' + r[0] + "</span></div></td><td data-label=\"Mapel\">" + r[1] + "</td><td data-label=\"JP\">" + r[2] + '</td><td data-label="Batas">' + r[3] + '</td><td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-remind="' + r[0] + '">Ingatkan</button></td></tr>';
            }).join("") + "</tbody></table></div></div>" +
        "</div>";
    },
    init: function (root) {
      const sel = root.querySelector("#execRange");
      if (sel) sel.addEventListener("change", function () { A().execRange = sel.value; T.refresh(); });
      const remind = root.querySelector("#remindTeachers");
      if (remind) remind.addEventListener("click", function () { T.toast("Pengingat dikirim ke 3 guru lewat notifikasi internal.", "ok"); });
      root.querySelectorAll("[data-remind]").forEach(function (b) {
        b.addEventListener("click", function () { T.toast("Pengingat dikirim ke " + b.dataset.remind + ".", "ok"); });
      });
    }
  };

  // P2 Approvals
  T.screens.P2 = {
    render: function () {
      const D = A().D;
      const selected = D.approvals.find(function (a) { return a.id === A().approvalId; }) || D.approvals[0];
      A().approvalId = selected.id;
      return T.pageHead({
        kicker: "Kepala Sekolah · Persetujuan",
        title: "Kotak persetujuan",
        sub: "Setujui surat tugas dan dispensasi dari HP. QR pada dokumen adalah verifikasi keaslian, bukan TTE tersertifikasi.",
        actions: '<button class="btn" data-go="P1">Kembali ke dashboard</button>'
      }) +
        '<div class="bento"><div class="card span-4"><div class="card-head"><div><h2>Daftar pengajuan</h2><p class="card-sub">' + D.approvals.filter(function (a) { return a.status === "PENDING"; }).length + " menunggu tindakan</p></div></div>" +
          '<div class="stack">' + D.approvals.map(function (a) {
            return '<button type="button" class="list-row" style="border:1px solid ' + (a.id === selected.id ? "var(--ink)" : "var(--line)") + ';border-radius:14px;padding:12px;background:' + (a.id === selected.id ? "#f7fee7" : "var(--surface)") + ';text-align:left;cursor:pointer" data-approval="' + a.id + '">' +
              '<div class="grow"><div class="row" style="gap:6px">' + T.pill(a.status) + '<span class="tiny muted">' + a.type + '</span></div><div class="cell-name" style="margin-top:5px">' + T.esc(a.title) + '</div><div class="cell-sub">' + T.esc(a.requester) + " · " + a.created + "</div></div>" +
              '<span class="tiny muted">' + (a.status === "PENDING" ? "Perlu tindakan" : "Selesai") + "</span></button>";
          }).join("") + "</div></div>" +

          '<div class="card span-8"><div class="card-head"><div><div class="card-title">' + T.esc(selected.type) + '</div><h2>' + T.esc(selected.title) + '</h2><p class="card-sub">Diajukan oleh ' + T.esc(selected.requester) + " pada " + selected.created + ", untuk " + selected.date + "</p></div>" + T.pill(selected.status) + "</div>" +
            '<div class="form-grid" style="margin-bottom:16px"><div><div class="tiny muted">Jenis</div><strong>' + T.esc(selected.type) + '</strong></div><div><div class="tiny muted">Tanggal kegiatan</div><strong>' + selected.date + '</strong></div><div class="full"><div class="tiny muted">Ringkasan</div><span class="tiny">' + T.esc(selected.summary) + "</span></div></div>" +
            docPreview(selected.title, selected.id + "-lampiran.pdf") +
            (selected.status === "PENDING" ?
              '<div class="field" style="margin-top:16px"><label for="approvalNote">Catatan persetujuan</label><textarea class="textarea" id="approvalNote" placeholder="Opsional untuk persetujuan, wajib untuk penolakan."></textarea></div>' +
              '<div class="row" style="margin-top:14px"><button class="btn btn-primary" id="approveBtn">' + T.icon("check") + 'Setujui</button><button class="btn btn-danger" id="rejectBtn">' + T.icon("x") + 'Tolak</button><span class="hint">Persetujuan menerbitkan QR verifikasi pada dokumen.</span></div>'
              : '<div class="alert ' + (selected.status === "APPROVED" ? "info" : "error") + '" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Sudah diproses</strong>Status akhir: ' + T.statusLabel(selected.status) + ". Dokumen tersimpan di riwayat.</div></div>") +
            (selected.status === "APPROVED" ?
              '<div class="row" style="margin-top:16px;gap:18px;align-items:center"><div>' + qrBlock(17, "QR verifikasi dokumen") + '</div><div><div class="cell-name">Kode verifikasi</div><div class="mono" style="font-size:15px">TT-2026-' + selected.id.toUpperCase() + '-8F2</div><p class="hint" style="margin-top:4px;max-width:280px">Pindai QR untuk memeriksa keaslian dokumen. TTE tersertifikasi BSrE di luar cakupan v1.0.</p></div></div>'
              : "") +
          "</div></div>";
    },
    init: function (root) {
      const D = A().D;
      root.querySelectorAll("[data-approval]").forEach(function (b) {
        b.addEventListener("click", function () { A().approvalId = b.dataset.approval; T.refresh(); });
      });
      const approve = root.querySelector("#approveBtn");
      if (approve) approve.addEventListener("click", function () {
        const a = D.approvals.find(function (x) { return x.id === A().approvalId; });
        if (!a) return;
        a.status = "APPROVED";
        T.refresh();
        T.toast("Dokumen disetujui dan QR verifikasi diterbitkan.", "ok");
      });
      const reject = root.querySelector("#rejectBtn");
      if (reject) reject.addEventListener("click", function () {
        const note = root.querySelector("#approvalNote").value.trim();
        if (!note) {
          T.toast("Catatan wajib diisi saat menolak.", "err");
          root.querySelector("#approvalNote").focus();
          return;
        }
        const a = D.approvals.find(function (x) { return x.id === A().approvalId; });
        a.status = "REJECTED";
        T.refresh();
        T.toast("Pengajuan ditolak dengan catatan.", "ok");
      });
    }
  };

  // G1 Gate monitor
  T.screens.G1 = {
    render: function () {
      const D = A().D;
      const filter = A().gateFilter || "all";
      const missing = D.lateStudents.filter(function (l) { return !l.reason; }).length;
      const logs = filter === "late" ? D.gateLogs.filter(function (g) { return g.status === "TERLAMBAT"; }) : D.gateLogs;
      return T.pageHead({
        kicker: "Guru Piket · Gerbang utama · Diperbarui 06.58",
        title: "Monitor gerbang",
        sub: "Scan masuk, keterlambatan, dan izin keluar. Data tertunda lebih dari 15 detik ditandai.",
        actions: '<button class="btn" id="refreshGate">' + T.icon("refresh") + 'Muat ulang</button><button class="btn btn-primary" data-go="G2">' + T.icon("qr") + "Terbitkan Gate Pass</button>"
      }) +
        '<div class="bento">' +
          '<div class="card span-3"><div class="card-title">Masuk hari ini</div><div class="kpi">812</div><div class="card-sub">dari 842 siswa</div></div>' +
          '<div class="card span-3"><div class="card-title">Terlambat</div><div class="kpi">37</div><div class="delta warn">' + T.icon("clock") + missing + " belum ada alasan</div></div>" +
          '<div class="card span-3"><div class="card-title">Izin keluar aktif</div><div class="kpi">' + D.gatePasses.length + '</div><div class="card-sub">gate pass berlaku hari ini</div></div>' +
          '<div class="card span-3"><div class="card-title">Antrean offline</div><div class="kpi">0</div><div class="card-sub">semua kiosk tersinkron</div></div>' +

          '<div class="card span-7"><div class="card-head"><div><h2>Scan terakhir</h2><p class="card-sub">3 Des 2026, 06.30 sampai 07.12</p></div><span class="pill hadir">Live</span></div>' +
            '<div class="filter-chips" style="margin-bottom:12px"><button class="chip ' + (filter === "all" ? "active" : "") + '" data-filter="all">Semua</button><button class="chip ' + (filter === "late" ? "active" : "") + '" data-filter="late">Terlambat</button></div>' +
            (logs.length ? '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Waktu</th><th>Siswa</th><th>Kelas</th><th>Metode</th><th>Status</th></tr></thead><tbody>' +
            logs.map(function (g) {
              return '<tr><td data-label="Waktu" class="cell-primary mono">' + g.time + '</td><td data-label="Siswa"><div class="cell-main">' + T.avatar(g.name, "sage") + '<span class="cell-name">' + T.esc(g.name) + "</span></div></td><td data-label=\"Kelas\">" + T.esc(g.cls) + '</td><td data-label="Metode">' + g.method + '</td><td data-label="Status">' + T.pill(g.status) + "</td></tr>";
            }).join("") + "</tbody></table></div>" : T.emptyState("door", "Tidak ada scan pada filter ini", "Ubah filter untuk melihat data lain.")) +
          "</div>" +

          '<div class="card span-5"><div class="card-head"><div><h2>Keterlambatan</h2><p class="card-sub">Catat alasan sebelum jam pelajaran pertama.</p></div><span class="pill pending">' + missing + ' belum</span></div>' +
            '<div class="stack">' + D.lateStudents.map(function (l, i) {
              return '<div class="list-row" style="align-items:flex-start"><div class="grow"><div class="cell-name">' + T.esc(l.name) + '</div><div class="cell-sub">' + T.esc(l.cls) + " · masuk " + l.time + "</div>" +
                (l.reason ? '<div class="tiny" style="margin-top:4px;color:var(--muted-strong)">Alasan: ' + T.esc(l.reason) + "</div>" : "") +
                '</div>' + (l.reason ? T.pill("AKTIF", "Tercatat") : '<button class="btn btn-sm" data-reason="' + i + '">Catat alasan</button>') + "</div>";
            }).join("") + "</div></div>" +
        "</div>";
    },
    init: function (root) {
      const D = A().D;
      root.querySelectorAll("[data-filter]").forEach(function (b) {
        b.addEventListener("click", function () { A().gateFilter = b.dataset.filter; T.refresh(); });
      });
      const refresh = root.querySelector("#refreshGate");
      if (refresh) refresh.addEventListener("click", function () { T.toast("Data gerbang diperbarui. Tidak ada antrean tertunda.", "ok"); });
      root.querySelectorAll("[data-reason]").forEach(function (b) {
        b.addEventListener("click", function () {
          const i = Number(b.dataset.reason);
          const l = D.lateStudents[i];
          const d = T.modal({
            title: "Catat alasan terlambat",
            sub: l.name + " · " + l.cls + " · masuk " + l.time,
            body: '<div id="reasonError"></div><div class="field"><label for="lateReason">Alasan</label><textarea class="textarea" id="lateReason" placeholder="Contoh: ban sepeda bocor, antre angkutan, urusan keluarga."></textarea><span class="hint">5 sampai 120 karakter. Alasan masuk ke riwayat kedisiplinan.</span></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveReason">Simpan alasan</button>'
          });
          d.querySelector("#saveReason").addEventListener("click", function () {
            const val = d.querySelector("#lateReason").value.trim();
            if (val.length < 5) {
              d.querySelector("#reasonError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Alasan terlalu pendek</strong>Isi minimal 5 karakter agar bisa ditinjau BK.</div></div>';
              return;
            }
            l.reason = val;
            d.close();
            T.refresh();
            T.toast("Alasan keterlambatan disimpan.", "ok");
          });
        });
      });
    }
  };

  // G2 Gate pass
  T.screens.G2 = {
    render: function () {
      const D = A().D;
      if (A().role === "satpam") {
        return T.pageHead({
          kicker: "Satpam · Gerbang utama",
          title: "Validasi Gate Pass",
          sub: "Pindai QR izin keluar atau kembali. Pass kedaluwarsa dan pass yang sudah dipakai ditolak.",
          actions: '<button class="btn" data-go="G1">Monitor gerbang</button>'
        }) +
          '<div class="bento"><div class="card span-5"><div class="card-head"><div><h2>Scan pass</h2><p class="card-sub">Checkpoint menentukan arah validasi.</p></div></div>' +
            '<div class="row" style="margin-bottom:12px"><button class="chip active" data-satpam-cp="OUT">Keluar</button><button class="chip" data-satpam-cp="RETURN">Kembali</button></div>' +
            '<div class="field"><label for="satpamToken">Token QR</label><input class="input mono" id="satpamToken" value="GP-2026-NADIA-8F2" autocomplete="off"><span class="hint">Token acak 32 byte, hanya hash yang disimpan server.</span></div>' +
            '<div id="satpamResult" style="margin-top:12px"></div>' +
            '<button class="btn btn-primary btn-block" style="margin-top:14px" id="validateSatpam">' + T.icon("qr") + "Validasi pass</button>" +
            '<div class="alert info" style="margin-top:14px">' + T.icon("info") + "<div><strong>Checkpoint tercatat</strong>Setiap scan masuk ke gate_pass_logs dengan waktu dan perangkat.</div></div></div>" +
            '<div class="card span-7"><div class="card-head"><div><h2>Pass aktif hari ini</h2><p class="card-sub">' + D.gatePasses.length + ' izin keluar</p></div><span class="pill hadir">Tersinkron</span></div><div class="stack">' +
            D.gatePasses.map(function (p) {
              return '<div style="border:1px solid var(--line);border-radius:16px;padding:14px;display:flex;gap:14px;align-items:center"><div style="width:58px;height:58px;flex:none;border:1px solid var(--line);border-radius:10px;overflow:hidden">' + T.qrSvg(p.id.length + 5, "QR Gate Pass " + p.student) + "</div>" +
                '<div class="grow"><div class="cell-name">' + T.esc(p.student) + '</div><div class="cell-sub">' + T.esc(p.cls) + " · " + T.esc(p.reason) + '</div><div class="tiny muted">Berlaku sampai ' + p.valid + "</div></div>" + T.pill("AKTIF", "Aktif") + "</div>";
            }).join("") + "</div></div></div>";
      }
      return T.pageHead({
        kicker: "Guru Piket · Izin keluar sementara",
        title: "Gate Pass",
        sub: "Terbitkan QR izin keluar. Satpam memvalidasi di gerbang keluar dan saat kembali.",
        actions: '<button class="btn" data-go="G1">Kembali ke monitor</button>'
      }) +
        '<div class="bento"><div class="card span-5"><div class="card-head"><div><h2>Terbitkan pass</h2><p class="card-sub">Berlaku sampai jam yang dipilih, maksimal akhir hari.</p></div></div>' +
          '<div class="form-grid"><div class="field full"><label for="passStudent">Siswa</label><select class="select" id="passStudent">' + D.students.map(function (s) { return '<option value="' + s.id + '">' + T.esc(s.name) + " · " + T.esc(s.cls) + "</option>"; }).join("") + "</select></div>" +
          '<div class="field full"><label for="passReason">Alasan keluar</label><input class="input" id="passReason" placeholder="Contoh: kontrol dokter gigi"></div>' +
          '<div class="field"><label for="passUntil">Berlaku sampai</label><input class="input" type="time" id="passUntil" value="10:30"></div>' +
          '<div class="field"><label>Checkpoint</label><div class="row" style="min-height:44px"><span class="pill info">Keluar</span><span class="pill neutral">Kembali</span></div></div></div>' +
          '<div id="passError" style="margin-top:12px"></div>' +
          '<button class="btn btn-primary btn-block" style="margin-top:16px" id="issuePass">' + T.icon("qr") + "Terbitkan Gate Pass</button>" +
          '<div class="alert warn" style="margin-top:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Pass hanya untuk izin sementara</strong>Izin sakit lebih dari satu hari memakai alur pengajuan orang tua, bukan Gate Pass.</div></div></div>' +

          '<div class="card span-7"><div class="card-head"><div><h2>Pass aktif</h2><p class="card-sub">' + D.gatePasses.length + " izin hari ini</p></div><span class=\"pill hadir\">Tersinkron</span></div>" +
          '<div class="stack">' + (D.gatePasses.length ? D.gatePasses.map(function (p) {
            return '<div style="border:1px solid var(--line);border-radius:16px;padding:14px;display:flex;gap:14px;align-items:center"><div style="width:58px;height:58px;flex:none;border:1px solid var(--line);border-radius:10px;overflow:hidden">' + T.qrSvg(p.id.length + 5, "QR Gate Pass " + p.student) + "</div>" +
              '<div class="grow"><div class="cell-name">' + T.esc(p.student) + '</div><div class="cell-sub">' + T.esc(p.cls) + " · " + T.esc(p.reason) + '</div><div class="tiny muted">Terbit ' + p.issued + " · berlaku sampai " + p.valid + "</div></div>" +
              '<div class="row"><button class="btn btn-sm" data-print="#gatepass">' + T.icon("print") + 'Cetak</button><button class="btn btn-sm btn-danger" data-revoke-pass="' + p.id + '">Cabut</button></div></div>';
          }).join("") : T.emptyState("qr", "Belum ada Gate Pass", "Terbitkan pass untuk siswa yang perlu keluar sementara.")) + "</div></div></div>";
    },
    init: function (root) {
      const D = A().D;
      if (A().role === "satpam") {
        let cp = "OUT";
        root.querySelectorAll("[data-satpam-cp]").forEach(function (b) {
          b.addEventListener("click", function () {
            cp = b.dataset.satpamCp;
            root.querySelectorAll("[data-satpam-cp]").forEach(function (x) { x.classList.toggle("active", x === b); });
          });
        });
        root.querySelector("#validateSatpam").addEventListener("click", function () {
          const token = root.querySelector("#satpamToken").value.trim();
          const out = root.querySelector("#satpamResult");
          if (!token) {
            out.innerHTML = '<div class="alert error">' + T.icon("alert") + "<div><strong>Token kosong</strong>Pindai ulang QR pada slip Gate Pass.</div></div>";
            return;
          }
          out.innerHTML = '<div class="alert info" style="background:var(--sage);border-color:#bbf7d0;color:var(--on-sage)">' + T.icon("check") + "<div><strong>VALID · " + (cp === "OUT" ? "boleh keluar" : "sudah kembali") + "</strong>Nadia Putri, XI IPA 2. " + (cp === "OUT" ? "Kembali sebelum 10.30." : "Tercatat kembali pukul 10.12.") + "</div></div>";
          T.toast("Validasi tersimpan di gate_pass_logs.", "ok");
        });
        return;
      }
      const btn = root.querySelector("#issuePass");
      btn.addEventListener("click", function () {
        const s = D.students.find(function (x) { return x.id === root.querySelector("#passStudent").value; });
        const reason = root.querySelector("#passReason").value.trim();
        const until = root.querySelector("#passUntil").value;
        const err = root.querySelector("#passError");
        if (!s || reason.length < 5 || !until) {
          err.innerHTML = '<div class="alert error"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Data belum lengkap</strong>Pilih siswa, isi alasan minimal 5 karakter, dan tentukan waktu berlaku.</div></div>';
          return;
        }
        const pass = { id: "gp" + Date.now(), student: s.name, cls: s.cls, reason: reason, valid: until.replace(":", "."), status: "AKTIF", issued: "09.58" };
        D.gatePasses.unshift(pass);
        T.refresh();
        T.toast("Gate Pass diterbitkan untuk " + s.name + ".", "ok");
        T.modal({
          title: "Gate Pass siap",
          sub: "Tunjukkan atau cetak slip ini untuk satpam.",
          body: '<div class="paper-slip" style="margin:0 auto;box-shadow:none;border:1px solid var(--line)"><div class="slip-title">GATE PASS</div><div style="text-align:center;font-size:9px;color:#475569">' + T.esc(A().D.school.name) + '</div><div class="qr-box">' + T.qrSvg(23, "QR Gate Pass") + '</div><div class="slip-row"><span>Nama</span><strong>' + T.esc(pass.student) + '</strong></div><div class="slip-row"><span>Kelas</span><strong>' + T.esc(pass.cls) + '</strong></div><div class="slip-row"><span>Alasan</span><strong>' + T.esc(pass.reason) + '</strong></div><div class="slip-row"><span>Berlaku</span><strong>' + pass.valid + '</strong></div><div class="tiny" style="text-align:center;margin-top:8px;color:#64748b">Kembali sebelum waktu berlaku berakhir</div></div>',
          footer: '<button class="btn" data-close>Tutup</button><button class="btn" data-print="#gatepass">' + T.icon("print") + 'Cetak slip</button>'
        });
      });
      root.querySelectorAll("[data-revoke-pass]").forEach(function (b) {
        b.addEventListener("click", function () {
          const p = D.gatePasses.find(function (x) { return x.id === b.dataset.revokePass; });
          T.modal({
            title: "Cabut Gate Pass?",
            sub: "Satpam tidak akan bisa memvalidasi pass ini lagi.",
            body: '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>' + T.esc(p ? p.student : "") + '</strong>Pass dicabut, bukan dihapus dari riwayat.</div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="confirmRevoke">Cabut pass</button>'
          }).querySelector("#confirmRevoke").addEventListener("click", function () {
            D.gatePasses = D.gatePasses.filter(function (x) { return x.id !== b.dataset.revokePass; });
            document.querySelector("dialog.modal[open]").close();
            T.refresh();
            T.toast("Gate Pass dicabut.", "ok");
          });
        });
      });
    }
  };

  // G3 Correction & conflict review
  T.screens.G3 = {
    render: function () {
      const app = A();
      if (!app.g3events) {
        app.g3events = [
          { id: "e1", date: "3 Des 2026", time: "06.47", name: "Budi Santoso", cls: "XI IPA 2", status: "HADIR", source: "Wajah", note: "", age: 0 },
          { id: "e2", date: "3 Des 2026", time: "07.12", name: "Fajar Nugroho", cls: "XI IPS 1", status: "TERLAMBAT", source: "QR", note: "Alasan belum dicatat", age: 0 },
          { id: "e3", date: "2 Des 2026", time: "06.30", name: "Rizky Maulana", cls: "X IPA 3", status: "BOLOS_JP", source: "Gerbang + JP", note: "Konflik jam tengah", age: 1 },
          { id: "e4", date: "20 Nov 2026", time: "06.55", name: "Nadia Putri", cls: "XI IPA 2", status: "ALPHA", source: "Manual", note: "Lebih dari 7 hari", age: 13 }
        ];
      }
      if (!app.g3conflicts) {
        app.g3conflicts = [
          { id: "c1", name: "Rizky Maulana", cls: "X IPA 3", issue: "Clock skew 4 menit", time: "2 Des, 06.30", status: "PROVISIONAL" },
          { id: "c2", name: "Dewi Lestari", cls: "XII IPS 2", issue: "Scan ganda di dua kiosk", time: "3 Des, 07.06", status: "CONFLICT" }
        ];
      }
      if (!app.corrections) {
        app.corrections = [{ date: "2 Des 2026", name: "Andi Pratama", from: "ALPHA", to: "IZIN", by: "Joko Susilo", reason: "Surat izin terlambat diverifikasi" }];
      }
      const isKepsek = app.role === "kepsek";
      const filter = app.g3Filter || "all";
      const rows = app.g3events.filter(function (e) {
        return filter === "all" || e.status === filter;
      });
      return T.pageHead({
        kicker: "Koreksi ber-audit · " + (isKepsek ? "Kepala Sekolah" : "Guru Piket"),
        title: "Koreksi presensi dan review konflik",
        sub: "Koreksi tidak menghapus riwayat. Perubahan menyimpan status sebelum dan sesudah, alasan, aktor, serta waktu.",
        actions: '<button class="btn" data-toast="Audit koreksi diekspor untuk arsip sekolah.">' + T.icon("download") + "Ekspor audit</button>"
      }) +
        '<div class="alert info" style="margin-bottom:16px">' + T.icon("shield") + "<div><strong>Batas koreksi</strong>Hari yang sama dapat dikoreksi Guru Piket atau Wali Kelas. Lebih dari 7 hari hanya Kepala Sekolah. Notifikasi dikirim ke orang tua bila status berubah.</div></div>" +
        '<div class="bento">' +
          '<div class="card span-8"><div class="card-head"><div><h2>Event presensi</h2><p class="card-sub">Pilih event untuk melihat dampak sebelum menyimpan.</p></div><span class="pill info">4 event</span></div>' +
            '<div class="row" style="justify-content:space-between;margin-bottom:10px;gap:10px"><div class="filter-chips">' +
            [["all", "Semua"], ["HADIR", "Hadir"], ["TERLAMBAT", "Terlambat"], ["ALPHA", "Alpha"], ["BOLOS_JP", "Bolos JP"]].map(function (f) {
              return '<button class="chip ' + (filter === f[0] ? "active" : "") + '" data-g3filter="' + f[0] + '">' + f[1] + "</button>";
            }).join("") + '</div><div class="search" style="max-width:240px">' + T.icon("search") + '<input class="input" id="g3Search" placeholder="Cari siswa" aria-label="Cari siswa"></div></div>' +
            '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Tanggal</th><th>Siswa</th><th>Status</th><th>Sumber</th><th>Catatan</th><th style="text-align:right">Aksi</th></tr></thead><tbody id="g3Body">' +
            rows.map(function (e) {
              const blocked = e.age > 7 && !isKepsek;
              return '<tr data-search="' + T.esc(e.name + " " + e.cls) + '"><td data-label="Tanggal" class="cell-primary"><div class="cell-name">' + e.date + '</div><div class="cell-sub mono">' + e.time + "</div></td>" +
                '<td data-label="Siswa"><div class="cell-name">' + T.esc(e.name) + '</div><div class="cell-sub">' + T.esc(e.cls) + "</div></td>" +
                '<td data-label="Status">' + T.pill(e.status) + '</td><td data-label="Sumber"><span class="tiny">' + T.esc(e.source) + '</span></td><td data-label="Catatan"><span class="tiny muted">' + T.esc(e.note || "-") + "</span></td>" +
                '<td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-correct="' + e.id + '"' + (blocked ? ' disabled title="Hanya Kepala Sekolah untuk koreksi lebih dari 7 hari"' : "") + ">Koreksi</button></td></tr>";
            }).join("") + "</tbody></table></div>" +
            '<div class="empty" id="g3Empty" hidden><span class="empty-icon">' + T.icon("search") + "</span><strong>Tidak ada event</strong><p>Ubah filter atau kata kunci.</p></div></div>" +

          '<div class="card span-4"><div class="card-head"><div><h2>Antrean konflik</h2><p class="card-sub">Event provisional dan clock skew.</p></div><span class="pill pending">' + app.g3conflicts.length + "</span></div>" +
            (app.g3conflicts.length ? '<div class="stack">' + app.g3conflicts.map(function (c) {
              return '<div style="border:1px solid var(--line);border-radius:14px;padding:12px"><div class="between"><strong class="tiny">' + T.esc(c.name) + '</strong>' + T.pill(c.status === "CONFLICT" ? "PENDING" : "NEUTRAL", c.status) + "</div>" +
                '<div class="cell-sub">' + T.esc(c.cls) + " · " + T.esc(c.time) + "</div><div class=\"tiny\" style=\"margin-top:4px\">" + T.esc(c.issue) + '</div><div class="row" style="margin-top:8px"><button class="btn btn-sm" data-conflict-accept="' + c.id + '">Terima</button><button class="btn btn-sm btn-danger" data-conflict-reject="' + c.id + '">Tolak</button></div></div>';
            }).join("") + "</div>" : T.emptyState("check", "Tidak ada konflik", "Semua event sudah final.")) +
          "</div>" +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Audit koreksi terakhir</div><h3 style="margin-top:2px">Before / after tersimpan</h3></div><span class="pill hadir">' + app.corrections.length + " catatan</span></div>" +
            '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Tanggal</th><th>Siswa</th><th>Sebelum</th><th>Sesudah</th><th>Oleh</th><th>Alasan</th></tr></thead><tbody>' +
            app.corrections.map(function (c) {
              return '<tr><td data-label="Tanggal" class="cell-primary">' + c.date + '</td><td data-label="Siswa">' + T.esc(c.name) + "</td><td data-label=\"Sebelum\">" + T.pill(c.from) + '</td><td data-label="Sesudah">' + T.pill(c.to) + '</td><td data-label="Oleh">' + T.esc(c.by) + '</td><td data-label="Alasan"><span class="tiny muted">' + T.esc(c.reason) + "</span></td></tr>";
            }).join("") + "</tbody></table></div></div></div>";
    },
    init: function (root) {
      const app = A();
      root.querySelectorAll("[data-g3filter]").forEach(function (b) {
        b.addEventListener("click", function () { app.g3Filter = b.dataset.g3filter; T.refresh(); });
      });
      const search = root.querySelector("#g3Search");
      if (search) search.addEventListener("input", function () {
        const q = search.value.toLowerCase().trim();
        let n = 0;
        root.querySelectorAll("#g3Body tr").forEach(function (tr) {
          const ok = (tr.dataset.search || "").toLowerCase().indexOf(q) > -1;
          tr.hidden = !ok;
          if (ok) n++;
        });
        root.querySelector("#g3Empty").hidden = n > 0;
      });
      root.querySelectorAll("[data-correct]").forEach(function (b) {
        b.addEventListener("click", function () {
          const ev = app.g3events.find(function (x) { return x.id === b.dataset.correct; });
          if (!ev) return;
          const d = T.modal({
            title: "Koreksi presensi",
            sub: ev.name + " · " + ev.cls + " · " + ev.date + " " + ev.time,
            body: '<div id="corrError"></div><div class="form-grid"><div class="field full"><label for="corrStatus">Status baru</label><select class="select" id="corrStatus">' +
              ["HADIR", "TERLAMBAT", "IZIN", "SAKIT", "ALPHA", "DISPENSASI"].map(function (x) { return '<option ' + (ev.status === x ? "selected" : "") + ">" + x + "</option>"; }).join("") + '</select></div>' +
              '<div class="field full"><label for="corrReason">Alasan koreksi</label><textarea class="textarea" id="corrReason" placeholder="Contoh: surat izin terlambat diverifikasi atau antrean offline terkoreksi."></textarea><span class="hint">Wajib 10 sampai 200 karakter. Masuk audit dan notifikasi orang tua.</span></div>' +
              '<div class="field full"><label>Lampiran (opsional)</label><div class="file-row">' + T.icon("file") + '<span class="grow"><span class="name">pilih file pendukung</span><span class="cell-sub">JPG atau PDF, maksimal 5 MB</span></span></div></div></div>' +
              '<div class="alert info" style="margin-top:12px">' + T.icon("info") + '<div><strong>Dampak</strong>Status harian dan seluruh JP pada tanggal ini diperbarui. Notifikasi WhatsApp dikirim bila status berubah.</div></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="saveCorrection">Simpan koreksi</button>'
          });
          d.querySelector("#saveCorrection").addEventListener("click", function () {
            const status = d.querySelector("#corrStatus").value;
            const reason = d.querySelector("#corrReason").value.trim();
            const err = d.querySelector("#corrError");
            if (reason.length < 10) {
              err.innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Alasan belum lengkap</strong>Isi minimal 10 karakter agar audit dapat ditelusuri.</div></div>';
              return;
            }
            app.corrections.unshift({ date: ev.date, name: ev.name, from: ev.status, to: status, by: A().role === "kepsek" ? "Dedi Kurniawan" : "Joko Susilo", reason: reason });
            ev.status = status;
            ev.note = "Dikoreksi: " + reason.slice(0, 40);
            d.close();
            T.refresh();
            T.toast("Koreksi tersimpan di audit. Orang tua diberi notifikasi.", "ok");
          });
        });
      });
      root.querySelectorAll("[data-conflict-accept]").forEach(function (b) {
        b.addEventListener("click", function () {
          app.g3conflicts = app.g3conflicts.filter(function (c) { return c.id !== b.dataset.conflictAccept; });
          T.refresh();
          T.toast("Konflik diterima. Event menjadi final.", "ok");
        });
      });
      root.querySelectorAll("[data-conflict-reject]").forEach(function (b) {
        b.addEventListener("click", function () {
          app.g3conflicts = app.g3conflicts.filter(function (c) { return c.id !== b.dataset.conflictReject; });
          T.refresh();
          T.toast("Konflik ditolak. Event tetap provisional sampai ditinjau ulang.", "warn");
        });
      });
    }
  };

  // B1 BK radar
  T.screens.B1 = {
    render: function () {
      const D = A().D;
      return T.pageHead({
        kicker: "Guru BK · Kedisiplinan",
        title: "Radar kedisiplinan",
        sub: "Poin dan alpha otomatis terkumpul dari gerbang dan jam pelajaran. Bukti bisa dibuka per siswa.",
        actions: '<button class="btn" data-go="T10">Kembali ke dashboard</button><button class="btn" data-toast="Daftar kasus diekspor untuk rapat kesiswaan.">' + T.icon("download") + "Ekspor kasus</button>"
      }) +
        '<div class="bento">' +
          '<div class="card span-4"><div class="card-title">Poin di atas 50</div><div class="kpi">1</div><div class="delta bad">' + T.icon("alert") + "satu siswa mencapai SP2</div></div>" +
          '<div class="card span-4"><div class="card-title">Alpha 2 hari berturut</div><div class="kpi">2</div><div class="delta warn">' + T.icon("clock") + "pantau sampai Jumat</div></div>" +
          '<div class="card span-4"><div class="card-title">SP terbit bulan ini</div><div class="kpi">3</div><div class="card-sub">SP1, SP2, dan satu panggilan orang tua</div></div>' +
          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Daftar siswa</div><h3 style="margin-top:2px">Diurutkan dari poin tertinggi</h3></div><span class="pill info">' + D.radar.length + " kasus</span></div>" +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Siswa</th><th>Kelas</th><th class="num">Poin</th><th>Alpha berturut</th><th>Bukti terakhir</th><th>Level</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
          D.radar.map(function (r) {
            return '<tr><td data-label="Siswa" class="cell-primary"><div class="cell-main">' + T.avatar(r.name, r.points > 50 ? "coral" : "amber") + '<span class="cell-name">' + T.esc(r.name) + "</span></div></td><td data-label=\"Kelas\">" + T.esc(r.cls) + '</td><td data-label="Poin" class="num"><strong>' + r.points + '</strong></td><td data-label="Alpha">' + r.alpha + ' hari</td><td data-label="Bukti"><span class="tiny">' + T.esc(r.last) + '</span></td><td data-label="Level"><span class="pill ' + (r.level === "SP2" ? "alpha" : r.level === "SP1" ? "late" : "neutral") + '">' + r.level + '</span></td><td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-case="' + r.id + '">Buka kasus</button></td></tr>';
          }).join("") + "</tbody></table></div></div>" +
        "</div>";
    },
    init: function (root) {
      const D = A().D;
      root.querySelectorAll("[data-case]").forEach(function (b) {
        b.addEventListener("click", function () { openCase(b.dataset.case); });
      });

      function openCase(id) {
        const r = D.radar.find(function (x) { return x.id === id; });
        if (!r) return;
        const notes = A().cases[id] || {};
        const d = T.modal({
          title: r.name,
          sub: r.cls + " · " + r.points + " poin · alpha " + r.alpha + " hari berturut",
          wide: true,
          body: '<div class="bento" style="gap:16px"><div class="card span-6" style="box-shadow:none"><div class="card-title">Bukti kejadian</div><ul class="timeline" style="margin-top:10px">' +
            '<li><span class="dot" style="background:#fca5a5"></span><div><div class="t-title">Bolos JP 3, 2 Des 2026</div><div class="t-sub">Hadir gerbang 06.30, tidak ada gate pass</div></div></li>' +
            '<li><span class="dot" style="background:#fde047"></span><div><div class="t-title">Terlambat 07.14, 1 Des 2026</div><div class="t-sub">Alasan: angkutan umum terlambat</div></div></li>' +
            '<li><span class="dot" style="background:#fca5a5"></span><div><div class="t-title">Alpha JP 1-2, 30 Nov 2026</div><div class="t-sub">Wali kelas sudah dihubungi</div></div></li>' +
            "</ul></div>" +
            '<div class="card span-6" style="box-shadow:none"><div class="card-title">Ledger poin</div><table class="table" style="margin-top:8px"><tbody>' +
            '<tr><td>Terlambat 3 kali</td><td class="num">+15</td></tr><tr><td>Bolos JP 2 kali</td><td class="num">+50</td></tr><tr><td>Alpha 1 hari</td><td class="num">+3</td></tr><tr><td><strong>Total</strong></td><td class="num"><strong>' + r.points + "</strong></td></tr></tbody></table>" +
            '<div class="field" style="margin-top:12px"><label for="caseNote">Catatan konseling</label><textarea class="textarea" id="caseNote" placeholder="Ringkasan pertemuan atau tindakan.">' + T.esc(notes.text || "") + "</textarea></div>" +
            '<div class="row" style="margin-top:8px"><button class="btn btn-sm" id="saveCaseNote">Simpan catatan</button><button class="btn btn-sm" data-toast="Kasus ditandai selesai. Pemantauan tetap berjalan 7 hari.">Tandai selesai</button></div></div></div>',
          footer: '<button class="btn" data-close>Tutup</button><button class="btn" id="casePrint">Cetak ringkasan</button><button class="btn btn-primary" id="issueSp">Terbitkan SP</button>'
        });
        d.querySelector("#saveCaseNote").addEventListener("click", function () {
          A().cases[id] = { text: d.querySelector("#caseNote").value.trim() };
          T.toast("Catatan konseling disimpan.", "ok");
        });
        d.querySelector("#issueSp").addEventListener("click", function () { openSp(r); });
        d.querySelector("#casePrint").addEventListener("click", function () { window.open("print.html#sp", "_blank"); });
      }

      function openSp(r) {
        const d = T.modal({
          title: "Terbitkan Surat Peringatan",
          sub: "Pilih level dan periksa kronologi sebelum mencetak.",
          wide: true,
          body: '<div class="form-grid"><div class="field"><label for="spLevel">Level</label><select class="select" id="spLevel"><option>SP1</option><option>SP2</option><option>SP3</option></select></div><div class="field"><label for="spDate">Tanggal surat</label><input class="input" type="date" id="spDate" value="2026-12-03"></div></div>' +
            '<div style="margin-top:16px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px"><div style="text-align:center"><div style="font-weight:800">' + T.esc(A().D.school.name) + '</div><div class="tiny muted">Surat Peringatan ' + r.level + '</div></div><div class="hr"></div><p class="tiny">Siswa <strong>' + T.esc(r.name) + '</strong> kelas <strong>' + T.esc(r.cls) + '</strong> telah mencapai <strong>' + r.points + ' poin</strong> pelanggaran tata tertib. Kronologi: ' + T.esc(r.last) + '.</p><div class="row" style="justify-content:flex-end;margin-top:20px"><div style="text-align:center"><div class="tiny">Guru BK</div><div style="height:32px"></div><div class="tiny" style="text-decoration:underline">Sari Wulandari</div></div><div style="text-align:center;margin-left:24px"><div class="tiny">Kepala Sekolah</div><div style="height:32px;display:grid;place-items:center">' + T.qrSvg(31, "QR verifikasi") + '</div><div class="tiny" style="text-decoration:underline">Dedi Kurniawan</div></div></div></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn btn-primary" id="printSp">' + T.icon("print") + "Terbitkan dan cetak</button>"
        });
        d.querySelector("#printSp").addEventListener("click", function () {
          d.close();
          T.toast("SP demo diterbitkan dan masuk riwayat.", "ok");
          window.open("print.html#sp", "_blank");
        });
      }
    }
  };

  // W1 Leave approvals
  T.screens.W1 = {
    render: function () {
      const D = A().D;
      const tab = A().leaveTab || "PENDING";
      const list = D.leaveRequests.filter(function (l) { return l.status === tab; });
      return T.pageHead({
        kicker: "Wali Kelas XI IPA 2 · Persetujuan izin",
        title: "Persetujuan izin dan sakit",
        sub: "Verifikasi lampiran sebelum pukul 07.30. Persetujuan mengubah status semua JP pada tanggal terkait.",
        actions: '<button class="btn" data-go="W2">Kembali ke perwalian</button>'
      }) +
        '<div class="alert warn" style="margin-bottom:16px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Dampak persetujuan</strong>Status seluruh jam pelajaran pada tanggal tersebut ikut berubah menjadi Sakit atau Izin. Gate pass tidak diperlukan.</div></div>' +
        '<div class="tabs" style="margin-bottom:16px"><button class="tab ' + (tab === "PENDING" ? "active" : "") + '" data-leave-tab="PENDING">Menunggu (' + D.leaveRequests.filter(function (l) { return l.status === "PENDING"; }).length + ')</button><button class="tab ' + (tab === "APPROVED" ? "active" : "") + '" data-leave-tab="APPROVED">Disetujui</button><button class="tab ' + (tab === "REJECTED" ? "active" : "") + '" data-leave-tab="REJECTED">Ditolak</button></div>' +
        (list.length ? '<div class="bento">' + list.map(function (l) {
          return '<div class="card span-6"><div class="card-head"><div><div class="cell-name" style="font-size:16px">' + T.esc(l.student) + '</div><div class="cell-sub">' + T.esc(l.cls) + " · diajukan " + T.esc(l.submittedBy) + "</div></div>" + T.pill(l.type) + "</div>" +
            '<div class="form-grid" style="margin-bottom:12px"><div><div class="tiny muted">Tanggal</div><strong>' + l.from + (l.to !== l.from ? " sampai " + l.to : "") + '</strong></div><div><div class="tiny muted">Status</div>' + T.pill(l.status) + "</div></div>" +
            '<p class="tiny muted" style="margin-bottom:12px">' + T.esc(l.note) + "</p>" +
            '<button class="file-row" style="width:100%;text-align:left;cursor:pointer" data-attach="' + l.id + '">' + T.icon("file") + '<span class="grow"><span class="name">' + T.esc(l.file) + '</span><span class="cell-sub">Klik untuk pratinjau lampiran</span></span><span class="pill neutral">PDF atau JPG</span></button>' +
            (l.status === "PENDING" ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary" data-approve="' + l.id + '">' + T.icon("check") + 'Setujui</button><button class="btn btn-danger" data-reject="' + l.id + '">Tolak</button></div>' : '<div class="row" style="margin-top:14px">' + T.pill(l.status, "Sudah diproses") + "</div>") +
            "</div>";
        }).join("") + "</div>" : '<div class="card">' + T.emptyState("clipboard", "Tidak ada pengajuan", "Semua izin pada tab ini sudah diproses.") + "</div>");
    },
    init: function (root) {
      const D = A().D;
      root.querySelectorAll("[data-leave-tab]").forEach(function (b) {
        b.addEventListener("click", function () { A().leaveTab = b.dataset.leaveTab; T.refresh(); });
      });
      root.querySelectorAll("[data-attach]").forEach(function (b) {
        b.addEventListener("click", function () {
          const l = D.leaveRequests.find(function (x) { return x.id === b.dataset.attach; });
          T.modal({
            title: "Pratinjau lampiran",
            sub: l.file + " · " + l.student,
            wide: true,
            body: docPreview("Surat keterangan " + l.type, l.file),
            footer: '<button class="btn" data-close>Tutup</button><button class="btn" data-toast="Lampiran diunduh untuk arsip wali kelas.">Unduh lampiran</button>'
          });
        });
      });
      root.querySelectorAll("[data-approve]").forEach(function (b) {
        b.addEventListener("click", function () {
          const l = D.leaveRequests.find(function (x) { return x.id === b.dataset.approve; });
          l.status = "APPROVED";
          T.refresh();
          T.toast("Izin disetujui. Seluruh JP pada " + l.from + " diperbarui.", "ok");
        });
      });
      root.querySelectorAll("[data-reject]").forEach(function (b) {
        b.addEventListener("click", function () {
          const l = D.leaveRequests.find(function (x) { return x.id === b.dataset.reject; });
          const d = T.modal({
            title: "Tolak pengajuan",
            sub: l.student + " · " + l.from,
            body: '<div id="rejectError"></div><div class="field"><label for="rejectNote">Alasan penolakan</label><textarea class="textarea" id="rejectNote" placeholder="Contoh: lampiran tidak terbaca atau tanggal tidak sesuai."></textarea><span class="hint">Wali murid akan menerima alasan ini lewat WhatsApp.</span></div>',
            footer: '<button class="btn" data-close>Batal</button><button class="btn btn-danger" id="confirmReject">Tolak pengajuan</button>'
          });
          d.querySelector("#confirmReject").addEventListener("click", function () {
            const note = d.querySelector("#rejectNote").value.trim();
            if (note.length < 5) {
              d.querySelector("#rejectError").innerHTML = '<div class="alert error" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Alasan wajib diisi</strong>Berikan alasan minimal 5 karakter agar wali murid paham.</div></div>';
              return;
            }
            l.status = "REJECTED";
            l.note = l.note + " Catatan wali kelas: " + note;
            d.close();
            T.refresh();
            T.toast("Pengajuan ditolak. Alasan dikirim ke orang tua.", "ok");
          });
        });
      });
    }
  };

  // W2 Homeroom
  T.screens.W2 = {
    render: function () {
      const D = A().D;
      const roster = D.students.filter(function (s) { return s.cls === "XI IPA 2"; });
      const present = roster.filter(function (s) { return s.status === "HADIR" || s.status === "TERLAMBAT"; }).length;
      const izin = roster.filter(function (s) { return s.status === "IZIN" || s.status === "SAKIT"; }).length;
      const alpha = roster.filter(function (s) { return s.status === "ALPHA" || s.status === "BOLOS_JP"; }).length;
      return T.pageHead({
        kicker: "Wali Kelas · XI IPA 2 · 32 siswa",
        title: "Perwalian XI IPA 2",
        sub: "Pantau kehadiran, poin, dan tindak lanjut. Alpha dua hari berturut muncul di peringatan dini.",
        actions: '<button class="btn" id="exportRoster">' + T.icon("download") + 'Ekspor rekap</button><button class="btn" data-go="W1">' + T.icon("clipboard") + 'Persetujuan izin</button>'
      }) +
        '<div class="bento">' +
          '<div class="card span-3"><div class="card-title">Hadir</div><div class="kpi">' + present + '</div><div class="card-sub">termasuk terlambat</div></div>' +
          '<div class="card span-3"><div class="card-title">Izin atau sakit</div><div class="kpi">' + izin + '</div><div class="card-sub">lampiran sudah diverifikasi</div></div>' +
          '<div class="card span-3"><div class="card-title">Alpha atau bolos</div><div class="kpi">' + alpha + '</div><div class="delta bad">' + T.icon("alert") + "1 siswa perlu tindak lanjut</div></div>" +
          '<div class="card span-3"><div class="card-title">Poin tertinggi</div><div class="kpi">35</div><div class="card-sub">Nadia Putri, mendekati SP1</div></div>' +

          '<div class="alert warn span-12"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div class="grow"><strong>Nadia Putri alpha 2 hari berturut</strong>3 Des dan 2 Des tanpa izin atau gate pass. Tindak lanjuti sebelum SP1.</div><button class="btn btn-sm btn-primary" id="followUp">Tindak lanjuti</button></div>' +

          '<div class="table-wrap span-12"><div class="between" style="padding:18px 20px 12px"><div><div class="card-title">Roster kelas</div><h3 style="margin-top:2px">8 siswa demo dari 32</h3></div><div class="search" style="max-width:280px"><span class="sr-only">Cari siswa</span><input class="input" id="rosterSearch" placeholder="Cari nama atau NISN"></div></div>' +
          '<div class="table-scroll"><table class="table responsive-table"><thead><tr><th>Siswa</th><th>Status hari ini</th><th>Masuk gerbang</th><th>Poin</th><th>Alpha berturut</th><th style="text-align:right">Aksi</th></tr></thead><tbody>' +
          roster.map(function (s) {
            return '<tr data-search="' + T.esc(s.name + " " + s.nisn) + '"><td data-label="Siswa" class="cell-primary"><div class="cell-main">' + T.avatar(s.name, s.points > 30 ? "coral" : "sage") + '<div><div class="cell-name">' + T.esc(s.name) + '</div><div class="cell-sub mono">' + s.nisn + "</div></div></div></td>" +
              '<td data-label="Status">' + T.pill(s.status) + '</td><td data-label="Gerbang" class="mono">' + s.gate + '</td><td data-label="Poin">' + s.points + '</td><td data-label="Alpha">' + s.alphaStreak + ' hari</td>' +
              '<td class="actions-cell" data-label="Aksi"><button class="btn btn-sm" data-student="' + s.id + '">Detail</button></td></tr>';
          }).join("") + "</tbody></table></div>" +
          '<div class="empty" id="rosterEmpty" hidden><span class="empty-icon">' + T.icon("search") + "</span><strong>Tidak ada siswa</strong><p>Ubah kata kunci pencarian.</p></div></div>" +
        "</div>";
    },
    init: function (root) {
      const D = A().D;
      const search = root.querySelector("#rosterSearch");
      if (search) search.addEventListener("input", function () {
        const q = search.value.toLowerCase().trim();
        let n = 0;
        root.querySelectorAll("tbody tr").forEach(function (tr) {
          const ok = (tr.dataset.search || "").toLowerCase().indexOf(q) > -1;
          tr.hidden = !ok;
          if (ok) n++;
        });
        root.querySelector("#rosterEmpty").hidden = n > 0;
      });
      const exp = root.querySelector("#exportRoster");
      if (exp) exp.addEventListener("click", function () {
        const roster = D.students.filter(function (s) { return s.cls === "XI IPA 2"; });
        T.download("rekap-xi-ipa-2.csv", "nisn,nama,status,poin,alpha\n" + roster.map(function (s) { return [s.nisn, s.name, s.status, s.points, s.alphaStreak].join(","); }).join("\n"), "text/csv");
        T.toast("Rekap kelas diunduh.", "ok");
      });
      const follow = root.querySelector("#followUp");
      if (follow) follow.addEventListener("click", function () {
        const d = T.modal({
          title: "Tindak lanjut Nadia Putri",
          sub: "Alpha 2 hari berturut, 35 poin.",
          body: '<div class="alert warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 2.8 20h18.4z"/><path d="M12 9v5M12 17h.01"/></svg><div><strong>Bukti</strong>Gerbang 06.55, tidak hadir JP 1-2 dan 3-4 pada 2 dan 3 Desember.</div></div><div class="field" style="margin-top:14px"><label for="followNote">Catatan tindak lanjut</label><textarea class="textarea" id="followNote" placeholder="Contoh: orang tua dihubungi, anak sakit tanpa surat."></textarea></div>',
          footer: '<button class="btn" data-close>Batal</button><button class="btn" id="saveFollow">Simpan catatan</button><button class="btn btn-primary" id="reportBk">Laporkan ke BK</button>'
        });
        d.querySelector("#saveFollow").addEventListener("click", function () { T.toast("Catatan perwalian disimpan.", "ok"); d.close(); });
        d.querySelector("#reportBk").addEventListener("click", function () { T.toast("Kasus diteruskan ke Guru BK.", "ok"); d.close(); });
      });
      root.querySelectorAll("[data-student]").forEach(function (b) {
        b.addEventListener("click", function () {
          const s = D.students.find(function (x) { return x.id === b.dataset.student; });
          T.modal({
            title: s.name,
            sub: s.cls + " · NISN " + s.nisn,
            body: '<div class="row" style="gap:14px;margin-bottom:14px">' + T.avatar(s.name, "sage", "lg") + '<div><div style="margin-bottom:4px">' + T.pill(s.status) + '</div><div class="tiny muted">Gerbang ' + s.gate + " · poin " + s.points + "</div></div></div>" +
              '<div class="table-wrap" style="box-shadow:none"><table class="table"><thead><tr><th>Tanggal</th><th>Gerbang</th><th>JP</th><th>Status</th></tr></thead><tbody><tr><td>3 Des</td><td>06.47</td><td>10 JP</td><td>' + T.pill(s.status) + '</td></tr><tr><td>2 Des</td><td>06.52</td><td>8 JP</td><td>' + T.pill(s.alphaStreak > 1 ? "ALPHA" : "HADIR") + '</td></tr><tr><td>1 Des</td><td>06.44</td><td>10 JP</td><td>' + T.pill("HADIR") + "</td></tr></tbody></table></div>" +
              '<div class="alert info" style="margin-top:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><div><strong>Riwayat lengkap tersedia</strong>Data gerbang dan JP digabung otomatis, tanpa input ganda.</div></div>',
            footer: '<button class="btn" data-close>Tutup</button><button class="btn" data-toast="Pesan ke orang tua disimulasikan lewat WhatsApp.">Hubungi orang tua</button>'
          });
        });
      });
    }
  };
})();
