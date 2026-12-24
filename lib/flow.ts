import type { DexRow, FlowRow } from "./types";

/** Only trades of at least this size count as a "big wallet" trade. */
export const MIN_USD = 300;
/** A wallet with this many big trades in one token within an hour is a bot, not a person. */
export const BOT_TRADES = 20;
export const HOUR = 3_600_000;

/** Smart wallet rule, over the trades this robot has seen itself. */
export const SMART = { tokens: 3, winRate: 0.6, profitUsd: 1_000, days: 14 };

export interface Trade {
  t: number; // ms
  w: string; // wallet
  side: "b" | "s";
  usd: number;
  amt: number; // base tokens
}

/** One wallet's position in one token. Tuple, because there are tens of thousands of them. */
export type Pos = [held: number, cost: number, pnl: number, closedCost: number, last: number, maxPerHour: number];
/** wallet -> "chain:token" -> position */
export type Ledger = Record<string, Record<string, Pos>>;

const MAJORS = new Set(
  ("SOL WSOL ETH WETH WETH.E STETH WSTETH CBETH WEETH BTC WBTC CBBTC BTCB BTC.B CIRBTC BNB WBNB AVAX WAVAX POL WPOL MATIC WMATIC TON WTON PTON SUI TRX WTRX OP ARB " +
    "USDT USDC USDC.E USDT0 USD1 USDE DAI FDUSD BUSD USDD PYUSD USDS USDBC TUSD FRAX EURC").split(" "),
);
export const isMajor = (sym: string) => MAJORS.has(sym.replace(/[^\w.]/g, "").toUpperCase());

export const normWallet = (w: string) => (/^0x/i.test(w) ? w.toLowerCase() : w);

/**
 * Busiest tradable tokens right now: one pool per token, no stablecoins/wrapped majors, no chain takes over.
 * The top `minPerChain` of every chain come first, so quieter chains (Ethereum, Arbitrum, ...) are always
 * covered and are not the ones dropped when the robot runs out of time.
 */
export function pickPools(rows: DexRow[], max: number, perChain = Math.ceil(max / 2.5), minPerChain = 2): DexRow[] {
  const heat = (r: DexRow) => Math.log10(1 + (r.v1 ?? 0)) * Math.log10(1 + (r.ub1 ?? 0) + (r.us1 ?? 0));
  const seen = new Set<string>();
  const chain: Record<string, number> = {};
  const first: DexRow[] = [];
  const rest: DexRow[] = [];
  for (const r of rows
    .filter((r) => r.tok && r.why[0] !== "stable" && !isMajor(r.s) && (r.liq ?? 0) >= 10_000 && (r.v1 ?? 0) >= 2_000 && (r.ub1 ?? 0) + (r.us1 ?? 0) >= 15)
    .sort((a, b) => heat(b) - heat(a))) {
    const k = `${r.ch}:${r.tok}`;
    if (seen.has(k) || (chain[r.ch] ?? 0) >= perChain) continue;
    seen.add(k);
    chain[r.ch] = (chain[r.ch] ?? 0) + 1;
    (chain[r.ch] <= minPerChain ? first : rest).push(r);
  }
  return [...first, ...rest].slice(0, max);
}

/**
 * Add the trades newer than `after` to the ledger. Profit only counts for tokens we saw the wallet buy.
 * Pass the older trades of the last hour too: they are not booked again, but a bot is only visible in the full hour.
 */
export function addTrades(ledger: Ledger, token: string, trades: Trade[], after = 0) {
  const perHour: Record<string, number> = {};
  const newest = trades.reduce((m, t) => Math.max(m, t.t), 0);
  for (const t of [...trades].sort((a, b) => a.t - b.t)) {
    const inHour = t.t > newest - HOUR ? (perHour[t.w] = (perHour[t.w] ?? 0) + 1) : 0;
    if (t.t <= after) continue;
    const pos = ((ledger[t.w] ??= {})[token] ??= [0, 0, 0, 0, 0, 0]);
    if (t.side === "b") {
      pos[0] += t.amt;
      pos[1] += t.usd;
    } else if (pos[0] > 0 && t.amt > 0) {
      const part = Math.min(1, t.amt / pos[0]);
      const cost = pos[1] * part;
      const got = t.usd * Math.min(1, pos[0] / t.amt);
      pos[2] += got - cost;
      pos[3] += cost;
      pos[0] *= 1 - part;
      pos[1] -= cost;
    }
    pos[4] = Math.max(pos[4], t.t);
    pos[5] = Math.max(pos[5], inHour);
  }
}

/** Drop old positions, then the least useful wallets if there are still too many. */
export function pruneLedger(ledger: Ledger, now: number, maxWallets: number): Ledger {
  const old = now - SMART.days * 24 * HOUR;
  const kept = Object.entries(ledger)
    .map(([w, toks]) => [w, Object.fromEntries(Object.entries(toks).filter(([, p]) => p[4] >= old))] as const)
    .filter(([, toks]) => Object.keys(toks).length > 0);
  if (kept.length > maxWallets) {
    // more tokens seen first, then most recent
    const rank = new Map(kept.map(([w, toks]) => [w, Object.keys(toks).length * 1e14 + Math.max(...Object.values(toks).map((p) => p[4]))]));
    kept.sort((a, b) => rank.get(b[0])! - rank.get(a[0])!);
    kept.length = maxWallets;
  }
  return Object.fromEntries(kept);
}

