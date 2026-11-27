// Token Radar model: comparables-calibrated implied value for pre-token
// protocols, computed only from the sealed snapshot's own figures.
//
// A protocol is "pre-token" when DefiLlama records no token for it
// (gecko_id AND symbol both null). Live-token protocols never enter the
// board; they are the comparables that calibrate the model and they are
// shown apart in the dashboard's "Live tokens" view.
//
// The board ranks only the pre-token protocols that pass the house
// watchlist's own exclusion rules (kit/input/README.md): no version
// marker at the end of the name, no Bridge / Canonical Bridge / Liquid
// Staking / Liquid Restaking / Restaked BTC / CEX category, no whole
// word wrapped / staked / staking in the name, and no name beginning
// with an exchange's name. The excluded protocols are listed apart in
// "Set aside": they are wrapped, staked, bridged or versioned products
// of a token that already trades, not launches of their own, so they are
// not ranked and get no farm plan. parentProtocol is not one of the
// snapshot's ten fields, so that part of the watchlist rule cannot be
// checked here; the watchlist itself was built with it and passes all
// four checkable rules by definition (asserted in buildRadar).
//
// implied_value_usd =
//   tvl_usd * category_multiple * growth_multiplier * maturity_multiplier
// category_multiple = median(mcap/tvl) over live-token protocols in the
//   same category with tvl>0 and mcap>0 (>=3 comps, else the global median
//   over all live-token protocols), clamped to [0.05, 2.0].
// growth_multiplier = 1 + clamp(change_7d, -60, 120)/100 * 0.5
//   (change_7d null counts as 0).
// maturity_multiplier = 0.6 + min(age_days, 1095)/1095 * 0.4, where
//   age_days runs from listed_at to the snapshot as_of date
//   (null listed_at counts as 365 days).
// The result is rounded to whole dollars and floored at $1.
// Implied value is this entry's claim about what a launch would be worth
// if the protocol's record stayed as it is. It is not a prediction of
// whether or when a token launches.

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

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: null;
  age_days: number;
  listed_at: string | null;
  watchlist: boolean;
  category_multiple: number;
  n_comps: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  implied_value_usd: number;
  why: string;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

/** A pre-token protocol set aside by the board's exclusion rules: shown
 *  apart, never ranked, never given a farm plan. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

export interface MultipleRow {
  category: string;
  multiple: number;
  n_comps: number;
  fallback: boolean;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist: string[];
  rows: BoardRow[];
  set_aside: SetAsideRow[];
  live: LiveRow[];
  multiples: MultipleRow[];
  stats: {
    protocols: number;
    pre_token: number;
    live_token: number;
    watchlist: number;
    board_rows: number;
    excluded: number;
    global_multiple: number;
  };
}

const AS_OF_FALLBACK = '2026-11-14';
const DAY_MS = 86_400_000;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

function ageDays(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 365;
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 365;
  return Math.floor((end - start) / DAY_MS);
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!raw || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot is not a DefiLlama protocol snapshot (missing protocols/watchlist)');
  }
  if (typeof raw.as_of !== 'string') raw.as_of = AS_OF_FALLBACK;
  return raw;
}

/** TVL band label used to size farm amounts: small / mid / large. */
function tvlBand(tvl: number): 'small' | 'mid' | 'large' {
  if (tvl < 100_000_000) return 'small';
  if (tvl < 1_000_000_000) return 'mid';
  return 'large';
}

function bandAmount(band: 'small' | 'mid' | 'large'): string {
  return band === 'small' ? '$25–$100' : band === 'mid' ? '$100–$500' : '$250–$1,000';
}

function chainList(p: SnapshotProtocol): string {
  const chains = p.chains.slice(0, 3);
  const rest = p.chains.length - chains.length;
  return rest > 0 ? `${chains.join(', ')} (+${rest} more)` : chains.join(', ') || 'its supported chains';
}

function gasNote(p: SnapshotProtocol): string {
  const main = p.chains[0] ?? '';
  if (main === 'Ethereum') return 'about $2–$8 of gas per transaction on Ethereum';
  if (main === 'Solana') return 'about $0.01–$0.05 of fees per transaction on Solana';
  return 'about $0.10–$2 of gas per transaction';
}

