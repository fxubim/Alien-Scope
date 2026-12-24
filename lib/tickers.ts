import { getJson } from "./http";

/** Live 24h ticker for one base symbol on its most liquid USDT market. */
export interface Ticker {
  ex: "bn" | "okx" | "gate" | "mexc" | "bg" | "kc";
  p: number; // last price
  c24: number | null; // % change 24h
  qv: number; // 24h quote (USDT) volume
}

type Map = Record<string, Ticker>;
const num = (x: unknown) => {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
};

function keepBusiest(m: Map, base: string, t: Ticker) {
  if (!base || t.p <= 0) return;
  const cur = m[base];
  if (!cur || cur.qv < t.qv) m[base] = t;
}

// Leveraged tokens (BTC3L, BTCUP) are not real coins. A word at the end only counts when the rest is a coin too: SYRUP is real.
const LEVERAGED = /[235][LS]$/;
const LEVERAGED_WORD = /(UP|DOWN|BULL|BEAR)$/;

/** `skip` leaves a pair out before the busiest exchange per symbol is chosen. */
export async function fetchAllTickers(timeoutMs = 12_000, skip?: (ex: Ticker["ex"], base: string) => boolean): Promise<{ m: Map; ok: string[] }> {
  const m: Map = {};
  const put = (base: string, t: Ticker) => {
    if (!skip?.(t.ex, base)) keepBusiest(m, base, t);
  };
  const ok: string[] = [];
  const jobs = [
    getJson<any[]>("https://data-api.binance.vision/api/v3/ticker/24hr", { timeoutMs, retries: 1 }).then((d) => {
      // Binance keeps sending delisted pairs (XMR, MKR) with their last price: live ones traded within the hour
      for (const t of d)
        if (t.symbol.endsWith("USDT") && t.closeTime > Date.now() - 3_600_000)
          put(t.symbol.slice(0, -4), { ex: "bn", p: num(t.lastPrice), c24: num(t.priceChangePercent), qv: num(t.quoteVolume) });
      ok.push("bn");
    }),
    getJson<any>("https://www.okx.com/api/v5/market/tickers?instType=SPOT", { timeoutMs, retries: 1 }).then((d) => {
      for (const t of d.data ?? [])
        if (t.instId.endsWith("-USDT")) {
          const p = num(t.last);
          const o = num(t.open24h);
          // for SPOT, volCcy24h is the 24h volume in the quote currency (USDT)
          put(t.instId.split("-")[0], { ex: "okx", p, c24: o ? ((p - o) / o) * 100 : null, qv: num(t.volCcy24h) });
        }
      ok.push("okx");
    }),
    getJson<any[]>("https://api.gateio.ws/api/v4/spot/tickers", { timeoutMs, retries: 1 }).then((d) => {
      for (const t of d)
        if (t.currency_pair.endsWith("_USDT"))
          put(t.currency_pair.slice(0, -5), { ex: "gate", p: num(t.last), c24: num(t.change_percentage), qv: num(t.quote_volume) });
      ok.push("gate");
    }),
    getJson<any[]>("https://api.mexc.com/api/v3/ticker/24hr", { timeoutMs, retries: 1 }).then((d) => {
      for (const t of d)
        if (t.symbol.endsWith("USDT"))
          put(t.symbol.slice(0, -4), { ex: "mexc", p: num(t.lastPrice), c24: num(t.priceChangePercent) * 100, qv: num(t.quoteVolume) });
      ok.push("mexc");
    }),
    getJson<any>("https://api.bitget.com/api/v2/spot/market/tickers", { timeoutMs, retries: 1 }).then((d) => {
      for (const t of d.data ?? [])
        if (t.symbol.endsWith("USDT"))
          put(t.symbol.slice(0, -4), { ex: "bg", p: num(t.lastPr), c24: num(t.change24h) * 100, qv: num(t.quoteVolume) });
      ok.push("bg");
    }),
    getJson<any>("https://api.kucoin.com/api/v1/market/allTickers", { timeoutMs, retries: 1 }).then((d) => {
      for (const t of d.data?.ticker ?? [])
        if (t.symbol.endsWith("-USDT"))
          put(t.symbol.slice(0, -5), { ex: "kc", p: num(t.last), c24: num(t.changeRate) * 100, qv: num(t.volValue) });
      ok.push("kc");
    }),
  ];
  await Promise.allSettled(jobs);
  for (const k of Object.keys(m)) if (k.length > 4 && (LEVERAGED.test(k) || (LEVERAGED_WORD.test(k) && m[k.replace(LEVERAGED_WORD, "")]))) delete m[k];
  return { m, ok };
}
