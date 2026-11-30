// During online builds (GitHub Actions or Cloudflare), refresh the YouTube lists first so every rebuild –
// including one started by a save in the admin page – shows the newest services.
// Skipped on your own computer, so local builds don't change src/data/videos.json.
import { spawnSync } from 'node:child_process';
if (process.env.CI || process.env.WORKERS_CI || process.env.CF_PAGES) {
  const r = spawnSync(process.execPath, ['scripts/update-videos.mjs'], { stdio: 'inherit' });
  if (r.status) console.warn('Could not refresh the YouTube lists; building with the saved lists.');
}
