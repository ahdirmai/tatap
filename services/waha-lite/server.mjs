/**
 * Minimal WAHA-compatible gateway used by TATAP staging (03 §4.1).
 *
 * Endpoints exposed to Laravel:
 *   GET  /health
 *   GET  /api/sessions/:session          -> { name, status, me }
 *   POST /api/sendText                   -> { id }
 *   POST /api/sendImage                  -> { id }
 *
 * Plus a human pairing page at GET /qr. No credentials are printed or logged.
 */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const SESSION = process.env.WAHA_SESSION || 'default';
const API_KEY = (process.env.WAHA_API_KEY || '').trim();
const WEBHOOK_URL = (process.env.TATAP_WEBHOOK_URL || '').trim();
const WEBHOOK_SECRET = (process.env.TATAP_WEBHOOK_SECRET || '').trim();
const AUTH_DIR = process.env.AUTH_DIR || path.join(__dirname, 'auth');

let sock = null;
let status = 'STOPPED';
let lastQr = null;
let me = null;
let starting = null;

const log = (...args) => console.log(new Date().toISOString(), ...args);

async function notify(payload) {
  if (!WEBHOOK_URL) return;
  const body = JSON.stringify(payload);
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (WEBHOOK_SECRET) {
    const { createHmac } = await import('node:crypto');
    headers['X-Webhook-Hmac'] = createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
  }
  try {
    const res = await fetch(`${WEBHOOK_URL}${WEBHOOK_URL.includes('?') ? '&' : '?'}provider=WAHA`, {
      method: 'POST',
      headers,
      body,
    });
    log('webhook', res.status);
  } catch (err) {
    log('webhook failed', err?.message || err);
  }
}

async function start() {
  if (starting) return starting;
  starting = (async () => {
    status = 'STARTING';
    lastQr = null;
    me = null;
    await fs.mkdir(AUTH_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state,
      browser: Browsers.ubuntu('TATAP Kiosk'),
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        lastQr = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
        status = 'SCAN_QR_CODE';
        log('QR ready for pairing');
      }
      if (connection === 'open') {
        status = 'WORKING';
        lastQr = null;
        me = sock.user ? { id: sock.user.id, name: sock.user.name ?? null } : null;
        log('connected', me?.id);
      }
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        status = loggedOut ? 'STOPPED' : 'STARTING';
        me = null;
        log('connection closed', code, loggedOut ? 'logged out' : 'reconnecting');
        if (!loggedOut) {
          setTimeout(() => start().catch((e) => log('restart failed', e?.message)), 3000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;
        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          '';
        await notify({
          event: 'message',
          event_id: msg.key.id,
          session: SESSION,
          payload: {
            id: msg.key.id,
            from: msg.key.remoteJid,
            body: text,
            timestamp: Number(msg.messageTimestamp || 0),
          },
        });
      }
    });

    sock.ev.on('messages.update', async (updates) => {
      const ACK_NAMES = { 0: 'FAILED', 1: 'PENDING', 2: 'SERVER_ACK', 3: 'DELIVERED', 4: 'READ', 5: 'PLAYED' };
      for (const item of updates) {
        const rawStatus = item.update?.status;
        const ackName =
          typeof rawStatus === 'number' ? ACK_NAMES[rawStatus] ?? null : rawStatus;
        if (!item.key?.id || ackName === undefined || ackName === null) continue;
        await notify({
          event: 'message.ack',
          event_id: `${item.key.id}:${ackName}`,
          session: SESSION,
          payload: { id: item.key.id, ackName },
        });
      }
    });

    return sock;
  })().finally(() => {
    starting = null;
  });
  return starting;
}

function sessionView() {
  return { name: SESSION, status, me };
}

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function authorized(req) {
  if (!API_KEY) return true;
  const key = req.headers['x-api-key'];
  return typeof key === 'string' && key === API_KEY;
}

async function readJson(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

async function handleSend(req, res, withImage) {
  if (!authorized(req)) return sendJson(res, 401, { error: 'unauthorized' });
  if (status !== 'WORKING' || !sock) {
    return sendJson(res, 503, { error: 'session not connected' });
  }

  let body;
  try {
    body = await readJson(req);
  } catch {
    return sendJson(res, 400, { error: 'invalid payload' });
  }

  const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
  if (!/^\d{6,20}@c\.us$/.test(chatId)) {
    return sendJson(res, 400, { error: 'invalid chatId' });
  }

  try {
    let message;
    if (withImage) {
      const url = body?.file?.url;
      if (typeof url !== 'string' || url === '') throw new Error('image url required');
      message = {
        image: { url },
        caption: typeof body.caption === 'string' ? body.caption.slice(0, 4096) : '',
      };
    } else {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text === '') throw new Error('text required');
      message = { text: text.slice(0, 4096) };
    }

    const sent = await sock.sendMessage(chatId, message);
    return sendJson(res, 200, { id: sent?.key?.id ?? null });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'send failed' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { status: 'ok', session: status });
  }

  if (req.method === 'GET' && pathname === '/qr') {
    const html = `<!doctype html><meta charset="utf-8"><title>TATAP WhatsApp Pairing</title>
<body style="font-family:system-ui;padding:32px;background:#f4f5f7">
<h1 style="font-size:20px">Pairing WhatsApp TATAP</h1>
<p>Status: <strong>${status}</strong></p>
${lastQr ? `<img alt="QR WhatsApp" src="${lastQr}" width="320" height="320" style="background:#fff;padding:8px;border-radius:12px">` : '<p>QR belum tersedia. Muat ulang beberapa detik lagi.</p>'}
<p>Buka WhatsApp &rarr; Perangkat Tertaut &rarr; Tautkan perangkat.</p>
<script>setTimeout(() => location.reload(), 15000)</script>
</body>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(html);
  }

  if (req.method === 'GET' && pathname === `/api/sessions/${SESSION}`) {
    return sendJson(res, 200, sessionView());
  }

  if (req.method === 'GET' && pathname === `/api/sessions/${SESSION}/qr`) {
    return sendJson(res, 200, { qr: lastQr, status });
  }

  if (req.method === 'POST' && pathname === `/api/sessions/${SESSION}/start`) {
    if (!authorized(req)) return sendJson(res, 401, { error: 'unauthorized' });
    await start().catch((e) => log('start failed', e?.message));
    return sendJson(res, 200, sessionView());
  }

  if (req.method === 'POST' && pathname === '/api/sendText') {
    return handleSend(req, res, false);
  }

  if (req.method === 'POST' && pathname === '/api/sendImage') {
    return handleSend(req, res, true);
  }

  return sendJson(res, 404, { error: 'not found' });
});

server.listen(PORT, '0.0.0.0', async () => {
  log(`waha-lite listening on :${PORT}`);
  await start().catch((e) => log('initial start failed', e?.message));
});
