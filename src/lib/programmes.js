// The seven strategic programmes (src/data/programmes.json), with photos resolved to web-sized copies.
import data from '../data/programmes.json';
import { picture } from './pictures.js';

const photo = (p) => {
  if (!p?.src) return null;
  const r = picture({ image: p.src, caption: p.alt });
  return { ...r, alt: p.alt || '' };
};

export const impact = data;
export const programmes = data.programmes.map((p, i, all) => ({
  ...p,
  href: `/programmes/${p.slug}/`,
  hero: photo(p.photo),
  gallery: (p.photos || []).map(photo).filter(Boolean),
  prev: all[(i - 1 + all.length) % all.length],
  next: all[(i + 1) % all.length],
  index: i,
  total: all.length,
}));
