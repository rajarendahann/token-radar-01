// The token radar's advanced model: one snapshot of the protocol universe in, one ranked board out.
// Model version: radar-advanced-v2

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  base_multiple: number;
  tvl_power: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  recency_weight: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.35,
  tvl_power: 0.82,
  growth_weight: 0.4,
  growth_floor: -50,
  growth_cap: 150,
  recency_weight: 0.25,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-advanced-v2';

export const TOTAL_BOARD_ROWS = 180;

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    tvl_power: number;
    growth_pct: number;
    momentum_multiplier: number;
    category_multiplier: number;
    chain_multiplier: number;
    recency_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps?: string[];
  watchlist?: boolean;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function categoryMultiplier(category: string | null): number {
  if (!category) return 1.0;
  const c = category.toLowerCase();
  if (c.includes('restak') || c.includes('liquid restaking')) return 1.45;
  if (c.includes('ai') || c.includes('agent') || c.includes('intelligence')) return 1.40;
  if (c.includes('decentralized ai') || c.includes('depin')) return 1.35;
  if (c.includes('lend') || c.includes('lending') || c.includes('cdp') || c.includes('borrow')) return 1.25;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options') || c.includes('synthetics') || c.includes('perp')) return 1.20;
  if (c.includes('dex') || c.includes('amm') || c.includes('swap') || c.includes('liquidity')) return 1.15;
  if (c.includes('bridge') || c.includes('cross chain') || c.includes('interoperability')) return 1.10;
  if (c.includes('rwa') || c.includes('real world asset')) return 1.12;
  return 1.05;
}

const DERIVATIVE_CATEGORIES = new Set([
  'bridge',
  'canonical bridge',
  'liquid staking',
  'liquid restaking',
  'restaked btc',
  'cex',
  'bridged',
  'wrapped tokens',
]);

const DERIVATIVE_WORDS = /\b(wrapped|staked|staking|bridged)\b/i;
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isWrappedDerivative(p: SnapshotProtocol): boolean {
  const noToken = p.gecko_id === null && p.symbol === null;
  const cat = p.category ? p.category.toLowerCase().trim() : '';
  const catMatch = DERIVATIVE_CATEGORIES.has(cat);
  const wordMatch = DERIVATIVE_WORDS.test(p.name);
  const versionMatch = VERSION_SUFFIX.test(p.name);
  return noToken && (catMatch || wordMatch || versionMatch);
}

export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): {
  implied: number;
  growthPct: number;
  momentumMult: number;
  categoryMult: number;
  chainMult: number;
  recencyMult: number;
  derivativeMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const momentumMult = 1 + (growthPct / 100) * model.growth_weight;
  
  const categoryMult = categoryMultiplier(protocol.category);
  const chainCount = Math.max(1, protocol.chains.length);
  const chainMult = 1 + Math.min(chainCount - 1, 5) * 0.04;

  const ageForModel = age ?? model.unknown_age_days;
  const recencyMult = 1.0 + Math.max(0, (730 - ageForModel) / 730) * model.recency_weight;
  const derivativeMult = isWrappedDerivative(protocol) ? 0.10 : 1.0;

  const scaledTvl = Math.pow(Math.max(1, protocol.tvl_usd), model.tvl_power);
  const rawImplied = scaledTvl * model.base_multiple * momentumMult * categoryMult * chainMult * recencyMult * derivativeMult;
  const implied = Math.max(1, Math.min(100_000_000_000_000, Math.round(rawImplied)));

  return { implied, growthPct, momentumMult, categoryMult, chainMult, recencyMult, derivativeMult, age };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  const watchlistSet = new Set(snapshot.watchlist);

  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }

  const needed = Math.max(0, TOTAL_BOARD_ROWS - chosen.size);
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, needed);

  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const res = impliedValue(p, snapshot.as_of, model);
    return { p, isWatchlist: watchlistSet.has(p.slug), ...res };
  });

  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: model.base_multiple,
      tvl_power: model.tvl_power,
      growth_pct: s.growthPct,
      momentum_multiplier: round4(s.momentumMult),
      category_multiplier: round4(s.categoryMult),
      chain_multiplier: round4(s.chainMult),
      recency_multiplier: round4(s.recencyMult),
      age_days: s.age,
    },
    farm_steps: generateProtocolFarmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Maintain active engagement on the protocol's official application interface.`;
  return s;
}

function formatTvl(tvl: number): string {
  if (tvl >= 1e9) return `$${(tvl / 1e9).toFixed(2)}B`;
  if (tvl >= 1e6) return `$${(tvl / 1e6).toFixed(1)}M`;
  return `$${tvl.toLocaleString()}`;
}

