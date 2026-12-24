// Jalankan: node --test narasi-solana/test/narrative.check.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, discover, measure, risks, safeUrl, sourceKey, statusOf, terms, themeOf, toCoin, watchlist, followPicks, followLog, learn, rankZ, pickControl, report, cover as coverRun } from "../engine/narrative.js";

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
test("watchlist: yang aktif masuk, yang berbahaya atau tanpa narasi tidak", () => {
  const ok = { t: NOW - 10 * MIN, up: NOW, tr5: 100, bv5: 2000, sv5: 1000, liq: 5000, mc: 1e4, h: 100, mintOff: true, frzOff: true, pc5: 5, dm: 0, top: 10 };
  const good = coin(ok), risky = coin({ ...ok, dm: 90 });
  const bad = [{ frzOff: false }, { mintOff: false }, { liq: 500 }, { pc5: -60 }, { top: 98 }, { tr5: 3 }, { gone: true }, { up: NOW - 9 * MIN }, { t: NOW - 9 * 60 * MIN }].map((x) => coin({ ...ok, ...x }));
  const lone = coin(ok), all = [risky, good, ...bad, lone];
  const home = Object.fromEntries(all.filter((c) => c !== lone).map((c) => [c.id, "k"]));
  assert.deepEqual(watchlist(all, home, NOW).map((x) => x.c.id), [good.id, risky.id]);
});
test("followPicks dan report: hasil tiap menit dicatat sekali, koin mati ikut dihitung", () => {
  const a = coin({ id: "a", mc: 100, up: NOW, dmg: 2 }), b = coin({ id: "b", mc: 100, up: NOW, dmg: 0 });
  let p = followPicks([], [a, b], () => null, NOW);
  const at = (min, ma, mb) => (p = followPicks(p, [], (id) => ({ mc: id === "a" ? ma : mb, up: NOW + min * MIN }), NOW + min * MIN));
  at(30, 300, 50);
  assert.equal(report(p, []).picks.n, 0);
  at(61, 150, 10);
  at(70, 200, 200);
  const r = report(p, []);
  assert.deepEqual([r.picks.n, r.picks.up, r.control.n], [2, 1, 0]);
  assert.ok(Math.abs(r.picks.median + 0.2) < 1e-9);
  assert.ok(Math.abs(r.curve[2].a.median - 0.75) < 1e-9);
  assert.equal(r.curve[0].a.n, 0);
  const dev = r.traits.find((x) => x.label.startsWith("Pembuatnya"));
  assert.ok(Math.abs(dev.yes.median - 0.5) < 1e-9 && Math.abs(dev.no.median + 0.9) < 1e-9);
  assert.equal(p.find((e) => e.id === "a").tp, 30);
});
test("followPicks: catatan versi lama tetap terbaca, tanpa ciri", () => {
  const p = followPicks([{ id: "x", t: NOW, mc0: 100, last: 1, peak: 1, seen: 0, h1: 50 }], [], () => null, NOW);
  const r = report(p, []);
  assert.equal(r.picks.median, -0.5);
  assert.equal(r.traits[0].no.n, 0);
});
test("pickControl: tidak mengambil koin yang sudah dipakai atau tanpa narasi", () => {
  const ok = { t: NOW - 10 * MIN, up: NOW, tr5: 9, mc: 1e4 }, a = coin(ok), b = coin(ok), c = coin(ok);
  assert.equal(pickControl([a, b, c], { [a.id]: "k", [b.id]: "k" }, NOW, new Set([a.id])).id, b.id);
  assert.equal(pickControl([a], {}, NOW, new Set()), null);
});
test("cover: celah antar jawaban tidak dianggap terpantau", () => {
  const set = new Set(), m = Math.floor(NOW / MIN), at = (x) => (m + x) * MIN;
  let run = coverRun(set, null, at(-0.4), at(0.1), at(0.1));
  assert.deepEqual([...set], [m]);
  run = coverRun(set, run, at(0), at(1.2), at(1.2)); // bersambung
  assert.ok(set.has(m + 1));
  run = coverRun(set, run, at(3.6), at(4.1), at(4.1)); // terputus lebih dari dua menit
  assert.deepEqual([set.has(m + 2), set.has(m + 3), set.has(m + 4)], [false, false, true]);
});
test("followLog: harga koin yang hilang dari sumber data tidak dipakai", () => {
  const e = { id: "a", last: 100, peak: 100, seen: 1 };
  followLog([e], () => ({ mc: 500, up: 2, gone: true }));
  assert.equal(e.last, 100);
  followLog([e], () => ({ mc: 50, up: 3 }));
  assert.deepEqual([e.last, e.peak], [50, 100]);
});

const outcome = (i, dev, v) => ({ id: "o" + i, t: NOW, mc0: 1, f: { dev }, m: { 60: v } });
test("learn: ciri dipakai hanya kalau cukup data dan selisihnya jelas", () => {
  const good = (n) => Array.from({ length: n * 2 }, (_, i) => outcome(i, i % 2 === 0, (i % 2 === 0 ? 1.5 : 0.4) + i / 1000));
  assert.deepEqual(learn(good(19)), {});
  assert.deepEqual(learn(good(20)), { dev: 10 });
  assert.deepEqual(learn(good(20).map((e) => ({ ...e, f: { dev: !e.f.dev } }))), { dev: -10 });
  // hasil sama saja di kedua sisi, walau satu koin naik 500 kali
  const same = Array.from({ length: 80 }, (_, i) => outcome(i, i % 2 === 0, 0.5 + Math.floor(i / 2) / 100));
  same[0].m[60] = 500;
  assert.deepEqual(learn(same), {});
  assert.equal(rankZ([1, 1, 1], [1, 1]), 0);
});
test("watchlist: poin ciri terbukti menggeser skor", () => {
  const c = coin({ tr5: 100, bv5: 900, sv5: 100, liq: 9000, h: 100, dmg: 2 }), home = { [c.id]: "k" };
  const s = (l) => watchlist([c], home, NOW, 10, l)[0].score;
  assert.equal(s({ dev: 10 }) - s({}), 10);
  assert.equal(s({ dev: -10 }) - s({}), -10);
});
