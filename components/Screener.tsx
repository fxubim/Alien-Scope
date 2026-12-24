"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { isLight, type Meta, outdated } from "@/lib/coins";
import { ago, fmtAge, fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { CHAIN_LABEL, reasonText, RISK_TEXT, SIGNAL_LABEL, sigKey } from "@/lib/reasons";
import type { CoinRow, DataFile, DexRow, Signal } from "@/lib/types";

type Live = { t: number; ok: string[]; m: Record<string, [number, number | null]> };
type Tab = "cex" | "dex";
type SortDir = 1 | -1;

const PAGE = 100;
const SIGNALS: Signal[] = [2, 1, 0, -1, -2, null];
const IMG = "https://coin-images.coingecko.com/coins/images/";
const TV_EX: Record<string, string> = { bn: "BINANCE", okx: "OKX", gate: "GATEIO", mexc: "MEXC", bg: "BITGET", kc: "KUCOIN" };
const EX_NAME: Record<string, string> = { bn: "Binance", okx: "OKX", gate: "Gate", mexc: "MEXC", bg: "Bitget", kc: "KuCoin" };
const DS_CHAIN: Record<string, string> = { eth: "ethereum", polygon_pos: "polygon", avax: "avalanche", "sui-network": "sui" };

const VOL_OPTS = [0, 10_000, 100_000, 1_000_000, 10_000_000];
const FAV_KEY = "alien-scope:favorit";
const MC_OPTS = [0, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000];

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

function SignalBadge({ s, stable }: { s: Signal; stable?: boolean }) {
  if (stable) return <span className="inline-block min-w-[5.5rem] whitespace-nowrap rounded-sm px-2 py-0.5 text-center text-[11px] font-semibold text-sky-300 ring-1 ring-sky-700">Stablecoin</span>;
  const cls =
    s === 2
      ? "bg-up text-black"
      : s === 1
        ? "bg-up/15 text-up ring-1 ring-up/40"
        : s === 0
          ? "bg-line-strong/70 text-ink-2"
          : s === -1
            ? "bg-down/15 text-down ring-1 ring-down/40"
            : s === -2
              ? "bg-down text-white"
              : "bg-transparent text-muted ring-1 ring-line-strong";
  return <span className={`inline-block min-w-[5.5rem] whitespace-nowrap rounded-sm px-2 py-0.5 text-center text-[11px] font-semibold ${cls}`}>{SIGNAL_LABEL[sigKey(s)]}</span>;
}

function Pct({ x }: { x: number | null | undefined }) {
  const c = x == null ? "text-muted" : x > 0 ? "text-up" : x < 0 ? "text-down" : "text-muted";
  return <span className={`tabular-nums ${c}`}>{fmtPct(x)}</span>;
}

function Th({ label, k, sort, setSort, right = true }: { label: string; k: string; sort: [string, SortDir]; setSort: (s: [string, SortDir]) => void; right?: boolean }) {
  const active = sort[0] === k;
  return (
    <th scope="col" aria-sort={active ? (sort[1] === -1 ? "descending" : "ascending") : "none"} className={right ? "text-right" : "text-left"}>
      <button
        onClick={() => setSort([k, active ? ((-sort[1]) as SortDir) : -1])}
        className={`w-full cursor-pointer whitespace-nowrap px-2 py-2.5 font-medium -outline-offset-2 hover:text-ink ${right ? "text-right" : "text-left"} ${active ? "text-ink" : ""}`}
      >
        {label}
        {active ? (sort[1] === -1 ? " ▼" : " ▲") : ""}
      </button>
    </th>
  );
}

function cmp(a: unknown, b: unknown, dir: SortDir) {
  const na = a == null || (typeof a === "number" && !Number.isFinite(a));
  const nb = b == null || (typeof b === "number" && !Number.isFinite(b));
  if (na && nb) return 0;
  if (na) return 1; // empty values always last
  if (nb) return -1;
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b) * dir;
  return ((a as number) - (b as number)) * dir;
}

