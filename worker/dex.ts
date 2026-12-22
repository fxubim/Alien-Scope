import { getJson, sleep } from "../lib/http";
import { scoreDex } from "../lib/score";
import type { DexRow } from "../lib/types";

/** GeckoTerminal network ids. */
export const NETWORKS = ["solana", "eth", "bsc", "base", "arbitrum", "polygon_pos", "avax", "optimism", "ton", "sui-network", "tron"];

/** Time between the starts of two GeckoTerminal calls. Measured: only 5 to 6 calls/min get through, whatever the pace. */
const GT_GAP_MS = 10_000;

/** GeckoTerminal calls in this run, and how many answers were 429. */
export const gt = { calls: 0, limited: 0 };
let lastCall = 0;

/** All GeckoTerminal calls go through here, one after another. */
export async function gtJson<T>(url: string): Promise<T> {
  await sleep(Math.max(0, lastCall + GT_GAP_MS - Date.now()));
  lastCall = Date.now();
  gt.calls++;
  return getJson<T>(url, { retries: 3, backoff429Ms: 8_000, on429: () => gt.limited++ });
}

const num = (x: unknown) => {
  const v = Number(x);
  return x == null || !Number.isFinite(v) ? null : v;
};

function toRow(network: string, pool: any, now: number): DexRow | null {
  const a = pool.attributes;
  const p = num(a.base_token_price_usd);
  if (!p) return null;
  const tx = a.transactions ?? {};
  const pc = a.price_change_percentage ?? {};
  const created = a.pool_created_at ? Date.parse(a.pool_created_at) : NaN;
  const ageH = Number.isFinite(created) ? Math.max(0, (now - created) / 3_600_000) : null;
  const [sym] = String(a.name ?? "?").split(" / ");
  const d = {
    p,
    c1: num(pc.h1),
    c6: num(pc.h6),
    c24: num(pc.h24),
    v24: num(a.volume_usd?.h24),
    liq: num(a.reserve_in_usd),
    ageH,
    b1: tx.h1?.buys ?? 0,
    s1: tx.h1?.sells ?? 0,
  };
  const s = scoreDex(d);
  const tokId: string | undefined = pool.relationships?.base_token?.data?.id;
  return {
    id: `${network}:${a.address}`,
    ch: network,
    pool: a.address,
    tok: tokId?.startsWith(`${network}_`) ? tokId.slice(network.length + 1) : tokId, // "polygon_pos_0x.." has two "_"
    s: sym.slice(0, 20),
    n: String(a.name).slice(0, 60),
    p: Number(p.toPrecision(6)),
    c5m: num(pc.m5),
    c1: d.c1,
    c6: d.c6,
    c24: d.c24,
    v24: d.v24 == null ? null : Math.round(d.v24),
    v1: num(a.volume_usd?.h1),
    liq: d.liq == null ? null : Math.round(d.liq),
    mc: num(a.market_cap_usd) ?? num(a.fdv_usd),
    age: ageH == null ? null : Math.round(ageH),
    b1: d.b1,
    s1: d.s1,
    b24: tx.h24?.buys ?? 0,
    s24: tx.h24?.sells ?? 0,
    ub1: tx.h1?.buyers ?? 0,
    us1: tx.h1?.sellers ?? 0,
    sc: s.score,
    sig: s.sig,
    why: s.why,
    risk: s.risk,
    at: now,
  };
}

/** Chains where "hot in the last hour" is fetched too, so the leaderboard sees fresh trends. */
const HOT_1H = ["solana", "eth", "bsc", "base"];

/**
 * The lists to read this run. Page 1 of trending every run; page 2 and new pools take turns,
 * because GeckoTerminal is too slow to read everything and the wallet trades within 15 minutes.
 */
export function dexUrls(turn: number): [string, string][] {
  const urls: [string, string][] = [];
  NETWORKS.forEach((n, i) => {
    const base = `https://api.geckoterminal.com/api/v2/networks/${n}`;
    urls.push([n, `${base}/trending_pools?page=1`]);
    if (HOT_1H.includes(n)) urls.push([n, `${base}/trending_pools?page=1&duration=1h`]);
    urls.push([n, (i + turn) % 2 ? `${base}/new_pools?page=1` : `${base}/trending_pools?page=2`]);
  });
  return urls;
}

/** Add rows of the previous runs that were not read again, as long as they are not too old. */
export function keepRecent(fresh: DexRow[], prev: DexRow[], now: number, maxAgeMs = 40 * 60_000): DexRow[] {
  const ids = new Set(fresh.map((r) => r.id));
  return [...fresh, ...prev.filter((r) => !ids.has(r.id) && r.at != null && now - r.at <= maxAgeMs)];
}

export async function fetchDex(turn: number, log: (s: string) => void): Promise<DexRow[]> {
  const byId = new Map<string, DexRow>();
  const urls = dexUrls(turn);
  let i = 0;
  for (const [n, url] of urls) {
    try {
      const d = await gtJson<{ data: any[] }>(url);
      const now = Date.now();
      for (const pool of d.data ?? []) {
        const r = toRow(n, pool, now);
        if (r) byId.set(r.id, r);
      }
    } catch (e) {
      log(`dex ${url} failed: ${(e as Error).message}`);
    }
    if (++i % 6 === 0) log(`dex ${i}/${urls.length} calls, ${byId.size} pools`);
  }
  return [...byId.values()];
}
