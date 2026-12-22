import { expect, it } from "vitest";
import type { DexRow } from "../lib/types";
import { dexUrls, keepRecent, NETWORKS } from "./dex";

it("reads every list within two runs, and page 1 of every chain each run", () => {
  const [a, b] = [dexUrls(0), dexUrls(1)].map((u) => u.map(([, url]) => url));
  expect(a).toHaveLength(26);
  expect(b).toHaveLength(26);
  expect(new Set([...a, ...b]).size).toBe(NETWORKS.length * 3 + 4);
  expect(a.filter((u) => u.endsWith("trending_pools?page=1"))).toHaveLength(NETWORKS.length);
});

it("keeps pools from the previous run until they are too old", () => {
  const row = (id: string, at?: number) => ({ id, at }) as DexRow;
  const now = 100 * 60_000;
  const got = keepRecent([row("a", now)], [row("a", now - 1), row("b", now - 20 * 60_000), row("c", now - 60 * 60_000), row("d")], now);
  expect(got.map((r) => r.id)).toEqual(["a", "b"]);
  expect(got[0].at).toBe(now);
});
