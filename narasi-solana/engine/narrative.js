// Mesin narasi: fungsi murni, tanpa DOM dan tanpa jaringan, supaya bisa diuji di Node.
import { STOP, THEMES } from "./lexicon.js";

const MIN = 60_000;
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
/** 0 di `lo`, 1 di `hi`, skala log. */
export const logScale = (x, lo, hi) => (x <= lo ? 0 : clamp01(Math.log(x / lo) / Math.log(hi / lo)));
const n0 = (x) => (Number.isFinite(x) ? x : 0);

/** Jawaban Jupiter Tokens V2 -> catatan ringkas. null kalau tidak lengkap. */
export function toCoin(t, now) {
  const born = Date.parse(t?.firstPool?.createdAt ?? t?.createdAt ?? "");
  if (!t?.id || !Number.isFinite(born)) return null;
  const s5 = t.stats5m ?? {};
  const s1 = t.stats1h ?? {};
  const a = t.audit ?? {};
  return {
    id: t.id,
    n: String(t.name ?? "").trim().slice(0, 60) || "?",
    s: String(t.symbol ?? "").trim().slice(0, 20) || "?",
    ic: iconUrl(t.icon),
    tw: safeUrl(t.twitter),
    web: safeUrl(t.website),
    dev: t.dev ?? null,
    lp: t.launchpad ?? null,
    grad: !!t.graduatedAt,
    t: born,
    up: now,
    mc: n0(t.mcap ?? t.fdv),
    liq: n0(t.liquidity),
    h: n0(t.holderCount),
    tr5: n0(s5.numTraders),
    tr1: n0(s1.numTraders),
    bv5: n0(s5.buyVolume),
    sv5: n0(s5.sellVolume),
    v1: n0(s1.buyVolume) + n0(s1.sellVolume),
    pc5: Number.isFinite(s5.priceChange) ? s5.priceChange : null,
    pc1: Number.isFinite(s1.priceChange) ? s1.priceChange : null,
    top: Number.isFinite(a.topHoldersPercentage) ? a.topHoldersPercentage : null,
    dm: n0(a.devMints),
    dmg: n0(a.devMigrations), // koin pembuat ini yang lulus ke bursa
    ob5: n0(s5.numOrganicBuyers), // pembeli yang menurut Jupiter bukan bot
    os: n0(t.organicScore),
    mintOff: a.mintAuthorityDisabled ?? null,
    frzOff: a.freezeAuthorityDisabled ?? null,
  };
}

/** Tautan dari pembuat koin tidak bisa dipercaya: hanya https biasa yang lolos. */
export function safeUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && !x.username && !x.password ? x.href : null;
  } catch {
    return null;
  }
}

/** Gambar hanya dari server Jupiter, supaya pembuat koin tidak bisa melacak pengunjung lewat gambarnya. */
const iconUrl = (u) => {
  const s = safeUrl(u);
  return s && new URL(s).hostname.endsWith(".jup.ag") ? s : null;
};

/** Kunci sumber bersama: unggahan X, komunitas X, atau video TikTok yang sama. Profil biasa tidak dihitung. */
export function sourceKey(url) {
  if (!url) return null;
  const u = new URL(url);
  const host = u.hostname.replace(/^(www|m|mobile)\./, "");
  if (host === "x.com" || host === "twitter.com") {
    const st = u.pathname.match(/\/status\/(\d+)/);
    if (st) return "x/" + st[1];
    const cm = u.pathname.match(/\/communities\/(\d+)/);
    if (cm) return "xc/" + cm[1];
    return null;
  }
  if (host === "tiktok.com") {
    const v = u.pathname.match(/\/video\/(\d+)/);
    if (v) return "tt/" + v[1];
  }
  return null;
}

