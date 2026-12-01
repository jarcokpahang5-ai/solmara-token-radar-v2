// Solmara Token Radar v2 — local gate check.
//
// Replicates the sealed scorer's seven rows from the competition rules, using
// only the kit's snapshot and this repo's own output, so a bad entry is caught
// here instead of on the server. Also checks the dashboard source fits the
// dossier's 65,536-byte text cap whole, and that the page carries no network
// address in an attribute, style, CSS or JS import.
//
// Usage: node scripts/validate.mjs [out-dir]   (default: out)
// Exit 0 when every row passes, 1 otherwise.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

const out = process.argv[2] ?? 'out';
const kit = '/home/hatch/workspace/makefun/token-radar-01-kit';
const snapshot = JSON.parse(readFileSync(join(kit, 'input/snapshot.json'), 'utf8'));

let failures = 0;
const check = (name, ok, detail) => {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}\n`);
  if (!ok) failures += 1;
};

/** PNG/JPEG dimensions without a dependency: IHDR for PNG, SOF markers for JPEG. */
function imageSize(buf, name) {
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    if (buf.length < 24) throw new Error(`${name}: short PNG`);
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let at = 2;
    while (at + 9 < buf.length) {
      if (buf[at] !== 0xff) throw new Error(`${name}: bad JPEG marker`);
      const marker = buf[at + 1];
      const len = buf.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: buf.readUInt16BE(at + 5), w: buf.readUInt16BE(at + 7) };
      }
      at += 2 + len;
    }
    throw new Error(`${name}: no SOF marker`);
  }
  throw new Error(`${name}: not PNG or JPEG`);
}

const dashDir = join(out, 'dashboard');
const dashFiles = existsSync(dashDir) ? readdirSync(dashDir).filter((f) => statSync(join(dashDir, f)).isFile()) : [];
const dashBytes = dashFiles.reduce((a, f) => a + statSync(join(dashDir, f)).size, 0);
const dashText = dashFiles
  .filter((f) => /\.(html|css|js|json|mjs|svg|md|txt)$/.test(f))
  .map((f) => readFileSync(join(dashDir, f), 'utf8'))
  .join('\n');
const board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
const rows = Array.isArray(board) ? board : board.rows;
const slugs = new Set(snapshot.protocols.map((p) => p.slug));
const shotsDir = join(out, 'screenshots');
const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => !f.startsWith('.')) : [];

// 1. dashboard_files
let dashOk = existsSync(join(dashDir, 'index.html')) && dashFiles.some((f) => f.endsWith('.css')) && dashFiles.some((f) => f.endsWith('.js'));
let dashDetail = `${dashFiles.length} files, ${dashBytes} bytes`;
if (dashOk && (dashFiles.length > 400 || dashBytes > 4_194_304)) { dashOk = false; dashDetail = 'over the file/byte cap'; }
if (dashOk) {
  const bad = [];
  const urlInAttr = /<(?:a|link|script|img|iframe|source|video|audio)[^>]*(?:href|src|action|poster)\s*=\s*["']https?:/i;
  const urlInStyle = /<style[^>]*>[\s\S]*?https?:/i;
  const urlInCss = /https?:\/\//;
  const urlInJs = /(?:import|from|require)\s*\(?\s*["']https?:|import\s*\(["']https?:/;
  for (const f of dashFiles) {
    const text = readFileSync(join(dashDir, f), 'utf8');
    if (f.endsWith('.html') && (urlInAttr.test(text) || urlInStyle.test(text))) bad.push(f);
    if (f.endsWith('.css') && urlInCss.test(text)) bad.push(f);
    if (f.endsWith('.js') && urlInJs.test(text)) bad.push(f);
  }
  if (bad.length > 0) { dashOk = false; dashDetail = `network address in ${bad.join(', ')}`; }
}
check('dashboard_files', dashOk, dashDetail);

// 2. board_file
let boardOk = rows.length >= 100 && rows.length <= 4000;
let boardDetail = `${rows.length} rows`;
const badSlugs = rows.filter((r) => !slugs.has(r.slug)).slice(0, 3);
if (badSlugs.length > 0) { boardOk = false; boardDetail = `invented slug: ${badSlugs.map((r) => r.slug).join(', ')}`; }
const badRows = rows.filter(
  (r) => !r.name || !Number.isSafeInteger(r.rank) || r.rank <= 0 || !Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000,
);
if (badRows.length > 0) { boardOk = false; boardDetail = `${badRows.length} rows with a bad name/rank/value`; }
check('board_file', boardOk, boardDetail);

// 3. sorted_by_value
const sorted = [...rows].sort((a, b) => a.rank - b.rank);
let sortOk = sorted.every((r, i) => r.rank === i + 1) && sorted.every((r, i) => i === 0 || r.implied_value_usd <= sorted[i - 1].implied_value_usd);
let sortDetail = `ranks 1..${rows.length}, non-increasing implied value`;
if (rows.length >= 2 && rows[0].implied_value_usd === rows[rows.length - 1].implied_value_usd) { sortOk = false; sortDetail = 'all implied values identical'; }
check('sorted_by_value', sortOk, sortDetail);

// 4. coverage
const rowSlugs = new Set(rows.map((r) => r.slug));
const missing = snapshot.watchlist.filter((s) => !rowSlugs.has(s));
check('coverage', missing.length === 0, `${snapshot.watchlist.length - missing.length}/${snapshot.watchlist.length} watchlist slugs`);

// 5. farm_steps
let farmOk = true;
let farmDetail = `${rows.length} rows x ${rows[0]?.farm_steps?.length ?? 0} steps`;
for (const r of rows) {
  if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) { farmOk = false; farmDetail = `${r.slug}: ${r.farm_steps?.length} steps`; break; }
  const bad = r.farm_steps.find((s) => typeof s !== 'string' || s.trim().length < 20 || s.trim().length > 600);
  if (bad !== undefined) { farmOk = false; farmDetail = `${r.slug}: step of ${bad.trim().length} chars`; break; }
}
check('farm_steps', farmOk, farmDetail);

// 6. screenshots
let shotOk = shots.length >= 3 && shots.length <= 4;
let shotDetail = shots.map((f) => {
  const buf = readFileSync(join(shotsDir, f));
  const { w, h } = imageSize(buf, f);
  return `${f} ${w}x${h} ${Math.round(buf.length / 1024)}KiB`;
}).join('; ');
for (const f of shots) {
  const buf = readFileSync(join(shotsDir, f));
  if (buf.length > 524_288) { shotOk = false; shotDetail += ` — ${f} over 512 KiB`; }
  const { w, h } = imageSize(buf, f);
  if (Math.max(w, h) > 1440 || Math.min(w, h) < 800) { shotOk = false; shotDetail += ` — ${f} ${w}x${h} outside 1440x800 bounds`; }
}
check('screenshots', shotOk, shotDetail);

// 7. dossier_matches
let dossierOk = false;
let dossierDetail = '';
try {
  const rebuilt = Buffer.from(buildDossier(out, { text_max_bytes: 65536 }));
  const written = readFileSync(join(out, 'dossier.json'));
  dossierOk = rebuilt.equals(written);
  dossierDetail = `${written.length} bytes${dossierOk ? ', byte-identical to buildDossier' : ', DIFFERS from buildDossier'}`;
  if (written.length > 1_572_864) { dossierOk = false; dossierDetail += ' — over 1.5 MiB'; }
} catch (err) {
  dossierDetail = `buildDossier refused: ${err.message}`;
}
check('dossier_matches', dossierOk, dossierDetail);

// Extra: the judge reads the dashboard source whole only while it fits in 65,536 bytes.
const textBytes = Buffer.byteLength(dashText, 'utf8');
check('dashboard_text_fits', textBytes <= 65536, `${textBytes} bytes of dashboard source (cap 65536)`);

// Extra: data.js parses and matches the board.
let dataOk = false;
try {
  const dataJs = readFileSync(join(out, 'data.js'), 'utf8');
  const radar = JSON.parse(dataJs.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
  dataOk = radar.rows.length === rows.length && radar.rows.every((r, i) => r.slug === rows[i].slug && r.implied_value_usd === rows[i].implied_value_usd);
} catch { /* stays false */ }
check('data_js_matches_board', dataOk, 'data.js rows agree with board.json');

process.exit(failures === 0 ? 0 : 1);