/** How old the prices and the analysis are. Has its own clock, so the big table is not drawn again every 5 seconds. */
function Freshness({ liveT, dataT }: { liveT?: number; dataT?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const a = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(a);
  }, []);
  const lost = !!liveT && now - liveT > 3 * 60_000;
  const stale = !!dataT && now - dataT > 45 * 60_000;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted">
      <span className={`inline-flex items-center gap-1.5 ${lost ? "text-warn" : ""}`}>
        <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${!liveT ? "bg-line-strong" : lost ? "bg-warn" : "bg-up"}`} />
        {lost ? "Harga live terputus" : "LIVE"} <b className={`font-medium ${lost ? "text-warn" : "text-ink-2"}`}>{ago(liveT, now)}</b>
      </span>
      <span className={stale ? "text-warn" : ""}>
        Analisa <b className={`font-medium ${stale ? "text-warn" : "text-ink-2"}`}>{ago(dataT, now)}</b>
        {stale ? " · robot tertunda" : " · tiap ±15 mnt"}
      </span>
    </p>
  );
}

export default function Screener() {
  const [tab, setTab] = useState<Tab>("cex");
  const [coins, setCoins] = useState<DataFile<CoinRow> | null>(null);
  const [dex, setDex] = useState<DataFile<DexRow> | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [err, setErr] = useState(false);

  const [q, setQ] = useState("");
  const [sigs, setSigs] = useState<Set<string>>(new Set());
  const [minVol, setMinVol] = useState(0);
  const [minMc, setMinMc] = useState(0);
  const [chain, setChain] = useState("all");
  const [hideRisky, setHideRisky] = useState(false);
  const [showQuiet, setShowQuiet] = useState(false);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [onlyFav, setOnlyFav] = useState(false);
  const [sortCex, setSortCex] = useState<[string, SortDir]>(["mc", -1]);
  const [sortDex, setSortDex] = useState<[string, SortDir]>(["v24", -1]);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  // times of the files on screen, and whether all coins are wanted / there
  const have = useRef<{ c: number | null; d: number | null; full: boolean }>({ c: null, d: null, full: false });
  const wantFull = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "/" jumps to search, like most trading terminals
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // the robot drops null fields to keep files small; restore `sig: null` for "Data kurang"
  const loadCoins = useCallback(async () => {
    const c = await getJson<DataFile<CoinRow>>(wantFull.current ? "/api/coins?full=1" : "/api/coins");
    const full = !!c && !isLight(c);
    if (!c) return;
    // never go back to an older file or from all coins to a part of them; all coins may be a few minutes older
    const h = have.current;
    if (h.c !== null && (full === h.full ? c.t < h.c : h.full && c.t <= h.c)) return;
    for (const r of c.rows) r.sig ??= null;
    have.current = { ...have.current, c: c.t, full };
    setCoins(c);
  }, []);
  const loadDex = useCallback(async () => {
    const d = await getJson<DataFile<DexRow>>("/api/dex");
    if (!d || d.t < (have.current.d ?? 0)) return;
    for (const r of d.rows) r.sig ??= null;
    have.current = { ...have.current, d: d.t };
    setDex(d);
  }, []);
  const checkMeta = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const m = await getJson<Meta>("/api/meta");
    if (!m) return;
    const { c, d, full } = have.current;
    await Promise.all([(outdated(c, m, "c") || (wantFull.current && !full)) && loadCoins(), outdated(d, m, "d") && loadDex()]);
    setErr(have.current.c === null && have.current.d === null);
  }, [loadCoins, loadDex]);
  const loadLive = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const l = await getJson<Live>("/api/live");
    if (l) setLive(l);
  }, []);

  useEffect(() => {
    loadLive();
    Promise.all([loadCoins(), loadDex()]).then(() => {
      setErr(have.current.c === null && have.current.d === null);
      checkMeta();
    });
    const a = setInterval(checkMeta, 60_000);
    const b = setInterval(loadLive, 30_000);
    // back to this tab: do not wait for the next round
    const onShow = () => (checkMeta(), loadLive());
    document.addEventListener("visibilitychange", onShow);
    return () => {
      [a, b].forEach(clearInterval);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [loadCoins, loadDex, loadLive, checkMeta]);

  // favorites live in this browser only
  useEffect(() => {
    const read = () => {
      try {
        const x: unknown = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
        if (Array.isArray(x)) setFavs(new Set(x.filter((i) => typeof i === "string")));
      } catch {
        // storage blocked or broken: start empty
      }
    };
    read();
    window.addEventListener("storage", read); // changed in another tab
    return () => window.removeEventListener("storage", read);
  }, []);
  const toggleFav = (id: string) =>
    setFavs((prev) => {
      const n = new Set(prev);
      if (!n.delete(id)) n.add(id);
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify([...n]));
      } catch {
        // private mode: keeps working until the page closes
      }
      return n;
    });

  useEffect(() => setPage(0), [tab, q, sigs, minVol, minMc, chain, hideRisky, showQuiet, onlyFav, sortCex, sortDex]);

  // CEX rows with live prices laid over the robot's data
  const cexRows = useMemo(() => {
    if (!coins) return [];
    return coins.rows.map((r) => {
      const l = r.q ? live?.m[r.q] : undefined;
      // far from the robot's price: another coin with the same ticker is busier on some exchange right now
      const same = l && l[0] / r.p < 1.5 && r.p / l[0] < 1.5;
      return same ? { ...r, p: l[0], c24: l[1] ?? r.c24, live: true } : { ...r, live: false };
    });
  }, [coins, live]);

  const dq = useDeferredValue(q);
  const needle = dq.trim().toLowerCase();
  const partial = !!coins && isLight(coins);
  const needFull = tab === "cex" && (showQuiet || !!needle || sigs.has("null") || onlyFav);
  useEffect(() => {
    if (!needFull) return;
    wantFull.current = true;
    if (partial) loadCoins();
  }, [needFull, partial, loadCoins]);
  const sigOk = (s: Signal) => sigs.size === 0 || sigs.has(sigKey(s));

  const cexView = useMemo(() => {
    // Coins almost nobody trades ("Data kurang") are hidden unless asked for, searched or picked.
    const quietOk = showQuiet || !!needle || sigs.has("null") || onlyFav;
    const out = cexRows.filter(
      (r) =>
        (!onlyFav || favs.has(r.id)) &&
        sigOk(r.sig) &&
        (quietOk || r.sig !== null || r.why[0] === "stable") &&
        (r.v ?? 0) >= minVol &&
        (minMc === 0 || (r.mc ?? 0) >= minMc) &&
        (!needle || r.s.toLowerCase().includes(needle) || r.n.toLowerCase().includes(needle)),
    );
    const [k, dir] = sortCex;
    const key = k === "sig" ? (r: CoinRow) => r.sig : (r: CoinRow) => (r as unknown as Record<string, unknown>)[k];
    return out.sort((a, b) => cmp(key(a), key(b), dir));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cexRows, sigs, minVol, minMc, needle, sortCex, showQuiet, onlyFav, favs]);

  const dexView = useMemo(() => {
    if (!dex) return [];
    const out = dex.rows.filter(
      (r) =>
        sigOk(r.sig) &&
        (r.v24 ?? 0) >= minVol &&
        (chain === "all" || r.ch === chain) &&
        (!hideRisky || r.risk.length === 0) &&
        (!needle || r.s.toLowerCase().includes(needle) || r.n.toLowerCase().includes(needle) || r.tok?.toLowerCase() === needle),
    );
    const [k, dir] = sortDex;
    const key = (r: DexRow) =>
      k === "bs" ? ((r.b1 ?? 0) + (r.s1 ?? 0) ? (r.b1 ?? 0) / ((r.b1 ?? 0) + (r.s1 ?? 0)) : null) : (r as unknown as Record<string, unknown>)[k];
    return [...out].sort((a, b) => cmp(key(a), key(b), dir));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dex, sigs, minVol, chain, hideRisky, needle, sortDex]);

  const view = tab === "cex" ? cexView : dexView;
  const pages = Math.max(1, Math.ceil(view.length / PAGE));
  const cur = Math.min(page, pages - 1); // fresh data can leave fewer pages
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of (tab === "cex" ? cexRows : dex?.rows) ?? []) c[sigKey(r.sig)] = (c[sigKey(r.sig)] ?? 0) + 1;
    if (tab === "cex") c.null = (c.null ?? 0) + Number(coins?.info?.quiet ?? 0);
    return c;
  }, [tab, cexRows, dex, coins]);
  const total = Number(coins?.info?.total ?? coins?.rows.length ?? 0);
  const chains = useMemo(() => [...new Set(dex?.rows.map((r) => r.ch) ?? [])], [dex]);

  const dataT = tab === "cex" ? coins?.t : dex?.t;

  const toggleSig = (s: Signal) =>
    setSigs((prev) => {
      const n = new Set(prev);
      const k = sigKey(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div className="mx-auto max-w-[1500px] px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-lg font-semibold text-ink sm:text-xl">
          Screener crypto <span className="ml-1 text-sm font-normal text-muted">
            {coins ? total.toLocaleString("id-ID") : "…"} koin · {dex ? dex.rows.length.toLocaleString("id-ID") : "…"} token DEX · sinyal teknikal otomatis
          </span>
        </h1>
        <Freshness liveT={live?.t} dataT={dataT} />
      </header>

      <MarketPulse rows={cexRows} onPick={(sym) => { setTab("cex"); setQ(sym); }} />

      {err && <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Data belum siap. Robot analisa belum pernah jalan atau sedang gangguan.</div>}

      <div role="tablist" className="mt-4 flex gap-1 border-b border-line">
        {(
          [
            ["cex", `Koin (${total.toLocaleString("id-ID")})`],
            ["dex", `Token DEX semua chain (${(dex?.rows.length ?? 0).toLocaleString("id-ID")})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k);
              setOpen(null);
            }}
            role="tab"
            aria-selected={tab === k}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${tab === k ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink-2"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {SIGNALS.map((s) => (
          <button
            key={sigKey(s)}
            onClick={() => toggleSig(s)}
            aria-pressed={sigs.has(sigKey(s))}
            className={`min-h-10 cursor-pointer rounded-md border px-2 py-1 text-left text-xs transition-colors duration-200 sm:min-h-0 ${sigs.has(sigKey(s)) ? "border-brand bg-surface-2" : "border-line bg-surface hover:border-line-strong"}`}
          >
            <SignalBadge s={s} />
            <span className="ml-1.5 font-mono tabular-nums text-ink-2">{(counts[sigKey(s)] ?? 0).toLocaleString("id-ID")}</span>
          </button>
        ))}
        {sigs.size > 0 && (
          <button onClick={() => setSigs(new Set())} className="px-2 text-xs text-muted underline">
            reset
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {tab === "cex" && (
          <button
            onClick={() => setOnlyFav(!onlyFav)}
            aria-pressed={onlyFav}
            className={`min-h-10 cursor-pointer rounded-md border px-3 py-1.5 transition-colors sm:min-h-0 ${onlyFav ? "border-brand bg-surface-2 text-ink" : "border-line-strong bg-surface text-ink-2 hover:text-ink"}`}
          >
            <span aria-hidden className="text-brand">★</span> Favorit <span className="font-mono tabular-nums">{favs.size}</span>
          </button>
        )}
        <div className="relative w-full sm:w-auto">
        <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 fill-muted"><path d="M8.5 3a5.5 5.5 0 0 1 4.38 8.83l3.65 3.64-1.06 1.06-3.64-3.65A5.5 5.5 0 1 1 8.5 3Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /></svg>
        <input
          type="search"
          aria-label="Cari koin atau token"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          ref={searchRef}
          placeholder={tab === "cex" ? "Cari koin (BTC, solana…)   /" : "Cari token / alamat kontrak   /"}
          className="w-full rounded-md border border-line-strong bg-surface py-1.5 pr-3 pl-9 text-ink outline-none transition-colors placeholder:text-muted focus:border-brand sm:w-72"
        />
        </div>
        <label className="text-muted">
          Volume min{" "}
          <select value={minVol} onChange={(e) => setMinVol(Number(e.target.value))} className="rounded-md border border-line-strong bg-surface px-2 py-1.5 text-ink outline-none focus:border-brand">
            {VOL_OPTS.map((v) => (
              <option key={v} value={v}>
                {v ? fmtUsd(v) : "semua"}
              </option>
            ))}
          </select>
        </label>
        {tab === "cex" ? (
          <label className="text-muted">
            Market cap min{" "}
            <select value={minMc} onChange={(e) => setMinMc(Number(e.target.value))} className="rounded-md border border-line-strong bg-surface px-2 py-1.5 text-ink outline-none focus:border-brand">
              {MC_OPTS.map((v) => (
                <option key={v} value={v}>
                  {v ? fmtUsd(v) : "semua"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {tab === "cex" ? (
          <label className="flex items-center gap-1 text-muted">
            <input type="checkbox" className="accent-[var(--color-brand)]" checked={showQuiet} onChange={(e) => setShowQuiet(e.target.checked)} /> Tampilkan koin sepi (Data kurang)
          </label>
        ) : (
          <>
            <label className="text-muted">
              Chain{" "}
              <select value={chain} onChange={(e) => setChain(e.target.value)} className="rounded-md border border-line-strong bg-surface px-2 py-1.5 text-ink outline-none focus:border-brand">
                <option value="all">Semua</option>
                {chains.map((c) => (
                  <option key={c} value={c}>
                    {CHAIN_LABEL[c] ?? c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-muted">
              <input type="checkbox" className="accent-[var(--color-brand)]" checked={hideRisky} onChange={(e) => setHideRisky(e.target.checked)} /> Sembunyikan yang berisiko
            </label>
          </>
        )}
        <span className="ml-auto text-xs text-muted">{view.length.toLocaleString("id-ID")} hasil{needFull && partial ? " · memuat semua koin…" : " · klik baris untuk lihat alasan"}</span>
      </div>

      <div className="mt-3 max-h-[80vh] overflow-auto rounded-lg border border-line bg-canvas">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-surface text-[11px] text-muted">
            {tab === "cex" ? (
              <tr>
                <Th label="#" k="rk" sort={sortCex} setSort={setSortCex} right={false} />
                <Th label="Koin" k="s" sort={sortCex} setSort={setSortCex} right={false} />
                <Th label="Harga" k="p" sort={sortCex} setSort={setSortCex} />
                <Th label="1j" k="c1" sort={sortCex} setSort={setSortCex} />
                <Th label="24j" k="c24" sort={sortCex} setSort={setSortCex} />
                <Th label="7 hari" k="c7" sort={sortCex} setSort={setSortCex} />
                <Th label="Volume 24j" k="v" sort={sortCex} setSort={setSortCex} />
                <Th label="Market cap" k="mc" sort={sortCex} setSort={setSortCex} />
                <Th label="RSI" k="rsi" sort={sortCex} setSort={setSortCex} />
                <Th label="Sinyal" k="sc" sort={sortCex} setSort={setSortCex} />
              </tr>
            ) : (
              <tr>
                <Th label="Token" k="s" sort={sortDex} setSort={setSortDex} right={false} />
                <Th label="Harga" k="p" sort={sortDex} setSort={setSortDex} />
                <Th label="5m" k="c5m" sort={sortDex} setSort={setSortDex} />
                <Th label="1j" k="c1" sort={sortDex} setSort={setSortDex} />
                <Th label="6j" k="c6" sort={sortDex} setSort={setSortDex} />
                <Th label="24j" k="c24" sort={sortDex} setSort={setSortDex} />
                <Th label="Volume 24j" k="v24" sort={sortDex} setSort={setSortDex} />
                <Th label="Likuiditas" k="liq" sort={sortDex} setSort={setSortDex} />
                <Th label="Umur" k="age" sort={sortDex} setSort={setSortDex} />
                <Th label="Beli/Jual 1j" k="bs" sort={sortDex} setSort={setSortDex} />
                <Th label="Sinyal" k="sc" sort={sortDex} setSort={setSortDex} />
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-line/60 [&>tr:nth-child(even)]:bg-white/[0.012]">
            {tab === "cex"
              ? (cexView.slice(cur * PAGE, cur * PAGE + PAGE) as (CoinRow & { live: boolean })[]).map((r) => (
                  <CexRow key={r.id} r={r} fav={favs.has(r.id)} onFav={() => toggleFav(r.id)} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
                ))
              : dexView.slice(cur * PAGE, cur * PAGE + PAGE).map((r) => <DexRowView key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
            {view.length === 0 && !dataT && <Skeleton />}
            {view.length === 0 && dataT && (
              <tr>
                <td colSpan={11} className="p-8 text-center text-muted">
                  {needFull && partial
                    ? "Memuat semua koin…"
                    : tab === "cex" && onlyFav && favs.size === 0
                      ? "Belum ada favorit. Klik bintang di samping nama koin untuk menyimpannya di sini."
                      : "Tidak ada yang cocok dengan filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2 text-sm">
        <button disabled={cur === 0} onClick={() => setPage(cur - 1)} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 hover:border-brand disabled:opacity-30 disabled:hover:border-line-strong">
          ← Sebelumnya
        </button>
        <span className="text-muted">
          Halaman {cur + 1} / {pages}
        </span>
        <button disabled={cur + 1 >= pages} onClick={() => setPage(cur + 1)} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 hover:border-brand disabled:opacity-30 disabled:hover:border-line-strong">
          Berikutnya →
        </button>
      </div>

      <footer className="mt-10 space-y-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        <p>
          <b className="text-ink-2">Bukan nasihat keuangan.</b> Sinyal dihitung otomatis dengan rumus dari indikator teknikal (tren EMA20/50, RSI14, MACD, lonjakan volume; untuk DEX: tekanan beli/jual, momentum, perputaran
          volume, dan tanda risiko). Sinyal bisa salah, terutama untuk koin kecil dan token baru. Selalu riset sendiri (DYOR) dan jangan pakai uang yang tidak siap hilang.
        </p>
        <p>
          Data: CoinGecko, CoinLore, Binance, OKX, Bitget, KuCoin, Gate, MEXC, GeckoTerminal. Skor: Strong Buy ≥ 4, Buy ≥ 2, Sell ≤ -2, Strong Sell ≤ -4. Koin dengan data transaksi terlalu sedikit diberi label &quot;Data kurang&quot;.
        </p>
      </footer>
    </div>
  );
}

function Skeleton() {
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => (
        <tr key={i}>
          <td colSpan={11} className="px-2 py-2.5">
            <div className="h-4 animate-pulse rounded bg-surface-2" style={{ width: `${60 + ((i * 37) % 40)}%` }} />
          </td>
        </tr>
      ))}
    </>
  );
}

function Cell({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 px-3 py-2.5 ${className}`}>
      <h2 className="text-xs text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Mover({ r, onPick }: { r: CoinRow; onPick: (sym: string) => void }) {
  return (
    <button onClick={() => onPick(r.s)} title={`Cari ${r.s}`} className="flex w-full items-center justify-between gap-2 rounded px-1 text-left text-[13px] leading-6 hover:bg-surface-2">
      <span className="truncate font-medium text-ink">{r.s}</span>
      <Pct x={r.c24} />
    </button>
  );
}

/** Market overview: mood of all analysed coins + biggest movers among liquid coins. */
function MarketPulse({ rows, onPick }: { rows: (CoinRow & { live: boolean })[]; onPick: (sym: string) => void }) {
  const m = useMemo(() => {
    let buy = 0, sell = 0, flat = 0;
    for (const r of rows) {
      if (r.sig === null || r.why[0] === "stable") continue;
      if (r.sig > 0) buy++;
      else if (r.sig < 0) sell++;
      else flat++;
    }
    const liquid = rows.filter((r) => (r.v ?? 0) >= 1_000_000 && r.c24 != null && Math.abs(r.c24) <= 500 && r.why[0] !== "stable");
    const by = [...liquid].sort((a, b) => (b.c24 ?? 0) - (a.c24 ?? 0));
    const pick = (s: string) => rows.find((r) => r.s === s && r.q);
    return { buy, sell, flat, total: buy + sell + flat, up: by.slice(0, 4), down: by.slice(-4).reverse(), btc: pick("BTC"), eth: pick("ETH") };
  }, [rows]);
  if (!rows.length)
    return (
      <div className="mt-3 h-[92px] animate-pulse rounded-lg border border-line bg-surface" />
    );
  const pct = (n: number) => (m.total ? (n / m.total) * 100 : 0);
  const mood = m.buy > m.sell * 1.3 ? ["Lebih banyak sinyal buy", "text-up"] : m.sell > m.buy * 1.3 ? ["Lebih banyak sinyal sell", "text-down"] : ["Seimbang", "text-ink-2"];
  return (
    <div className="mt-3 grid grid-cols-2 divide-line overflow-hidden rounded-lg border border-line bg-surface max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*]:border-line lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:divide-x [&>*:nth-child(odd)]:max-lg:border-r">
      <Cell title="Sentimen sinyal" className="col-span-2 lg:col-span-1">
        <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-[13px] tabular-nums">
          <span className="text-up">{m.buy.toLocaleString("id-ID")} buy</span>
          <span className="text-muted">{m.flat.toLocaleString("id-ID")} netral</span>
          <span className="text-down">{m.sell.toLocaleString("id-ID")} sell</span>
        </div>
        <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-sm bg-surface-2" role="img" aria-label={`${m.buy} buy, ${m.flat} netral, ${m.sell} sell`}>
          <div className="bg-up" style={{ width: `${pct(m.buy)}%` }} />
          <div className="bg-line-strong" style={{ width: `${pct(m.flat)}%` }} />
          <div className="bg-down" style={{ width: `${pct(m.sell)}%` }} />
        </div>
        <p className={`mt-1.5 text-xs ${mood[1]}`}>{mood[0]}</p>
      </Cell>
      <Cell title="BTC · ETH">
        {[m.btc, m.eth].map((r) =>
          r ? (
            <button key={r.s} onClick={() => onPick(r.s)} className="flex w-full items-baseline justify-between gap-2 rounded px-1 text-[13px] leading-6 hover:bg-surface-2">
              <span className="font-medium text-ink">{r.s}</span>
              <span className="font-mono whitespace-nowrap tabular-nums max-sm:text-[11px]">
                <span className="text-ink">{fmtPrice(r.p)}</span> <Pct x={r.c24} />
              </span>
            </button>
          ) : null,
        )}
      </Cell>
      <Cell title="Top naik 24j (vol > $1jt)">
        <div className="mt-0.5">{m.up.slice(0, 3).map((r) => <Mover key={r.id} r={r} onPick={onPick} />)}</div>
      </Cell>
      <Cell title="Top turun 24j (vol > $1jt)" className="max-lg:col-span-2">
        <div className="mt-0.5">{m.down.slice(0, 3).map((r) => <Mover key={r.id} r={r} onPick={onPick} />)}</div>
      </Cell>
    </div>
  );
}

function Reasons({ why, extra }: { why: string[]; extra?: React.ReactNode }) {
  return (
    <ul className="list-inside list-disc space-y-0.5 text-ink-2">
      {why.length ? why.map((w) => <li key={w}>{reasonText(w)}</li>) : <li>Semua indikator netral</li>}
      {extra}
    </ul>
  );
}

function CexRow({ r, fav, onFav, open, onToggle }: { r: CoinRow & { live: boolean }; fav: boolean; onFav: () => void; open: boolean; onToggle: () => void }) {
  const tv = r.q && r.ex ? `https://www.tradingview.com/chart/?symbol=${TV_EX[r.ex]}:${r.q}USDT` : null;
  return (
    <>
      <tr onClick={onToggle} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle())} tabIndex={0} aria-expanded={open} className={`cursor-pointer transition-colors hover:bg-surface-2 ${open ? "bg-surface-2" : ""}`}>
        <td className="px-2 py-[5px] text-muted tabular-nums">{r.rk ?? "-"}</td>
        <td className="px-2 py-[5px]">
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => (e.stopPropagation(), onFav())}
              onKeyDown={(e) => e.stopPropagation()}
              aria-pressed={fav}
              aria-label={`Favorit ${r.s}`}
              title={fav ? "Hapus dari favorit" : "Simpan ke favorit"}
              className={`-my-1 -ml-1 cursor-pointer px-1 py-1 text-sm leading-none ${fav ? "text-brand" : "text-muted hover:text-brand"}`}
            >
              {fav ? "★" : "☆"}
            </button>
            {r.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={IMG + r.img} alt="" width={20} height={20} loading="lazy" decoding="async" className="h-5 w-5 rounded-full" />
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 text-[9px]">{r.s.slice(0, 2)}</span>
            )}
            <span className="font-semibold text-ink">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-muted max-sm:max-w-14">{r.n}</span>
          </div>
        </td>
        <td className="px-2 py-[5px] text-right whitespace-nowrap tabular-nums text-ink">
          {fmtPrice(r.p)}
          {r.live && <span title="harga live" className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-up align-middle" />}
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c1} />
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c24} />
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c7} />
        </td>
        <td className="px-2 py-[5px] text-right tabular-nums text-ink-2">{fmtUsd(r.v)}</td>
        <td className="px-2 py-[5px] text-right tabular-nums text-ink-2">{fmtUsd(r.mc)}</td>
        <td className={`px-2 py-[5px] text-right tabular-nums ${r.rsi == null ? "text-muted/60" : r.rsi < 30 ? "text-up" : r.rsi > 70 ? "text-down" : "text-ink-2"}`}>{r.rsi ?? "-"}</td>
        <td className="px-2 py-[5px] text-right">
          <span className="inline-flex items-center gap-2">
            {r.sig !== null && r.why[0] !== "stable" && <span className={`w-6 text-right font-mono text-xs tabular-nums ${r.sc > 0 ? "text-up" : r.sc < 0 ? "text-down" : "text-muted"}`}>{r.sc > 0 ? `+${r.sc}` : r.sc}</span>}
            <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
          </span>
        </td>
      </tr>
      {open && (
        <tr className="bg-surface-2/70">
          <td />
          <td colSpan={9} className="px-2 py-3 text-xs">
            <div className="flex flex-wrap gap-8">
              <div>
                <div className="mb-1 font-semibold text-ink">
                  Kenapa {SIGNAL_LABEL[sigKey(r.sig)]}? (skor {r.sc > 0 ? "+" : ""}
                  {r.sc})
                </div>
                <Reasons why={r.why} />
                <div className="mt-2 text-muted">
                  {r.src === "k" ? `Dianalisa dari 200 candle 1 jam di ${EX_NAME[r.ex ?? ""] ?? r.ex}.` : r.src === "s" ? "Dianalisa dari grafik harga 7 hari (per jam) CoinGecko, tanpa data volume." : "Tidak cukup data untuk dianalisa."}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                {!r.id.startsWith("x:") && (
                  <a className="text-brand hover:underline" href={`https://www.coingecko.com/en/coins/${r.id}`} target="_blank" rel="noreferrer">
                    Lihat di CoinGecko ↗
                  </a>
                )}
                {tv && (
                  <a className="text-brand hover:underline" href={tv} target="_blank" rel="noreferrer">
                    Chart TradingView ↗
                  </a>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function DexRowView({ r, open, onToggle }: { r: DexRow; open: boolean; onToggle: () => void }) {
  const trades = (r.b1 ?? 0) + (r.s1 ?? 0);
  const buyPct = trades ? Math.round(((r.b1 ?? 0) / trades) * 100) : null;
  return (
    <>
      <tr onClick={onToggle} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle())} tabIndex={0} aria-expanded={open} className={`cursor-pointer transition-colors hover:bg-surface-2 ${open ? "bg-surface-2" : ""}`}>
        <td className="px-2 py-[5px]">
          <div className="flex items-center gap-2">
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{CHAIN_LABEL[r.ch] ?? r.ch}</span>
            <span className="font-semibold text-ink">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-muted">{r.n}</span>
            {r.risk.length > 0 && (
              <span title={r.risk.map((k) => RISK_TEXT[k]).join(", ")} aria-label={`Berisiko: ${r.risk.map((k) => RISK_TEXT[k]).join(", ")}`} role="img" className="text-warn">
                <svg viewBox="0 0 20 20" aria-hidden className="h-3.5 w-3.5 fill-current"><path d="M10 2 1 18h18L10 2Zm-1 6h2v5H9V8Zm0 6h2v2H9v-2Z" /></svg>
              </span>
            )}
          </div>
        </td>
        <td className="px-2 py-[5px] text-right tabular-nums text-ink">{fmtPrice(r.p)}</td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c5m} />
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c1} />
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c6} />
        </td>
        <td className="px-2 py-[5px] text-right">
          <Pct x={r.c24} />
        </td>
        <td className="px-2 py-[5px] text-right tabular-nums text-ink-2">{fmtUsd(r.v24)}</td>
        <td className={`px-2 py-[5px] text-right tabular-nums ${(r.liq ?? 0) < 10_000 ? "text-warn" : "text-ink-2"}`}>{fmtUsd(r.liq)}</td>
        <td className="whitespace-nowrap px-2 py-[5px] text-right tabular-nums text-ink-2">{fmtAge(r.age)}</td>
        <td className="px-2 py-[5px] text-right tabular-nums">
          {buyPct == null ? (
            <span className="text-muted/60">-</span>
          ) : (
            <span className={buyPct >= 60 ? "text-up" : buyPct <= 40 ? "text-down" : "text-ink-2"}>
              {r.b1}/{r.s1} ({buyPct}%)
            </span>
          )}
        </td>
        <td className="px-2 py-[5px] text-right">
          <span className="inline-flex items-center gap-2">
            {r.sig !== null && r.why[0] !== "stable" && <span className={`w-6 text-right font-mono text-xs tabular-nums ${r.sc > 0 ? "text-up" : r.sc < 0 ? "text-down" : "text-muted"}`}>{r.sc > 0 ? `+${r.sc}` : r.sc}</span>}
            <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
          </span>
        </td>
      </tr>
      {open && (
        <tr className="bg-surface-2/70">
          <td colSpan={11} className="px-2 py-3 text-xs">
            <div className="flex flex-wrap gap-8">
              <div>
                <div className="mb-1 font-semibold text-ink">
                  Kenapa {SIGNAL_LABEL[sigKey(r.sig)]}? (skor {r.sc > 0 ? "+" : ""}
                  {r.sc})
                </div>
                <Reasons
                  why={r.why}
                  extra={r.risk.map((k) => (
                    <li key={k} className="text-warn">
                      Risiko: {RISK_TEXT[k]}
                    </li>
                  ))}
                />
                <div className="mt-2 text-muted">
                  Market cap/FDV {fmtUsd(r.mc)} · transaksi 24j {r.b24} beli / {r.s24} jual
                </div>
                {r.tok && <div className="mt-1 break-all font-mono text-[10px] text-muted">Kontrak: {r.tok}</div>}
              </div>
              <div className="flex flex-col gap-1">
                <a className="text-brand hover:underline" href={`https://www.geckoterminal.com/${r.ch}/pools/${r.pool}`} target="_blank" rel="noreferrer">
                  Chart GeckoTerminal ↗
                </a>
                <a className="text-brand hover:underline" href={`https://dexscreener.com/${DS_CHAIN[r.ch] ?? r.ch}/${r.pool}`} target="_blank" rel="noreferrer">
                  DexScreener ↗
                </a>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