export const isBot = (toks: Record<string, Pos> | undefined) => !!toks && Object.values(toks).some((p) => p[5] >= BOT_TRADES);

export function isSmart(toks: Record<string, Pos> | undefined): boolean {
  if (!toks || isBot(toks)) return false;
  const done = Object.values(toks).filter((p) => p[3] >= MIN_USD / 2);
  if (done.length < SMART.tokens) return false;
  const wins = done.filter((p) => p[2] > p[3] * 0.05).length;
  return wins / done.length >= SMART.winRate && done.reduce((a, p) => a + p[2], 0) >= SMART.profitUsd;
}

export type FlowCounts = Pick<FlowRow, "min" | "wb" | "ws" | "bu" | "su" | "sb" | "ss" | "kb" | "ks" | "kol" | "top">;

/** Count wallets by what they did on balance in the last hour. `full` = the API returned its maximum, so older trades are missing. */
export function countFlow(trades: Trade[], now: number, full: boolean, smart: (w: string) => boolean, bot: (w: string) => boolean, kol: (w: string) => string | undefined): FlowCounts {
  const oldest = trades.reduce((m, t) => Math.min(m, t.t), now);
  const min = full ? Math.min(60, Math.max(1, Math.round((now - oldest) / 60_000))) : 60;
  const net = new Map<string, { b: number; s: number; n: number }>();
  for (const t of trades) {
    if (t.t < now - HOUR) continue;
    const x = net.get(t.w) ?? { b: 0, s: 0, n: 0 };
    x[t.side] += t.usd;
    x.n++;
    net.set(t.w, x);
  }
  const f: FlowCounts = { min, wb: 0, ws: 0, bu: 0, su: 0, sb: 0, ss: 0, kb: 0, ks: 0, top: 0 };
  let top = 0;
  const kols: string[] = [];
  for (const [w, x] of net) {
    const name = kol(w);
    if (!name && (x.n >= BOT_TRADES || bot(w))) continue;
    const buy = x.b > x.s;
    f[buy ? "wb" : "ws"]++;
    f.bu += x.b;
    f.su += x.s;
    top = Math.max(top, x.b);
    if (smart(w)) f[buy ? "sb" : "ss"]++;
    if (name) {
      f[buy ? "kb" : "ks"]++;
      kols.push((buy ? "+" : "-") + name);
    }
  }
  f.top = f.bu > 0 ? Math.round((top / f.bu) * 100) / 100 : 0;
  f.bu = Math.round(f.bu);
  f.su = Math.round(f.su);
  if (kols.length) f.kol = kols.slice(0, 12);
  return f;
}

/** Wallet codes end with the minutes the trades cover, because very busy tokens fill the API limit in under an hour. */
export function scoreFlow(f: FlowCounts & Pick<FlowRow, "ub" | "us" | "c1" | "c6">): { sc: number; why: string[] } {
  let sc = 0;
  const why: string[] = [];
  const add = (n: number, code: string) => {
    sc += n;
    why.push(code);
  };
  const wallets = f.wb + f.ws;
  if (wallets >= 5) {
    const r = f.wb / wallets;
    if (r >= 0.65) add(2, `wal+:${f.wb}/${f.ws}/${f.min}`);
    else if (r >= 0.55) add(1, `wal+:${f.wb}/${f.ws}/${f.min}`);
    else if (r <= 0.35) add(-2, `wal-:${f.wb}/${f.ws}/${f.min}`);
    else if (r <= 0.45) add(-1, `wal-:${f.wb}/${f.ws}/${f.min}`);
    const u = f.bu / (f.bu + f.su || 1);
    if (u >= 0.6) add(1, `usd+:${Math.round(u * 100)}`);
    else if (u <= 0.4) add(-1, `usd-:${Math.round((1 - u) * 100)}`);
  }
  const s = f.sb - f.ss;
  if (s) add(Math.sign(s) * Math.min(2, Math.abs(s)), `smart${s > 0 ? "+" : "-"}:${f.sb}/${f.ss}`);
  const k = f.kb - f.ks;
  if (k) add(Math.sign(k), `kol${k > 0 ? "+" : "-"}:${f.kb}/${f.ks}`);
  if (f.ub + f.us >= 30) {
    if (f.ub >= f.us * 1.3) add(1, `uniq+:${f.ub}/${f.us}`);
    else if (f.us >= f.ub * 1.3) add(-1, `uniq-:${f.ub}/${f.us}`);
  }
  if (f.c1 != null && f.c6 != null) {
    if (f.c1 > 0 && f.c6 > 0) add(1, "mom+");
    else if (f.c1 < 0 && f.c6 < 0) add(-1, "mom-");
  }
  return { sc, why };
}
