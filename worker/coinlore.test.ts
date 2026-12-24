import { expect, it } from "vitest";
import type { CoinRow } from "../lib/types";
import { applyLore, samePrice, type Fresh } from "./coinlore";

const row = (x: Partial<CoinRow>) => ({ id: "a", s: "A", n: "A", rk: 13, p: 0.05, c1: 0, c24: 1, c7: 2, v: 355e6, mc: 8e9, src: "k", sc: 0, sig: 0, why: [], rsi: null, ...x }) as CoinRow;
const lore = (x: Partial<Fresh>): Fresh => ({ nameid: "a", s: "A", n: "A", rk: 3765, p: 0.051, c1: 0.5, c24: 3, c7: 4, mc: 1e6, v: 300e6, ...x });

it("takes a fresh price but never the CoinLore rank, volume or supply", () => {
  const r = row({});
  expect(applyLore(r, lore({}), false)).toBe(true);
  expect(r).toMatchObject({ p: 0.051, c24: 3, rk: 13, v: 355e6, mc: 8.16e9 });
});

it("ignores CoinLore when it barely sees the coin trading (DOGE: volume 0)", () => {
  const r = row({});
  expect(applyLore(r, lore({ v: 0 }), false)).toBe(false);
  expect(r).toEqual(row({}));
});

it("ignores another coin that shares the ticker (JUP: price 1300 times lower)", () => {
  const r = row({ p: 0.192, v: 29e6 });
  expect(applyLore(r, lore({ p: 0.000147, v: 29e6 }), false)).toBe(false);
  expect(r.p).toBe(0.192);
});

it("uses the CoinLore volume once the CoinGecko page is old", () => {
  const r = row({});
  applyLore(r, lore({}), true);
  expect(r.v).toBe(300e6);
});

it("compares prices in both directions", () => {
  expect(samePrice(1, 1.4)).toBe(true);
  expect(samePrice(1.4, 1)).toBe(true);
  expect(samePrice(1, 1.6)).toBe(false);
  expect(samePrice(1.6, 1)).toBe(false);
});
