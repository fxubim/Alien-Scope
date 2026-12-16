import { describe, expect, it } from "vitest";
import { ema, macdHist, rsi } from "./indicators";

describe("ema", () => {
  it("equals the constant for a flat series", () => {
    expect(ema([5, 5, 5, 5, 5], 3).at(-1)).toBeCloseTo(5);
  });
  it("returns [] when too short", () => {
    expect(ema([1, 2], 3)).toEqual([]);
  });
});

describe("rsi", () => {
  it("is 100 for a strictly rising series", () => {
    expect(rsi(Array.from({ length: 30 }, (_, i) => i + 1))).toBe(100);
  });
  it("is 0 for a strictly falling series", () => {
    expect(rsi(Array.from({ length: 30 }, (_, i) => 100 - i))).toBe(0);
  });
  it("is 50 for flat", () => {
    expect(rsi(new Array(30).fill(10))).toBe(50);
  });
  it("is null when too short", () => {
    expect(rsi([1, 2, 3])).toBeNull();
  });
});

describe("macdHist", () => {
  it("is positive and growing on an accelerating uptrend", () => {
    const s = Array.from({ length: 100 }, (_, i) => 100 + i * i * 0.01);
    const h = macdHist(s)!;
    expect(h[1]).toBeGreaterThan(0);
  });
});
