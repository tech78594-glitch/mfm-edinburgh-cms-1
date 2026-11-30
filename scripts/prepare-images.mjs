// Runs before every build (and `npm run dev`).
// Photos uploaded through the admin page (/admin/) land in public/images/uploads/ at full size.
// This script makes web-sized copies of them in public/images/_auto/ (1600px and 900px wide JPEGs)
// and records the width and height of every local image in src/data/generated/images.json,
// so editors never have to type sizes or prepare "-sm" files by hand.
import sharp from 'sharp';
import { readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { join, relative, dirname, extname } from 'node:path';

const root = process.cwd();
const pub = join(root, 'public');
const uploads = join(pub, 'images', 'uploads');
const auto = join(pub, 'images', '_auto');
const outFile = join(root, 'src', 'data', 'generated', 'images.json');
const IMG = /\.(jpe?g|png|webp|avif|gif)$/i;
const WIDTHS = [1600, 900];

const walk = async (dir) => {
  let out = [];
  let list = [];
  try { list = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (p !== auto) out = out.concat(await walk(p)); }
    else out.push(p);
  }
  return out;
};

const files = await walk(join(pub, 'images'));
const manifest = {};
let made = 0;
const skipped = [];
for (const f of files) {
  const url = '/' + relative(pub, f).split('\\').join('/');
  if (/\.(heic|heif)$/i.test(f)) { skipped.push(url); continue; }
  if (!IMG.test(f)) continue;
  let meta;
  try { meta = await sharp(f).metadata(); } catch { skipped.push(url); continue; }
  // Phone photos are often stored sideways with an "orientation" flag; report the size as displayed
  const turned = (meta.orientation || 1) >= 5;
  const w = turned ? meta.height : meta.width, h = turned ? meta.width : meta.height;
  const entry = { w, h };
  if (f.startsWith(uploads + '/') || f.startsWith(uploads + '\\')) {
    const rel = relative(uploads, f).replace(/\.[^.]+$/, '');
    entry.sizes = {};
    const srcStat = await stat(f);
    for (const width of WIDTHS) {
      const target = join(auto, `${rel}-${width}.jpg`);
      const tw = Math.min(width, w);
      let fresh = false;
      try { fresh = (await stat(target)).mtimeMs >= srcStat.mtimeMs; } catch {}
      if (!fresh) {
        await mkdir(dirname(target), { recursive: true });
        await sharp(f).rotate().resize({ width: tw, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toFile(target);
        made++;
      }
      entry.sizes[width] = { src: '/' + relative(pub, target).split('\\').join('/'), w: tw, h: Math.round((h * tw) / w) };
    }
  }
  manifest[url] = entry;
}
await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify(manifest, null, 1) + '\n');
console.log(`images: ${Object.keys(manifest).length} measured, ${made} web copies made${skipped.length ? `; skipped (use JPG or PNG instead): ${skipped.join(', ')}` : ''}`);
