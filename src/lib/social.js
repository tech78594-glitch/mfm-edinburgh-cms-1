// Social media and uploaded videos (src/data/media.json, edited in the admin page).
// An editor pastes a link from YouTube, TikTok, Facebook or Instagram, or uploads a short video file;
// this works out the platform, the embed address and the shape of the player.
import { img, inSeason } from './images.js';

export const PLATFORMS = {
  youtube: { name: 'YouTube', colour: '#CC0000' },
  tiktok: { name: 'TikTok', colour: '#111111' },
  facebook: { name: 'Facebook', colour: '#1877F2' },
  instagram: { name: 'Instagram', colour: '#C13584' },
  upload: { name: 'MFM Edinburgh', colour: '#570B75' },
};

const host = (u) => { try { return new URL(u).hostname.replace(/^www\.|^m\./, ''); } catch { return ''; } };

export function detect(item) {
  let url = (item.url || '').trim();
  // Only https links to the platforms (refuses javascript:, data: and look-alike addresses)
  try { if (url && new URL(url).protocol !== 'https:') url = ''; } catch { url = ''; }
  if (item.video && !/^\/images\/uploads\/[\w./-]+\.(mp4|webm|mov)$/i.test(item.video)) return null;
  const h = host(url);
  if (item.video) return { platform: 'upload', kind: 'video', file: item.video, tall: !!item.tall };
  if (/youtube\.com|youtu\.be/.test(h)) {
    const id = url.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/)?.[1];
    if (!id) return null;
    const tall = /shorts\//.test(url) || !!item.tall;
    return { platform: 'youtube', url, kind: 'video', id, tall, embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
  }
  if (/tiktok\.com/.test(h)) {
    const id = url.match(/\/video\/(\d+)/)?.[1];
    return id ? { platform: 'tiktok', url, kind: 'video', id, tall: true, embed: `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0` } : null;
  }
  if (/instagram\.com/.test(h)) {
    const m = url.match(/\/(p|reel|reels|tv)\/([\w-]+)/);
    if (!m) return null;
    const type = m[1] === 'reels' ? 'reel' : m[1];
    return { platform: 'instagram', url, kind: type === 'p' ? 'photo' : 'video', tall: true, embed: `https://www.instagram.com/${type}/${m[2]}/embed/` };
  }
  if (/facebook\.com|fb\.watch/.test(h)) {
    const isVideo = /\/videos\/|\/watch|\/reel\/|fb\.watch/.test(url);
    const tall = /\/reel\//.test(url) || !!item.tall;
    return { platform: 'facebook', url, kind: isVideo ? 'video' : 'photo', tall, embed: `https://www.facebook.com/plugins/${isVideo ? 'video' : 'post'}.php?href=${encodeURIComponent(url)}&show_text=${isVideo ? 'false' : 'true'}&autoplay=1` };
  }
  return null;
}

/** Items for one page ("videos" or "gallery"), newest first, with everything the cards need */
export function mediaFor(media, page) {
  return (media.items || [])
    .filter((m) => inSeason(m) && (page === 'videos' ? m.on_videos !== false : m.on_gallery !== false))
    .map((m) => {
      const d = detect(m);
      if (!d) return null;
      if (page === 'videos' && d.kind !== 'video') return null;
      const poster = m.image ? img(m.image) : null;
      return { ...m, ...d, title: m.title || `${PLATFORMS[d.platform].name} post`, poster: poster?.sm || d.thumb || '', link: d.platform === 'upload' ? d.file : d.url };
    })
    .filter(Boolean)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
