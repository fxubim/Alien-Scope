import { isPegged, stockTickers } from "./assets";
import type { CoinRow, FlowRow, SignalRow, SignalStats } from "./types";

export const CHECK_AFTER = 24 * 3_600_000;
const GIVE_UP_AFTER = 30 * 3_600_000;
export const MAX_PER_KIND = 10;

type Pick_ = Omit<SignalRow, "t" | "p0" | "b0">;

/** One token can have many pools: signals are counted per token, not per pool. */
export const signalKey = (x: { id: string; ch?: string; tok?: string }) => (x.tok ? `${x.ch}:${x.tok}` : x.id);

/** DEX: strong wallet buying, and none of the usual ways to lose money fast. */
export const dexOk = (r: FlowRow) =>
  r.sc >= 4 &&
  r.risk.length === 0 &&
  (r.liq ?? 0) >= 50_000 &&
  (r.v24 ?? 0) >= 100_000 &&
  r.wb >= 5 &&
  r.bu > r.su &&
  r.us >= 10 && // people can sell
  r.top < 0.4 && // not one wallet
  (r.c1 ?? 0) < 30 &&
  (r.c24 ?? 0) < 100;

/** Exchange coins: uptrend with a Buy score, real volume, and not already overheated. */
export const cexOk = (r: CoinRow) =>
  r.src === "k" &&
  (r.sig ?? 0) >= 1 &&
  r.why.includes("up") &&
  (r.v ?? 0) >= 1_000_000 &&
  (r.mc ?? 0) >= 20_000_000 &&
  (r.rsi ?? 100) <= 68 &&
  (r.c24 ?? 0) < 20 &&
  (r.c24 ?? 0) > -10 &&
  (r.c7 ?? 0) < 60;

export function pickSignals(coins: CoinRow[], flows: FlowRow[]): Pick_[] {
  const stocks = stockTickers(coins);
  const cex = coins
    .filter((r) => cexOk(r) && !isPegged(r.s, r.n))
    .sort((a, b) => b.sc - a.sc || (b.v ?? 0) - (a.v ?? 0))
    .slice(0, MAX_PER_KIND)
    .map((r): Pick_ => ({ id: r.id, kind: "cex", s: r.s, n: r.n, q: r.q, ex: r.ex, sc: r.sc, why: r.why }));
  const dex = flows
    .filter((r) => dexOk(r) && !isPegged(r.s, r.n) && !stocks.has(r.s.toUpperCase()))
    .sort((a, b) => b.sc - a.sc || b.bu - b.su - (a.bu - a.su))
    .slice(0, MAX_PER_KIND)
    .map((r): Pick_ => ({ id: r.id, kind: "dex", s: r.s, n: r.n, ch: r.ch, pool: r.pool, tok: r.tok, sc: r.sc, why: r.why }));
  return [...cex, ...dex];
}

/** Signals whose 24h result is due and not taken yet. */
export const due = (h: SignalRow[], now: number) => h.filter((x) => !x.t1 && !x.miss && now - x.t >= CHECK_AFTER);

/** Close due signals with today's price, then log newly picked ones (one per coin per 24h). */
export function updateHistory(h: SignalRow[], picks: Pick_[], price: (x: { id: string; kind: "cex" | "dex" }) => number | undefined, btc: number | undefined, now: number, keep = 1000): SignalRow[] {
  const isDue = new Set(due(h, now));
  const next = h.map((x) => {
    if (!isDue.has(x)) return x;
    // too late (price gone, or the robot was down): a price from days later is not a 24h result
    if (now - x.t >= GIVE_UP_AFTER) return { ...x, miss: true };
    const p1 = price(x);
    return p1 ? { ...x, p1, b1: btc, t1: now } : x;
  });
  const open = new Set(next.filter((x) => now - x.t < CHECK_AFTER).map(signalKey));
  for (const k of picks) {
    const p0 = price(k);
    if (p0 && !open.has(signalKey(k))) next.push({ ...k, t: now, p0, b0: btc });
  }
  return next.slice(-keep);
}

export const change = (x: SignalRow) => (x.p1 ? (x.p1 / x.p0 - 1) * 100 : null);

export function statsOf(h: SignalRow[], kind: "cex" | "dex"): SignalStats {
  const mine = h.filter((x) => x.kind === kind);
  const done = mine.filter((x) => x.p1);
  const ch = done.map((x) => change(x)!).sort((a, b) => a - b);
  const mid = ch.length >> 1;
  return {
    n: done.length,
    up: ch.filter((c) => c > 0).length,
    med: ch.length ? Math.round((ch.length % 2 ? ch[mid] : (ch[mid - 1] + ch[mid]) / 2) * 100) / 100 : null,
    beat: done.filter((x) => x.b0 && x.b1 && change(x)! > (x.b1 / x.b0 - 1) * 100).length,
    miss: mine.filter((x) => x.miss).length,
  };
}
