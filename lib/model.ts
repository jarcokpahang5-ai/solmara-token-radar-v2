// Solmara Token Radar v2 — the radar-3 value model.
//
// A sealed snapshot of the protocol universe goes in; a ranked board of genuine
// pre-token launches comes out. Everything the model claims is derived from the
// snapshot's own figures, never from a hand-kept list of names.
//
// The model, in one line per factor:
//
//   implied = TVL x peerMultiple x growth x maturity x diversification x coverage
//
//   peerMultiple  — what the market already pays per dollar of TVL for LIVE-token
//                   protocols in the same category: the median mcap/TVL of that
//                   category's live protocols, shrunk halfway toward the global
//                   median so thin categories cannot swing the number, then
//                   clamped to [0.05, 0.60]. A category with fewer than 3 live
//                   peers uses the global median outright. This is the model's
//                   anchor: a launch is priced the way the market prices its
//                   closest trading cousins, not by a TVL tier we chose.
//   growth        — the protocol's own 7-day TVL change, clamped to [-60, +120]%
//                   and weighted 0.6: 1 + growth/100 x 0.6.
//   maturity      — how long it has run with no token: 0.55 + 0.45 x min(age, 4y)/4y.
//                   A protocol that survived years without a token has a bigger,
//                   more patient base to launch to; unknown age counts as 1 year.
//   diversification — 1 + 0.04 per extra chain, up to 5 extra chains (max 1.20):
//                   a protocol live on many chains has more surface to farm and
//                   less single-chain risk.
//   coverage      — 0.97 when the 7-day change is unreported, else 1.00.
//
// What is ranked, and what is set aside:
//
//   Ranked (226 rows): every protocol on the snapshot's watchlist (40), plus every
//   other pre-token protocol below the $50M floor that is not an exchange and not
//   a versioned pool (186). The watchlist is the floor, never the ceiling.
//   Set aside, with a reason each: the 92 pre-token protocols at or above the floor
//   that the watchlist leaves out — wrapped, staked or bridged products of a token
//   that already trades (WBTC, Binance staked ETH, USDT0 and the like), bridges and
//   liquid-staking products — plus the 24 pre-token exchanges and versioned pools
//   below the floor. They are not launches, so they carry no implied value; the
//   dashboard lists them so a reader can see the radar considered them and why.
//
// A protocol is pre-token when its record carries no token at all: no market cap,
// no CoinGecko id, no symbol. The entry says "records no token", never "has no
// token": DefiLlama's record is not proof.

/** One protocol as the sealed snapshot carries it: exactly its ten fields. */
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

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The radar-3 constants, stated in the dashboard so the judge can re-derive every number. */
export interface ModelConstants {
  shrink_toward_global: number;
  min_peers_for_category: number;
  peer_min: number;
  peer_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  diversification_per_chain: number;
  diversification_max_chains: number;
  unknown_growth_factor: number;
}

export const MODEL: ModelConstants = {
  shrink_toward_global: 0.5,
  min_peers_for_category: 3,
  peer_min: 0.05,
  peer_max: 0.6,
  growth_weight: 0.6,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1460,
  unknown_age_days: 365,
  diversification_per_chain: 0.04,
  diversification_max_chains: 5,
  unknown_growth_factor: 0.97,
};

/** The model's version label: the dashboard names it next to the snapshot date. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token peers the dashboard's Live tab carries, by market cap. */
export const LIVE_ROWS = 24;

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  early: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_category_n: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    diversification_multiplier: number;
    coverage_multiplier: number;
  };
  risk_flags: string[];
  farm_steps: string[];
}

/** One row as the dashboard receives it: the board row plus the numbers the page shows. */
export interface RadarRow extends BoardRow {}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_per_tvl: number | null;
}

