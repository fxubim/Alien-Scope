import { describe, expect, it } from "vitest";
import { changeOver } from "./klines";

describe("changeOver", () => {
  it("computes % change over the last h candles", () => {
    expect(changeOver([100, 110, 121], 1)).toBe(10);
    expect(changeOver([100, 110, 121], 2)).toBe(21);
  });
  it("is null when the series is too short", () => {
    expect(changeOver([1, 2], 5)).toBeNull();
  });
});
