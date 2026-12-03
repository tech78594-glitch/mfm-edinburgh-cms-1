// MFM Edinburgh Worker. The site itself is static (dist/); this code runs only for /api/* and /oauth/*
// (see "run_worker_first" in wrangler.jsonc). Every other request is served straight from dist/ as a free static asset.
//
//   /api/youtube        – is MFM Edinburgh (or MFM Ministries) live right now, and the newest uploads.
//                         YouTube is checked at most once a minute around service times, every 15 minutes
//                         otherwise; the reply says when the Videos page should ask again ("next", seconds).
//   /oauth/auth         – "Sign in with GitHub" for the content editor (/admin/). Needs the GITHUB_CLIENT_ID
//   /oauth/callback       and GITHUB_CLIENT_SECRET secrets (see EDITING.md); otherwise editors sign in with a token.
//   /api/content/:key   – page content stored in the D1 database (needs the DB binding in wrangler.jsonc)
//   /api/testimonies    – POST from the testimony form, saved to the D1 database (needs the DB binding)
//   /api/news           – news posts from the D1 database, read at build time (needs the DB binding)

// ───────────── Live YouTube check ─────────────
const CHANNELS = {
  edinburgh: { id: 'UC1s9pVF23PCw5VrhTAuHJiQ', url: 'https://www.youtube.com/@MFMEDINBURGH', latest: true },
  worldwide: { id: 'UCMd5fYoenMlMJQ6-Bt6gsRw', url: 'https://www.youtube.com/@MFMMinistries', latest: false },
};
const CACHE_SECONDS = 60;      // around service times: streams start and end, so check every minute
const QUIET_SECONDS = 15 * 60; // the rest of the week: nothing is usually live, so check far less often
// UK-time windows when a stream is likely (day 0 = Sunday; minutes after midnight). Generous on purpose.
// A 4th value 'first' limits a window to the first such day of the month.
// Only Sunday, Wednesday Manna Water and the first-Saturday Power Must Change Hands are checked every minute;
// remove the "//" from a line below to check that service every minute too.
const BUSY = [
  [0, 8 * 60 + 45, 15 * 60 + 45],           // Sunday: Pentecostal Hour, Worship Service, monthly prayer day
  [3, 15 * 60 + 45, 18 * 60],               // Wednesday: Manna Water (MFM Ministries)
  [6, 8 * 60 + 45, 12 * 60 + 30, 'first'],  // First Saturday: Power Must Change Hands (9:00–12:00)
  // [2, 18 * 60 + 45, 20 * 60 + 15],       // Tuesday: Spiritual Clinic
  // [5, 17 * 60 + 45, 19 * 60 + 30],       // Friday: Intercessory Prayer
  // [5, 22 * 60 + 45, 24 * 60],            // Friday night: Deliverance Vigil …
  // [6, 0, 2 * 60 + 30],                   // … until Saturday 2:30am
  // [6, 8 * 60 + 45, 13 * 60 + 30],        // Every Saturday: Deliverance Programme (3rd Saturday, every two months)
];
const DAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function busyNow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  const day = DAYS[p.weekday], mins = Number(p.hour) * 60 + Number(p.minute), first = Number(p.day) <= 7;
  return BUSY.some(([d, a, b, only]) => d === day && mins >= a && mins < b && (only !== 'first' || first));
}
// Ask YouTube for the English page and skip the EU cookie-consent interstitial
const YT_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  'accept-language': 'en-GB,en;q=0.9',
  cookie: 'SOCS=CAI; CONSENT=YES+1',
};

const jsonCached = (data, status = 200, maxAge = CACHE_SECONDS) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}`, 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' },
});

const decode = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\\u0026/g, '&').trim();

/** Is the channel streaming right now? Returns { id, title } or null. */
async function liveNow(channelId, fetcher = fetch) {
  const res = await fetcher(`https://www.youtube.com/channel/${channelId}/live`, { headers: YT_HEADERS, redirect: 'follow' });
  if (!res.ok) throw new Error(`live page ${res.status}`);
  const html = await res.text();
  return parseLive(html);
}

function parseLive(html) {
  // /live shows the current (or next scheduled) stream's watch page, otherwise the channel page
  const id = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/)?.[1];
  if (!id) return null;
  if (!/"isLiveNow":\s*true/.test(html)) return null; // scheduled or finished, not live
  const title = decode(html.match(/<meta name="title" content="([^"]*)"/)?.[1] || html.match(/<title>([^<]*?)(?: - YouTube)?<\/title>/)?.[1] || 'Live service');
  return { id, title };
}

