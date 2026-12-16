import { describe, expect, it } from "vitest";
import { scoreCandles, scoreDex, toSignal } from "./score";

const up = Array.from({ length: 200 }, (_, i) => 100 * 1.002 ** i + Math.sin(i) * 0.3);
const down = Array.from({ length: 200 }, (_, i) => 100 * 0.998 ** i + Math.sin(i) * 0.3);

describe("toSignal", () => {
  it("maps score bands", () => {
    expect([5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5].map(toSignal)).toEqual([2, 2, 1, 1, 0, 0, 0, -1, -1, -2, -2]);
  });
});

describe("scoreCandles", () => {
  it("marks short series as not enough data", () => {
    expect(scoreCandles([1, 2, 3]).sig).toBeNull();
  });
  it("gives stablecoins no signal", () => {
    const a = scoreCandles(Array.from({ length: 200 }, (_, i) => 1 + Math.sin(i) * 0.001));
    expect(a.sig).toBeNull();
    expect(a.why).toEqual(["stable"]);
  });
  it("flags an uptrend", () => {
    const a = scoreCandles(up);
    expect(a.why).toContain("up");
  });
  it("gives a sell-side score to a steady downtrend", () => {
    const a = scoreCandles(down);
    expect(a.why).toContain("down");
    expect(a.score).toBeLessThan(0);
  });
  it("adds volume spike on rising price", () => {
    const vol = up.map((_, i) => (i >= 176 ? 500 : 100));
    expect(scoreCandles(up, vol).why.some((w) => w.startsWith("volup"))).toBe(true);
  });
});

describe("scoreDex", () => {
  it("scores heavy buying with momentum as buy", () => {
    const a = scoreDex({ b1: 80, s1: 20, c1: 5, c6: 10, c24: 20, v24: 200_000, liq: 100_000, ageH: 100 });
    expect(a.sig).toBe(2);
    expect(a.risk).toEqual([]);
  });
  it("caps tiny-liquidity pools at neutral and flags risk", () => {
    const a = scoreDex({ b1: 80, s1: 20, c1: 5, c6: 10, v24: 50_000, liq: 5_000, ageH: 2 });
    expect(a.sig).toBe(0);
    expect(a.risk).toEqual(expect.arrayContaining(["liq", "new"]));
  });
  it("treats a $1 pool as stablecoin", () => {
    expect(scoreDex({ p: 1.0, c24: 0.1, c6: 0, b1: 50, s1: 10, v24: 1e6, liq: 1e7 }).why).toEqual(["stable"]);
  });
  it("returns no signal without trades", () => {
    expect(scoreDex({ b1: 0, s1: 0, v24: 10, liq: 50_000 }).sig).toBeNull();
  });
});