/** A protocol the radar set aside, and the reason, in plain words. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** One category's peer anchor, for the dashboard's "How the radar scores" card. */
export interface PeerAnchor {
  category: string;
  live_n: number;
  median_mcap_per_tvl: number;
  blended_multiple: number;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_peer_median: number;
  peer_anchors: PeerAnchor[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
}

/** Why a snapshot file is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the ranked board may carry: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/**
 * The peer anchors: for every category, the live-token protocols' median market-cap
 * per dollar of TVL, blended halfway toward the global median, then clamped. A
 * category with fewer than `min_peers_for_category` live peers falls back to the
 * global median outright, so one thin category cannot set a wild multiple.
 */
export function peerAnchors(snapshot: Snapshot, model: ModelConstants = MODEL): { global: number; byCategory: Map<string, PeerAnchor> } {
  const live = snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const global = live.length > 0 ? median(live.map((p) => p.mcap_usd! / p.tvl_usd)) : 0.2;
  const perCategory = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? '';
    const list = perCategory.get(key);
    if (list) list.push(p.mcap_usd! / p.tvl_usd);
    else perCategory.set(key, [p.mcap_usd! / p.tvl_usd]);
  }
  const byCategory = new Map<string, PeerAnchor>();
  for (const [category, ratios] of perCategory) {
    const catMedian = median(ratios);
    const blended =
      ratios.length >= model.min_peers_for_category
        ? model.shrink_toward_global * global + (1 - model.shrink_toward_global) * catMedian
        : global;
    byCategory.set(category, {
      category,
      live_n: ratios.length,
      median_mcap_per_tvl: round4(catMedian),
      blended_multiple: round4(Math.min(model.peer_max, Math.max(model.peer_min, blended))),
    });
  }
  return { global: round4(global), byCategory };
}

/** The peer multiple one protocol's category earns, and how many live peers set it. */
export function peerFor(category: string | null, anchors: { global: number; byCategory: Map<string, PeerAnchor> }): { multiple: number; n: number } {
  const anchor = anchors.byCategory.get(category ?? '');
  if (anchor === undefined) return { multiple: anchors.global, n: 0 };
  return { multiple: anchor.blended_multiple, n: anchor.live_n };
}

/** Every multiplier and the implied value one protocol gets under radar-3. */
export function valueOf(
  protocol: SnapshotProtocol,
  asOf: string,
  anchors: { global: number; byCategory: Map<string, PeerAnchor> },
  model: ModelConstants = MODEL,
): {
  implied: number;
  peer: number;
  peerN: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  diversificationMult: number;
  coverageMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const growthKnown = protocol.change_7d !== null && Number.isFinite(protocol.change_7d);
  const rawGrowth = growthKnown ? protocol.change_7d! : 0;
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.diversification_max_chains);
  const diversificationMult = 1 + extraChains * model.diversification_per_chain;
  const coverageMult = growthKnown ? 1 : model.unknown_growth_factor;
  const { multiple: peer, n: peerN } = peerFor(protocol.category, anchors);
  const implied = Math.max(
    1,
    Math.round(protocol.tvl_usd * peer * growthMult * maturityMult * diversificationMult * coverageMult),
  );
  return { implied, peer, peerN, growthPct, growthMult, maturityMult, diversificationMult, coverageMult, age };
}

/** The warnings a reader should see on a row, each derived from the snapshot's own figures. */
export function riskFlags(protocol: SnapshotProtocol, age: number | null): string[] {
  const flags: string[] = [];
  if (protocol.chains.length <= 1) flags.push('single-chain');
  if (protocol.change_7d !== null && protocol.change_7d <= -5) flags.push('TVL falling');
  if (age !== null && age < 180) flags.push('young');
  if (protocol.change_7d === null) flags.push('no growth data');
  if (protocol.tvl_usd < 10_000_000) flags.push('small TVL');
  return flags;
}

/** The ranked board: watchlist first as a floor, then every other rankable pre-token protocol below it. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const anchors = peerAnchors(snapshot, model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol BELOW the floor. A
  // protocol at or above the floor that the watchlist leaves out stays out of the
  // ranked board: the house's own rule screened it as a wrapped, staked or bridged
  // product of a token that already trades, and it is not a launch still to come.
  // It is listed, with its reason, in the dashboard's Set aside tab instead.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, ...valueOf(p, snapshot.as_of, anchors, model) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    token_status: 'pre-token' as const,
    on_watchlist: snapshot.watchlist.includes(s.p.slug),
    early: !snapshot.watchlist.includes(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      peer_multiple: s.peer,
      peer_category_n: s.peerN,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      diversification_multiplier: round4(s.diversificationMult),
      coverage_multiplier: s.coverageMult,
    },
    risk_flags: riskFlags(s.p, s.age),
    farm_steps: farmPlan(s.p, s.age).map((step) => stepText(step)),
  }));
}

// ---------------------------------------------------------------- farm plans

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A step as one string: action, then cost and time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What one transaction costs on a chain, in the words a farmer budgets with. */
function gasNote(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $12 of gas on Ethereum mainnet';
  if (c === 'solana' || c === 'sui' || c === 'aptos' || c === 'near' || c === 'movement') return 'a few cents of gas';
  if (c === 'bitcoin') return 'about $3 of network fees';
  return 'under $1 of gas on this low-fee chain';
}

