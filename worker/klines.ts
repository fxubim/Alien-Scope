import { getJson } from "../lib/http";
import type { Ticker } from "../lib/tickers";

export interface Candles {
  c: number[]; // closes, oldest first
  qv: number[]; // quote volume per candle
}

const n = Number;
const o = { timeoutMs: 12_000, retries: 2, backoff429Ms: 10_000 };

/** Sort rows by their open time (column `ti`) so every exchange ends up oldest-first. */
function norm(rows: (string | number)[][], ti: number, ci: number, qi: number): Candles {
  const r = [...rows].sort((a, b) => n(a[ti]) - n(b[ti]));
  return { c: r.map((k) => n(k[ci])), qv: r.map((k) => n(k[qi])) };
}

/** 200 x 1h candles for `base`/USDT on exchange `ex`, normalised oldest-first. */
export async function fetchKlines(ex: Ticker["ex"], base: string): Promise<Candles> {
  switch (ex) {
    case "bn":
      return norm(await getJson<any[][]>(`https://data-api.binance.vision/api/v3/klines?symbol=${base}USDT&interval=1h&limit=200`, o), 0, 4, 7);
    case "mexc":
      return norm(await getJson<any[][]>(`https://api.mexc.com/api/v3/klines?symbol=${base}USDT&interval=60m&limit=200`, o), 0, 4, 7);
    case "okx": {
      const d = await getJson<{ data: string[][] }>(`https://www.okx.com/api/v5/market/candles?instId=${base}-USDT&bar=1H&limit=200`, o);
      return norm(d.data, 0, 4, 7);
    }
    case "gate":
      // [t, quote_volume, close, high, low, open, base_volume, closed]
      return norm(await getJson<string[][]>(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${base}_USDT&interval=1h&limit=200`, o), 0, 2, 1);
    case "bg": {
      // [ts, open, high, low, close, baseVol, usdtVol, quoteVol]
      const d = await getJson<{ data: string[][] }>(`https://api.bitget.com/api/v2/spot/market/candles?symbol=${base}USDT&granularity=1h&limit=200`, o);
      return norm(d.data, 0, 4, 6);
    }
    case "kc": {
      // [time(s), open, close, high, low, volume, turnover]
      const end = Math.floor(Date.now() / 1000);
      const d = await getJson<{ data: string[][] }>(
        `https://api.kucoin.com/api/v1/market/candles?type=1hour&symbol=${base}-USDT&startAt=${end - 200 * 3600}&endAt=${end}`,
        o,
      );
      return norm(d.data, 0, 2, 6);
    }
  }
}

/** % change over the last `h` hours from hourly closes, or null. */
export function changeOver(c: number[], h: number): number | null {
  if (c.length <= h) return null;
  const a = c[c.length - 1 - h];
  const b = c[c.length - 1];
  return a > 0 ? Math.round(((b - a) / a) * 10_000) / 100 : null;
}

/** Per-exchange politeness: [concurrency, min gap between request starts in ms]. */
export const LIMITS: Record<Ticker["ex"], [number, number]> = {
  bn: [8, 60], // 6000 weight/min, klines = 2
  okx: [4, 110], // 40 req / 2 s
  gate: [6, 70], // 200 req / 10 s
  mexc: [6, 80],
  bg: [12, 55], // 20 req / s
  kc: [4, 130],
};
