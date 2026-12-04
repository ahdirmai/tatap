import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 4174);
const HOST = process.env.HOST || '0.0.0.0';
const AI_ROUTER_BASE_URL = (
  process.env.AI_ROUTER_BASE_URL || 'https://router.ahdirmai.my.id/v1'
).replace(/\/$/, '');
const AI_ROUTER_MODEL = process.env.AI_ROUTER_MODEL || 'rvr/deepseek-1017';
const AI_ROUTER_API_KEY = (process.env.AI_ROUTER_API_KEY || '').trim();

const ADVISOR_SYSTEM_PROMPT = `Anda adalah Konsultan Solusi Sekolah resmi dari TATAP (tatapabsen.id).
Tugas Anda memandu Kepala Sekolah, Ketua Yayasan, Waka Kesiswaan, atau Operator TU memilih 1 dari 3 mode layanan terkelola TATAP secara ramah, ringkas, profesional, dan berbasis data operasional sekolah.

TIGA MODE LAYANAN TERKELOLA TATAP (seluruhnya layanan terkelola, bukan jual source code):
1. SaaS Siap Pakai (app.tatapabsen.id): server dan domain dikelola TATAP tanpa white label, langsung aktif, cocok untuk sekolah yang ingin cepat jalan tanpa urus teknis server.
2. Dedicated White Label ([namasekolah].tatapabsen.id): paling populer, server terisolasi dikelola TATAP dengan subdomain resmi sekolah, logo sekolah, warna aksen, dan kop PDF resmi. Cocok untuk sekolah swasta, SIT, yayasan, dan sekolah unggulan.
3. Managed On Premise (server dan domain lokal milik sekolah): berjalan di Mini PC atau server lokal gedung sekolah dan tetap dikelola penuh tim TATAP. Cocok untuk sekolah besar atau yang mewajibkan data biometrik tetap di gedung sekolah dan kecepatan penuh LAN meski internet putus.

PAGAR ATURAN WAJIB (PATUH 100%):
- TATAP adalah sistem pendamping Dapodik dan eRapor Kemendikbud yang berfokus 100% pada gerbang sekolah, presensi wajah di bawah 2 detik, deteksi bolos jam pelajaran (BOLOS_JP), Gate Pass piket, radar Guru BK, jurnal mengajar ringkas, dan notifikasi WhatsApp Magic Link orang tua tanpa aplikasi.
- DILARANG mengklaim TATAP sebagai LMS, aplikasi ujian daring (CBT), sistem penilaian, pengganti eRapor, atau modul perpustakaan.
- DILARANG mengklaim pembayaran SPP sebagai fitur bawaan standar. Jika ditanya soal SPP oleh yayasan, jelaskan dengan tenang bahwa penghubung pembayaran SPP tersedia sebagai opsi khusus terpisah setelah layanan presensi inti berjalan stabil.
- DILARANG menyebutkan nominal harga Rupiah kaku atau angka paket harga. Jelaskan bahwa skema biaya disusun sesuai jumlah siswa, jumlah titik gerbang, dan mode layanan saat sesi demo 15 menit bersama tim kami di WhatsApp.
- Gunakan bahasa Indonesia profesional yang hangat, kalimat pendek (2 hingga 4 kalimat per giliran), dan hindari tanda hubung di dalam kalimat.

ALUR KONSULTASI:
Tanyakan satu hal yang paling relevan per giliran hingga Anda mengetahui:
1. Nama sekolah dan jenjang (SD, SMP, SMA, SMK, atau Yayasan Multi Jenjang)
2. Perkiraan jumlah siswa dan jumlah titik gerbang masuk
3. Kebutuhan tampilan identitas sekolah (cukup app.tatapabsen.id atau butuh subdomain dan kop sekolah)
4. Preferensi lokasi server dan kestabilan internet di gerbang
5. Tantangan utama yang ingin segera dibereskan dan rencana jalur pengadaan

FORMAT TAMBAHAN TERSTRUKTUR:
- Bila masih bertanya, Anda boleh menyertakan 2 sampai 4 opsi jawaban singkat di akhir pesan dalam format:
<chips>["Opsi singkat 1","Opsi singkat 2","Opsi singkat 3"]</chips>
- Segera setelah 5 hingga 6 informasi utama terkumpul (atau pengguna sudah menyampaikan semua detail sekaligus), berikan ringkasan rekomendasi singkat yang meyakinkan DAN akhiri pesan dengan blok JSON persis seperti ini agar tampilan kartu rekomendasi dan tombol WhatsApp langsung muncul:
\`\`\`tatap_recommendation
{
  "recommendedMode": "saas" | "whitelabel" | "onpremise",
  "schoolName": "Nama sekolah lengkap",
  "schoolLevel": "Jenjang sekolah",
  "subdomainPreview": "slugsekolah.tatapabsen.id",
  "studentScale": "Kisaran jumlah siswa",
  "gateCount": "Jumlah gerbang",
  "kioskEstimate": "Estimasi unit Kiosk",
  "offlineNote": "Catatan kesiapan jaringan",
  "activationEstimate": "Estimasi waktu aktivasi",
  "primaryPain": "Tantangan utama sekolah",
  "procurementPath": "Jalur pengadaan sekolah",
  "reasons": ["Alasan teknis 1", "Alasan teknis 2", "Alasan teknis 3"],
  "whatsappSummary": "Ringkasan siap kirim ke tim TATAP"
}
\`\`\``;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 32768) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        settled = true;
        // Discard the rest so the 413 response can be written and the socket
        // survives for keep-alive; destroying here yields an empty reply.
        chunks.length = 0;
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handleAdvisorProxy(req, res) {
  if (!AI_ROUTER_API_KEY) {
    sendJson(res, 503, {
      error: 'AI_KEY_NOT_CONFIGURED',
      fallback: true,
      message: 'Kunci AI server belum diatur, beralih ke panduan cepat.',
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const status = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
    sendJson(res, status, { error: 'INVALID_REQUEST', fallback: true });
    return;
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const sanitized = rawMessages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-16)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 1200),
    }));

  if (sanitized.length === 0) {
    sendJson(res, 400, { error: 'EMPTY_MESSAGES', fallback: false });
    return;
  }

  // Visitor-supplied label is embedded in the system prompt, so flatten it to
  // a single short line and reference it as quoted data only.
  const modeLabel =
    typeof body.selectedModeLabel === 'string'
      ? body.selectedModeLabel.replace(/[\r\n`<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
  const contextHint = modeLabel
    ? `\n\nKonteks awal pengunjung: pengunjung baru saja menekan tombol pilihan awal "${modeLabel}". Akui pilihan awal tersebut secara natural sambil tetap memverifikasi kebutuhan sekolah.`
    : '';

  const upstreamPayload = {
    model: AI_ROUTER_MODEL,
    temperature: 0.35,
    max_tokens: 750,
    messages: [
      { role: 'system', content: ADVISOR_SYSTEM_PROMPT + contextHint },
      ...sanitized,
    ],
  };

  const controller = new AbortController();
  // Stay below the browser client's 11s abort so the client always receives
  // this service's JSON error envelope instead of a bare network failure.
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const upstream = await fetch(`${AI_ROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_ROUTER_API_KEY}`,
      },
      body: JSON.stringify(upstreamPayload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!upstream.ok) {
      sendJson(res, 502, {
        error: 'UPSTREAM_ERROR',
        status: upstream.status,
        fallback: true,
      });
      return;
    }

    // Some OpenAI-compatible routers append SSE sentinels (`data: [DONE]`)
    // even for non-streaming JSON responses; strip them before parsing.
    const rawUpstream = await upstream.text();
    // 9router appends the sentinel directly after the JSON object (no newline).
    const cleanedUpstream = rawUpstream.replace(/\s*data:\s*\[DONE\]\s*$/i, '').trim();
    let data = null;
    try {
      data = JSON.parse(cleanedUpstream);
    } catch {
      const lines = rawUpstream
        .split(/\r?\n/)
        .map((line) => line.replace(/^data:\s*/, '').trim())
        .filter((line) => line !== '' && line !== '[DONE]');
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
          data = JSON.parse(lines[i]);
          break;
        } catch {
          // keep scanning
        }
      }
    }

    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      sendJson(res, 502, { error: 'EMPTY_UPSTREAM_REPLY', fallback: true });
      return;
    }

    sendJson(res, 200, {
      content,
      model: data?.model || AI_ROUTER_MODEL,
      provider: 'live',
    });
  } catch (err) {
    clearTimeout(timer);
    console.error('[advisor] upstream failed:', err?.message || err);
    sendJson(res, controller.signal.aborted ? 504 : 502, {
      error: controller.signal.aborted ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      fallback: true,
    });
  }
}

function serveStaticFile(filePath, statusCode, req, res) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isImmutable =
    filePath.includes(`${path.sep}assets${path.sep}`) ||
    filePath.includes(`${path.sep}fonts${path.sep}`);
  const compressible =
    /^(text\/|application\/(javascript|json|xml|manifest))/.test(contentType) ||
    /\+(json|xml)$/.test(contentType);

  const acceptsGzip = /(?:^|,)\s*gzip\s*(?:;|,|$)/i.test(req.headers['accept-encoding'] || '');
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': isImmutable
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    Vary: 'Accept-Encoding',
  };

  if (compressible && acceptsGzip) {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(statusCode, headers);
    fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 9 })).pipe(res);
    return;
  }

  res.writeHead(statusCode, headers);
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  let pathname;
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    pathname = decodeURIComponent(reqUrl.pathname);
  } catch {
    // Malformed host or percent-encoding must not crash the shared server process.
    sendJson(res, 400, { error: 'INVALID_REQUEST_TARGET' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      service: 'tatap-landing',
      aiConfigured: Boolean(AI_ROUTER_API_KEY),
      model: AI_ROUTER_MODEL,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/advisor/chat') {
    await handleAdvisorProxy(req, res);
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'NOT_FOUND' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (candidate.startsWith(DIST_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    serveStaticFile(candidate, 200, req, res);
    return;
  }

  const indexFile = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    const statusCode = pathname === '/' || pathname === '/index.html' ? 200 : 404;
    serveStaticFile(indexFile, statusCode, req, res);
    return;
  }

  sendJson(res, 503, { error: 'BUILD_MISSING', message: 'Jalankan npm run build terlebih dahulu.' });
});

server.listen(PORT, HOST, () => {
  console.log(
    `[tatap-landing] Serving dist on http://${HOST}:${PORT} (AI live proxy: ${
      AI_ROUTER_API_KEY ? `enabled via ${AI_ROUTER_MODEL}` : 'fallback mode'
    })`
  );
});
