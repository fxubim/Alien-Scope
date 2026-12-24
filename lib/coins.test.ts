import { expect, it } from "vitest";
import { isLight, lightCoins, outdated } from "./coins";

const row = (id: string, x: object) => ({ id, s: id, n: id, p: 1, sc: 0, why: ["data"], sig: null, ...x });

it("keeps the coins the table shows by default and counts the rest", () => {
  const rows = [row("buy", { sig: 1, why: ["up"] }), row("flat", { sig: 0, why: [] }), row("usd", { why: ["stable"] }), row("busy", { v: 2e6 }), row("quiet", { v: 500 }), row("empty", {})];
  const f = JSON.parse(lightCoins(JSON.stringify({ v: 1, t: 5, rows, info: { k: 2 } }))!);
  expect(f.rows.map((r: { id: string }) => r.id)).toEqual(["buy", "flat", "usd", "busy"]);
  expect(f).toMatchObject({ t: 5, info: { k: 2, total: 6, quiet: 2 } });
  expect(isLight(f)).toBe(true);
  expect(isLight({ v: 1, t: 5, rows: [], info: { k: 2 } })).toBe(false);
});

it("gives null for a broken file", () => expect(lightCoins("{oops")).toBeNull());

it("asks for a file again until the page has the robot's newest one", () => {
  const meta = { t: 1000, c: 990, d: 600 };
  expect(outdated(null, meta, "c")).toBe(true);
  expect(outdated(100, meta, "c")).toBe(true); // the CDN still gave the previous file
  expect(outdated(990, meta, "c")).toBe(false);
  expect(outdated(600, meta, "d")).toBe(false);
  expect(outdated(2000, meta, "c")).toBe(false); // meta itself can lag behind
});