/** Kata pembeda dari nama dan simbol. */
export function terms(name, symbol) {
  const out = new Set();
  for (const raw of [name, symbol]) {
    const s = String(raw).normalize("NFKC").replace(/([a-z])([A-Z][a-z])/g, "$1 $2").toLowerCase().replace(/['’]s\b/g, "").replace(/['’]/g, "");
    for (let w of s.split(/[^\p{L}\p{N}]+/u)) {
      if (!w || /^\d+$/.test(w)) continue;
      const cjk = /[぀-ヿ㐀-鿿가-힯]/.test(w);
      if (w.length < (cjk ? 2 : 3) || w.length > 24) continue;
      if (STOP.has(w)) continue;
      if (!cjk && w.length > 4 && w.endsWith("s") && !w.endsWith("ss") && !/(us|is|mas)$/.test(w)) w = w.slice(0, -1);
      if (!STOP.has(w)) out.add(w);
    }
  }
  return [...out];
}

/** Tema luas pertama yang cocok, atau null. */
export function themeOf(name, symbol) {
  const both = `${name} ${symbol}`.normalize("NFKC");
  const words = new Set(both.replace(/([a-z])([A-Z][a-z])/g, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const packed = [name, symbol].map((x) => String(x).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""));
  for (const th of THEMES) {
    if (th.script?.test(both)) return th.key;
    if (th.w.some((w) => words.has(w))) return th.key;
    if (th.p.some((p) => packed.some((x) => x.includes(p)))) return th.key;
  }
  return null;
}

const uniqDevs = (cs) => new Set(cs.map((c) => c.dev ?? c.id)).size;
const titleCase = (w) => w.replace(/^\p{L}/u, (c) => c.toUpperCase());

function labelFor(term, cs) {
  const tally = new Map();
  for (const c of cs) {
    const k = c.n.toLowerCase();
    const e = tally.get(k) ?? { n: 0, text: c.n };
    e.n++;
    tally.set(k, e);
  }
  const best = [...tally.values()].sort((a, b) => b.n - a.n || a.text.length - b.text.length)[0];
  if (best && best.text.length <= 26 && (term == null || best.n / cs.length >= 0.4)) return best.text;
  return term == null ? cs[0].s : titleCase(term);
}

function overlap(a, b) {
  let k = 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  for (const x of s) if (l.has(x)) k++;
  return { min: k / s.size, max: k / l.size };
}

/** Kelompok yang muncul sendiri dari data: kata yang sama atau unggahan yang sama, dari minimal `minDevs` pembuat berbeda. */
export function discover(coins, { minDevs = 3 } = {}) {
  const buckets = new Map();
  const put = (k, c) => (buckets.get(k) ?? buckets.set(k, []).get(k)).push(c);
  for (const c of coins) {
    for (const w of (c._w ??= terms(c.n, c.s))) put("t:" + w, c);
    const src = (c._src ??= sourceKey(c.tw) ?? sourceKey(c.web) ?? "");
    if (src) put("s:" + src, c);
  }
  const raw = [...buckets]
    .filter(([, cs]) => cs.length >= minDevs && uniqDevs(cs) >= minDevs)
    .sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? 1 : -1));
  const out = [];
  for (const [key, cs] of raw) {
    const ids = new Set(cs.map((c) => c.id));
    const label = labelFor(key.startsWith("t:") ? key.slice(2) : null, cs).toLowerCase();
    const twin = out.find((o) => {
      const v = overlap(o.ids, ids);
      return (v.min >= 0.7 && v.max >= 0.5) || (v.min >= 0.3 && o.name === label);
    });
    const source = key.startsWith("s:") ? { url: cs.find((c) => c._src === key.slice(2)), n: cs.length } : null;
    if (source) source.url = [source.url.tw, source.url.web].find((u) => sourceKey(u) === key.slice(2));
    if (twin) {
      for (const c of cs) if (!twin.ids.has(c.id)) (twin.ids.add(c.id), twin.coins.push(c));
      if (source && !(twin.source?.n >= source.n)) twin.source = source;
      twin.term ??= key.startsWith("t:") ? key.slice(2) : null;
    } else out.push({ key, term: key.startsWith("t:") ? key.slice(2) : null, ids, coins: [...cs], source, name: label });
  }
  return out.map(({ name, ...o }) => ({ ...o, label: labelFor(o.term, o.coins), kind: "baru" }));
}

