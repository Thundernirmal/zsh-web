import { routeAssets } from './route-assets.mjs';
import { guidePages, guideUrl } from '../src/lib/guide-topics.mjs';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Explicit payload and DOM ceilings for the static build. Measurements vary
// slightly across supported zlib versions; retain headroom when changing routes.
// Light/dark theming costs about 1 KB gzip on every route: the pre-paint theme
// script (so a stored or system theme applies without a flash), inline in the
// HTML. The header's site-wide script is an external, cacheable module.
const BUDGETS = {
  'commands/index.html': { rawBytes: 350_000, gzipBytes: 23_000, elements: 1_200 },
  'tips/index.html': { rawBytes: 140_000, gzipBytes: 17_500, elements: 500 },
  // The home page links every command with its description and example, and every guide topic;
  // about 3 KB gzip more than the two-panel home it replaced.
  'index.html': { rawBytes: 65_000, gzipBytes: 13_000, elements: 530 },
  'get-started/index.html': { rawBytes: 65_000, gzipBytes: 12_000, elements: 400 },
  // The overview reached its element ceiling once primary navigation gained Docs;
  // keep room for site-wide chrome (one element per route at a time).
  'docs/index.html': { rawBytes: 35_000, gzipBytes: 8_000, elements: 335 },
  'docs/maintenance/index.html': { rawBytes: 39_000, gzipBytes: 11_000, elements: 500 },
  'troubleshooting/index.html': { rawBytes: 65_000, gzipBytes: 12_000, elements: 400 },
  // Each outside link in the footer has an arrow and hidden text. The sum is 155 elements.
  '404.html': { rawBytes: 30_000, gzipBytes: 7_300, elements: 160 },
};

const DIST_DIR = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'));

// Explicit transfer ceilings. Headroom varies by route; new changes must fit.
// Font transfer is already compressed WOFF/WOFF2; all reachable subsets count.
const ASSET_BUDGETS = {
  // The shared header script (theme switching, scroll reveals, haptics) passed
  // Astro's 4 KB inline limit and became a cacheable module: about 1.3 KB gzip
  // left every HTML response and about 2.4 KB joined the first load.
  'index.html': { jsGzip: 11_500, cssGzip: 23_000, fontBytes: 220_000 },
  // The search uses the visible labels, and says when the filters hide the matches. With
  // the hold of the sticky elements during a theme change, the sum is 162,549 bytes in CI.
  'commands/index.html': { jsGzip: 162_700, cssGzip: 23_000, fontBytes: 220_000 },
  'tips/index.html': { jsGzip: 148_000, cssGzip: 23_000, fontBytes: 220_000 },
};
// Docs include shared router navigation, independent entry snapshots,
// request-race recovery, code-block copy, and search-result highlighting with
// keyboard navigation, plus the shared header module and the manual-copy
// fallback. Reserve compression headroom across Node versions;
// the on-demand index remains separately budgeted below.
// The Guide search ranks its results, and the shared header sends lost clicks, follows the theme of
// other tabs and restores positions. It also keeps "Back to top" in the page during a search, and shows
// the line of the header after a scroll. The hold of the sticky elements during a theme change adds
// 327 bytes to each page. The sum is 15,044 bytes.
const docsAssets = { jsGzip: 15_100, cssGzip: 23_000, fontBytes: 220_000 };
// The Guide keeps inline code and the punctuation after it on one line with one element for each pair.
// /docs/commands/ has 86 of them, for a sum of 880 elements.
const docsBudget = { rawBytes: 55_000, gzipBytes: 15_000, elements: 920 };
for (const topic of guidePages) {
  const file = `${guideUrl(topic.slug).slice(1)}index.html`;
  BUDGETS[file] ??= docsBudget;
  ASSET_BUDGETS[file] ??= docsAssets;
}
for (const name of fs.existsSync(path.join(DIST_DIR, 'docs')) ? fs.readdirSync(path.join(DIST_DIR, 'docs'), { recursive: true }) : []) {
  if (name.endsWith('.html')) {
    const file = `docs/${name.split(path.sep).join('/')}`;
    BUDGETS[file] ??= docsBudget;
    ASSET_BUDGETS[file] ??= docsAssets;
  }
}
const detailBudget = { rawBytes: 160_000, gzipBytes: 18_000, elements: 900 };
for (const entry of fs.existsSync(path.join(DIST_DIR, 'commands')) ? fs.readdirSync(path.join(DIST_DIR, 'commands'), { withFileTypes: true }) : []) {
  if (entry.isDirectory()) BUDGETS[`commands/${entry.name}/index.html`] ??= detailBudget;
}
let failures = 0;

// The source-backed search index is fetched only when a reader enters a query.
for (const [file, limits] of Object.entries({
  'docs-search.json': { rawBytes: 110_000, gzipBytes: 33_000 },
  'tips.json': { rawBytes: 23_000, gzipBytes: 4_800 },
})) {
  const fullPath = path.join(DIST_DIR, file);
  if (!fs.existsSync(fullPath)) {
    console.error(`✗ ${file}: missing from dist/`);
    failures += 1;
    continue;
  }
  const bytes = fs.readFileSync(fullPath);
  const metrics = { rawBytes: bytes.length, gzipBytes: gzipSync(bytes).length };
  for (const metric of Object.keys(limits)) {
    if (metrics[metric] > limits[metric]) {
      console.error(`✗ ${file} ${metric}: ${metrics[metric]} exceeds budget ${limits[metric]}`);
      failures += 1;
    }
  }
  console.log(`${file}: ${JSON.stringify(metrics)}`);
}

for (const [file, budget] of Object.entries(BUDGETS)) {
  const fullPath = path.join(DIST_DIR, file);
  if (!fs.existsSync(fullPath)) {
    console.error(`✗ ${file}: missing from dist/ — run npm run build first`);
    failures += 1;
    continue;
  }

  const html = fs.readFileSync(fullPath, 'utf8');
  const rawBytes = Buffer.byteLength(html);
  const gzipBytes = gzipSync(html).length;
  const elements = (html.match(/<[a-zA-Z]/g) ?? []).length;

  let assets;
  try { assets = routeAssets(DIST_DIR, file); }
  catch (error) {
    console.error(`✗ ${file}: ${error.message}`);
    failures += 1;
    continue;
  }
  const assetBudget = ASSET_BUDGETS[file] ?? { jsGzip: file.startsWith('commands/') ? 102_000 : 11_300, cssGzip: 23_000, fontBytes: 220_000 };
  const metrics = { rawBytes, gzipBytes, elements, ...assets };
  const limits = { ...budget, ...assetBudget };
  for (const metric of Object.keys(metrics)) {
    const measured = metrics[metric];
    const limit = limits[metric];
    if (measured > limit) {
      console.error(`✗ ${file} ${metric}: ${measured.toLocaleString()} exceeds budget ${limit.toLocaleString()}`);
      failures += 1;
    }
  }
  if (!file.startsWith('commands/') || file === 'commands/index.html' || file === 'commands/upkg/index.html') {
    console.log(`${file}: ${JSON.stringify(metrics)}`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} budget(s) exceeded. Trim the DOM or raise the budgets in scripts/check-budget.mjs deliberately.`);
  process.exit(1);
}
console.log('\nAll payload/DOM budgets met.');
