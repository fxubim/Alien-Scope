/**
 * Analysis robot. Run every ~15 min (GitHub Actions) or by hand: `npm run worker`.
 * Writes data/coins.json, data/dex.json, data/cg.json, data/status.json.
 *
 * Env: DATA_DIR (default "data"), CG_PAGES (40 = 10,000 coins), CG_PER_RUN (10 pages per run,
 *      so the 10,000 coins refresh once an hour at 15-min runs),
 *      MIN_VOL (10000 USD), MAX_KLINES (2500), SKIP_DEX=1, SKIP_CG=1, COINGECKO_DEMO_KEY.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "../lib/http";
import { scoreCandles } from "../lib/score";
import { fetchAllTickers, type Ticker } from "../lib/tickers";
import type { Analysis, CoinRow, DataFile, DexRow } from "../lib/types";
import { fetchCoinGecko } from "./coingecko";
import { fetchDex } from "./dex";
import { fetchKlines, LIMITS } from "./klines";

const env = (k: string, d: number) => (process.env[k] ? Number(process.env[k]) : d);
const DIR = process.env.DATA_DIR ?? "data";
const CG_PAGES = env("CG_PAGES", 40);
const CG_PER_RUN = env("CG_PER_RUN", 10);
const MIN_VOL = env("MIN_VOL", 10_000);
const MAX_KLINES = env("MAX_KLINES", 2500);
const t0 = Date.now();
const log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s] ${s}`);

function read<T>(name: string): DataFile<T> | null {
  const f = join(DIR, name);
  if (!existsSync(f)) return null;
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return null;
  }
}
function write<T>(name: string, rows: T[], info?: Record<string, unknown>) {
  const file: DataFile<T> = { v: 1, t: Date.now(), rows, info };
  writeFileSync(join(DIR, name), JSON.stringify(file));
}
/** Refuse to replace good data with a much smaller result (a source was down). */
const shrunk = (next: number, prev: DataFile<unknown> | null) => !!prev && next < prev.rows.length * 0.5;

