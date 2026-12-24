import { getJson, pool } from "../lib/http";
import type { CoinRow } from "../lib/types";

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

const r2 = (x: number | null) => (x == null ? null : Math.round(x * 100) / 100);

/** Two sources more than 1.5 times apart are not showing the same coin, or one of them is broken. */
export const samePrice = (a: number, b: number) => a > 0 && b > 0 && Math.max(a, b) / Math.min(a, b) <= 1.5;

/**
 * Update a CoinGecko row with newer CoinLore numbers. CoinLore often has another coin with the same ticker,
 * or loses a coin's markets (Dogecoin: rank 3765, volume 0), so it is used only when both agree on the price and
 * CoinLore sees at least a fifth of the volume. Rank and supply always stay CoinGecko's, and so does volume
 * unless that page is old. Returns whether the row was updated.
 */
export function applyLore(r: CoinRow, f: Fresh, oldPage: boolean): boolean {
  if (!samePrice(r.p, f.p) || (f.v ?? 0) < (r.v ?? 0) / 5) return false;
  const mc = r.mc ? Math.round((r.mc * f.p) / r.p) : f.mc;
  Object.assign(r, { p: f.p, c1: r2(f.c1), c24: r2(f.c24), c7: r2(f.c7), mc });
  if (f.v != null && (oldPage || r.v == null)) r.v = f.v;
  return true;
}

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