/**
 * Ukuran satu narasi.
 * `covered`: Set menit (epoch/60000) saat daftar koin baru benar-benar terpantau. Laju peluncuran hanya
 * dihitung di menit itu, supaya waktu tab tertutup tidak terbaca sebagai "sepi lalu meledak".
 */
export function measure(coins, covered, now) {
  const m = Math.floor(now / MIN);
  let covNow = 0, covPrev = 0;
  for (let i = 0; i < 70; i++) if (covered.has(m - i)) i < 10 ? covNow++ : covPrev++;
  const dNow = new Set(), dPrev = new Set();
  const bins = new Array(12).fill(0); // koin baru per 5 menit, yang terakhir = sekarang
  const watched = (i) => [0, 1, 2, 3, 4].some((k) => covered.has(m - (11 - i) * 5 - k));
  let tr5 = 0, tr1 = 0, bv = 0, sv = 0, v5old = 0, v1old = 0, mature = 0, alive = 0, topMc = 0, mc = 0;
  for (const c of coins) {
    const bm = Math.floor(c.t / MIN), age = m - bm;
    if (age >= 0 && age < 70 && covered.has(bm)) (age < 10 ? dNow : dPrev).add(c.dev ?? c.id);
    if (age >= 0 && age < 60) bins[11 - Math.floor(age / 5)]++;
    // angka 5 menit hanya berlaku kalau catatannya masih segar
    const fresh = now - c.up < 6 * MIN;
    if (fresh) {
      tr5 += c.tr5; bv += c.bv5; sv += c.sv5;
      if (now - c.t > 20 * MIN) {
        v5old += c.bv5 + c.sv5;
        v1old += (c.v1 * 5) / Math.min(60, (now - c.t) / MIN); // rata-rata per 5 menit
      }
    }
    if (now - c.up < 30 * MIN) tr1 += c.tr1;
    if (now - c.t > 10 * MIN) { mature++; if (fresh && c.tr5 >= 5) alive++; }
    topMc = Math.max(topMc, c.mc);
    mc += c.mc;
  }
  const launches = dNow.size, before = dPrev.size;
  const warm = covPrev >= 15 && covNow >= 5;
  const expected = warm ? (before / covPrev) * covNow : null;
  const z = warm ? (launches - expected) / Math.sqrt(expected + 1) : null;
  const parts = {
    luncur: z == null ? null : clamp01(z / 3.5),
    trader: logScale(tr5, 5, 600),
    volume: v1old >= 100 ? clamp01((v5old / v1old - 0.6) / 2) : null,
    beli: bv + sv >= 200 ? clamp01((bv / (bv + sv) - 0.45) / 0.25) : null,
    bertahan: mature >= 3 ? clamp01(alive / mature / 0.5) : null,
  };
  const W = { luncur: 0.3, trader: 0.3, volume: 0.2, beli: 0.1, bertahan: 0.1 };
  let sum = 0, wt = 0;
  for (const k in W) if (parts[k] != null) (sum += W[k] * parts[k], wt += W[k]);
  // separuh bobot bagian yang belum diketahui dihitung nol, supaya data tipis tidak melompat ke atas
  const heat = Math.round((100 * sum) / (wt + (1 - wt) / 2));
  const fame = 0.5 * logScale(tr1, 20, 4000) + 0.5 * logScale(topMc, 5e3, 3e6);
  return {
    heat, fame, signal: Math.round(heat * (1 - 0.7 * fame)), parts, warm,
    launches, before, ratio: warm && before >= 2 ? launches / expected : null,
    isNew: warm && covPrev >= 20 && before === 0 && launches >= 3,
    tr5, tr1, buyShare: bv + sv >= 200 ? bv / (bv + sv) : null, volX: v1old >= 100 ? v5old / v1old : null,
    topMc, mc, bins: bins.map((n, i) => (n || watched(i) ? n : null)), size: coins.length, alive, mature,
  };
}

export function statusOf(x) {
  if (x.fame >= 0.8) return "viral";
  if (x.heat >= 55) return "cepat";
  if (x.heat >= 35) return "gerak";
  if (x.fame >= 0.35 && x.heat < 20) return "redup";
  return "sepi";
}

