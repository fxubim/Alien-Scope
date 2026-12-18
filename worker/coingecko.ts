import { getJson, sleep } from "../lib/http";
import { scoreCandles } from "../lib/score";
import type { CoinRow } from "../lib/types";

const IMG_PREFIX = "https://coin-images.coingecko.com/coins/images/";

const sig6 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Number(x.toPrecision(6)));
const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

/**
 * The given pages (250 coins each) from CoinGecko /coins/markets with 7d hourly sparkline,
 * each analysed from the sparkline. Stops early on repeated failure and returns what it has.
 */
export async function fetchCoinGecko(pageList: number[], log: (s: string) => void, errors: string[] = []): Promise<(CoinRow & { pg: number })[]> {
  const key = process.env.COINGECKO_DEMO_KEY;
  const headers: Record<string, string> = key ? { "x-cg-demo-api-key": key } : {};
  const gap = key ? 2_200 : 6_500; // demo: 30/min; keyless: be gentle
  const rows: (CoinRow & { pg: number })[] = [];
  let failures = 0;
  for (const [i, page] of pageList.entries()) {
    const url =
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}` +
      `&sparkline=true&price_change_percentage=1h,24h,7d`;
    try {
      const d = await getJson<any[]>(url, { headers, retries: 3, backoff429Ms: 30_000, timeoutMs: 30_000 });
      if (!d.length) break;
      for (const c of d) {
        if (!c.current_price) continue;
        const spark: number[] = c.sparkline_in_7d?.price ?? [];
        const a = scoreCandles(spark);
        rows.push({
          pg: page,
          id: c.id,
          s: String(c.symbol).toUpperCase(),
          n: c.name,
          img:
            typeof c.image === "string" && c.image.startsWith(IMG_PREFIX)
              ? c.image.slice(IMG_PREFIX.length).replace("/large/", "/thumb/").split("?")[0]
              : undefined,
          rk: c.market_cap_rank ?? undefined,
          p: sig6(c.current_price)!,
          c1: pct(c.price_change_percentage_1h_in_currency),
          c24: pct(c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h),
          c7: pct(c.price_change_percentage_7d_in_currency),
          v: c.total_volume ? Math.round(c.total_volume) : null,
          mc: c.market_cap ? Math.round(c.market_cap) : null,
          src: a.sig === null ? "-" : "s",
          sc: a.score,
          sig: a.sig,
          why: a.why,
          rsi: a.rsi,
        });
      }
      failures = 0;
      log(`coingecko page ${page}: total ${rows.length}`);
    } catch (e) {
      failures++;
      errors.push(`page ${page}: ${(e as Error).message}`.slice(0, 160));
      log(`coingecko page ${page} failed: ${(e as Error).message}`);
      if (failures >= 3) break;
    }
    if (i < pageList.length - 1) await sleep(gap);
  }
  return rows;
}
