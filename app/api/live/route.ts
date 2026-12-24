import { jsonResponse } from "@/lib/data";
import { fetchAllTickers } from "@/lib/tickers";

export const maxDuration = 20;

/** Live prices: { t, ok, m: { SYMBOL: [price, change24hPct] } } — CDN-cached 30 s, never older than a minute. */
export async function GET() {
  const { m, ok } = await fetchAllTickers(10_000);
  if (!ok.length) return jsonResponse(null, 0);
  const out: Record<string, [number, number | null]> = {};
  for (const [k, t] of Object.entries(m))
    out[k] = [Number(t.p.toPrecision(6)), t.c24 == null ? null : Math.round(t.c24 * 100) / 100];
  return jsonResponse(JSON.stringify({ t: Date.now(), ok, m: out }), 30, 30);
}
