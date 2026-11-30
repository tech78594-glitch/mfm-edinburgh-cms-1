// Image helper for content edited in the admin page.
// img('/images/uploads/pictures/x.jpg') → { src, lg, sm, srcset, w, h }
// Uses the sizes and web copies made by scripts/prepare-images.mjs; falls back gracefully for
// remote images (YouTube thumbnails, etc.) and for anything the script hasn't seen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let manifest = {};
try { manifest = JSON.parse(readFileSync(join(process.cwd(), 'src/data/generated/images.json'), 'utf8')); } catch {}

export function img(src, fallback = {}) {
  if (!src) return null;
  const m = manifest[src];
  const w = Number(fallback.w) || m?.w, h = Number(fallback.h) || m?.h;
  if (m?.sizes) {
    const lg = m.sizes[1600], sm = m.sizes[900];
    return { src: lg.src, lg: lg.src, sm: sm.src, srcset: `${sm.src} ${sm.w}w, ${lg.src} ${lg.w}w`, w: lg.w, h: lg.h };
  }
  return { src, lg: src, sm: src, srcset: undefined, w, h };
}

/** True when a dated item should show today (London time). Dates are YYYY-MM-DD; either can be empty. */
export function inSeason(item, today = londonToday()) {
  if (!item || item.show === false) return false;
  const from = (item.from || '').slice(0, 10), until = (item.until || '').slice(0, 10);
  if (from && today < from) return false;
  if (until && today > until) return false;
  return true;
}

export function londonToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Make a URL-safe id from a title */
export const slugify = (s = '') => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
