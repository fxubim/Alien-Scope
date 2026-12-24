import type { CoinRow } from "./types";

/**
 * Tokens whose price follows something that is not a crypto project: shares, ETFs, funds, metals,
 * and wrapped or staked copies of a bigger coin. They stay in the tables but never become a signal.
 */
const NOT_CRYPTO = /\b[abrx]stocks?\b|tokeni[sz]ed|robinhood token|prestocks?\b|backpack securities|private market note|\betf\b|\bst0x\b|^(ondo|backed) [^/]/i;
const COPY = /\b(wrapped|staked)\b/i;
const METALS = new Set(["XAUT", "PAXG", "XAUM", "KAU", "KAG", "XGZ", "XAGM"]);
/** hSOL, wstETH, cbBTC, JitoSOL: small letters in front of a big coin. */
const COPY_SYMBOL = /^[A-Za-z]{0,5}[a-z](SOL|ETH|BTC|BNB|AVAX|SUI|TRX)$/;

export const isPegged = (s: string, n: string) => NOT_CRYPTO.test(n) || COPY.test(n) || METALS.has(s.toUpperCase()) || COPY_SYMBOL.test(s);

/**
 * Tickers that mainly mean a share or fund (NVDAC, SPCX, OPENAI), in capitals. DEX pools have no full name,
 * so they are matched by ticker. A ticker is left out when the biggest coin using it is a real crypto coin.
 */
export function stockTickers(coins: Pick<CoinRow, "s" | "n" | "mc">[]): Set<string> {
  const best = new Map<string, { mc: number; stock: boolean }>();
  for (const c of coins) {
    const k = c.s.toUpperCase();
    const mc = c.mc ?? 0;
    const cur = best.get(k);
    if (!cur || mc > cur.mc) best.set(k, { mc, stock: NOT_CRYPTO.test(c.n) });
  }
  return new Set([...best].filter(([, b]) => b.stock).map(([k]) => k));
}
