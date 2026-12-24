import { getJson } from "../lib/http";

/**
 * Exchanges now sell thousands of tokenized US shares next to crypto, and their API volume is often the
 * volume of the real share. Bitget writes them with a small r (rNVDA), which gives a list of share tickers.
 */
export async function fetchShares(): Promise<string[]> {
  const d = await getJson<{ data: { coin: string }[] }>("https://api.bitget.com/api/v2/spot/public/coins", { timeoutMs: 30_000, retries: 1 });
  return d.data.filter((c) => /^r[A-Z0-9]/.test(c.coin)).map((c) => c.coin.slice(1).toUpperCase());
}

/** Bitget pair that is a share, e.g. RNVDA. Certain, because one exchange cannot list two coins with one ticker. */
export const isBitgetShare = (ex: string, base: string, shares: Set<string>) => ex === "bg" && base[0] === "R" && shares.has(base.slice(1));

/**
 * Ticker that looks like a share on another exchange: XNVDA (OKX), NVDAG (Gate), NVDAON (Ondo), MU3L (leveraged).
 * A real coin can look like this too (DOG = DO + G), so use it only for tickers CoinGecko does not know.
 */
export function looksLikeShare(ex: string, base: string, shares: Set<string>): boolean {
  const root =
    /^(.+)[2-5][LS]$/.exec(base)?.[1] ?? (ex === "okx" ? /^X(.+)$/ : ex === "gate" ? /^(.+)G$/ : /^(.+)ON$/).exec(base)?.[1];
  return !!root && shares.has(root);
}