/** The newest uploads from the channel's public feed */
async function latestUploads(channelId, fetcher = fetch) {
  const res = await fetcher(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { headers: YT_HEADERS });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  return parseFeed(await res.text());
}

function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 12).map(([, e]) => ({
    id: e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1],
    title: decode(e.match(/<title>([^<]*)<\/title>/)?.[1] || ''),
    published: e.match(/<published>([^<]*)<\/published>/)?.[1] || '',
  })).filter((v) => v.id);
}

async function youtube(request, ctx) {
  const cache = caches.default;
  const key = new Request(new URL('/api/youtube', request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const ttl = busyNow() ? CACHE_SECONDS : QUIET_SECONDS;
  const out = { checked: new Date().toISOString(), next: ttl, channels: {} };
  let failures = 0;
  await Promise.all(Object.entries(CHANNELS).map(async ([name, ch]) => {
    const entry = { url: ch.url, live: null };
    try { entry.live = await liveNow(ch.id); } catch (e) { console.error('YouTube live check', e); entry.error = 'unavailable'; failures++; }
    if (ch.latest) {
      try {
        entry.latest = await latestUploads(ch.id);
        // A live stream appears in the feed too: mark it so the page doesn't list it twice
        if (entry.live) entry.latest.forEach((v) => { if (v.id === entry.live.id) v.live = true; });
      } catch (e) { entry.latest = []; }
    }
    out.channels[name] = entry;
  }));
  if (failures === Object.keys(CHANNELS).length) out.error = 'YouTube could not be reached';
  if (out.error) out.next = Math.min(ttl, 120);
  const res = jsonCached(out, 200, out.next);
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ───────────── GitHub sign-in for the content editor ─────────────
// ---- GitHub sign-in for the admin page (same message format as Decap/Sveltia CMS authenticators) ----
function oauthPage(provider, state, content) {
  const msg = `authorization:${provider}:${state}:${JSON.stringify(content)}`;
  // \u003c-escape so no text in the message (e.g. an error from GitHub) can close the <script> early
  const safe = JSON.stringify(msg).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return new Response(`<!doctype html><html><body><p>Signing you in…</p><script>
(() => {
  const msg = ${safe};
  window.addEventListener('message', ({ data, origin }) => {
    if (data === 'authorizing:${provider}' && origin === location.origin) window.opener?.postMessage(msg, origin);
  });
  window.opener?.postMessage('authorizing:${provider}', location.origin);
})();
</script></body></html>`, { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  } });
}

async function oauth(request, env, path) {
  const url = new URL(request.url);
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return oauthPage('github', 'error', { provider: 'github', error: 'GitHub sign-in is not set up yet. Use “Sign in with token” instead, or add the GitHub app secrets in Cloudflare.' });
  }
  if (path === '/oauth/auth') {
    const state = crypto.randomUUID();
    const go = new URL('https://github.com/login/oauth/authorize');
    go.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
    go.searchParams.set('scope', 'repo,user');
    go.searchParams.set('state', state);
    go.searchParams.set('redirect_uri', `${url.origin}/oauth/callback`);
    return new Response(null, { status: 302, headers: { location: go.toString(), 'set-cookie': `cms_state=${state}; Path=/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
  }
  // /oauth/callback
  const code = url.searchParams.get('code'), state = url.searchParams.get('state');
  const cookie = (request.headers.get('cookie') || '').match(/cms_state=([\w-]+)/)?.[1];
  if (!code || !state || state !== cookie) return oauthPage('github', 'error', { provider: 'github', error: 'Sign-in expired. Please try again.' });
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'mfm-edinburgh-site' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${url.origin}/oauth/callback` }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) return oauthPage('github', 'error', { provider: 'github', error: data.error_description || 'GitHub did not sign you in.' });
  return oauthPage('github', 'success', { provider: 'github', token: data.access_token });
}

// ───────────── D1 database API ─────────────
const ALLOWED_ORIGINS = [
  'https://tech78594-glitch.github.io', // GitHub Pages site
  'https://mfmedinburgh.org',
  'https://www.mfmedinburgh.org',
];

const PUBLIC_KEYS = new Set([
  'community', 'events', 'gallery', 'give', 'governance', 'hero',
  'impact', 'pictures', 'services', 'site', 'testimonies',
]);

function cors(request, url) {
  const origin = request.headers.get('Origin') || '';
  const ok = ALLOWED_ORIGINS.includes(origin) || origin === url.origin;
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers },
  });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/youtube') {
      try { return await youtube(request, ctx); } catch (e) { console.error('YouTube route', e); return jsonCached({ error: 'unavailable' }, 200, 15); }
    }
    if (pathname === '/oauth/auth' || pathname === '/oauth/callback') return oauth(request, env, pathname);

    const url = new URL(request.url);
    const h = cors(request, url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...h, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept', 'Access-Control-Max-Age': '86400',
      } });
    }

    // The D1 routes below need the DB binding (wrangler.jsonc → d1_databases)
    if (!env.DB && (url.pathname.startsWith('/api/content/') || ['/api/testimonies', '/api/news'].includes(url.pathname.replace(/\/$/, '')))) {
      return json({ error: 'The database is not connected yet' }, 503, h);
    }

    try {
      return await database(request, env, url, h);
    } catch (e) {
      console.error('D1 route failed', e); // detail stays in the Cloudflare logs, not in the reply
      return json({ error: 'Something went wrong. Please try again later.' }, 500, h);
    }
  },
};