/** Semua narasi, sinyal awal terkuat di depan. `prev`: Map key -> Set id dari hitungan sebelumnya, menjaga kunci tetap stabil. */
export function analyze(coins, covered, now, { prev = new Map(), maxThemes = 18, maxNew = 30 } = {}) {
  const young = coins.filter((c) => now - c.t < 24 * 60 * MIN);
  // kata bersama hanya dicari di koin 3 jam terakhir, ditambah yang masih ramai
  const pool = young.filter((c) => now - c.t < 180 * MIN || c.tr5 >= 5);
  const found = discover(pool);
  const taken = new Set();
  for (const f of found) {
    if (prev.has(f.key)) { taken.add(f.key); continue; }
    for (const [k, ids] of prev) {
      if (k.startsWith("tema:") || taken.has(k) || found.some((g) => g.key === k)) continue;
      const v = overlap(ids, f.ids);
      if (v.min >= 0.6 && v.max >= 0.4) { f.key = k; taken.add(k); break; }
    }
  }
  const byTheme = new Map(THEMES.map((t) => [t.key, []]));
  for (const c of young) {
    if (c._th === undefined) c._th = themeOf(c.n, c.s);
    if (c._th) byTheme.get(c._th).push(c);
  }
  const themes = THEMES.map((t) => ({ key: "tema:" + t.key, label: t.label, kind: "tema", coins: byTheme.get(t.key), ids: new Set(byTheme.get(t.key).map((c) => c.id)), source: null }))
    // tema yang isinya hampir sama dengan satu kelompok khusus tidak perlu tampil dua kali
    .filter((t) => t.coins.length >= 3 && !found.some((f) => { const v = overlap(f.ids, t.ids); return v.max >= 0.75; }));
  const themeLabel = Object.fromEntries(THEMES.map((t) => [t.key, t.label]));

  const finish = (x) => {
    const r = { ...x, ...measure(x.coins, covered, now) };
    r.status = statusOf(r);
    if (r.kind === "baru") {
      const c = {};
      for (const k of r.coins) if (k._th) c[k._th] = (c[k._th] ?? 0) + 1;
      const [k, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] ?? [];
      r.theme = n / r.coins.length >= 0.6 ? themeLabel[k] : null;
    }
    r.coins = [...r.coins].sort((a, b) => b.tr5 - a.tr5 || b.mc - a.mc || b.t - a.t);
    return r;
  };
  const bySignal = (a, b) => b.signal - a.signal || b.launches - a.launches || b.size - a.size;
  const list = [
    ...found.map(finish).sort(bySignal).slice(0, maxNew),
    ...themes.map(finish).sort(bySignal).slice(0, maxThemes),
  ].sort(bySignal);
  // rumah utama tiap koin: kelompok spesifik dulu, tema luas sebagai cadangan
  const home = {};
  for (const kind of ["baru", "tema"]) for (const x of list) if (x.kind === kind) for (const c of x.coins) home[c.id] ??= x.key;
  return { list, home };
}

/** Tanda bahaya koin dalam kalimat biasa. */
export function risks(c) {
  const r = [];
  if (c.mintOff === false) r.push("Pasokan masih bisa ditambah pembuatnya");
  if (c.frzOff === false) r.push("Pembuat bisa membekukan dompet");
  if (c.top != null && c.top >= 40) r.push(`Pemegang terbesar menguasai ${Math.round(c.top)}%`);
  if (c.dm >= 20) r.push(`Pembuatnya sudah membuat ${c.dm.toLocaleString("id-ID")} koin, ${c.dmg ? c.dmg.toLocaleString("id-ID") : "belum ada"} yang lulus ke bursa`);
  if (c.liq > 0 && c.liq < 1000) r.push("Likuiditas sangat tipis");
  return r;
}

/**
 * Koin pantauan: koin muda dari narasi yang paling aktif diperdagangkan saat ini. Bahan riset, bukan saran beli.
 * Yang disaring keluar: pembuat masih bisa membekukan dompet atau menambah pasokan, likuiditas di bawah $1.000, pemegang terbesar menguasai 70% ke atas, atau harga sedang jatuh.
 */