/**
 * Concrete farm plan for one protocol. Templates vary by category, by how
 * many chains it runs on and by TVL band, so no two categories read alike.
 * Every step names the protocol, its chains and a real action, with a cost
 * and a time. Steps never promise a token: the protocol records no token,
 * and a launch is not guaranteed.
 */
export function farmSteps(p: SnapshotProtocol): string[] {
  const name = p.name;
  const chains = chainList(p);
  const main = p.chains[0] ?? 'its main chain';
  const band = tvlBand(p.tvl_usd);
  const amount = bandAmount(band);
  const gas = gasNote(p);
  const cat = p.category ?? 'DeFi';
  const multi = p.chains.length > 3;
  const steps: string[] = [];

  const open = `Open ${name} on ${main} and connect a fresh wallet you use only for farming; fund it with ${amount} plus gas money (${gas}). Takes about 10 minutes, costs only the gas.`;
  steps.push(open);

  switch (cat) {
    case 'Dexs': {
      steps.push(
        `Swap ${amount} through ${name} on ${chains}: split it into 3 swaps of different sizes across 2 days, so the volume looks like real trading and not one wash trade. Each swap costs ${gas} and takes about 2 minutes.`,
        `Add ${amount} of liquidity to the busiest ${name} pool on ${main} and hold the LP position for at least 14 days, collecting the trading fees it earns. Deposit costs ${gas}; withdrawing later costs the same again.`,
        `If ${name} has a points or volume leaderboard, check your position weekly and keep swapping a small amount (${amount} per week) to stay active on it. About 15 minutes a week, gas only.`,
        multi
          ? `Repeat one swap on a second ${name} chain from its list (${chains}) so your activity is not single-chain; bridges between chains cost roughly $1–$5 and take 5–20 minutes.`
          : `Do one more swap on ${main} a week later for a different token pair, so your ${name} history shows repeat use over time, not a single day. Costs ${gas}, about 5 minutes.`,
      );
      break;
    }
    case 'Lending': {
      steps.push(
        `Supply ${amount} of a stablecoin or blue-chip asset to ${name} on ${main} as collateral; supplying is one transaction (${gas}) and takes about 3 minutes.`,
        `Borrow 30–40% of your supplied value from ${name} against that collateral, then repay half of the loan after 7 days; borrow interest accrues daily, so keep the loan small and short. Two transactions, ${gas} each.`,
        `Leave the supply position open for at least 30 days and top it up once (${amount}) so ${name} records sustained lender activity rather than a one-day deposit. Top-up costs ${gas}, about 5 minutes.`,
        `Check the health factor of your ${name} loan every few days and repay promptly if it drops toward liquidation; set a calendar reminder for day 7 and day 30. No cost except the gas of any repayment.`,
      );
      break;
    }
    case 'Bridge':
    case 'Canonical Bridge':
    case 'Cross Chain Bridge': {
      steps.push(
        `Bridge ${amount} into ${main} through ${name} from one of its other chains (${chains}); a bridge transfer costs roughly $1–$5 in fees and takes 5–30 minutes to settle.`,
        `Bridge a second, different amount back a week later through ${name} so the record shows repeat bridging in both directions, not a single hop. Same fee range, about 10 minutes of your time.`,
        `Use ${name} for a real transfer you already need — moving funds to a chain where you trade — instead of bridging back and forth for its own sake, and keep the receipt. Costs the normal bridge fee, no extra time.`,
        multi
          ? `Try a third ${name} route between two of its chains (${chains}) in the second month, keeping total bridged volume under what you can afford to have delayed. About $1–$5 in fees, 10–30 minutes.`
          : `Repeat one ${name} bridge in the second month with a different token, so activity spans more than one month. About $1–$5 in fees, 10 minutes.`,
      );
      break;
    }
    case 'Yield':
    case 'Yield Aggregator':
    case 'Vaults': {
      steps.push(
        `Deposit ${amount} into the highest-TVL ${name} vault on ${main} and leave it compounding for at least 30 days; the deposit is one transaction (${gas}) and takes about 3 minutes.`,
        `Harvest or re-stake the vault yield once after 14 days if ${name} pays it out separately, rather than letting it sit unclaimed. Harvest costs ${gas}, about 5 minutes.`,
        `Add a second deposit (${amount}) in week 3 so your ${name} position grows over time instead of appearing once and never again. Costs ${gas}, about 5 minutes.`,
        `Track the vault APY weekly; if it collapses below the cost of gas to exit, withdraw anyway rather than leaving dust locked — exiting costs ${gas} and takes about 3 minutes.`,
      );
      break;
    }
    case 'Derivatives':
    case 'Perps':
    case 'Options': {
      steps.push(
        `Open a small leveraged position (${amount} of margin, 2–3x at most) on ${name} on ${main}; opening costs ${gas} plus the trading fee, and takes about 5 minutes. Never risk money you cannot lose.`,
        `Close the ${name} position after 2–7 days, booking the result, then open a second small position the following week so activity spans weeks, not a single session. Each round trip costs gas plus fees.`,
        `Place one limit order on ${name} instead of only market orders, and let it fill or cancel it after 48 hours; limit orders cost ${gas} to place and about 2 minutes.`,
        `Keep every ${name} position small and keep total fees under $20 for the month; perps farming is the riskiest plan on this board, so stop if losses exceed the amount you budgeted. Review weekly, 10 minutes.`,
      );
      break;
    }
    case 'CDP': {
      steps.push(
        `Lock ${amount} of collateral in ${name} on ${main} and mint its stablecoin against it at a conservative ratio (below 40% of the maximum), so a price dip cannot liquidate you. One transaction, ${gas}, about 5 minutes.`,
        `Use the minted stablecoin for a real purpose — hold it, or swap half of it — then repay the full mint after 14–30 days and withdraw your collateral. Repayment costs ${gas}, about 5 minutes.`,
        `Repeat the mint-and-repay cycle once in the second month with a slightly different amount, so ${name} sees sustained use across two months. Costs ${gas} per cycle plus a few dollars of stability fees.`,
        `Watch your collateral ratio weekly while any ${name} mint is open and top up collateral if the ratio falls; a liquidation would cost far more than the farm is worth. About 5 minutes a week.`,
      );
      break;
    }
    case 'RWA': {
      steps.push(
        `Buy ${amount} of ${name}'s tokenised real-world asset on ${main} through its official mint or marketplace flow, after reading its redemption terms and lock-up first. Purchase costs ${gas} plus any mint fee, about 15 minutes.`,
        `Hold the ${name} position for at least 30 days and collect any yield it distributes; check the distribution schedule on its page weekly, about 5 minutes a week.`,
        `If ${name} offers a secondary market, list a small portion for sale after 30 days to test liquidity — but only sell what you are willing to part with, and expect thin books. Listing costs ${gas}, about 10 minutes.`,
        `Keep the purchase receipt and the asset's terms; RWA positions can carry lock-ups and redemption windows, so do not farm with money you may need before the window opens. No extra cost.`,
      );
      break;
    }
    case 'Liquid Staking':
    case 'Liquid Restaking':
    case 'Restaking':
    case 'Restaked BTC': {
      steps.push(
        `Stake ${amount} through ${name} on ${main} and receive its liquid staking token; staking is one transaction (${gas}) and takes about 3 minutes. Note: staked products of tokens that already trade are unlikely to launch a new token of their own.`,
        `Use the liquid staking token somewhere real — supply it to a lending market or hold it in a wallet — rather than leaving it idle, for at least 30 days. One more transaction, ${gas}.`,
        `Add a second stake (${amount}) in week 3 so your ${name} position grows over time. Costs ${gas}, about 5 minutes.`,
        `Unstake or swap back only when you actually want to exit; unstaking can take days on some chains, so plan the exit a week ahead. Exit costs ${gas}.`,
      );
      break;
    }
    case 'CEX': {
      steps.push(
        `Use ${name} as an exchange normally — deposit ${amount}, trade a pair you actually want, and withdraw — rather than treating it as an airdrop farm: centralised exchanges very rarely issue a farmable token for usage. Deposit plus trade costs the exchange's trading fee, about 15 minutes.`,
        `If ${name} runs a rewards or fee-discount programme, opt in once and read its terms; do not deposit more than you would trade anyway. About 10 minutes, no extra cost.`,
        `Withdraw your funds to your own wallet after trading instead of leaving a balance on ${name} for months; custody risk is the real cost here. Withdrawal costs the exchange's withdrawal fee, about 5 minutes.`,
        `Revisit ${name} only when you have a real trade to make; repeated wash trading on a CEX burns fees for no credible token upside. No further cost.`,
      );
      break;
    }
    default: {
      steps.push(
        `Use ${name} on ${main} for its core function with ${amount}: deposit, swap, lend or stake through its official flow, in one session of about 15 minutes, costing ${gas} per transaction.`,
        `Repeat the same core action a week later with a different amount (${amount}) so ${name} records use across at least two weeks, not a single visit. Costs ${gas}, about 10 minutes.`,
        `Interact on a second chain from its list (${chains}) if the protocol supports it, so activity is not single-chain; moving funds costs roughly $1–$5 and takes 5–20 minutes.`,
        `Leave the position open for at least 30 days, check it weekly (5 minutes), and exit cleanly — withdraw or close — rather than abandoning dust. Exiting costs ${gas}.`,
        multi
          ? `In the second month, do one more ${name} action on a third chain (${chains}) to round out a multi-chain history. About $1–$5 in fees, 10 minutes.`
          : `In the second month, do one more ${name} action with a new token or asset, to show breadth of use. Costs ${gas}, about 10 minutes.`,
      );
      break;
    }
  }

  // Every row closes with the same honest bookend, phrased for its band.
  steps.push(
    `Write down what you spent on ${name} (gas, fees, time) and stop if the total passes $${band === 'large' ? '100' : band === 'mid' ? '50' : '25'}: ${name} records no token, so a launch is not promised and farming must never cost more than you can afford to lose. Review takes 5 minutes.`,
  );
  return steps.slice(0, 12);
}

