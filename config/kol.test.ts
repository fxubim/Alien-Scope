import { expect, it } from "vitest";
import kol from "./kol.json";

it("lists every KOL wallet once, with a valid address and two different sites as source", () => {
  const seen = new Set(kol.wallets.map((k) => `${k.chain}:${k.address}`));
  expect(seen.size).toBe(kol.wallets.length);
  for (const k of kol.wallets) {
    expect(k.address, k.name).toMatch(k.chain === "solana" ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ : /^0x[0-9a-fA-F]{40}$/);
    expect(new Set(k.sources.map((s) => new URL(s).hostname)).size, k.name).toBeGreaterThanOrEqual(2);
  }
});