export function watchlist(coins, home, now, max = 10, learned = {}) {
  const out = [];
  for (const c of coins) {
    const age = now - c.t, vol = c.bv5 + c.sv5;
    if (!home[c.id] || c.gone || !c.mc || now - c.up > 3 * MIN || age < 3 * MIN || age > 360 * MIN) continue;
    if (c.tr5 < 20 || vol < 500 || c.liq < 1000 || c.mintOff === false || c.frzOff === false || c.top >= 70 || (c.pc5 ?? 0) <= -25) continue;
    const buy = c.bv5 / vol;
    const act = 0.55 * logScale(c.tr5, 10, 600) + 0.2 * logScale(c.h, 20, 2000) + 0.25 * clamp01((buy - 0.45) / 0.25);
    out.push({ c, buy, score: Math.max(0, Math.round(100 * act) - 8 * risks(c).length + bonus(c, learned)) });
  }
  return out.sort((a, b) => b.score - a.score || b.c.tr5 - a.c.tr5).slice(0, max);
}

/** Koin pembanding: diambil acak dari koin bernarasi yang juga diperdagangkan tapi tidak masuk daftar. */
export function pickControl(coins, home, now, used, rand = Math.random) {
  const pool = [];
  for (const c of coins) {
    const age = now - c.t;
    if (home[c.id] && !used.has(c.id) && !c.gone && c.mc && c.tr5 >= 5 && now - c.up <= 3 * MIN && age >= 3 * MIN && age <= 360 * MIN) pool.push(c);
  }
  return pool[Math.floor(rand() * pool.length)] ?? null;
}

/** Ciri koin saat masuk daftar. Baru mengubah skor setelah hasilnya terbukti, lihat `learn`. */
export const TRAITS = [
  { key: "org", label: "Ada pembeli organik", test: (c) => c.ob5 > 0 || c.os > 0 },
  { key: "dev", label: "Pembuatnya pernah meluluskan koin", test: (c) => c.dmg > 0 },
  { key: "own", label: "Sudah punya 300 pemegang", test: (c) => c.h >= 300 },
  { key: "liq", label: "Likuiditas di atas $10 rb", test: (c) => c.liq >= 10_000 },
  { key: "small", label: "Nilai pasar masih di bawah $15 rb", test: (c) => c.mc < 15_000 },
  { key: "jump", label: "Sudah naik 50% dalam 5 menit", test: (c) => c.pc5 >= 50 },
];
/** Poin dari ciri yang sudah terbukti: ditambah kalau koin punya ciri yang membantu, dikurangi kalau punya ciri yang merugikan. */
const bonus = (c, learned) => TRAITS.reduce((s, x) => s + (learned[x.key] && x.test(c) ? learned[x.key] : 0), 0);

export const PROOF = { n: 20, z: 2.64, points: 10 }; // z 2,64 = peluang kebetulan 5% dibagi enam ciri yang diuji bersamaan
/** Uji peringkat Mann-Whitney: positif kalau hasil `a` cenderung lebih tinggi daripada `b`. Tahan terhadap satu koin yang naik ribuan persen. */
export function rankZ(a, b) {
  const all = [...a.map((v) => [v, 1]), ...b.map((v) => [v, 0])].sort((x, y) => x[0] - y[0]), n = all.length;
  let sum = 0, ties = 0;
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && all[j][0] === all[i][0]) j++;
    for (let k = i; k < j; k++) if (all[k][1]) sum += (i + j + 1) / 2;
    ties += (j - i) ** 3 - (j - i);
    i = j;
  }
  const sd = Math.sqrt(((a.length * b.length) / 12) * (n + 1 - ties / (n * (n - 1))));
  return sd > 0 ? (sum - (a.length * (n + 1)) / 2) / sd : 0;
}
/** Ciri yang lolos bukti, dengan poinnya. Dihitung ulang terus, jadi ciri yang berhenti membantu lepas sendiri. */
export function learn(picks) {
  const es = picks.filter((e) => e.f && e.m?.[60] != null), out = {};
  for (const { key } of TRAITS) {
    const yes = es.filter((e) => e.f[key]).map((e) => e.m[60]), no = es.filter((e) => !e.f[key]).map((e) => e.m[60]);
    if (yes.length < PROOF.n || no.length < PROOF.n) continue;
    const z = rankZ(yes, no);
    if (Math.abs(z) >= PROOF.z) out[key] = Math.sign(z) * PROOF.points;
  }
  return out;
}
const traitsOf = (c) => Object.fromEntries(TRAITS.map((x) => [x.key, x.test(c)]));