/** The house watchlist's own exclusion rules (kit/input/README.md),
 *  applied to the board. parentProtocol is not in the snapshot, so it
 *  cannot be checked; the four rules below are the checkable part. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCHANGE_PREFIXES = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];
const VERSION_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD_RE = /\b(wrapped|staked|staking)\b/i;

/** One-line reasons a pre-token protocol is set aside, one per rule it
 *  breaks; empty when it passes all four rules and belongs on the board. */
export function exclusionReasons(p: SnapshotProtocol): string[] {
  const reasons: string[] = [];
  if (VERSION_RE.test(p.name)) reasons.push('name ends in a version marker');
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
    reasons.push(`category ${p.category}`);
  }
  const word = WRAPPED_WORD_RE.exec(p.name);
  if (word) reasons.push(`name carries the word '${word[1]!.toLowerCase()}'`);
  const exch = EXCHANGE_PREFIXES.find((e) => p.name.startsWith(e));
  if (exch) reasons.push(`name begins with exchange '${exch}'`);
  return reasons;
}

export function buildRadar(snapshot: Snapshot): RadarData {
  const asOf = snapshot.as_of;
  const live = snapshot.protocols.filter((p) => !isPreToken(p));
  const pre = snapshot.protocols.filter(isPreToken);

  // The board ranks only pre-token protocols that pass the exclusion
  // rules; the rest are set aside, listed apart, never ranked.
  const watch = new Set(snapshot.watchlist);
  const setAside: SetAsideRow[] = [];
  const boardPool: SnapshotProtocol[] = [];
  for (const p of pre) {
    const reasons = exclusionReasons(p);
    if (reasons.length > 0) {
      setAside.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        reason:
          `${reasons.join('; ')} — a wrapped, staked, bridged or versioned ` +
          `product of a token that already trades, not a launch of its own.`,
      });
    } else {
      boardPool.push(p);
    }
  }
  setAside.sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  // The watchlist passes these exclusions by definition; fail loudly
  // instead of silently dropping a watchlist protocol from the board.
  const setAsideSlugs = new Set(setAside.map((s) => s.slug));
  for (const slug of snapshot.watchlist) {
    if (setAsideSlugs.has(slug)) {
      throw new Error(`watchlist slug ${slug} is excluded by the board rules; the watchlist must pass them by definition`);
    }
  }

  // Comparables: mcap/tvl ratios of live-token protocols, by category.
  const byCategory = new Map<string, number[]>();
  const allRatios: number[] = [];
  for (const p of live) {
    if (p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0) {
      const ratio = p.mcap_usd / p.tvl_usd;
      allRatios.push(ratio);
      const key = p.category ?? 'Uncategorised';
      const list = byCategory.get(key) ?? [];
      list.push(ratio);
      byCategory.set(key, list);
    }
  }
  const globalMultiple = clamp(median(allRatios), 0.05, 2.0);

  const multiples: MultipleRow[] = [...byCategory.entries()]
    .map(([category, ratios]) => {
      const fallback = ratios.length < 3;
      return {
        category,
        multiple: fallback ? globalMultiple : clamp(median(ratios), 0.05, 2.0),
        n_comps: ratios.length,
        fallback,
      };
    })
    .sort((a, b) => b.multiple - a.multiple);

  const multipleFor = (category: string | null): { multiple: number; n: number } => {
    const key = category ?? 'Uncategorised';
    const list = byCategory.get(key);
    if (list && list.length >= 3) {
      return { multiple: clamp(median(list), 0.05, 2.0), n: list.length };
    }
    return { multiple: globalMultiple, n: list ? list.length : 0 };
  };

  const rows: BoardRow[] = boardPool.map((p) => {
    const { multiple, n } = multipleFor(p.category);
    const growthPct = p.change_7d ?? 0;
    const growthMult = 1 + (clamp(growthPct, -60, 120) / 100) * 0.5;
    const age = ageDays(p.listed_at, asOf);
    const maturityMult = 0.6 + (Math.min(age, 1095) / 1095) * 0.4;
    const implied = Math.max(
      1,
      Math.round(p.tvl_usd * multiple * growthMult * maturityMult),
    );
    const why =
      `${p.name} holds ${money(p.tvl_usd)} of TVL; live ${p.category ?? 'uncategorised'} ` +
      `protocols trade at ${multiple.toFixed(2)}x TVL (${n} comparable${n === 1 ? '' : 's'}), ` +
      `7d change ${growthPct >= 0 ? '+' : ''}${growthPct.toFixed(1)}%, ` +
      `tracked ${age} days, so implied value ${money(implied)}.`;
    return {
      slug: p.slug,
      name: p.name,
      rank: 0,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: null,
      age_days: age,
      listed_at: p.listed_at,
      watchlist: watch.has(p.slug),
      category_multiple: Number(multiple.toFixed(4)),
      n_comps: n,
      growth_pct: growthPct,
      growth_multiplier: Number(growthMult.toFixed(4)),
      maturity_multiplier: Number(maturityMult.toFixed(4)),
      implied_value_usd: implied,
      why,
      farm_steps: farmSteps(p),
    };
  });

  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });

  const liveRows: LiveRow[] = live
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd as number,
      ratio: Number((p.mcap_usd as number / p.tvl_usd).toFixed(4)),
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd)
    .slice(0, 24);

  return {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    watchlist: [...snapshot.watchlist].sort(),
    rows,
    set_aside: setAside,
    live: liveRows,
    multiples,
    stats: {
      protocols: snapshot.protocols.length,
      pre_token: pre.length,
      live_token: live.length,
      watchlist: snapshot.watchlist.length,
      board_rows: rows.length,
      excluded: setAside.length,
      global_multiple: Number(globalMultiple.toFixed(4)),
    },
  };
}

/** Gate-shaped self-check on the board; returns the first problem or null. */
export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board has ${rows.length} rows, need 100-4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of rows) {
    if (!known.has(r.slug)) return `row ${r.slug} is not in the snapshot`;
    if (seen.has(r.slug)) return `slug ${r.slug} appears twice`;
    seen.add(r.slug);
    if (!r.name) return `row ${r.slug} has no name`;
    if (!Number.isInteger(r.rank) || r.rank < 1) return `row ${r.slug} has bad rank`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) {
      return `row ${r.slug} has bad implied value`;
    }
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `row ${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `row ${r.slug} has a farm step of ${t.length} chars`;
    }
  }
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) return `ranks are not exactly 1..${rows.length}`;
  }
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) {
    if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) {
      return `implied value rises at rank ${byRank[i]!.rank}`;
    }
  }
  if (new Set(byRank.map((r) => r.implied_value_usd)).size < 2) return 'all implied values are equal';
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist slug ${slug} is missing from the board`;
  }
  return null;
}

/** The dashboard dataset: one script tag, no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return `window.TOKEN_RADAR = ${JSON.stringify(radar)};\n`;
}
