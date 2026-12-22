// Jalankan: node --test narasi-solana/test/narrative.check.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, discover, measure, risks, safeUrl, sourceKey, statusOf, terms, themeOf, toCoin } from "../engine/narrative.js";

const NOW = 1_797_958_000_000, MIN = 60_000;
let k = 0;
const coin = (o = {}) => ({ id: "c" + ++k, n: "X", s: "X", dev: "d" + k, t: NOW - 5 * MIN, up: NOW, mc: 5000, liq: 5000, h: 5, tr5: 0, tr1: 0, bv5: 0, sv5: 0, v1: 0, tw: null, web: null, dm: 0, top: null, ...o });
const cover = (from, to = 0) => new Set(Array.from({ length: from - to + 1 }, (_, i) => Math.floor(NOW / MIN) - to - i));

test("terms membuang kata umum dan menyatukan jamak", () => {
  assert.deepEqual(terms("The Silk Roads Coin", "$SILK"), ["silk", "road"]);
  assert.deepEqual(terms("Trump's Party", "Xmas Rave"), ["trump", "party", "xmas", "rave"]);
});
test("themeOf: kata utuh tidak cocok di tengah kata lain", () => {
  assert.equal(themeOf("Catalyst", "CTL"), null);
  assert.equal(themeOf("Rain", "RAIN"), null);
  assert.equal(themeOf("Cat Pilot", "CP"), "kucing");
  assert.equal(themeOf("grinchpolarbear", "GPB"), "natal");
  assert.equal(themeOf("小狗", "小狗"), "asia");
});
test("sourceKey hanya mengenali unggahan, bukan profil", () => {
  assert.equal(sourceKey("https://twitter.com/a/status/123?s=20"), "x/123");
  assert.equal(sourceKey("https://x.com/solana"), null);
  assert.equal(sourceKey("https://www.tiktok.com/@a/video/99"), "tt/99");
});
test("safeUrl menolak skema berbahaya", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("http://a.com"), null);
  assert.equal(safeUrl("https://a.com/x"), "https://a.com/x");
});
test("discover butuh pembuat berbeda", () => {
  assert.equal(discover([1, 2, 3, 4].map(() => coin({ n: "Zorblax", dev: "sama" }))).length, 0);
  const g = discover([1, 2, 3].map(() => coin({ n: "Zorblax" })));
  assert.equal(g.length, 1);
  assert.equal(g[0].label, "Zorblax");
});
test("discover menggabungkan kata kembar dan sumber bersama", () => {
  const tw = "https://x.com/a/status/55";
  const g = discover([1, 2, 3].map(() => coin({ n: "Silk Road", tw })));
  assert.equal(g.length, 1);
  assert.equal(g[0].label, "Silk Road");
  assert.equal(g[0].source.url, tw);
  assert.equal(g[0].source.n, 3);
});
test("discover tidak menampilkan narasi bernama sama dua kali", () => {
  const tw = "https://x.com/a/status/88";
  const cs = [...Array(12)].map((_, i) => coin({ n: "Miso", s: "MISO", tw: i < 4 ? tw : null }));
  const g = discover(cs);
  assert.equal(g.length, 1);
  assert.equal(g[0].coins.length, 12);
  assert.equal(g[0].source.n, 4);
});
test("tema yang isinya sama dengan kelompok khusus disembunyikan", () => {
  const r = analyze([1, 2, 3].map(() => coin({ n: "Cat", s: "CAT" })), cover(69), NOW);
  assert.deepEqual(r.list.map((x) => x.kind), ["baru"]);
});
test("discover menemukan sumber sama walau nama berbeda", () => {
  const tw = "https://x.com/a/status/77";
  const g = discover([coin({ n: "Alfa", tw }), coin({ n: "Beta", tw }), coin({ n: "Gama", tw })]);
  assert.equal(g.length, 1);
  assert.equal(g[0].key, "s:x/77");
});
test("measure: lonjakan peluncuran terbaca, menit tak terpantau tidak dihitung", () => {
  const cs = [...Array(8)].map(() => coin()).concat([...Array(5)].map((_, i) => coin({ t: NOW - (15 + i * 10) * MIN })));
  const a = measure(cs, cover(69), NOW);
  assert.equal(a.launches, 8);
  assert.equal(a.before, 5);
  assert.ok(a.ratio > 7 && a.ratio < 11, String(a.ratio));
  assert.ok(a.parts.luncur > 0.9);
  const b = measure(cs, cover(9), NOW);
  assert.equal(b.warm, false);
  assert.equal(b.ratio, null);
  assert.equal(b.parts.luncur, null);
});
test("measure: laju stabil tidak dianggap naik", () => {
  const cs = [...Array(35)].map((_, i) => coin({ t: NOW - i * 2 * MIN }));
  assert.ok(measure(cs, cover(69), NOW).parts.luncur < 0.1);
});
test("measure: volume koin berumur 30 menit dibanding rata-rata umurnya sendiri", () => {
  const c = coin({ t: NOW - 30 * MIN, v1: 6000, bv5: 500, sv5: 500 });
  assert.ok(Math.abs(measure([c], cover(69), NOW).volX - 1) < 0.01);
});
test("narasi yang sudah besar kalah sinyal dari yang masih kecil", () => {
  const small = measure([...Array(6)].map(() => coin({ tr5: 30, tr1: 40, bv5: 300, sv5: 100 })), cover(69), NOW);
  const big = measure([...Array(6)].map(() => coin({ tr5: 30, tr1: 2000, bv5: 300, sv5: 100, mc: 9e6 })), cover(69), NOW);
  assert.equal(small.heat, big.heat);
  assert.ok(small.signal > big.signal);
  assert.equal(statusOf(big), "viral");
});
test("analyze: rumah koin memilih kelompok spesifik, kunci stabil", () => {
  const cs = [1, 2, 3].map(() => coin({ n: "Zorblax Cat", s: "ZRB" }));
  const r = analyze(cs, cover(69), NOW);
  const z = r.list.find((x) => x.kind === "baru");
  assert.equal(r.home[cs[0].id], z.key);
  assert.equal(z.theme, "Kucing");
  const r2 = analyze(cs, cover(69), NOW, { prev: new Map([["t:lama", new Set(cs.map((c) => c.id))]]) });
  assert.ok(r2.list.some((x) => x.key === "t:lama"));
});
test("toCoin dan risks", () => {
  assert.equal(toCoin({ id: "a" }, NOW), null);
  const c = toCoin({ id: "a", name: "A", symbol: "A", twitter: "javascript:1", firstPool: { createdAt: "2026-12-22T16:49:47Z" }, liquidity: 900, audit: { mintAuthorityDisabled: false, devMints: 124, topHoldersPercentage: 50.8 } }, NOW);
  assert.equal(c.tw, null);
  assert.equal(risks(c).length, 4);
});
