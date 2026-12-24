import { afterEach, expect, it, vi } from "vitest";
import { getJson } from "./http";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("waits between tries, but not after the last one", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  const t0 = Date.now();
  const done = getJson("https://x", { retries: 1, backoff429Ms: 1000 }).catch((e: Error) => [e.message, Date.now() - t0]);
  await vi.runAllTimersAsync();
  expect(await done).toEqual(["HTTP 429 https://x", 1000]);
  expect(fetch).toHaveBeenCalledTimes(2);
});
