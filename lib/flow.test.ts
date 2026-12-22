import { describe, expect, it } from "vitest";
import { addTrades, BOT_TRADES, countFlow, HOUR, isBot, isSmart, type Ledger, pickPools, pruneLedger, scoreFlow, type Trade } from "./flow";
import type { DexRow } from "./types";

const now = 1_800_000_000_000;
const tr = (w: string, side: "b" | "s", usd: number, amt: number, minAgo = 5): Trade => ({ w, side, usd, amt, t: now - minAgo * 60_000 });
const no = () => false;
const none = () => undefined;

describe("ledger", () => {
  it("counts profit only for tokens the wallet was seen buying", () => {
    const l: Ledger = {};
    addTrades(l, "sol:A", [tr("w", "b", 1000, 100, 10), tr("w", "s", 1500, 200, 5), tr("x", "s", 5000, 10)]);
    expect(l.w["sol:A"][2]).toBeCloseTo(-250); // sold 200, only 100 known: 750 - 1000
    expect(l.x["sol:A"][2]).toBe(0);
  });
  it("splits cost on partial sells", () => {
    const l: Ledger = {};
    addTrades(l, "sol:A", [tr("w", "b", 1000, 100, 10), tr("w", "s", 1000, 50, 5)]);
    expect(l.w["sol:A"].slice(0, 4)).toEqual([50, 500, 500, 500]);
  });
  it("needs 3 closed tokens, wins and profit to be smart", () => {
    const l: Ledger = {};
    for (const k of ["A", "B"]) addTrades(l, k, [tr("w", "b", 1000, 10, 9), tr("w", "s", 1600, 10, 3)]);
    expect(isSmart(l.w)).toBe(false);
    addTrades(l, "C", [tr("w", "b", 1000, 10, 9), tr("w", "s", 900, 10, 3)]);
    expect(isSmart(l.w)).toBe(true); // 2 of 3 won, +1100
  });
  it("never calls a bot smart", () => {
    const l: Ledger = {};
    for (const k of ["A", "B", "C"]) addTrades(l, k, Array.from({ length: BOT_TRADES }, (_, i) => tr("w", i % 2 ? "s" : "b", i % 2 ? 900 : 400, 10, 30 - i)));
    expect(isBot(l.w)).toBe(true);
    expect(isSmart(l.w)).toBe(false);
  });
  it("prunes old positions and caps wallets", () => {
    const l: Ledger = { old: { A: [0, 0, 0, 0, now - 15 * 24 * HOUR, 1] }, one: { A: [0, 0, 0, 0, now, 1] }, two: { A: [0, 0, 0, 0, now - 1, 1], B: [0, 0, 0, 0, now - 1, 1] } };
    expect(Object.keys(pruneLedger(l, now, 1))).toEqual(["two"]);
  });
});

describe("countFlow", () => {
  it("counts each wallet once, on its net side, without bots or old trades", () => {
    const bot = Array.from({ length: BOT_TRADES }, () => tr("bot", "b", 400, 1));
    const f = countFlow([tr("a", "b", 900, 1), tr("a", "s", 400, 1), tr("b", "s", 500, 1), tr("c", "b", 700, 1, 90), ...bot], now, false, (w) => w === "a", no, (w) => (w === "b" ? "Budi" : undefined));
    expect(f).toMatchObject({ min: 60, wb: 1, ws: 1, bu: 900, su: 900, sb: 1, ss: 0, kb: 0, ks: 1, kol: ["-Budi"], top: 1 });
  });
  it("reports how many minutes a cut-off list covers", () => {
    expect(countFlow([tr("a", "b", 900, 1, 12)], now, true, no, no, none).min).toBe(12);
  });
});

it("scoreFlow is symmetric", () => {
  const base = { min: 60, top: 0.1, kol: undefined };
  const up = scoreFlow({ ...base, wb: 20, ws: 5, bu: 9000, su: 2000, sb: 2, ss: 0, kb: 1, ks: 0, ub: 100, us: 50, c1: 3, c6: 4 });
  const dn = scoreFlow({ ...base, wb: 5, ws: 20, bu: 2000, su: 9000, sb: 0, ss: 2, kb: 0, ks: 1, ub: 50, us: 100, c1: -3, c6: -4 });
  expect(up.sc).toBe(8);
  expect(dn.sc).toBe(-8);
});

it("pickPools keeps one pool per token and skips wrapped majors", () => {
  const r = (id: string, s: string, tok: string, v1: number) => ({ id, ch: "eth", s, tok, v1, liq: 50_000, ub1: 50, us1: 50, why: [] }) as unknown as DexRow;
  expect(pickPools([r("1", "WETH", "w", 9e6), r("2", "PEPE", "p", 1e5), r("3", "PEPE", "p", 9e5), r("4", "DOG", "d", 1e4)], 10).map((x) => x.id)).toEqual(["3", "4"]);
});
