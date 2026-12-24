import { expect, it } from "vitest";
import { cexOk, CHECK_AFTER, dexOk, pickSignals, statsOf, updateHistory } from "./signals";
import type { CoinRow, FlowRow, SignalRow } from "./types";

const H = 3_600_000;
const pick = { id: "btc2", kind: "cex" as const, s: "B", n: "B", sc: 3, why: [] };

it("logs a coin once per 24h, then takes the result against BTC", () => {
  let h: SignalRow[] = updateHistory([], [pick], () => 10, 100, 0);
  h = updateHistory(h, [pick], () => 11, 100, H);
  expect(h).toHaveLength(1);
  h = updateHistory(h, [], () => 12, 110, CHECK_AFTER);
  expect(h[0]).toMatchObject({ p0: 10, p1: 12, b0: 100, b1: 110 });
  expect(statsOf(h, "cex")).toEqual({ n: 1, up: 1, med: 20, beat: 1, miss: 0 });
  h = updateHistory(h, [pick], () => 12, 110, CHECK_AFTER + H);
  expect(h).toHaveLength(2);
});

it("counts a coin whose price vanished as missing, after a grace period", () => {
  let h = updateHistory([], [pick], () => 10, 100, 0);
  h = updateHistory(h, [], () => undefined, 100, 25 * H);
  expect(h[0].miss).toBeUndefined();
  h = updateHistory(h, [], () => undefined, 100, 30 * H);
  expect(statsOf(h, "cex")).toMatchObject({ n: 0, miss: 1 });
});

it("does not book a price from days later as the 24h result", () => {
  const h = updateHistory(updateHistory([], [pick], () => 10, 100, 0), [], () => 20, 100, 72 * H);
  expect(statsOf(h, "cex")).toMatchObject({ n: 0, miss: 1 });
});

it("filters out overheated coins and one-wallet tokens", () => {
  const c = { src: "k", sig: 1, why: ["up"], v: 2e6, mc: 5e7, rsi: 60, c24: 5, c7: 10 } as CoinRow;
  expect(cexOk(c)).toBe(true);
  expect(cexOk({ ...c, c24: 40 })).toBe(false);
  expect(cexOk({ ...c, why: ["rsi:25"] })).toBe(false);
  const d = { sc: 5, risk: [] as string[], liq: 9e4, v24: 2e5, wb: 9, ws: 2, bu: 9000, su: 100, us: 20, top: 0.2, c1: 4, c24: 20 } as FlowRow;
  expect(dexOk(d)).toBe(true);
  expect(dexOk({ ...d, top: 0.7 })).toBe(false);
  expect(dexOk({ ...d, risk: ["new"] })).toBe(false);
});

it("never signals shares, funds, gold or wrapped coins, on exchanges or DEXs", () => {
  const c = (s: string, n: string, mc = 5e7) => ({ id: n, s, n, src: "k", sig: 1, why: ["up"], v: 2e6, mc, rsi: 60, c24: 5, c7: 10 }) as unknown as CoinRow;
  const d = (s: string) => ({ id: s, ch: "base", pool: s, tok: s, s, n: `${s} / USDC`, sc: 5, why: [], risk: [], liq: 9e4, v24: 2e5, wb: 9, ws: 2, bu: 9000, su: 100, us: 20, top: 0.2, c1: 4, c24: 20 }) as unknown as FlowRow;
  const coins = [
    c("AAVE", "Aave"),
    c("ONDO", "Ondo"),
    c("GOOGLB", "Alphabet (bStocks Tokenized Stock)"),
    c("BLKGRWON", "Ondo High Growth Powered by BlackRock"),
    c("XAUT", "Tether Gold"),
    c("WBETH", "Wrapped Beacon ETH"),
    c("NVDAC", "NVIDIA (Coinbase Tokenized Stock)"),
    c("O", "Realty Income xStock", 1e6),
    c("O", "O", 3e7),
  ];
  const got = pickSignals(coins, [d("NVDAc"), d("hSOL"), d("O"), d("ARK"), d("ONDO")]);
  expect(got.filter((x) => x.kind === "cex").map((x) => x.n).sort()).toEqual(["Aave", "O", "Ondo"]);
  expect(got.filter((x) => x.kind === "dex").map((x) => x.s).sort()).toEqual(["ARK", "O", "ONDO"]);
});

it("counts two pools of one token as one signal", () => {
  const p = (id: string) => ({ ...pick, id, kind: "dex" as const, ch: "solana", tok: "T" });
  const h = updateHistory(updateHistory([], [p("a")], () => 1, 100, 0), [p("b")], () => 1, 100, H);
  expect(h).toHaveLength(1);
});