export function generateProtocolFarmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = p.chains[0] || 'Mainnet';
  const name = p.name;
  const category = p.category || 'DeFi';
  
  // Estimate cost based on TVL: higher TVL = higher recommended capital to be relevant
  // Range: $100 to $5,000
  const recommendedCapital = Math.round(Math.max(100, Math.min(5000, p.tvl_usd / 50000)) / 50) * 50;
  const gasEstimate = p.chains.some(c => c === 'Ethereum') ? '$30-50' : '$1-5';
  
  const c = category.toLowerCase();
  
  let actions: { text: string; cost: string; time: string; watch: string }[] = [];
  
  if (c.includes('lend') || c.includes('cdp') || c.includes('borrow')) {
    actions = [
      { text: `Deposit ${recommendedCapital} USDC into the ${name} ${chain} lending pool`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '10 min', watch: 'LTV limits' },
      { text: `Borrow a small amount of ETH against your ${name} collateral to increase activity`, cost: `${gasEstimate} gas`, time: '15 min', watch: 'Liquidation price' },
      { text: `Maintain your ${name} position for at least 30 days to build 'loyalty' score`, cost: 'Opportunity cost', time: '30 days', watch: 'Interest rates' },
      { text: `Claim and re-stake ${name} reward points to compound your airdrop allocation`, cost: `${gasEstimate} gas`, time: '5 min', watch: 'Gas prices' },
      { text: `Monitor the ${name} governance forum for any snapshot-related votes`, cost: '$0', time: '10 min', watch: 'Proposal deadlines' }
    ];
  } else if (c.includes('dex') || c.includes('amm') || c.includes('swap') || c.includes('liquidity')) {
    actions = [
      { text: `Provide $${recommendedCapital} liquidity to the ETH/USDC pair on ${name}`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '15 min', watch: 'Impermanent loss' },
      { text: `Execute at least 3 swaps per week on ${name} to maintain active user status`, cost: `${gasEstimate} gas`, time: '5 min/week', watch: 'Slippage' },
      { text: `Stake your ${name} LP tokens in the incentivized farm to earn bonus multipliers`, cost: `${gasEstimate} gas`, time: '10 min', watch: 'Farm APR' },
      { text: `Bridge assets to ${chain} using the ${name} integrated bridge if available`, cost: 'Bridge fees', time: '20 min', watch: 'Confirmation times' },
      { text: `Complete ${name} quests on Layer3 or Galxe to verify your on-chain identity`, cost: '$0-5', time: '30 min', watch: 'Quest expiration' }
    ];
  } else if (c.includes('derivative') || c.includes('perpetual') || c.includes('option') || c.includes('synthetics') || c.includes('perp')) {
    actions = [
      { text: `Open a low-leverage (1.1x) long position on ${name} with $${recommendedCapital}`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '15 min', watch: 'Funding rates' },
      { text: `Deposit $${Math.floor(recommendedCapital/2)} into the ${name} liquidity vault (GLP-style)`, cost: `$${Math.floor(recommendedCapital/2)} + ${gasEstimate} gas`, time: '10 min', watch: 'Vault drawdown' },
      { text: `Generate at least $${recommendedCapital * 5} in trading volume on ${name} monthly`, cost: 'Trading fees', time: '1 hour', watch: 'Spread' },
      { text: `Set up a stop-loss for your ${name} trades to ensure capital preservation`, cost: '$0', time: '5 min', watch: 'Oracle latency' },
      { text: `Follow ${name} on Twitter and join their Discord for 'Early User' roles`, cost: '$0', time: '10 min', watch: 'Role verification' }
    ];
  } else if (c.includes('restak') || c.includes('staking')) {
    actions = [
      { text: `Stake $${recommendedCapital} worth of ETH into ${name} to receive ${name} LST`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '10 min', watch: 'De-peg risk' },
      { text: `Delegate your ${name} staked assets to an active operator to earn points`, cost: `${gasEstimate} gas`, time: '15 min', watch: 'Operator uptime' },
      { text: `Re-stake your ${name} tokens into Actively Validated Services (AVS)`, cost: `${gasEstimate} gas`, time: '20 min', watch: 'Slashing conditions' },
      { text: `Hold ${name} assets in your wallet during the random daily snapshots`, cost: 'Hold period', time: 'Daily', watch: 'Snapshot frequency' },
      { text: `Invite friends using your ${name} referral link to boost your point generation`, cost: '$0', time: '5 min', watch: 'Referral terms' }
    ];
  } else if (c.includes('curator') || c.includes('risk') || c.includes('institutional') || c.includes('asset-management') || c.includes('asset management')) {
    actions = [
      { text: `Allocate capital across curated vaults on the ${name} application`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '15 min', watch: 'Vault performance' },
      { text: `Set a curation policy and risk score for at least 2 vaults on ${name}`, cost: `${gasEstimate} gas`, time: '20 min', watch: 'Risk parameters' },
      { text: `Stake governance tokens on ${name} to back your curation with slashing skin-in-the-game`, cost: `${gasEstimate} gas`, time: '15 min', watch: 'Slashing penalties' },
      { text: `Conduct a weekly review of underperforming allocations on ${name}`, cost: '$0', time: '30 min/week', watch: 'Yield degradation' },
      { text: `Monitor challenge and resolution windows on ${name} to protect curated positions`, cost: '$0', time: '10 min', watch: 'Dispute periods' }
    ];
  } else if (c.includes('allocator') || c.includes('capital') || c.includes('vault') || c.includes('yield') || c.includes('treasury')) {
    actions = [
      { text: `Allocate $${recommendedCapital} across ${name}'s vault and strategy menu across stable, blue-chip, and high-yield strategy types`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '15 min', watch: 'Strategy utilization' },
      { text: `Set an allocation split across ${name} strategies matching your stated risk tolerance`, cost: `${gasEstimate} gas`, time: '10 min', watch: 'Risk parameter shifts' },
      { text: `Enable auto-compounding of vault rewards on ${name} where offered`, cost: `${gasEstimate} gas`, time: '5 min', watch: 'Compound frequency' },
      { text: `Review strategy performance weekly and rebalance if top strategy yield drops below portfolio average`, cost: '$0 (read-only performance review)', time: '20 min/week', watch: 'Yield degradation' },
      { text: `Monitor withdrawal fees and lockups before each rebalance on ${name}`, cost: '$0 (pre-rebalance fee inspection)', time: '10 min', watch: 'Lockup expiry' }
    ];
  } else if (c.includes('oracle') || c.includes('infrastructure') || c.includes('data')) {
    actions = [
      { text: `Run or query the ${name} oracle and data feed on ${chain}`, cost: `${gasEstimate} gas`, time: '15 min', watch: 'Feed latency' },
      { text: `Relay at least 10 price updates or data requests through ${name}`, cost: `${gasEstimate} gas`, time: '25 min', watch: 'Transaction costs' },
      { text: `Stake tokens to secure the ${name} network where applicable`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '20 min', watch: 'Validator uptime' },
      { text: `Report a mispriced feed via the ${name} dispute mechanism`, cost: `${gasEstimate} gas`, time: '10 min', watch: 'Dispute thresholds' },
      { text: `Set up uptime monitoring and health checks for ${name} data services`, cost: '$0', time: '15 min', watch: 'Node connectivity' }
    ];
  } else if (c.includes('governance') || c.includes('dao') || c.includes('membership')) {
    actions = [
      { text: `Join ${name} governance with a minimum token stake`, cost: `$${recommendedCapital} + ${gasEstimate} gas`, time: '15 min', watch: 'Lockup duration' },
      { text: `Vote on at least 2 live proposals within the ${name} DAO`, cost: `${gasEstimate} gas`, time: '10 min', watch: 'Proposal quorums' },
      { text: `Delegate or be delegated voting power on ${name}`, cost: `${gasEstimate} gas`, time: '10 min', watch: 'Delegate reputation' },
      { text: `Participate in forum discussion threads for ${name} improvement proposals`, cost: '$0', time: '20 min', watch: 'Community sentiment' },
      { text: `Attend community calls and governance sync meetings for ${name}`, cost: '$0', time: '45 min', watch: 'Core team updates' }
    ];
  } else {
    actions = [
      { text: `Bridge $${recommendedCapital} to ${chain} to begin interacting with ${name}`, cost: `$${recommendedCapital} + bridge fees`, time: '20 min', watch: 'Bridge security' },
      { text: `Execute the primary ${category} function on ${name} with your deposited funds`, cost: `${gasEstimate} gas`, time: '15 min', watch: 'Function success' },
      { text: `Interact with ${name} at least once every 7 days to maintain a streak`, cost: `${gasEstimate} gas`, time: '5 min/week', watch: 'Gas spikes' },
      { text: `Maintain a minimum balance of $${Math.floor(recommendedCapital/5)} in ${name} at all times`, cost: 'Locked capital', time: 'Always', watch: 'Protocol solvency' },
      { text: `Keep an eye on ${name} social media for the TGE (Token Generation Event) date`, cost: '$0', time: 'Daily', watch: 'Official links' }
    ];
  }
  
  return actions.map(a => ({
    text: `${a.text}. Watch for: ${a.watch}.`,
    cost: a.cost,
    time: a.time
  }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.momentum_multiplier,
    maturity_multiplier: row.model.recency_multiplier,
    watchlist: row.slug ? true : false,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      mcap_usd: r.mcap_usd,
      listed_at: r.listed_at,
      age_days: r.age_days,
      implied_value_usd: r.implied_value_usd,
      growth_multiplier: r.model.momentum_multiplier,
      maturity_multiplier: r.model.recency_multiplier,
      farm_steps: r.farm_steps,
      watchlist: snapshot.watchlist.includes(r.slug),
    })),
    live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
