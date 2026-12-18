import { getJson, pool } from "../lib/http";

/** Fresh market numbers for one coin from CoinLore (keyless, 100 coins per call). */
export interface Fresh {
  nameid: string;
  s: string;
  n: string;
  rk: number;
  p: number;
  c1: number | null;
  c24: number | null;
  c7: number | null;
  mc: number | null;
  v: number | null;
}

const num = (x: unknown) => {
  const v = Number(x);
  return x == null || x === "" || !Number.isFinite(v) ? null : v;
};

/**
 * Price, % 1h/24h/7d, market cap and volume for the top `count` coins. Runs every robot
 * cycle so these numbers stay fresh even when CoinGecko rate-limits us.
 */
export async function fetchCoinLore(count: number, log: (s: string) => void): Promise<Fresh[]> {
  const starts = Array.from({ length: Math.ceil(count / 100) }, (_, i) => i * 100);
  let failed = 0;
  const pages = await pool(
    starts,
    3,
    async (start) => {
      try {
        const d = await getJson<{ data: any[] }>(`https://api.coinlore.net/api/tickers/?start=${start}&limit=100`, { retries: 2, timeoutMs: 20_000 });
        return d.data ?? [];
      } catch (e) {
        failed++;
        throw e;
      }
    },
    400,
  );
  const out: Fresh[] = [];
  for (const page of pages)
    for (const c of page ?? []) {
      const p = num(c.price_usd);
      if (!p) continue;
      out.push({
        nameid: String(c.nameid ?? ""),
        s: String(c.symbol ?? "").toUpperCase(),
        n: String(c.name ?? ""),
        rk: Number(c.rank) || 0,
        p: Number(p.toPrecision(6)),
        c1: num(c.percent_change_1h),
        c24: num(c.percent_change_24h),
        c7: num(c.percent_change_7d),
        mc: num(c.market_cap_usd) ? Math.round(num(c.market_cap_usd)!) : null,
        v: num(c.volume24) == null ? null : Math.round(num(c.volume24)!),
      });
    }
  log(`coinlore: ${out.length} coins (${failed} of ${starts.length} calls failed)`);
  return out;
}
