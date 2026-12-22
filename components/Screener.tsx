"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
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
  if (stable) return <span className="inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold text-sky-300 ring-1 ring-sky-700">Stablecoin</span>;
  const cls =
    s === 2
      ? "bg-emerald-500 text-black"
      : s === 1
        ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
        : s === 0
          ? "bg-line-strong/70 text-ink-2"
          : s === -1
            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
            : s === -2
              ? "bg-rose-500 text-black"
              : "bg-transparent text-muted ring-1 ring-line-strong";
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${cls}`}>{SIGNAL_LABEL[sigKey(s)]}</span>;
}

function Pct({ x }: { x: number | null | undefined }) {
  const c = x == null ? "text-muted" : x > 0 ? "text-up" : x < 0 ? "text-down" : "text-muted";
  return <span className={`tabular-nums ${c}`}>{fmtPct(x)}</span>;
}

function Th({ label, k, sort, setSort, right = true }: { label: string; k: string; sort: [string, SortDir]; setSort: (s: [string, SortDir]) => void; right?: boolean }) {
  const active = sort[0] === k;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort[1] === -1 ? "descending" : "ascending") : "none"}
      onClick={() => setSort([k, active ? ((-sort[1]) as SortDir) : -1])}
      className={`cursor-pointer select-none whitespace-nowrap px-2 py-2.5 font-medium hover:text-ink ${right ? "text-right" : "text-left"} ${active ? "text-ink" : ""}`}
    >
      {label}
      {active ? (sort[1] === -1 ? " ▼" : " ▲") : ""}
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

export default function Screener() {
  const [tab, setTab] = useState<Tab>("cex");
  const [coins, setCoins] = useState<DataFile<CoinRow> | null>(null);
  const [dex, setDex] = useState<DataFile<DexRow> | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [err, setErr] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [q, setQ] = useState("");
  const [sigs, setSigs] = useState<Set<string>>(new Set());
  const [minVol, setMinVol] = useState(0);
  const [minMc, setMinMc] = useState(0);
  const [chain, setChain] = useState("all");
  const [hideRisky, setHideRisky] = useState(false);
  const [showQuiet, setShowQuiet] = useState(false);
  const [sortCex, setSortCex] = useState<[string, SortDir]>(["mc", -1]);
  const [sortDex, setSortDex] = useState<[string, SortDir]>(["v24", -1]);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const metaT = useRef<number | null>(null);
  const loadData = useCallback(async () => {
    const [c, d] = await Promise.all([getJson<DataFile<CoinRow>>("/api/coins"), getJson<DataFile<DexRow>>("/api/dex")]);
    // the robot drops null fields to keep files small; restore `sig: null` for "Data kurang"
    if (c) {
      for (const r of c.rows) r.sig ??= null;
      setCoins(c);
    }
    if (d) {
      for (const r of d.rows) r.sig ??= null;
      setDex(d);
    }
    setErr(!c && !d);
  }, []);
  const checkMeta = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const m = await getJson<{ t: number }>("/api/meta");
    if (!m) return;
    if (metaT.current !== null && m.t !== metaT.current) loadData();
    metaT.current = m.t;
  }, [loadData]);
  const loadLive = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const l = await getJson<Live>("/api/live");
    if (l) setLive(l);
  }, []);

  useEffect(() => {
    loadData();
    loadLive();
    checkMeta();
    const a = setInterval(checkMeta, 60_000);
    const b = setInterval(loadLive, 30_000);
    const c = setInterval(() => setNow(Date.now()), 5_000);
    return () => [a, b, c].forEach(clearInterval);
  }, [loadData, loadLive, checkMeta]);

  useEffect(() => setPage(0), [tab, q, sigs, minVol, minMc, chain, hideRisky, showQuiet, sortCex, sortDex]);

  // CEX rows with live prices laid over the robot's data
  const cexRows = useMemo(() => {
    if (!coins) return [];
    return coins.rows.map((r) => {
      const l = r.q ? live?.m[r.q] : undefined;
      return l ? { ...r, p: l[0], c24: l[1] ?? r.c24, live: true } : { ...r, live: false };
    });
  }, [coins, live]);

  const dq = useDeferredValue(q);
  const needle = dq.trim().toLowerCase();
  const sigOk = (s: Signal) => sigs.size === 0 || sigs.has(sigKey(s));

  const cexView = useMemo(() => {
    // Coins almost nobody trades ("Data kurang") are hidden unless asked for, searched or picked.
    const quietOk = showQuiet || !!needle || sigs.has("null");
    const out = cexRows.filter(
      (r) =>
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
  }, [cexRows, sigs, minVol, minMc, needle, sortCex, showQuiet]);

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
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of (tab === "cex" ? cexRows : dex?.rows) ?? []) c[sigKey(r.sig)] = (c[sigKey(r.sig)] ?? 0) + 1;
    return c;
  }, [tab, cexRows, dex]);
  const chains = useMemo(() => [...new Set(dex?.rows.map((r) => r.ch) ?? [])], [dex]);

  const dataT = tab === "cex" ? coins?.t : dex?.t;
  const stale = dataT ? now - dataT > 45 * 60_000 : false;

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
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={44} height={44} className="h-11 w-11 drop-shadow-[0_0_18px_rgb(163_230_53/0.35)]" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Alien Scope <span className="bg-gradient-to-r from-brand to-up bg-clip-text text-transparent">Crypto Screener</span>
            </h1>
            <p className="text-sm text-muted">
              {coins ? coins.rows.length.toLocaleString("id-ID") : "…"} koin + {dex ? dex.rows.length.toLocaleString("id-ID") : "…"} token DEX · sinyal Buy/Sell otomatis dari
              indikator teknikal
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-up" />
            </span>
            Harga live <b className="font-medium text-ink">{ago(live?.t, now)}</b>
          </span>
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${stale ? "border-warn/40 bg-warn/10 text-warn" : "border-line bg-surface"}`}>
            Analisa <b className="font-medium text-ink">{ago(dataT, now)}</b> · tiap ±15 menit
          </span>
        </div>
      </header>

      <MarketPulse rows={cexRows} onPick={(sym) => { setTab("cex"); setQ(sym); }} />

      {err && <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Data belum siap. Robot analisa belum pernah jalan atau sedang gangguan.</div>}
      {stale && <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Analisa terakhir {ago(dataT, now)}. Robot sedang tertunda; harga tetap live.</div>}

      <div role="tablist" className="mt-6 flex gap-1 border-b border-line">
        {(
          [
            ["cex", `Koin (${coins?.rows.length ?? 0})`],
            ["dex", `Token DEX semua chain (${dex?.rows.length ?? 0})`],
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
            className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${sigs.has(sigKey(s)) ? "border-brand bg-surface-2 shadow-[0_0_0_3px_rgb(163_230_53/0.12)]" : "border-line bg-surface hover:border-line-strong"}`}
          >
            <SignalBadge s={s} />
            <span className="ml-2 tabular-nums text-ink-2">{(counts[sigKey(s)] ?? 0).toLocaleString("id-ID")}</span>
          </button>
        ))}
        {sigs.size > 0 && (
          <button onClick={() => setSigs(new Set())} className="px-2 text-xs text-muted underline">
            reset
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <div className="relative w-full sm:w-auto">
        <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 fill-muted"><path d="M8.5 3a5.5 5.5 0 0 1 4.38 8.83l3.65 3.64-1.06 1.06-3.64-3.65A5.5 5.5 0 1 1 8.5 3Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /></svg>
        <input
          type="search"
          aria-label="Cari koin atau token"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tab === "cex" ? "Cari koin (BTC, solana…)" : "Cari token / alamat kontrak"}
          className="w-full rounded-lg border border-line-strong bg-surface py-2 pr-3 pl-9 text-ink outline-none transition-colors placeholder:text-muted focus:border-brand sm:w-72"
        />
        </div>
        <label className="text-muted">
          Volume min{" "}
          <select value={minVol} onChange={(e) => setMinVol(Number(e.target.value))} className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-ink outline-none focus:border-brand">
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
            <select value={minMc} onChange={(e) => setMinMc(Number(e.target.value))} className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-ink outline-none focus:border-brand">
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
              <select value={chain} onChange={(e) => setChain(e.target.value)} className="rounded-lg border border-line-strong bg-surface px-2 py-2 text-ink outline-none focus:border-brand">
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
        <span className="ml-auto text-xs text-muted">{view.length.toLocaleString("id-ID")} hasil · klik baris untuk lihat alasan</span>
      </div>

      <div className="mt-3 max-h-[78vh] overflow-auto rounded-2xl border border-line bg-surface/40 shadow-2xl shadow-black/40">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface/95 text-xs text-muted backdrop-blur">
            {tab === "cex" ? (
              <tr>
                <Th label="#" k="rk" sort={sortCex} setSort={setSortCex} right={false} />
                <Th label="Koin" k="s" sort={sortCex} setSort={setSortCex} right={false} />
                <Th label="Harga" k="p" sort={sortCex} setSort={setSortCex} />
                <Th label="1j" k="c1" sort={sortCex} setSort={setSortCex} />
                <Th label="24j" k="c24" sort={sortCex} setSort={setSortCex} />
                <Th label="7h" k="c7" sort={sortCex} setSort={setSortCex} />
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
          <tbody className="divide-y divide-line/70">
            {tab === "cex"
              ? (cexView.slice(page * PAGE, page * PAGE + PAGE) as (CoinRow & { live: boolean })[]).map((r) => (
                  <CexRow key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
                ))
              : dexView.slice(page * PAGE, page * PAGE + PAGE).map((r) => <DexRowView key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
            {view.length === 0 && !coins && !dex && <Skeleton />}
            {view.length === 0 && (coins || dex) && (
              <tr>
                <td colSpan={11} className="p-8 text-center text-muted">
                  Tidak ada yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2 text-sm">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 hover:border-brand disabled:opacity-30 disabled:hover:border-line-strong">
          ← Sebelumnya
        </button>
        <span className="text-muted">
          Halaman {page + 1} / {pages}
        </span>
        <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 hover:border-brand disabled:opacity-30 disabled:hover:border-line-strong">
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
    const liquid = rows.filter((r) => (r.v ?? 0) >= 1_000_000 && r.c24 != null && r.why[0] !== "stable");
    const by = [...liquid].sort((a, b) => (b.c24 ?? 0) - (a.c24 ?? 0));
    const pick = (s: string) => rows.find((r) => r.s === s && r.q);
    return { buy, sell, flat, total: buy + sell + flat, up: by.slice(0, 4), down: by.slice(-4).reverse(), btc: pick("BTC"), eth: pick("ETH") };
  }, [rows]);
  if (!rows.length)
    return (
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
        ))}
      </div>
    );
  const pct = (n: number) => (m.total ? (n / m.total) * 100 : 0);
  const mood = m.buy > m.sell * 1.3 ? ["Cenderung naik", "text-up"] : m.sell > m.buy * 1.3 ? ["Cenderung turun", "text-down"] : ["Seimbang", "text-ink"];
  const Card = ({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) => (
    <div className={`${wide ? "col-span-2 lg:col-span-1" : ""} min-w-0 rounded-2xl border border-line bg-surface/80 p-3 backdrop-blur sm:p-4`}>
      <div className="text-[11px] font-medium tracking-wider text-muted uppercase">{title}</div>
      {children}
    </div>
  );
  const Mover = ({ r }: { r: CoinRow }) => (
    <button onClick={() => onPick(r.s)} className="flex w-full items-center justify-between rounded-md px-1 py-0.5 text-left text-sm hover:bg-surface-2">
      <span className="flex min-w-0 items-center gap-2">
        {r.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={IMG + r.img} alt="" width={16} height={16} loading="lazy" className="h-4 w-4 rounded-full" />
        ) : (
          <span className="h-4 w-4 rounded-full bg-surface-2" />
        )}
        <span className="truncate font-medium text-ink">{r.s}</span>
      </span>
      <Pct x={r.c24} />
    </button>
  );
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card title="Suasana pasar" wide>
        <div className={`mt-1 text-xl font-semibold ${mood[1]}`}>{mood[0]}</div>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${m.buy} buy, ${m.flat} netral, ${m.sell} sell`}>
          <div className="bg-up" style={{ width: `${pct(m.buy)}%` }} />
          <div className="bg-line-strong" style={{ width: `${pct(m.flat)}%` }} />
          <div className="bg-down" style={{ width: `${pct(m.sell)}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs tabular-nums">
          <span className="text-up">{m.buy.toLocaleString("id-ID")} buy</span>
          <span className="text-muted">{m.flat.toLocaleString("id-ID")} netral</span>
          <span className="text-down">{m.sell.toLocaleString("id-ID")} sell</span>
        </div>
      </Card>
      <Card title="Bitcoin & Ethereum" wide>
        {[m.btc, m.eth].map((r) =>
          r ? (
            <div key={r.s} className="mt-2 flex items-baseline justify-between">
              <span className="text-sm font-medium text-ink-2">{r.s}</span>
              <span className="text-right">
                <span className="text-lg font-semibold text-ink tabular-nums">{fmtPrice(r.p)}</span> <Pct x={r.c24} />
              </span>
            </div>
          ) : null,
        )}
      </Card>
      <Card title="Naik terbanyak 24j">
        <div className="mt-1.5 space-y-0.5">{m.up.map((r) => <Mover key={r.id} r={r} />)}</div>
      </Card>
      <Card title="Turun terbanyak 24j">
        <div className="mt-1.5 space-y-0.5">{m.down.map((r) => <Mover key={r.id} r={r} />)}</div>
      </Card>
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

function CexRow({ r, open, onToggle }: { r: CoinRow & { live: boolean }; open: boolean; onToggle: () => void }) {
  const tv = r.q && r.ex ? `https://www.tradingview.com/chart/?symbol=${TV_EX[r.ex]}:${r.q}USDT` : null;
  return (
    <>
      <tr onClick={onToggle} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onToggle())} tabIndex={0} aria-expanded={open} className={`cursor-pointer transition-colors hover:bg-surface-2 ${open ? "bg-surface-2" : ""}`}>
        <td className="px-2 py-1.5 text-muted tabular-nums">{r.rk ?? "-"}</td>
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-2">
            {r.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={IMG + r.img} alt="" width={20} height={20} loading="lazy" decoding="async" className="h-5 w-5 rounded-full" />
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 text-[9px]">{r.s.slice(0, 2)}</span>
            )}
            <span className="font-semibold text-ink">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-muted">{r.n}</span>
          </div>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-ink">
          {fmtPrice(r.p)}
          {r.live && <span title="harga live" className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-up align-middle" />}
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c1} />
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c24} />
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c7} />
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-ink-2">{fmtUsd(r.v)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums text-ink-2">{fmtUsd(r.mc)}</td>
        <td className={`px-2 py-1.5 text-right tabular-nums ${r.rsi == null ? "text-muted/60" : r.rsi < 30 ? "text-up" : r.rsi > 70 ? "text-down" : "text-ink-2"}`}>{r.rsi ?? "-"}</td>
        <td className="px-2 py-1.5 text-right">
          <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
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
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{CHAIN_LABEL[r.ch] ?? r.ch}</span>
            <span className="font-semibold text-ink">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-muted">{r.n}</span>
            {r.risk.length > 0 && (
              <span title={r.risk.map((k) => RISK_TEXT[k]).join(", ")} className="text-warn">
                ⚠
              </span>
            )}
          </div>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-ink">{fmtPrice(r.p)}</td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c5m} />
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c1} />
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c6} />
        </td>
        <td className="px-2 py-1.5 text-right">
          <Pct x={r.c24} />
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-ink-2">{fmtUsd(r.v24)}</td>
        <td className={`px-2 py-1.5 text-right tabular-nums ${(r.liq ?? 0) < 10_000 ? "text-warn" : "text-ink-2"}`}>{fmtUsd(r.liq)}</td>
        <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-ink-2">{fmtAge(r.age)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {buyPct == null ? (
            <span className="text-muted/60">-</span>
          ) : (
            <span className={buyPct >= 60 ? "text-up" : buyPct <= 40 ? "text-down" : "text-ink-2"}>
              {r.b1}/{r.s1} ({buyPct}%)
            </span>
          )}
        </td>
        <td className="px-2 py-1.5 text-right">
          <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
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
