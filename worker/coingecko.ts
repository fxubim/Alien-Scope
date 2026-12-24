import { getJson, sleep } from "../lib/http";
import { scoreCandles } from "../lib/score";
import type { CoinRow } from "../lib/types";

const IMG_PREFIX = "https://coin-images.coingecko.com/coins/images/";

const sig6 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Number(x.toPrecision(6)));
const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

const headers = (): Record<string, string> => (process.env.COINGECKO_DEMO_KEY ? { "x-cg-demo-api-key": process.env.COINGECKO_DEMO_KEY } : {});
const gapMs = () => (process.env.COINGECKO_DEMO_KEY ? 2_200 : 6_500); // demo: 30/min; keyless: be gentle

function toRow(c: any): CoinRow {
  const a = scoreCandles(c.sparkline_in_7d?.price ?? []);
  return {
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
  };
}

/** Every coin CoinGecko has for these tickers, also the ones outside its ranking (WBTC, stETH, MKR). */
export async function fetchBySymbol(symbols: string[], log: (s: string) => void): Promise<{ rows: CoinRow[]; asked: string[] }> {
  const rows: CoinRow[] = [];
  const asked: string[] = [];
  for (let i = 0; i < symbols.length; i += 25) {
    const part = symbols.slice(i, i + 25);
    await sleep(gapMs());
    try {
      const d = await getJson<any[]>(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&include_tokens=all&per_page=250&price_change_percentage=1h,24h,7d` +
          `&symbols=${encodeURIComponent(part.map((s) => s.toLowerCase()).join(","))}`,
        { headers: headers(), retries: 1, backoff429Ms: 30_000, timeoutMs: 30_000 },
      );
      for (const c of d) if (c.current_price) rows.push(toRow(c));
      asked.push(...part);
    } catch (e) {
      log(`coingecko symbols failed: ${(e as Error).message}`.slice(0, 160));
      break;
    }
  }
  return { rows, asked };
}

/**
 * The given pages (250 coins each) from CoinGecko /coins/markets with 7d hourly sparkline,
 * each analysed from the sparkline. Stops early on repeated failure and returns what it has.
 */
export async function fetchCoinGecko(pageList: number[], log: (s: string) => void, errors: string[] = []): Promise<(CoinRow & { pg: number })[]> {
  const rows: (CoinRow & { pg: number })[] = [];
  let failures = 0;
  for (const [i, page] of pageList.entries()) {
    const url =
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}` +
      `&sparkline=true&price_change_percentage=1h,24h,7d`;
    try {
      const d = await getJson<any[]>(url, { headers: headers(), retries: 3, backoff429Ms: 30_000, timeoutMs: 30_000 });
      if (!d.length) break;
      for (const c of d) {
        if (!c.current_price) continue;
        rows.push({ pg: page, ...toRow(c) });
      }
      failures = 0;
      log(`coingecko page ${page}: total ${rows.length}`);
    } catch (e) {
      failures++;
      errors.push(`page ${page}: ${(e as Error).message}`.slice(0, 160));
      log(`coingecko page ${page} failed: ${(e as Error).message}`);
      if (failures >= 3) break;
    }
    if (i < pageList.length - 1) await sleep(gapMs());
  }
  return rows;
}
