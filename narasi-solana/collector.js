// Pengumpul data. Jalan di Web Worker supaya tetap bekerja saat tab tidak sedang dilihat.
import { analyze, cover, followLog, followPicks, learn, pickControl, report, toCoin, watchlist } from "./engine/narrative.js";

const JUP = "https://api.jup.ag/tokens/v2/";
const DEXS = "https://api.dexscreener.com/";
const MIN = 60_000, HOUR = 60 * MIN;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const coins = new Map();
const covered = new Set();
let log = []; // riwayat sinyal
let picks = []; // koin yang pernah masuk Koin pantauan
let control = []; // koin acak sebagai pembanding
const kept = new Map(); // id -> waktu masuk daftar, selama 24 jam
let prev = new Map();
let run = null; // rentang pantauan yang sedang bersambung
let pace = null; // perkiraan koin lahir per menit dari satu kali baca, dipakai sebelum lima menit penuh terpantau
let lastOk = 0, error = null, lastSave = 0, lastPost = 0;

/* ---------- simpan di perangkat ---------- */
const db = new Promise((res) => {
  try {
    const q = indexedDB.open("palung", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("kv");
    q.onsuccess = () => res(q.result);
    q.onerror = () => res(null);
  } catch {
    res(null); // penyimpanan diblokir browser: tetap jalan tanpa riwayat
  }
});
const kv = async (mode, fn) => {
  const d = await db;
  if (!d) return undefined;
  return new Promise((res) => {
    const r = fn(d.transaction("kv", mode).objectStore("kv"));
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(undefined);
  });
};
async function load() {
  const s = await kv("readonly", (o) => o.get("state"));
  if (!s) return;
  const now = Date.now();
  for (const c of s.coins ?? []) if (now - c.t < 24 * HOUR) coins.set(c.id, c);
  for (const m of s.covered ?? []) covered.add(m);
  log = s.log ?? [];
  picks = s.picks ?? [];
  control = s.control ?? [];
  keep(now);
}
/** Koin yang hasilnya sedang dicatat tidak boleh dibuang dan harganya terus dibaca. */
function keep(now) {
  kept.clear();
  for (const e of [...log, ...picks, ...control]) if (now - e.t < 24 * HOUR) kept.set(e.id, Math.max(e.t, kept.get(e.id) ?? 0));
}
async function save() {
  lastSave = Date.now();
  // kolom berawalan _ hanya hasil hitungan sementara
  const plain = [...coins.values()].map((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k[0] !== "_")));
  await kv("readwrite", (o) => o.put({ coins: plain, covered: [...covered], log, picks, control }, "state"));
}

/* ---------- jaringan ---------- */
let gate = Promise.resolve();
/** Semua panggilan Jupiter antre dengan jeda; batas tanpa kunci kira-kira 5 panggilan per 10 detik. */
function jup(path) {
  const run = gate.then(async () => {
    const r = await fetch(JUP + path, { signal: AbortSignal.timeout(15_000) });
    if (r.status === 429) {
      await sleep(12_000);
      throw new Error("Jupiter membatasi permintaan");
    }
    if (!r.ok) throw new Error(`Jupiter menjawab ${r.status}`);
    return r.json();
  });
  gate = run.catch(() => {}).then(() => sleep(2300));
  return run;
}
const dexs = async (path) => {
  const r = await fetch(DEXS + path, { signal: AbortSignal.timeout(15_000) });
  return r.ok ? r.json() : [];
};

function take(raw) {
  const now = Date.now(), out = [];
  for (const t of Array.isArray(raw) ? raw : []) {
    const c = toCoin(t, now);
    if (!c || now - c.t > 24 * HOUR) continue;
    const old = coins.get(c.id);
    if (old && old.n === c.n && old.s === c.s && old.tw === c.tw && old.web === c.web) Object.assign(c, { _w: old._w, _th: old._th, _src: old._src });
    coins.set(c.id, c);
    out.push(c);
  }
  return out;
}

async function pollRecent() {
  const got = take(await jup("recent"));
  if (!got.length) return;
  lastOk = Date.now();
  const ts = got.map((c) => c.t);
  const span = (Math.max(...ts) - Math.min(...ts)) / MIN;
  if (span > 0.05) pace = pace == null ? (ts.length - 1) / span : pace * 0.8 + ((ts.length - 1) / span) * 0.2;
  run = cover(covered, run, Math.min(...ts), Math.max(...ts), lastOk);
}

const wanted = new Set();
async function seed() {
  for (const p of ["toptrending/1h?limit=100", "toptraded/1h?limit=100", "toptrending/24h?limit=100"]) take(await jup(p).catch(() => []));
  const lists = await Promise.all(["token-profiles/latest/v1", "token-boosts/latest/v1"].map((p) => dexs(p).catch(() => [])));
  for (const x of lists.flat())
    if (x?.chainId === "solana" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x.tokenAddress) && !coins.has(x.tokenAddress)) wanted.add(x.tokenAddress);
}

