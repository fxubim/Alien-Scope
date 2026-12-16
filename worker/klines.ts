import { getJson } from "../lib/http";
import type { Ticker } from "../lib/tickers";

export interface Candles {
  c: number[]; // closes, oldest first
  qv: number[]; // quote volume per candle
}

const n = Number;

/** 200 x 1h candles for `base`/USDT on exchange `ex`, normalised oldest-first. */
export async function fetchKlines(ex: Ticker["ex"], base: string): Promise<Candles> {
  const o = { timeoutMs: 12_000, retries: 2, backoff429Ms: 10_000 };
  switch (ex) {
    case "bn":
    case "mexc": {
      const url =
        ex === "bn"
          ? `https://data-api.binance.vision/api/v3/klines?symbol=${base}USDT&interval=1h&limit=200`
          : `https://api.mexc.com/api/v3/klines?symbol=${base}USDT&interval=60m&limit=200`;
      const d = await getJson<any[][]>(url, o);
      return { c: d.map((k) => n(k[4])), qv: d.map((k) => n(k[7])) };
    }
    case "okx": {
      const d = await getJson<{ data: string[][] }>(
        `https://www.okx.com/api/v5/market/candles?instId=${base}-USDT&bar=1H&limit=200`,
        o,
      );
      const rows = [...d.data].reverse(); // OKX returns newest first
      return { c: rows.map((k) => n(k[4])), qv: rows.map((k) => n(k[7])) };
    }
    case "gate": {
      // [t, quote_volume, close, high, low, open, base_volume, closed]
      const d = await getJson<string[][]>(
        `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${base}_USDT&interval=1h&limit=200`,
        o,
      );
      return { c: d.map((k) => n(k[2])), qv: d.map((k) => n(k[1])) };
    }
  }
}

/** Per-exchange politeness: [concurrency, min gap between request starts in ms]. */
export const LIMITS: Record<Ticker["ex"], [number, number]> = {
  bn: [8, 60], // 6000 weight/min, klines = 2
  okx: [4, 110], // 40 req / 2 s
  gate: [6, 70], // 200 req / 10 s
  mexc: [6, 80],
};
