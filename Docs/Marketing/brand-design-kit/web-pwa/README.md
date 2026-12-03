# TATAP — Web & PWA Brand Asset Pack

**Versi:** `1.0` (Selaras `v1.0.0-GA` & `BRAND_DESIGN_KIT.md`)  
**Sumber Visual:** `Docs/Marketing/brand-design-kit/BRAND_DESIGN_KIT.md` (*Glossy Bento Swiss*)  
**Pratinjau Interaktif:** [`web-pwa-preview.html`](./web-pwa-preview.html)

---

## 1. Struktur Paket Aset (`Docs/Marketing/brand-design-kit/web-pwa/`)

### A. Master Vector SVG (`svg/`)
| File | Ukuran / ViewBox | Fungsi Utama |
| :--- | :--- | :--- |
| `favicon.svg` | `64×64` | Favicon browser modern (optical bold untuk 16px–32px) |
| `tatap-icon-dark.svg` | `64×64` | Ikon primer aplikasi & PWA (`purpose: "any"`) |
| `tatap-icon-light.svg` | `64×64` | Ikon Lime Glossy untuk permukaan gelap `#0F172A` |
| `tatap-lockup-dark.svg` | `198×64` | Horizontal lockup untuk latar terang (`#F4F5F7` / `#FFFFFF`) |
| `tatap-lockup-light.svg` | `198×64` | Horizontal lockup untuk latar gelap (`#0F172A`) |
| `tatap-mark-mono.svg` | `64×64` | Monokrom solid untuk cetak B&W / PDF kop sekolah / SPJ BOS |
| `tatap-icon-maskable.svg` | `512×512` | Full-bleed dark Swiss Ink dengan *W3C 80% safe zone* untuk Android Adaptive Icons |
| `tatap-apple-touch.svg` | `512×512` | Full-bleed opaque untuk iOS Home Screen (`apple-touch-icon`) |
| `safari-pinned-tab.svg` | `64×64` | Vektor solid monokrom `#000000` untuk macOS Safari `mask-icon` |
| `tatap-school-placeholder.svg` | `128×128` | Lambang sekolah default sebelum Operator TU unggah logo sekolah di Setup Wizard (US-01) |
| `shortcut-dashboard.svg` | `96×96` | Ikon shortcut PWA → `/app` (Beranda Sekolah) |
| `shortcut-attendance.svg` | `96×96` | Ikon shortcut PWA → `/app/teaching` (Presensi JP) |
| `shortcut-card.svg` | `96×96` | Ikon shortcut PWA → `/app/card` (Kartu Pelajar Dynamic QR) |

### B. Raster Web, Favicon & PWA Icons (`icons/`)
| File | Ukuran | Format | Tujuan |
| :--- | :--- | :--- | :--- |
| `favicon.ico` | `16×16`, `32×32`, `48×48` | Multi-frame ICO (PNG) | Browser desktop universal & legacy (`/favicon.ico`) |
| `favicon-16x16.png` | `16×16` | PNG RGBA | Browser tab fallback |
| `favicon-32x32.png` | `32×32` | PNG RGBA | Browser tab / bookmark HiDPI |
| `favicon-48x48.png` | `48×48` | PNG RGBA | Google Search Favicon & taskbar |
| `apple-touch-icon.png` | `180×180` | PNG RGB (opaque) | iOS / iPadOS Add to Home Screen |
| `mstile-150x150.png` | `150×150` | PNG RGB (opaque) | Windows / Edge pinned tile |
| `icon-192.png` | `192×192` | PNG RGBA (`any`) | PWA standard icon (Android/Desktop) |
| `icon-512.png` | `512×512` | PNG RGBA (`any`) | PWA splash & Structured Data `Organization.logo` |
| `icon-maskable-192.png` | `192×192` | PNG RGB (`maskable`) | Android adaptive icon (anti-clip circle/squircle) |
| `icon-maskable-512.png` | `512×512` | PNG RGB (`maskable`) | Android adaptive icon HiDPI |
| `shortcut-dashboard-96.png` | `96×96` | PNG RGBA | PWA App Shortcut (`/app`) |
| `shortcut-attendance-96.png` | `96×96` | PNG RGBA | PWA App Shortcut (`/app/teaching`) |
| `shortcut-card-96.png` | `96×96` | PNG RGBA | PWA App Shortcut (`/app/card`) |

### C. Open Graph Cards, Rich PWA Screenshots & Hi-Res Exports
| File | Ukuran | Tujuan |
| :--- | :--- | :--- |
| `og/og-cover.png` | `1200×630` | Preview link landing `tatapabsen.id` di WhatsApp, LinkedIn, FB, X, Telegram |
| `og/og-portal.png` | `1200×630` | Preview link generik **privacy-safe** (nol PII siswa, patuh `PRIV-01..03`) untuk App & WhatsApp Magic Link Orang Tua |
| `screenshots/pwa-screenshot-wide.png` | `1280×720` | Chrome/Edge Desktop Richer PWA Install UI (`form_factor: "wide"`) |
| `screenshots/pwa-screenshot-narrow.png` | `750×1334` | Chrome Android Richer PWA Install UI (`form_factor: "narrow"`) |
| `exports/tatap-icon-dark-512.png` | `512×512` | Profil WA Business, dokumen, & presentasi |
| `exports/tatap-icon-light-512.png` | `512×512` | Overlay gelap, slide pitch deck gelap |
| `exports/tatap-lockup-dark-1200.png` | `1200×388` | Header Word/PDF proposal, email signature, slide terang |
| `exports/tatap-lockup-light-1200.png` | `1200×388` | Cover gelap Pitch Deck & end-card video |
| `exports/tatap-mark-mono-512.png` | `512×512` | Kop surat cetak B&W / dokumen SPJ BOS & SIPLah |
| `exports/tatap-school-placeholder-256.png` | `256×256` | Raster fallback logo sekolah sebelum upload Setup Wizard |

---

## 2. Status Integrasi Produksi

Seluruh aset di atas sudah terpasang dan disinkronkan pada 3 permukaan utama repositori:
1. **Laravel Web App + Staff/Student PWA + Tablet Kiosk:**
   - `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icons/*`, `public/brand/*`
   - `public/manifest.webmanifest` *(scope `/app`, terpisah `any` & `maskable`, 3 shortcuts valid, 2 rich screenshots)*
   - `public/sw.js` *(cache `tatap-shell-v2`, ketat hanya `/build/assets/` & `/icons/`, nol cache data sensitif/portal/kiosk)*
   - `resources/views/app.blade.php` *(tetap menjaga `@unless(request()->is('portal*'))` agar Portal Orang Tua browser-only)*
   - `resources/views/kiosk.blade.php` *(ikon lengkap Kiosk, tetap `noindex` dan tanpa Inertia/CSRF)*
2. **Marketing Landing (`tatapabsen.id`):**
   - `landing/public/favicon.ico`, `landing/public/apple-touch-icon.png`, `landing/public/og-cover.png`, `landing/public/site.webmanifest`, `landing/public/icons/*`, `landing/public/brand/*`
   - `landing/index.html` *(ikon lengkap, `og:image` PNG `1200×630`, dan JSON-LD `Organization.logo` raster PNG)*
3. **Arsip Master Brand Design Kit:**
   - `Docs/Marketing/brand-design-kit/web-pwa/` *(single source of truth untuk seluruh tim Marketing, PO, UI/UX, & FE)*.