// menit yang dicatat dan batas akhir pembacaannya
export const MARKS = [[5, 8], [15, 22], [30, 42], [60, 90]];

/** Catat koin yang baru masuk dan ikuti harganya. `m` = nilai pasar dibanding saat masuk, pada menit ke-5, 15, 30, dan 60. */
export function followPicks(picks, coins, get, now) {
  const have = new Set(picks.map((e) => e.id));
  for (const c of coins) if (!have.has(c.id)) picks.unshift({ id: c.id, s: c.s, n: c.n, t: now, mc0: c.mc, last: c.mc, peak: c.mc, tp: 0, seen: c.up, m: {}, f: traitsOf(c), gone: false });
  for (const e of picks) {
    e.m ??= e.h1 ? { 60: e.h1 / e.mc0 } : {}; // catatan versi lama
    const c = get(e.id);
    if (!c) continue;
    e.gone = !!c.gone;
    if (c.gone || !c.mc || c.up <= e.seen) continue;
    const d = (c.up - e.t) / MIN;
    if (c.mc > e.peak) e.peak = c.mc;
    if (d <= 60 && e.tp != null && c.mc > (e.top ?? e.mc0)) Object.assign(e, { top: c.mc, tp: d }); // puncak selama sejam pertama
    Object.assign(e, { last: c.mc, seen: c.up });
    for (const [k, end] of MARKS) if (e.m[k] == null && d >= k && d <= end) e.m[k] = c.mc / e.mc0;
  }
  return picks.filter((e) => now - e.t < 7 * 1440 * MIN).slice(0, 400);
}

export function median(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y), k = a.length >> 1;
  return a.length ? (a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2) : null;
}
const result = (es, k = 60) => {
  const r = es.map((e) => e.m?.[k]).filter((x) => x != null);
  return { n: r.length, up: r.filter((x) => x > 1).length, median: r.length ? median(r) - 1 : null };
};
/** Rapor: hanya koin yang harganya benar-benar terbaca pada menit itu. */
export function report(picks, control) {
  const hour = picks.filter((e) => e.m?.[60] != null), learned = learn(picks);
  return {
    picks: result(picks), control: result(control),
    curve: MARKS.map(([k]) => ({ k, a: result(picks, k), b: result(control, k) })),
    peak: median(hour.filter((e) => e.tp != null).map((e) => e.tp)),
    traits: TRAITS.map(({ key, label }) => {
      const es = hour.filter((e) => e.f);
      return { label, points: learned[key] ?? 0, yes: result(es.filter((e) => e.f[key])), no: result(es.filter((e) => !e.f[key])) };
    }),
  };
}

/** Riwayat sinyal: harga terbaru dan puncaknya. Harga dari koin yang tidak lagi dijawab sumber data tidak dipakai. */
export function followLog(log, get) {
  for (const e of log) {
    const c = get(e.id);
    if (c && !c.gone && c.mc && c.up > e.seen) Object.assign(e, { last: c.mc, peak: Math.max(e.peak, c.mc), seen: c.up });
  }
}

/**
 * Menit yang benar-benar terpantau. Daftar koin baru hanya memuat kira-kira setengah menit terakhir, jadi pantauan
 * baru dianggap bersambung kalau koin tertua di jawaban ini sudah terlihat di jawaban sebelumnya.
 */
export function cover(covered, run, oldest, newest, now) {
  if (!run || oldest > run.newest) run = { start: oldest, newest };
  else run.newest = Math.max(run.newest, newest);
  const to = Math.floor(now / MIN);
  for (let m = Math.max(Math.ceil(run.start / MIN), to - 10); m <= to; m++) covered.add(m);
  return run;
}
