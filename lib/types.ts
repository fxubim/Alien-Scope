/** Signal: 2 Strong Buy, 1 Buy, 0 Neutral, -1 Sell, -2 Strong Sell, null = not enough data. */
export type Signal = -2 | -1 | 0 | 1 | 2 | null;

export interface Analysis {
  score: number;
  sig: Signal;
  /** Reason codes, translated in the UI (see lib/reasons.ts). */
  why: string[];
  rsi: number | null;
}

/** One coin row in coins.json (short keys keep 10k rows small). */
export interface CoinRow {
  id: string; // coingecko id, or "x:SYMBOL" for exchange-only coins
  s: string; // symbol (upper case)
  n: string; // name
  img?: string; // coingecko image path after /coins/images/
  rk?: number; // market cap rank
  p: number; // price usd
  c1?: number | null; // % 1h
  c24?: number | null; // % 24h
  c7?: number | null; // % 7d
  v?: number | null; // volume 24h usd
  mc?: number | null; // market cap usd
  q?: string; // exchange symbol used for live prices (BTC)
  ex?: string; // exchange used for candles: bn | okx | gate | mexc
  src: "k" | "s" | "-"; // k = 1h candles, s = 7d sparkline, - = none
  sc: number;
  sig: Signal;
  why: string[];
  rsi: number | null;
}

export interface DexRow {
  id: string; // network:poolAddress
  ch: string; // network id (geckoterminal)
  pool: string;
  tok?: string; // base token address
  s: string;
  n: string;
  p: number;
  c5m?: number | null;
  c1?: number | null;
  c6?: number | null;
  c24?: number | null;
  v24?: number | null;
  v1?: number | null;
  liq?: number | null;
  mc?: number | null;
  age?: number | null; // hours since pool created
  b1?: number;
  s1?: number;
  b24?: number;
  s24?: number;
  sc: number;
  sig: Signal;
  why: string[];
  risk: string[];
}

export interface DataFile<T> {
  v: 1;
  t: number; // generated at (ms)
  rows: T[];
  info?: Record<string, unknown>;
}
