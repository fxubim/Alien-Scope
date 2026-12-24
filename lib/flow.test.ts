import { describe, expect, it } from "vitest";
import { addTrades, BOT_TRADES, countFlow, HOUR, isBot, isMajor, isSmart, type Ledger, pickPools, pruneLedger, scoreFlow, type Trade } from "./flow";
import { reasonText } from "./reasons";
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
  it("sees a bot whose hour of trades is spread over several runs, without booking a trade twice", () => {
    const l: Ledger = {};
    const all = Array.from({ length: BOT_TRADES }, (_, i) => tr("w", "b", 400, 1, 50 - i * 2));
    const cut = all[14].t;
    addTrades(l, "A", all.slice(0, 15));
    expect(isBot(l.w)).toBe(false);
    addTrades(l, "A", all, cut);
    expect(isBot(l.w)).toBe(true);
    expect(l.w.A[0]).toBe(BOT_TRADES);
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

it("pickPools reserves places for quieter chains, first in line", () => {
  const row = (id: string, ch: string, v1: number) => ({ id, ch, tok: id, s: id, why: [], liq: 1e6, v1, ub1: 50, us1: 50 }) as unknown as DexRow;
  const busy = Array.from({ length: 20 }, (_, i) => row(`s${i}`, "solana", 1e7 - i));
  const got = pickPools([...busy, row("e1", "eth", 3e4), row("e2", "eth", 2e4), row("e3", "eth", 1e4)], 10, 10).map((x) => x.id);
  expect(got).toHaveLength(10);
  expect(got.slice(0, 4).sort()).toEqual(["e1", "e2", "s0", "s1"]);
});
it("knows bridged versions of the majors", () => {
  for (const s of ["BTC.b", "WETH.e", "cirBTC"]) expect(isMajor(s)).toBe(true);
});
it("says how many minutes the wallet counts cover", () => {
  const f = { min: 28, wb: 8, ws: 2, bu: 9000, su: 1000, sb: 0, ss: 0, kb: 0, ks: 0, top: 0.1, ub: 0, us: 0, c1: null, c6: null };
  const why = scoreFlow(f).why[0];
  expect(why).toBe("wal+:8/2/28");
  expect(reasonText(why)).toBe("8 dompet besar beli, 2 jual (28 menit)");
  expect(reasonText("wal+:8/2/60")).toBe("8 dompet besar beli, 2 jual (1 jam)");
});