async function main() {
  mkdirSync(DIR, { recursive: true });
  const status: Record<string, unknown> = { started: new Date(t0).toISOString() };

  // 1. live tickers from 4 exchanges
  const { m: tickers, ok } = await fetchAllTickers(30_000);
  log(`tickers: ${Object.keys(tickers).length} coins from ${ok.join(",")}`);
  status.exchanges = ok;

  // 2. CoinGecko 10k coins: refresh CG_PER_RUN pages per run, rotating through all CG_PAGES
  type CgRow = CoinRow & { pg: number };
  const cg = read<CgRow>("cg.json");
  let cgRows: CgRow[] = cg?.rows ?? [];
  let nextPage = Number(cg?.info?.nextPage ?? 1);
  const cgStep = async () => {
    if (process.env.SKIP_CG) return;
    const start = cgRows.length === 0 ? 1 : nextPage;
    const pages = Array.from({ length: Math.min(CG_PER_RUN, CG_PAGES) }, (_, i) => ((start - 1 + i) % CG_PAGES) + 1);
    const fresh = await fetchCoinGecko(pages, log);
    const got = new Set(fresh.map((r) => r.pg));
    const freshIds = new Set(fresh.map((r) => r.id));
    cgRows = [...cgRows.filter((r) => !got.has(r.pg) && !freshIds.has(r.id)), ...fresh];
    const done = pages.filter((p) => got.has(p)).length;
    nextPage = ((start - 1 + done) % CG_PAGES) + 1;
    write("cg.json", cgRows, { nextPage });
    log(`coingecko: refreshed pages ${pages[0]}..${pages.at(-1)} (${done} ok), ${cgRows.length} coins cached, next page ${nextPage}`);
  };

  // 3. 1h candles for every coin with real volume
  const cands = Object.entries(tickers)
    .filter(([, t]) => t.qv >= MIN_VOL)
    .sort((a, b) => b[1].qv - a[1].qv)
    .slice(0, MAX_KLINES);
  const byEx = new Map<Ticker["ex"], string[]>();
  for (const [base, t] of cands) byEx.set(t.ex, [...(byEx.get(t.ex) ?? []), base]);
  const deep = new Map<string, Analysis & { ex: Ticker["ex"] }>();
  const klinesStep = () => Promise.all(
    [...byEx].map(async ([ex, bases]) => {
      const [conc, gap] = LIMITS[ex];
      let done = 0;
      await pool(bases, conc, async (base) => {
        const k = await fetchKlines(ex, base);
        deep.set(base, { ...scoreCandles(k.c, k.qv), ex });
        if (++done % 250 === 0) log(`klines ${ex}: ${done}/${bases.length}`);
      }, gap);
      log(`klines ${ex}: finished ${done}/${bases.length}`);
    }),
  );

  // DEX pools on many chains (different host, so it runs at the same time)
  const dexStep = async () => {
    if (process.env.SKIP_DEX) return;
    const dex = await fetchDex(log);
    const prevDex = read<DexRow>("dex.json");
    if (shrunk(dex.length, prevDex)) log(`dex: only ${dex.length} pools, keeping previous file`);
    else write("dex.json", dex.sort((a, b) => (b.v24 ?? 0) - (a.v24 ?? 0)));
    log(`dex: ${dex.length} pools`);
    status.dex = { rows: dex.length };
  };

  // CoinGecko, exchange candles and DEX hit different servers: run them in parallel.
  await Promise.all([cgStep(), klinesStep(), dexStep()]);
  status.coingecko = { rows: cgRows.length, nextPage };
  status.klines = { wanted: cands.length, got: deep.size };

  // 4. merge: CoinGecko universe + exchange-only coins
  const bestForSym = new Map<string, CoinRow>();
  for (const r of cgRows) {
    const cur = bestForSym.get(r.s);
    if (!cur || (r.mc ?? 0) > (cur.mc ?? 0)) bestForSym.set(r.s, r);
  }
  const rows: CoinRow[] = [];
  const used = new Set<string>();
  for (const base of cgRows) {
    const { pg: _pg, ...r } = base;
    // A signal from a coin almost nobody trades is noise: require real volume.
    if (r.src === "s" && (r.v ?? 0) < MIN_VOL) Object.assign(r, { src: "-", sc: 0, sig: null, why: ["data"], rsi: null });
    if (bestForSym.get(r.s) === base && tickers[r.s]) {
      r.q = r.s;
      used.add(r.s);
      const a = deep.get(r.s);
      if (a) Object.assign(r, { src: "k", ex: a.ex, sc: a.score, sig: a.sig, why: a.why, rsi: a.rsi });
    }
    rows.push(r);
  }
  for (const [sym, t] of Object.entries(tickers)) {
    if (used.has(sym) || t.qv < 1_000) continue;
    const a = deep.get(sym);
    rows.push({
      id: `x:${sym}`,
      s: sym,
      n: sym,
      p: Number(t.p.toPrecision(6)),
      c24: t.c24 == null ? null : Math.round(t.c24 * 100) / 100,
      v: Math.round(t.qv),
      q: sym,
      ex: a?.ex ?? t.ex,
      src: a ? "k" : "-",
      sc: a?.score ?? 0,
      sig: a ? a.sig : null,
      why: a?.why ?? ["data"],
      rsi: a?.rsi ?? null,
    });
  }
  rows.sort((a, b) => (b.mc ?? 0) - (a.mc ?? 0) || (b.v ?? 0) - (a.v ?? 0));
  const prevCoins = read<CoinRow>("coins.json");
  const counts = { k: rows.filter((r) => r.src === "k").length, s: rows.filter((r) => r.src === "s").length };
  if (shrunk(rows.length, prevCoins)) log(`coins: only ${rows.length} rows, keeping previous file`);
  else write("coins.json", rows, { exchanges: ok, ...counts });
  log(`coins: ${rows.length} rows (${counts.k} from 1h candles, ${counts.s} from 7d sparkline)`);
  status.coins = { rows: rows.length, ...counts };

  status.finished = new Date().toISOString();
  status.seconds = Math.round((Date.now() - t0) / 1000);
  writeFileSync(join(DIR, "status.json"), JSON.stringify(status, null, 1));
  log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
