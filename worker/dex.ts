import { getJson, sleep } from "../lib/http";
import { scoreDex } from "../lib/score";
import type { DexRow } from "../lib/types";

/** GeckoTerminal network ids. */
export const NETWORKS = ["solana", "eth", "bsc", "base", "arbitrum", "polygon_pos", "avax", "optimism", "ton", "sui-network", "tron"];

/** Pause between GeckoTerminal calls (~10/min on the public API). */
export const GT_GAP_MS = 6_200;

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
  };
}

/** Chains where "hot in the last hour" is fetched too, so the leaderboard sees fresh trends. */
const HOT_1H = ["solana", "eth", "bsc", "base"];

/** Trending (2 pages) + new pools (1 page) per network, plus 1h trending on 4 chains. 37 calls, paced under the ~10/min public limit to avoid 429 waits. */
export async function fetchDex(log: (s: string) => void): Promise<DexRow[]> {
  const byId = new Map<string, DexRow>();
  const now = Date.now();
  const urls: [string, string][] = [];
  for (const n of NETWORKS) {
    for (const page of [1, 2]) urls.push([n, `https://api.geckoterminal.com/api/v2/networks/${n}/trending_pools?page=${page}`]);
    urls.push([n, `https://api.geckoterminal.com/api/v2/networks/${n}/new_pools?page=1`]);
    if (HOT_1H.includes(n)) urls.push([n, `https://api.geckoterminal.com/api/v2/networks/${n}/trending_pools?page=1&duration=1h`]);
  }
  let i = 0;
  for (const [n, url] of urls) {
    try {
      const d = await getJson<{ data: any[] }>(url, { retries: 2, backoff429Ms: 30_000 });
      for (const pool of d.data ?? []) {
        const r = toRow(n, pool, now);
        if (r) byId.set(r.id, r);
      }
    } catch (e) {
      log(`dex ${url} failed: ${(e as Error).message}`);
    }
    if (++i % 6 === 0) log(`dex ${i}/${urls.length} calls, ${byId.size} pools`);
    await sleep(GT_GAP_MS);
  }
  return [...byId.values()];
}
