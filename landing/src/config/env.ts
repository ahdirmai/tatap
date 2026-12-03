export const PORTAL_URL = (import.meta.env.VITE_APP_URL || '').trim() || '#advisor';

export const IS_EXTERNAL_PORTAL = /^https?:\/\//i.test(PORTAL_URL);

export const WA_NUMBER = (import.meta.env.VITE_WA_NUMBER || '6281234567890').replace(/[^\d]/g, '') || '6281234567890';

export const AI_PROXY_URL = (import.meta.env.VITE_AI_PROXY_URL || '').trim();

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`;
}
