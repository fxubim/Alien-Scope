/**
 * Analysis robot. Runs every ~15 min (GitHub Actions) or by hand: `npm run worker`.
 * Writes data/coins.json, data/dex.json, data/cg.json, data/smart.json (who buys/sells),
 * data/wallets.json (wallet ledger between runs), data/signals.json, data/status.json.
 *
 * Env: DATA_DIR (default "data"), CG_PAGES (40 = 10,000 coins), CG_PER_RUN (10 pages per run),
 *      CG_STALE_H (12: sparkline signals older than this are dropped), MIN_VOL (10000 USD for a
 *      sparkline signal), KLINE_MIN_VOL (3000 USD for 1h-candle analysis), MAX_KLINES (5000),
 *      LORE_COUNT (12000), FLOW_TOKENS (36 tokens on the wallet leaderboard),
 *      FLOW_STOP_S (660: start no wallet call after this many seconds, the next run starts at 15 min),
 *      SKIP_DEX=1, SKIP_CG=1, SKIP_LORE=1, COINGECKO_DEMO_KEY.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "../lib/http";
import { scoreCandles } from "../lib/score";
import { fetchAllTickers, type Ticker } from "../lib/tickers";
import { due, pickSignals, signalKey, statsOf, updateHistory } from "../lib/signals";
import type { ActiveSignal, Analysis, CoinRow, DataFile, DexRow, FlowRow, SignalFile } from "../lib/types";
import { fetchBySymbol, fetchCoinGecko } from "./coingecko";
import { applyLore, fetchCoinLore, samePrice, type Fresh } from "./coinlore";
import { fetchDex, gt, keepRecent } from "./dex";
import { fetchFlow, fetchPoolPrices, type FlowState } from "./flow";
import { changeOver, fetchKlines, LIMITS } from "./klines";
import { fetchShares, isBitgetShare, looksLikeShare } from "./stocks";

const env = (k: string, d: number) => (process.env[k] ? Number(process.env[k]) : d);
const DIR = process.env.DATA_DIR ?? "data";
const CG_PAGES = env("CG_PAGES", 40);
const CG_PER_RUN = env("CG_PER_RUN", 10);
const CG_STALE_H = env("CG_STALE_H", 12);
const MIN_VOL = env("MIN_VOL", 10_000);
const KLINE_MIN_VOL = env("KLINE_MIN_VOL", 3_000);
const MAX_KLINES = env("MAX_KLINES", 5000);
const LORE_COUNT = env("LORE_COUNT", 12_000);
const LOOKUPS = env("LOOKUPS", 100); // tickers looked up on CoinGecko per run
const FLOW_TOKENS = env("FLOW_TOKENS", 36);
const FLOW_STOP_S = env("FLOW_STOP_S", 660);
const t0 = Date.now();
const log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s] ${s}`);

function readRaw<F>(name: string): F | null {
  const f = join(DIR, name);
  if (!existsSync(f)) return null;
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return null;
  }
}
const read = <T>(name: string) => readRaw<DataFile<T>>(name);
/** Drop null fields to keep files small (the UI treats missing as null), but always keep `sig`. */
const slim = (k: string, v: unknown) => (v === null && k !== "sig" ? undefined : v);
function write<T>(name: string, rows: T[], info?: Record<string, unknown>, compact = true) {
  const file: DataFile<T> = { v: 1, t: Date.now(), rows, info };
  writeFileSync(join(DIR, name), compact ? JSON.stringify(file, slim) : JSON.stringify(file));
}
/** Refuse to replace good data with a much smaller result (a source was down). */
const shrunk = (next: number, prev: DataFile<unknown> | null) => !!prev && next < prev.rows.length * 0.5;
const r2 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

type Deep = Analysis & { ex: Ticker["ex"]; c1: number | null; c24: number | null; c7: number | null };

