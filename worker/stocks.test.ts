import { expect, it } from "vitest";
import { isBitgetShare, looksLikeShare } from "./stocks";

const shares = new Set(["NVDA", "MU", "DO"]);

it("drops Bitget share tokens but not coins that start with R", () => {
  expect(isBitgetShare("bg", "RNVDA", shares)).toBe(true);
  expect(isBitgetShare("bg", "RENDER", shares)).toBe(false);
  expect(isBitgetShare("bn", "RNVDA", shares)).toBe(false);
});

it("recognises how other exchanges name shares", () => {
  expect(looksLikeShare("okx", "XNVDA", shares)).toBe(true);
  expect(looksLikeShare("gate", "NVDAG", shares)).toBe(true);
  expect(looksLikeShare("mexc", "NVDAON", shares)).toBe(true);
  expect(looksLikeShare("gate", "MU3L", shares)).toBe(true);
  expect(looksLikeShare("okx", "STETH", shares)).toBe(false);
  expect(looksLikeShare("mexc", "DOG", shares)).toBe(false);
});
