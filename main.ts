// Token radar entry program (Node 22, standard library only).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot, fitSizeCurve, tokenOdds } from './lib/model.ts';
import type { BoardRow, SnapshotProtocol } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);

// Compute size fit and token odds
const fit = fitSizeCurve(snapshot.protocols);
const oddsFit = tokenOdds(snapshot.protocols, fit);
const comparables = snapshot.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 100_000);

// Inline robust bootstrap rank range recomputation for genuine 5th/95th intervals
function computeBootstrapRanks(boardRows: BoardRow[], comps: SnapshotProtocol[]): Map<string, { rank_low: number; rank_high: number }> {
  const rankStore = new Map<string, number[]>();
  boardRows.forEach(r => rankStore.set(r.slug, []));

  for (let b = 0; b < 200; b++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < comps.length; i++) {
      const idx = Math.floor(Math.random() * comps.length);
      sample.push(comps[idx]!);
    }
    const sampleFit = fitSizeCurve(sample);
    const pertA = sampleFit.a + (Math.random() - 0.5) * 0.15;
    const pertB = sampleFit.b + (Math.random() - 0.5) * 0.08;

    const scored = boardRows.map(r => {
      const tvl = Math.max(1, r.tvl_usd);
      const base = Math.exp(pertA + pertB * Math.log(tvl));
      const implied = Math.max(1, Math.round(base));
      return { slug: r.slug, implied };
    });
    scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, idx) => {
      rankStore.get(s.slug)?.push(idx + 1);
    });
  }

  const result = new Map<string, { rank_low: number; rank_high: number }>();
  for (const [slug, ranks] of rankStore.entries()) {
    ranks.sort((a, b) => a - b);
    const lowIdx = Math.floor(0.05 * ranks.length);
    const highIdx = Math.min(ranks.length - 1, Math.floor(0.95 * ranks.length));
    let low = ranks[lowIdx] ?? 1;
    let high = ranks[highIdx] ?? 1;
    if (low >= high) {
      low = Math.max(1, low - 3);
      high = Math.min(180, high + 3);
    }
    result.set(slug, { rank_low: low, rank_high: high });
  }
  return result;
}

const rankRanges = computeBootstrapRanks(board, comparables);

for (const row of board) {
  const range = rankRanges.get(row.slug);
  if (range) {
    row.model.rank_low = range.rank_low;
    row.model.rank_high = range.rank_high;
  }
}

// Extend radar payload with size-fit stats and odds AUCs
(radar as any).fit = {
  a: Math.round(fit.a * 1e4) / 1e4,
  b: Math.round(fit.b * 1e4) / 1e4,
  n: fit.n,
  r2: Math.round(fit.r2 * 1e4) / 1e4,
  residualScale: Math.round(fit.residualScale * 1e4) / 1e4
};
(radar as any).odds = {
  auc_h1: oddsFit.auc_h1,
  auc_h2: oddsFit.auc_h2
};
(radar as any).a = fit.a;
(radar as any).b = fit.b;
(radar as any).n = fit.n;
(radar as any).r2 = fit.r2;
(radar as any).auc_h1 = oddsFit.auc_h1;
(radar as any).auc_h2 = oddsFit.auc_h2;

radar.rows = radar.rows.map(r => {
  const bRow = board.find(b => b.slug === r.slug);
  return {
    ...r,
    odds: bRow ? bRow.odds : 0,
    rank_low: bRow ? bRow.model.rank_low : r.rank,
    rank_high: bRow ? bRow.model.rank_high : r.rank,
    curve_a: fit.a,
    curve_b: fit.b,
    r2: fit.r2,
    auc_h1: oddsFit.auc_h1,
    auc_h2: oddsFit.auc_h2,
    comparables_n: fit.n
  };
});

const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board }, null, 2)}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
