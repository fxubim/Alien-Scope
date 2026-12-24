import { afterEach, expect, it, vi } from "vitest";
import { fetchAllTickers } from "./tickers";

afterEach(() => vi.unstubAllGlobals());

it("ignores delisted Binance pairs, so another exchange can give the price", async () => {
  const pair = (symbol: string, lastPrice: string, closeTime: number) => ({ symbol, lastPrice, priceChangePercent: "0", quoteVolume: "9000000", closeTime });
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const u = String(url);
    if (u.includes("binance")) return Response.json([pair("XMRUSDT", "118.7", Date.now() - 200 * 3_600_000), pair("BTCUSDT", "47000", Date.now())]);
    if (u.includes("mexc")) return Response.json([{ symbol: "XMRUSDT", lastPrice: "373", priceChangePercent: "0", quoteVolume: "5000" }]);
    return Response.json({ data: [] });
  });
  const { m } = await fetchAllTickers(1000);
  expect(m.BTC.ex).toBe("bn");
  expect(m.XMR).toMatchObject({ ex: "mexc", p: 373 });
});

it("keeps real coins that only look like leveraged tokens (SYRUP), and drops the leveraged ones", async () => {
  const t = (symbol: string) => ({ symbol, lastPrice: "1", priceChangePercent: "0", quoteVolume: "5000" });
  vi.stubGlobal("fetch", async (url: string | URL) =>
    Response.json(String(url).includes("mexc") ? ["BTCUSDT", "BTCUPUSDT", "BTC3LUSDT", "NVDA3SUSDT", "SYRUPUSDT"].map(t) : { data: [] }),
  );
  expect(Object.keys((await fetchAllTickers(1000)).m).sort()).toEqual(["BTC", "SYRUP"]);
});
