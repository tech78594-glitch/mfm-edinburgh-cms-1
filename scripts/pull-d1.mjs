// During online builds (GitHub Actions or Cloudflare), copy page content from the D1 database into
// src/data before Astro builds, so edits made in D1 appear on the site. The pages themselves don't change:
// they still import src/data/*.json and src/data/news/*.md.
//
// Which content comes from D1:
//   site, events, services, give, governance, community, impact  (src/data/<name>.json)
//   news posts                                                   (src/data/news/<slug>.md)
// Everything edited in the /admin/ content editor (hero, pictures, gallery, testimonies, media) stays in
// GitHub and is NOT touched here, so the two editors never overwrite each other. videos.json stays automatic.
//
// It reads through the site's own Worker (/api/content/* and /api/news), so no API token is needed.
// Set API_URL below to the Worker's address (or set CONTENT_API_URL in the build's environment).
// If the database can't be reached, the build carries on with the files already in the repo.
// Skipped on your own computer unless you run it yourself: `node scripts/pull-d1.mjs --force`.
// Newest edit wins: a page's D1 copy is used only if it was saved AFTER the last change to its file in GitHub.
// Without this, an old copy in the database silently replaced edits made to src/data/*.json in GitHub.
import { writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

/** When the repo file was last changed in git (null if git can't tell) */
function repoDate(file) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out ? new Date(out) : null;
  } catch { return null; }
}

const API_URL = 'https://mfm-edinburgh-cms-1.lightisdavid7.workers.dev/'; // ← paste your workers.dev address
const D1_KEYS = ['site', 'events', 'services', 'give', 'governance', 'community', 'impact'];

const online = process.env.CI || process.env.WORKERS_CI || process.env.CF_PAGES || process.argv.includes('--force');
const base = (process.env.CONTENT_API_URL || API_URL).replace(/\/+$/, '');

async function getJson(path, withDate = false) {
  const res = await fetch(base + path, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const data = await res.json();
  if (!withDate) return data;
  const lm = res.headers.get('last-modified');
  return { data, saved: lm ? new Date(lm) : null };
}

async function main() {
  if (!online) return;
  if (base.includes('YOUR-ACCOUNT')) {
    console.warn('D1: no Worker address set in scripts/pull-d1.mjs – building with the files in the repo.');
    return;
  }

  let ok = 0;
  for (const key of D1_KEYS) {
    try {
      const { data, saved } = await getJson(`/api/content/${key}`, true);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${key}: not a JSON object`);
      const changed = repoDate(`src/data/${key}.json`);
      if (changed && (!saved || saved <= changed)) {
        console.log(`D1: kept src/data/${key}.json from the repo (changed ${changed.toISOString()}, newer than the database copy${saved ? ` from ${saved.toISOString()}` : ''})`);
        continue;
      }
      await writeFile(`src/data/${key}.json`, JSON.stringify(data, null, 2) + '\n');
      ok++;
    } catch (e) {
      console.warn(`D1: kept src/data/${key}.json from the repo (${e.message})`);
    }
  }

  try {
    const posts = await getJson('/api/news');
    if (!Array.isArray(posts)) throw new Error('news: not a list');
    await mkdir('src/data/news', { recursive: true });
    const keep = new Set();
    for (const p of posts) {
      if (!/^[a-z0-9-]+$/.test(p.slug || '') || !p.title || !p.date) { console.warn(`D1: skipped a news post with a bad slug, title or date (${p.slug})`); continue; }
      const fm = ['---',
        `title: ${JSON.stringify(p.title)}`,
        `date: ${String(p.date).slice(0, 10)}`,
        `summary: ${JSON.stringify(p.summary || '')}`,
        `image: ${JSON.stringify(p.image || '')}`,
        '---', ''].join('\n');
      // Markdown only: '<' is escaped so raw HTML (scripts, event handlers) in the database can't reach the page
      const body = String(p.body || '').trim().replace(/</g, '&lt;');
      await writeFile(`src/data/news/${p.slug}.md`, fm + body + '\n');
      keep.add(`${p.slug}.md`);
    }
    // News lives in D1 now: a post deleted from the news table is removed from this build too
    for (const f of await readdir('src/data/news')) if (f.endsWith('.md') && !keep.has(f)) await unlink(`src/data/news/${f}`);
    console.log(`D1: ${ok}/${D1_KEYS.length} pages and ${keep.size} news post(s) loaded from the database.`);
  } catch (e) {
    console.warn(`D1: kept the news posts from the repo (${e.message}). ${ok}/${D1_KEYS.length} pages loaded from the database.`);
  }
}

main().catch((e) => console.warn('D1: could not load content, building with the files in the repo.', e.message));
