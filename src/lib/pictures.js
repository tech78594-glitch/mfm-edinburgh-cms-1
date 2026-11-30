// Turns src/data/pictures.json into what the Pictures page needs, filling in sensible defaults so that
// editors only have to add photos, titles and captions. Used by the Pictures, Gallery and Home pages.
import { img, inSeason, slugify } from './images.js';

export const STYLES = ['window', 'horizontal', 'stack', 'columns', 'crossfade', 'split'];
const COLOURS = ['#891CB5', '#C8005F', '#570B75', '#B5321F', '#9C6A1E', '#2E6B8F'];

/** One photo: either an uploaded "image" (any size) or an older "file" name in /images/pictures/ */
export function picture(p) {
  if (p.image) {
    // Photos prepared by hand earlier sit in /images/pictures/ as name.jpg with a name-sm.jpg beside it
    const pair = p.image.match(/^\/images\/pictures\/([^/]+)\.jpg$/);
    if (pair && img(`/images/pictures/${pair[1]}-sm.jpg`)?.w) {
      const i = img(p.image);
      return { ...p, w: p.w ?? i.w ?? 1600, h: p.h ?? i.h ?? 1067, lg: p.image, sm: `/images/pictures/${pair[1]}-sm.jpg` };
    }
    const i = img(p.image);
    return { ...p, w: p.w ?? i.w ?? 1600, h: p.h ?? i.h ?? 1067, lg: i.lg, sm: i.sm };
  }
  return { ...p, w: p.w ?? 1600, h: p.h ?? 1067, lg: `/images/pictures/${p.file}.jpg`, sm: `/images/pictures/${p.file}-sm.jpg` };
}

const ok = (p) => p && (p.image || p.file) && p.show !== false;
const fill = (p) => ({ title: p.title || '', caption: p.caption || p.title || 'Photo from MFM Edinburgh', ...p, title: p.title || p.caption || 'MFM Edinburgh' });

export function picturesData(data) {
  const opening = (data.opening || []).filter(ok).slice(0, 6).map(fill).map(picture);
  const seen = new Set();
  const chapters = (data.chapters || [])
    .filter((c) => inSeason(c) && (c.items || []).some(ok))
    .map((c, i) => {
      const title = c.title || `Chapter ${i + 1}`;
      let id = c.id || slugify(title);
      while (seen.has(id)) id += '-2';
      seen.add(id);
      return {
        ...c,
        id,
        title,
        numeral: String(i + 1).padStart(2, '0'),
        word: (c.word || title).toUpperCase().replace(/\s+/g, '').slice(0, 12),
        style: STYLES.includes(c.style) ? c.style : STYLES[i % STYLES.length],
        colour: c.colour || COLOURS[i % COLOURS.length],
        tag: c.tag || '',
        text: c.text || '',
        items: c.items.filter(ok).map(fill).map(picture),
      };
    });
  return { opening, chapters };
}