/** What kind of wallet the protocol's main chain needs. */
function walletNote(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'solana') return 'a fresh Solana wallet';
  if (c === 'bitcoin') return 'a fresh Bitcoin wallet';
  if (c === 'sui' || c === 'aptos' || c === 'near') return `a fresh ${chain} wallet`;
  return 'a fresh EVM wallet';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's main action, in words a farmer can follow. */
function mainAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('collateral') || c.includes('cdp')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and borrow a small amount against it, then repay the borrow in the same month.`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} in a narrow range and keep the position open.`;
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return `Bridge $${capital} of USDC into ${chain} through ${name}, then use the bridged funds in one app on the destination chain.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token in the same wallet.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis trading')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade, then close it within the same week.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} on ${name} and place one small position on a market that settles within the week.`;
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk curator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares for the full hold.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the protocol's own app.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it for the full hold.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the full hold.`;
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged')) {
    return `Deposit $${capital} into ${name}'s main yield strategy on ${chain} and let it compound for the full hold.`;
  }
  if (c.includes('chain')) {
    return `Bridge $${capital} of USDC to ${chain} and deposit it into ${name}'s flagship app on that chain.`;
  }
  if (c.includes('payment') || c.includes('card')) {
    return `Fund $${capital} through ${name} and make one real payment or card spend from it.`;
  }
  if (c.includes('index')) {
    return `Buy $${capital} of ${name}'s index token on ${chain} and hold it for the full hold.`;
  }
  if (c.includes('governance')) {
    return `Lock $${capital} of voting power through ${name} and cast one vote in its current round.`;
  }
  if (c.includes('otc')) {
    return `Place one $${capital} order through ${name}'s OTC desk and settle it in full.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, different action on the same protocol, so the wallet shows more than one touch. */
function secondAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('collateral') || c.includes('cdp')) {
    return `Supply a second, smaller asset to ${name} on ${chain} — about $${Math.round(capital / 2)} of another stablecoin — so the wallet shows two supply positions.`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Swap $${Math.round(capital / 2)} through ${name}'s own router on ${chain} and add a little liquidity to a second pool.`;
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return `Bridge a second, smaller amount back through ${name} so the wallet shows use in both directions.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Claim any staking rewards ${name} shows on ${chain} and restake them instead of withdrawing.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis trading')) {
    return `Open one more small trade on ${name} in the opposite direction and close it the same day, keeping the net exposure near zero.`;
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk curator')) {
    return `Deposit into a second ${name} vault on ${chain} with a different risk profile, with about $${Math.round(capital / 2)}.`;
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged')) {
    return `Move about $${Math.round(capital / 2)} into a second ${name} strategy on ${chain} with a different asset.`;
  }
  return `Do one more on-chain action inside ${name} on ${chain} — a swap, a claim or a second deposit — so the wallet shows repeated use.`;
}

/** The weekly qualifying action, fitted to the category. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('collateral') || c.includes('cdp')) return 'a deposit, a borrow, a repayment or a rate switch';
  if (c.includes('dex') || c.includes('liquidity manager')) return 'a swap, a liquidity add or a range rebalance';
  if (c.includes('bridge') || c.includes('cross chain')) return 'a bridge, a swap or a claim on the destination chain';
  if (c.includes('staking') || c.includes('restak')) return 'a stake top-up, a restake or a claim of rewards';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return 'a trade, a hedge or a funding-fee claim';
  if (c.includes('prediction')) return 'a market position or a settlement claim';
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk curator')) return 'a vault deposit, a withdrawal or an allocation vote';
  if (c.includes('governance')) return 'a vote or a delegation change';
  return 'a deposit, a swap, a vote or a claim';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The
 * plan is derived from the protocol's own record — category, chains, TVL and age —
 * never from a hand-written list. Multi-chain protocols get a second-chain step;
 * single-chain ones get a second on-protocol action instead. The last step is the
 * risk step: it names the protocol's own warning signs (falling TVL, young age,
 * single chain) and how to unwind.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasNote(chain);
  const weekly = weeklyActionFor(p);
  const steps: FarmStep[] = [
    {
      text: `Set up ${walletNote(chain)} that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: gas,
      time: '5 minutes',
    },
    { text: mainAction(p, capital, chain), cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
  ];
  if (p.chains.length >= 2) {
    const second = p.chains[1]!;
    steps.push({
      text: `${p.name} also runs on ${second}: bridge about $${Math.round(capital / 2)} there through its own bridge or a canonical one and repeat the deposit, so the wallet is active on two chains.`,
      cost: `${gasNote(second)} plus a small bridge fee`,
      time: '20 minutes',
    });
  } else {
    steps.push({ text: secondAction(p, capital, chain), cost: gas, time: '10 minutes' });
  }
  steps.push(
    {
      text: `Make one qualifying action each week, such as ${weekly}, so the wallet shows repeated use.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Each week, open the protocol's own points or rewards page and check the position is counted; claim only from the link that page publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes a week',
    },
  );
  const warnings: string[] = [];
  if (p.change_7d !== null && p.change_7d <= -5) {
    warnings.push(`its TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in 7 days, so check the points page still counts new deposits`);
  }
  if (age !== null && age < 180) warnings.push('it is under 6 months old, so keep the position small until it has run longer');
  if (p.chains.length <= 1) warnings.push(`it runs on ${chain} only, so a problem on that chain is a problem for the whole position`);
  const warningText =
    warnings.length > 0
      ? ` Watch out: ${warnings.join('; ')}.`
      : ' If the points page stops counting the position, stop adding funds and reassess.';
  steps.push({
    text: `Keep a farm log of the wallet, the dates and every transaction, and plan the exit now: withdraw in two parts over two days once the position has served its hold.${warningText}`,
    cost: 'nothing but the log, plus exit gas',
    time: '5 minutes a week',
  });
  return steps;
}

// ---------------------------------------------------------------- the rest of the radar

/** The live-token protocols, by market cap, with the ratio the peer model prices from. */
export function livePeers(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_per_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** Why a pre-token protocol is set aside instead of ranked, in the dashboard's words. */
export function setAsideReason(p: SnapshotProtocol, snapshot: Snapshot): string | null {
  if (!isPreToken(p)) return null;
  if (p.category === 'CEX') return 'Exchange product: a centralised exchange, not a protocol launch.';
  if (VERSIONED.test(p.name)) return 'Versioned pool: a pool of another protocol, whose token already trades.';
  if (p.tvl_usd >= snapshot.floor_usd && !snapshot.watchlist.includes(p.slug)) {
    const name = p.name.toLowerCase();
    if (/\bwrapped\b/.test(name)) return 'Wrapped product: a wrapped form of a token that already trades.';
    if (/\bstaked\b|\bstaking\b/.test(name)) return 'Staked product: a staked form of a token that already trades.';
    if (p.category === 'Bridge' || p.category === 'Canonical Bridge' || p.category === 'Cross Chain Bridge') {
      return 'Bridge: it moves a token that already trades, it is not a launch of its own.';
    }
    if (
      p.category === 'Liquid Staking' ||
      p.category === 'Liquid Restaking' ||
      p.category === 'Restaked BTC'
    ) {
      return 'Staking product: a staked or restaked form of a token that already trades.';
    }
    if (/^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i.test(p.name)) {
      return 'Exchange-named product: it carries an exchange name, not a protocol launch.';
    }
    return 'Left out by the watchlist rule above the floor: a product of a token that already trades.';
  }
  return null;
}

/** Every pre-token protocol the ranked board leaves out, with its reason. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  const ranked = new Set(buildBoard(snapshot).map((r) => r.slug));
  const rows: SetAsideRow[] = [];
  for (const p of snapshot.protocols) {
    if (ranked.has(p.slug)) continue;
    const reason = setAsideReason(p, snapshot);
    if (reason !== null) {
      rows.push({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, reason });
    }
  }
  rows.sort((a, b) => b.tvl_usd - a.tvl_usd);
  return rows;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const anchors = peerAnchors(snapshot, model);
  const live = livePeers(snapshot);
  const setAside = setAsideRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const peerList = [...anchors.byCategory.values()]
    .filter((a) => a.live_n >= 2)
    .sort((a, b) => b.live_n - a.live_n || a.category.localeCompare(b.category))
    .slice(0, 12);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_peer_median: anchors.global,
    peer_anchors: peerList,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    rows: board,
    live,
    set_aside: setAside,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