const every = (c, now) => {
  if (now - c.t < 20 * MIN || c.tr5 >= 5) return MIN;
  if (now - kept.get(c.id) < 90 * MIN) return 2 * MIN; // hasil sejam pertama harus terbaca, juga kalau koinnya mati
  if (c.tr5 >= 2 || c.h >= 50 || kept.has(c.id)) return 5 * MIN;
  return 30 * MIN;
};
async function refresh() {
  const now = Date.now();
  const ids = [...wanted].slice(0, 100);
  const due = [...coins.values()].map((c) => [c.id, (now - c.up) / every(c, now)]).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1]);
  ids.push(...due.slice(0, 100 - ids.length).map((x) => x[0]));
  if (!ids.length) return;
  for (const id of ids) wanted.delete(id); // sebelum bertanya, supaya satu alamat yang ditolak tidak mengulang selamanya
  const got = new Set(take(await jup("search?query=" + ids.join(","))).map((c) => c.id));
  for (const id of ids) {
    // tidak dijawab: angka lamanya dinolkan supaya tidak terbaca segar, dan jangan ditanya terus
    if (!got.has(id) && now - coins.get(id)?.t < 24 * HOUR) Object.assign(coins.get(id), { up: now, gone: true, tr5: 0, tr1: 0, bv5: 0, sv5: 0, v1: 0 });
  }
  lastOk = Date.now();
}

/* ---------- hitung dan kirim ---------- */
function prune(now) {
  for (const c of coins.values()) if (now - c.t > 24 * HOUR || (now - c.t > 3 * HOUR && c.tr5 < 2 && c.h < 50 && !kept.has(c.id))) coins.delete(c.id);
  const m = Math.floor(now / MIN);
  for (const x of covered) if (x < m - 180) covered.delete(x);
}
function track(list, now) {
  for (const x of list) {
    if (!x.warm || x.status !== "cepat" || x.fame >= 0.6) continue;
    if (log.some((e) => (e.key === x.key || e.label === x.label) && now - e.t < 6 * HOUR)) continue;
    const c = x.coins[0];
    // satu koin cukup dicatat sekali walau masuk dua narasi, supaya rapornya tidak dobel
    if (!c?.mc || log.some((e) => e.id === c.id && now - e.t < 6 * HOUR)) continue;
    log.unshift({ key: x.key, label: x.label, t: now, heat: x.heat, tr1: x.tr1, id: c.id, s: c.s, mc0: c.mc, peak: c.mc, last: c.mc, seen: now });
  }
  followLog(log, (id) => coins.get(id));
  log = log.filter((e) => now - e.t < 7 * 24 * HOUR).slice(0, 200);
}
// Tab kedua cukup menonton hasil tab pertama, supaya data tidak saling menimpa dan sumber data tidak dipanggil dua kali.
const air = "BroadcastChannel" in self ? new BroadcastChannel("alien-call") : null;
const send = (m) => {
  postMessage(m);
  air?.postMessage(m);
};
const slim = ({ _w, _th, _src, ...c }) => c;
function publish(force) {
  const now = Date.now();
  if (!force && now - lastPost < 3500) return;
  lastPost = now;
  prune(now);
  const { list, home } = analyze([...coins.values()], covered, now, { prev });
  prev = new Map(list.map((x) => [x.key, x.ids]));
  track(list, now);
  const hot = watchlist(coins.values(), home, now, 10, learn(picks));
  const get = (id) => coins.get(id), used = new Set([...picks, ...control].map((e) => e.id));
  const fresh = hot.map((x) => x.c).filter((c) => !picks.some((e) => e.id === c.id)), twins = [];
  for (const c of hot) used.add(c.c.id);
  for (const _ of fresh) {
    const c = pickControl(coins.values(), home, now, used);
    if (c) used.add(c.id), twins.push(c);
  }
  picks = followPicks(picks, fresh, get, now);
  control = followPicks(control, twins, get, now);
  keep(now);
  const m = Math.floor(now / MIN);
  let cov = 0;
  for (let i = 0; i < 70; i++) if (covered.has(m - i)) cov++;
  const labels = Object.fromEntries(list.map((x) => [x.key, x.label]));
  const feed = [...coins.values()]
    .sort((a, b) => b.t - a.t)
    .slice(0, 60)
    .map((c) => ({ ...slim(c), home: home[c.id] ?? null, homeLabel: labels[home[c.id]] ?? null }));
  let recent = 0;
  for (const c of coins.values()) if (now - c.t < 5 * MIN) recent++;
  let cov5 = 0;
  for (let i = 1; i < 6; i++) if (covered.has(m - i)) cov5++;
  send({
    now, lastOk, error, cov, total: coins.size, perMin: cov5 === 5 ? recent / 5 : pace, feed, log,
    hot: hot.map(({ c, buy, score }) => ({ c: slim(c), buy, score, key: home[c.id], label: labels[home[c.id]] })),
    picks: picks.slice(0, 60), rep: report(picks, control),
    list: list.map(({ ids, coins: cs, ...x }) => ({ ...x, coins: cs.slice(0, 40).map(slim), home: cs.filter((c) => home[c.id] === x.key).length })),
  });
  if (now - lastSave > 20_000) save();
}

const loop = async (fn, ms, first = 0) => {
  await sleep(first);
  for (;;) {
    try {
      await fn();
      error = null;
    } catch (e) {
      error = e?.name === "TimeoutError" ? "Sumber data terlalu lama menjawab" : e instanceof TypeError ? "Koneksi terputus" : (e?.message ?? "Gagal memuat");
    }
    publish();
    await sleep(ms);
  }
};
async function lead() {
  if (air) air.onmessage = null;
  await load();
  if (coins.size) publish(true);
  loop(pollRecent, 11_000);
  loop(seed, 5 * MIN, 100);
  loop(refresh, 3500, 1500);
  await new Promise(() => {}); // pegang kunci sampai tab ditutup
}
if (navigator.locks && air) {
  air.onmessage = (e) => postMessage(e.data);
  navigator.locks.request("alien-call", lead);
} else lead();