async function main() {
  mkdirSync(DIR, { recursive: true });
  const status: Record<string, unknown> = { started: new Date(t0).toISOString() };

  // 1. live tickers from 6 exchanges, without Bitget's ~3000 share tokens (list kept for when Bitget fails)
  let shareList = readRaw<string[]>("shares.json") ?? [];
  try {
    const now = await fetchShares();
    if (now.length >= shareList.length * 0.5) shareList = now;
    writeFileSync(join(DIR, "shares.json"), JSON.stringify(shareList));
  } catch (e) {
    log(`shares failed, using ${shareList.length} from the previous run: ${(e as Error).message}`);
  }
  const shares = new Set(shareList);
  status.shares = shares.size;
  const { m: tickers, ok } = await fetchAllTickers(30_000, (ex, base) => isBitgetShare(ex, base, shares));
  log(`tickers: ${Object.keys(tickers).length} coins from ${ok.join(",")}`);
  status.exchanges = ok;

  // 2. CoinGecko 10k coins + 7d sparkline: CG_PER_RUN pages per run, rotating through CG_PAGES.
  //    Each page remembers when it was fetched (info.pt) so stale sparkline signals can be dropped.
  type CgRow = CoinRow & { pg: number };
  const cg = read<CgRow>("cg.json");
  let cgRows: CgRow[] = cg?.rows ?? [];
  let nextPage = Number(cg?.info?.nextPage ?? 1);
  const pageTime: Record<string, number> = { ...((cg?.info?.pt as Record<string, number>) ?? {}) };
  const cgErrors: string[] = [];
  let cgOk = 0;
  const cgStep = async () => {
    if (process.env.SKIP_CG) return;
    const start = cgRows.length === 0 ? 1 : nextPage;
    const pages = Array.from({ length: Math.min(CG_PER_RUN, CG_PAGES) }, (_, i) => ((start - 1 + i) % CG_PAGES) + 1);
    const fresh = await fetchCoinGecko(pages, log, cgErrors);
    const got = new Set(fresh.map((r) => r.pg));
    const freshIds = new Set(fresh.map((r) => r.id));
    cgRows = [...cgRows.filter((r) => !got.has(r.pg) && !freshIds.has(r.id)), ...fresh];
    // a coin can move to the next page while the pages are read: keep it once
    cgRows = [...new Map(cgRows.map((r) => [r.id, r])).values()];
    for (const p of got) pageTime[p] = Date.now();
    cgOk = got.size;
    // Always move on, so one blocked page cannot freeze the rotation.
    nextPage = ((start - 1 + pages.length) % CG_PAGES) + 1;
    write("cg.json", cgRows, { nextPage, pt: pageTime }, false);
    log(`coingecko: pages ${pages[0]}..${pages.at(-1)} (${cgOk} ok), ${cgRows.length} coins cached, next page ${nextPage}`);
  };

  // 2b. exchange tickers outside those pages (WBTC, stETH, MKR...): look them up by ticker, oldest answer first
  const prevExtra = read<CoinRow>("extra.json");
  let extraRows: CoinRow[] = prevExtra?.rows ?? [];
  const extraStep = async () => {
    if (process.env.SKIP_CG) return;
    const known = new Set(cgRows.map((r) => r.s));
    const askedAt = { ...((prevExtra?.info?.at as Record<string, number>) ?? {}) };
    const todo = Object.entries(tickers)
      .filter(([s, t]) => !known.has(s) && t.qv >= KLINE_MIN_VOL && !looksLikeShare(t.ex, s, shares) && Date.now() - (askedAt[s] ?? 0) > 24 * 3_600_000)
      .sort((a, b) => (askedAt[a[0]] ?? 0) - (askedAt[b[0]] ?? 0) || b[1].qv - a[1].qv)
      .slice(0, LOOKUPS)
      .map(([s]) => s);
    const { rows: found, asked } = await fetchBySymbol(todo, log);
    const done = new Set(asked);
    for (const s of asked) askedAt[s] = Date.now();
    extraRows = [...extraRows.filter((r) => !done.has(r.s)), ...found];
    write("extra.json", extraRows, { at: askedAt }, false);
    log(`lookup: ${asked.length} of ${todo.length} tickers asked, ${extraRows.length} coins known`);
  };

  // 3. CoinLore: fresh price / % change / market cap for ~12k coins every run
  let lore: Fresh[] = [];
  const loreStep = async () => {
    if (process.env.SKIP_LORE) return;
    lore = await fetchCoinLore(LORE_COUNT, log);
  };

  // 4. 1h candles for every exchange-listed coin with some real volume
  const cands = Object.entries(tickers)
    .filter(([, t]) => t.qv >= KLINE_MIN_VOL)
    .sort((a, b) => b[1].qv - a[1].qv)
    .slice(0, MAX_KLINES);
  const byEx = new Map<Ticker["ex"], string[]>();
  for (const [base, t] of cands) byEx.set(t.ex, [...(byEx.get(t.ex) ?? []), base]);
  const deep = new Map<string, Deep>();
  const klineErr: Record<string, number> = {};
  const klinesStep = () =>
    Promise.all(
      [...byEx].map(async ([ex, bases]) => {
        const [conc, gap] = LIMITS[ex];
        let done = 0;
        await pool(
          bases,
          conc,
          async (base) => {
            try {
              const k = await fetchKlines(ex, base);
              deep.set(base, { ...scoreCandles(k.c, k.qv), ex, c1: changeOver(k.c, 1), c24: changeOver(k.c, 24), c7: changeOver(k.c, 168) });
            } catch (e) {
              klineErr[ex] = (klineErr[ex] ?? 0) + 1;
              throw e;
            }
            if (++done % 500 === 0) log(`klines ${ex}: ${done}/${bases.length}`);
          },
          gap,
        );
        log(`klines ${ex}: finished ${done}/${bases.length}`);
      }),
    );

  // 5. DEX pools on many chains (different host, so it runs at the same time)
  let flows: FlowRow[] = [];
  const oldSignals = readRaw<SignalFile>("signals.json")?.history ?? [];
  const poolPrice = new Map<string, number>();
  const dexStep = async () => {
    if (process.env.SKIP_DEX) return;
    const prevDex = read<DexRow>("dex.json");
    const turn = Number(prevDex?.info?.turn ?? 0) + 1;
    const dex = await fetchDex(turn, log); // read just now: the only rows used for wallets and signal prices
    const all = keepRecent(dex, (prevDex?.rows ?? []).map((r) => ({ ...r, at: r.at ?? prevDex!.t })), Date.now());
    if (shrunk(all.length, prevDex)) log(`dex: only ${all.length} pools, keeping previous file`);
    else write("dex.json", all.sort((a, b) => (b.v24 ?? 0) - (a.v24 ?? 0)), { turn: turn % 2 });
    log(`dex: ${dex.length} pools read, ${all.length} with the previous run`);
    status.dex = { rows: all.length, read: dex.length };

    // 5b. who is buying and selling the busiest tokens. Never let it break the main data.
    try {
      // first the prices for DEX signals whose 24h result is due, so a slow day cannot lose them
      for (const r of dex) poolPrice.set(r.id, r.p);
      const gone = due(oldSignals, Date.now()).filter((x) => x.kind === "dex" && !poolPrice.has(x.id));
      for (const [id, p] of await fetchPoolPrices(gone, log)) poolPrice.set(id, p);

      const flow = await fetchFlow(dex, readRaw<FlowState>("wallets.json"), FLOW_TOKENS, t0 + FLOW_STOP_S * 1000, log);
      flows = flow.rows;
      if (flows.length) {
        write("smart.json", flows, { ...flow.info });
        writeFileSync(join(DIR, "wallets.json"), JSON.stringify(flow.state, (_, v) => (typeof v === "number" ? Number(v.toPrecision(13)) : v)));
      }
      status.flow = { tokens: flows.length, ...flow.info };
    } catch (e) {
      log(`flow failed: ${(e as Error).message}`);
      status.flow = { error: (e as Error).message };
    }
    status.gecko = { ...gt };
    log(`geckoterminal: ${gt.calls} calls, ${gt.limited} times 429`);
  };

  // All sources hit different servers: run them in parallel.
  await Promise.all([cgStep().then(extraStep), loreStep(), klinesStep(), dexStep()]);
  status.coingecko = { rows: cgRows.length, okPages: cgOk, nextPage, errors: cgErrors.slice(0, 3) };
  status.coinlore = { rows: lore.length };
  status.klines = { wanted: cands.length, got: deep.size, failed: klineErr };

  // 6. merge: CoinGecko universe + CoinLore fresh numbers + exchange candles + exchange-only coins
  const key = (sym: string, name: string) => `${sym}|${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  const loreById = new Map(lore.map((f) => [f.nameid, f]));
  const loreByName = new Map<string, Fresh>();
  for (const f of lore) if (!loreByName.has(key(f.s, f.n))) loreByName.set(key(f.s, f.n), f);
  const loreBySym = new Map<string, Fresh>();
  for (const f of lore) if (!loreBySym.has(f.s) || f.rk < loreBySym.get(f.s)!.rk) loreBySym.set(f.s, f);
  const bestForSym = new Map<string, CoinRow>();
  const extraBySym = new Map<string, CoinRow>();
  const oldPage = (pg: number) => (Date.now() - (pageTime[pg] ?? 0)) / 3_600_000 > CG_STALE_H;
  let otherCoin = 0;
  for (const r of cgRows) {
    // the biggest coin whose price is also the exchange's price: a ticker can belong to several coins
    const t = tickers[r.s];
    if (t && !oldPage(r.pg) && !samePrice(r.p, t.p)) {
      otherCoin++;
      continue;
    }
    const cur = bestForSym.get(r.s);
    if (!cur || (r.mc ?? 0) > (cur.mc ?? 0)) bestForSym.set(r.s, r);
  }
  const cgIds = new Set(cgRows.map((r) => r.id));
  for (const r of extraRows) {
    if (cgIds.has(r.id)) continue;
    const cur = extraBySym.get(r.s);
    if (samePrice(r.p, tickers[r.s]?.p ?? 0) && (!cur || (r.mc ?? 0) > (cur.mc ?? 0))) extraBySym.set(r.s, r);
  }

  const now = Date.now();
  const rows: CoinRow[] = [];
  const used = new Set<string>();
  const usedLore = new Set<string>();
  let freshened = 0;
  for (const base of cgRows) {
    const { pg, ...r } = base;
    const best = bestForSym.get(r.s) === base;

    const old = oldPage(pg);
    // newer market numbers from CoinLore (same id, or same symbol for the biggest coin with it), if they agree
    const f = loreById.get(r.id) ?? loreByName.get(key(r.s, r.n)) ?? (best ? loreBySym.get(r.s) : undefined);
    const fresh = !!f && !usedLore.has(f.nameid) && applyLore(r, f, old);
    if (fresh) {
      usedLore.add(f.nameid);
      freshened++;
    }

    // no fresh source for this coin's % changes: show "-" rather than day-old numbers
    if (!fresh && old) Object.assign(r, { c1: null, c24: null, c7: null });
    // sparkline signals: need real volume and a recent CoinGecko page
    if (r.src === "s" && ((r.v ?? 0) < MIN_VOL || old))
      Object.assign(r, { src: "-", sc: 0, sig: null, why: ["data"], rsi: null });

    if (best && tickers[r.s]) {
      const t = tickers[r.s];
      r.q = r.s;
      r.ex = t.ex;
      if (r.mc) r.mc = Math.round((r.mc * t.p) / r.p);
      r.p = Number(t.p.toPrecision(6));
      if (t.c24 != null) r.c24 = r2(t.c24);
      used.add(r.s);
      const a = deep.get(r.s);
      if (a) {
        Object.assign(r, { src: "k", ex: a.ex, sc: a.score, sig: a.sig, why: a.why, rsi: a.rsi });
        if (r.c1 == null) r.c1 = a.c1;
        if (r.c7 == null) r.c7 = a.c7;
      }
    }
    rows.push(r);
  }
  for (const [sym, t] of Object.entries(tickers)) {
    if (used.has(sym) || t.qv < 1_000) continue;
    const a = deep.get(sym);
    const x = extraBySym.get(sym);
    if (!x && looksLikeShare(t.ex, sym, shares)) continue;
    const f = x ? undefined : loreBySym.get(sym);
    const known = f && !usedLore.has(f.nameid) && samePrice(f.p, t.p) ? f : undefined;
    rows.push({
      id: x?.id ?? `x:${sym}`,
      s: sym,
      n: x?.n ?? (known?.n || sym),
      img: x?.img,
      rk: x?.rk,
      p: Number(t.p.toPrecision(6)),
      c1: a?.c1 ?? x?.c1 ?? r2(known?.c1),
      c24: r2(t.c24),
      c7: a?.c7 ?? x?.c7 ?? r2(known?.c7),
      v: Math.max(Math.round(t.qv), x?.v ?? 0),
      mc: (x?.mc ? Math.round((x.mc * t.p) / x.p) : known?.mc) ?? null,
      q: sym,
      ex: a?.ex ?? t.ex,
      src: a && a.sig !== null ? "k" : "-",
      sc: a?.score ?? 0,
      sig: a ? a.sig : null,
      why: a?.why ?? ["data"],
      rsi: a?.rsi ?? null,
    });
  }
  rows.sort((a, b) => (b.mc ?? 0) - (a.mc ?? 0) || (b.v ?? 0) - (a.v ?? 0));

  const prevCoins = read<CoinRow>("coins.json");
  const counts = { k: rows.filter((r) => r.src === "k").length, s: rows.filter((r) => r.src === "s").length, fresh: freshened };
  if (shrunk(rows.length, prevCoins)) log(`coins: only ${rows.length} rows, keeping previous file`);
  else write("coins.json", rows, { exchanges: ok, ...counts });
  log(`coins: ${rows.length} rows (${counts.k} from 1h candles, ${counts.s} from 7d sparkline, ${freshened} freshened by CoinLore)`);
  status.coins = { rows: rows.length, ...counts, otherCoin, lookedUp: extraBySym.size, unnamed: rows.filter((r) => r.id.startsWith("x:")).length };

  // 7. buy signals, and the result of the ones given 24h ago
  const coinById = new Map(rows.map((r) => [r.id, r]));
  const flowByKey = new Map(flows.map((r) => [signalKey(r), r]));
  const coinPrice = (id: string) => {
    const r = coinById.get(id);
    return (r?.q && tickers[r.q]?.p) || r?.p;
  };
  const picks = pickSignals(rows, flows);
  const history = updateHistory(oldSignals, picks, (x) => (x.kind === "cex" ? coinPrice(x.id) : poolPrice.get(x.id)), tickers.BTC?.p, now);
  const picked = new Set(picks.map(signalKey));
  // newest log entry of every coin that qualifies right now, with current numbers
  const active = [...new Map(history.filter((x) => picked.has(signalKey(x)) && !x.t1).map((x) => [signalKey(x), x])).values()].map((x): ActiveSignal => {
    if (x.kind === "cex") {
      const r = coinById.get(x.id)!;
      return { ...x, sc: r.sc, why: r.why, p: coinPrice(x.id)!, c1: r.c1, c24: r.c24, v: r.v, mc: r.mc };
    }
    const r = flowByKey.get(signalKey(x))!;
    const { wb, ws, sb, ss, kb, ks } = r;
    return { ...x, sc: r.sc, why: r.why, p: r.p, c1: r.c1, c24: r.c24, v: r.v24, mc: r.mc, liq: r.liq, flow: { wb, ws, sb, ss, kb, ks } };
  });
  active.sort((a, b) => b.sc - a.sc);
  const signalFile: SignalFile = { v: 1, t: Date.now(), active, history, stats: { cex: statsOf(history, "cex"), dex: statsOf(history, "dex") } };
  writeFileSync(join(DIR, "signals.json"), JSON.stringify(signalFile));
  log(`signals: ${active.length} active, ${history.length} logged`);
  status.signals = { active: active.length, logged: history.length, stats: signalFile.stats };

  status.finished = new Date().toISOString();
  status.seconds = Math.round((Date.now() - t0) / 1000);
  writeFileSync(join(DIR, "status.json"), JSON.stringify(status, null, 1));
  // tiny file the website polls to know whether the big files changed
  // (c and d are the times inside coins.json and dex.json, also when the previous file was kept)
  const madeAt = (name: string) => read<unknown>(name)?.t;
  writeFileSync(join(DIR, "meta.json"), JSON.stringify({ t: Date.now(), c: madeAt("coins.json"), d: madeAt("dex.json"), coins: rows.length, ok }));
  log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