const FORM_MAX_BYTES = 32 * 1024; // a long testimony is ~5,000 characters; refuse anything far bigger
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i;

async function database(request, env, url, h) {
    // GET /api/content/site  ->  the JSON stored for that page
    const m = url.pathname.match(/^\/api\/content\/([a-z]+)\/?$/);
    if (m && request.method === 'GET') {
      if (!PUBLIC_KEYS.has(m[1])) return json({ error: 'Not found' }, 404, h);
      const row = await env.DB.prepare('SELECT data, updated_at FROM content WHERE key = ?').bind(m[1]).first();
      if (!row) return json({ error: 'Not found' }, 404, h);
      return new Response(row.data, { headers: {
        ...h, 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60', 'Last-Modified': new Date(row.updated_at + 'Z').toUTCString(),
      } });
    }

    // GET /api/news  ->  all news posts, newest first (read by scripts/pull-d1.mjs at build time)
    if (url.pathname.replace(/\/$/, '') === '/api/news' && request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT slug, title, date, summary, image, body FROM news ORDER BY date DESC').all();
      return new Response(JSON.stringify(results), { headers: {
        ...h, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60',
      } });
    }

    // POST /api/testimonies  <-  the testimony form (fields: name, email, testimony, may_publish)
    if (url.pathname.replace(/\/$/, '') === '/api/testimonies' && request.method === 'POST') {
      // Only the church's own pages may post here (browsers always send Origin with a cross-site POST)
      const origin = request.headers.get('Origin');
      if (origin && !ALLOWED_ORIGINS.includes(origin) && origin !== url.origin) return json({ ok: false, error: 'Not allowed' }, 403, h);
      const len = Number(request.headers.get('Content-Length'));
      if (!len || len > FORM_MAX_BYTES) return json({ ok: false, error: len ? 'Too long' : 'Length required' }, len ? 413 : 411, h);
      // Optional rate limit (wrangler.jsonc → ratelimits → FORM_LIMIT): a few sends per minute per visitor
      if (env.FORM_LIMIT) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.FORM_LIMIT.limit({ key: ip });
        if (!success) return json({ ok: false, error: 'Too many testimonies sent. Please wait a minute and try again.' }, 429, h);
      }
      let f;
      try { f = await request.formData(); } catch { return json({ ok: false, error: 'Bad form' }, 400, h); }
      if (f.get('website')) return json({ ok: true }, 200, h); // hidden spam trap, if added to the form
      const name = String(f.get('name') || '').trim().slice(0, 120);
      const email = String(f.get('email') || '').trim().slice(0, 200);
      const message = String(f.get('testimony') || '').trim().slice(0, 5000);
      const consent = f.get('may_publish') ? 1 : 0;
      if (!name || !message) return json({ ok: false, error: 'Name and testimony are required' }, 400, h);
      if (email && !EMAIL.test(email)) return json({ ok: false, error: 'Please check the email address' }, 400, h);
      await env.DB.prepare('INSERT INTO testimony_submissions (name, email, message, consent) VALUES (?, ?, ?, ?)')
        .bind(name, email, message, consent).run();
      return json({ ok: true }, 200, h);
    }

    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404, h);
    return env.ASSETS.fetch(request);
}
