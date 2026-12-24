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
  ub1?: number; // unique buyers 1h
  us1?: number; // unique sellers 1h
  sc: number;
  sig: Signal;
  why: string[];
  risk: string[];
  at?: number; // when this row was read (ms); part of the pools is re-read only every second run
}

/** One token in smart.json: who bought and who sold in the last hour (trades >= info.minUsd). */
export interface FlowRow {
  id: string; // network:poolAddress
  ch: string;
  pool: string;
  tok: string;
  s: string;
  n: string;
  p: number;
  c1?: number | null;
  c6?: number | null;
  c24?: number | null;
  v24?: number | null;
  liq?: number | null;
  mc?: number | null;
  age?: number | null;
  ub: number; // unique buyers 1h, all sizes
  us: number; // unique sellers 1h, all sizes
  min: number; // minutes the sampled trades cover (60 = the full hour)
  wb: number; // big wallets that were net buyers
  ws: number; // big wallets that were net sellers
  bu: number; // USD bought by big wallets
  su: number; // USD sold by big wallets
  sb: number; // smart wallets, net buyers
  ss: number; // smart wallets, net sellers
  kb: number; // KOL wallets, net buyers
  ks: number; // KOL wallets, net sellers
  kol?: string[]; // names of KOLs seen: "+Name" bought, "-Name" sold
  top: number; // share (0..1) of the biggest buyer in all big buys
  sc: number;
  why: string[];
  risk: string[];
}

export interface FlowInfo {
  minUsd: number;
  smart: number; // wallets that currently qualify as smart
  tracked: number; // wallets in the ledger
  since: number; // when the ledger started (ms)
  kols: number; // wallets in config/kol.json
}

/** One buy signal, kept in signals.json so its result can be checked 24h later. */
export interface SignalRow {
  id: string; // coin id or network:pool
  kind: "cex" | "dex";
  s: string;
  n: string;
  ch?: string;
  pool?: string;
  tok?: string;
  q?: string;
  ex?: string;
  t: number; // first given at (ms)
  p0: number; // price then
  b0?: number; // BTC price then
  sc: number;
  why: string[];
  p1?: number; // price ~24h later
  b1?: number; // BTC price ~24h later
  t1?: number; // when the result was taken
  miss?: boolean; // no result: the price could not be found in time
}

/** Current market numbers next to an active signal. */
export interface ActiveSignal extends SignalRow {
  p: number;
  c1?: number | null;
  c24?: number | null;
  v?: number | null;
  mc?: number | null;
  liq?: number | null;
  flow?: Pick<FlowRow, "wb" | "ws" | "sb" | "ss" | "kb" | "ks">;
}

export interface SignalStats {
  n: number; // finished signals
  up: number; // how many were higher after 24h
  med: number | null; // median % change
  beat: number; // how many did better than BTC
  miss: number;
}

export interface SignalFile {
  v: 1;
  t: number;
  active: ActiveSignal[];
  history: SignalRow[];
  stats: Record<"cex" | "dex", SignalStats>;
}

export interface DataFile<T> {
  v: 1;
  t: number; // generated at (ms)
  rows: T[];
  info?: Record<string, unknown>;
}
