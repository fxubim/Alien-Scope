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
          ? "bg-zinc-700/60 text-zinc-300"
          : s === -1
            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
            : s === -2
              ? "bg-rose-500 text-black"
              : "bg-transparent text-zinc-500 ring-1 ring-zinc-700";
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${cls}`}>{SIGNAL_LABEL[sigKey(s)]}</span>;
}

function Pct({ x }: { x: number | null | undefined }) {
  const c = x == null ? "text-zinc-500" : x > 0 ? "text-emerald-400" : x < 0 ? "text-rose-400" : "text-zinc-400";
  return <span className={`tabular-nums ${c}`}>{fmtPct(x)}</span>;
}

function Th({ label, k, sort, setSort, right = true }: { label: string; k: string; sort: [string, SortDir]; setSort: (s: [string, SortDir]) => void; right?: boolean }) {
  const active = sort[0] === k;
  return (
    <th
      onClick={() => setSort([k, active ? ((-sort[1]) as SortDir) : -1])}
      className={`cursor-pointer select-none whitespace-nowrap px-2 py-2 font-medium hover:text-zinc-100 ${right ? "text-right" : "text-left"} ${active ? "text-zinc-100" : ""}`}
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            Crypto Screener <span className="text-emerald-400">Live</span>
          </h1>
          <p className="text-sm text-zinc-400">
            {coins ? coins.rows.length.toLocaleString("id-ID") : "…"} koin + {dex ? dex.rows.length.toLocaleString("id-ID") : "…"} token DEX ·
            sinyal otomatis dari indikator teknikal
          </p>
        </div>
        <div className="text-right text-xs text-zinc-400">
          <div>
            Analisa: <span className="text-zinc-200">{ago(dataT, now)}</span> (tiap ±15 menit)
          </div>
          <div>
            Harga live: <span className="text-zinc-200">{ago(live?.t, now)}</span> (tiap 30 detik)
            <span className="ml-1 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400 align-middle" />
          </div>
        </div>
      </header>

      {err && <div className="mt-3 rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">Data belum siap. Robot analisa belum pernah jalan atau sedang gangguan.</div>}
      {stale && <div className="mt-3 rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">Analisa terakhir {ago(dataT, now)}. Robot sedang tertunda; harga tetap live.</div>}

      <div className="mt-4 flex gap-1 border-b border-zinc-800">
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
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-emerald-400 text-zinc-50" : "border-transparent text-zinc-400 hover:text-zinc-200"}`}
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
            className={`rounded-lg border px-3 py-1.5 text-left text-xs ${sigs.has(sigKey(s)) ? "border-emerald-400 bg-zinc-800" : "border-zinc-800 bg-zinc-900 hover:border-zinc-600"}`}
          >
            <SignalBadge s={s} />
            <span className="ml-2 tabular-nums text-zinc-300">{(counts[sigKey(s)] ?? 0).toLocaleString("id-ID")}</span>
          </button>
        ))}
        {sigs.size > 0 && (
          <button onClick={() => setSigs(new Set())} className="px-2 text-xs text-zinc-400 underline">
            reset
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tab === "cex" ? "Cari koin (BTC, solana…)" : "Cari token / alamat kontrak"}
          className="w-64 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-100 outline-none focus:border-emerald-400"
        />
        <label className="text-zinc-400">
          Volume min{" "}
          <select value={minVol} onChange={(e) => setMinVol(Number(e.target.value))} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100">
            {VOL_OPTS.map((v) => (
              <option key={v} value={v}>
                {v ? fmtUsd(v) : "semua"}
              </option>
            ))}
          </select>
        </label>
        {tab === "cex" ? (
          <label className="text-zinc-400">
            Market cap min{" "}
            <select value={minMc} onChange={(e) => setMinMc(Number(e.target.value))} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100">
              {MC_OPTS.map((v) => (
                <option key={v} value={v}>
                  {v ? fmtUsd(v) : "semua"}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {tab === "cex" ? (
          <label className="flex items-center gap-1 text-zinc-400">
            <input type="checkbox" checked={showQuiet} onChange={(e) => setShowQuiet(e.target.checked)} /> Tampilkan koin sepi (Data kurang)
          </label>
        ) : (
          <>
            <label className="text-zinc-400">
              Chain{" "}
              <select value={chain} onChange={(e) => setChain(e.target.value)} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100">
                <option value="all">Semua</option>
                {chains.map((c) => (
                  <option key={c} value={c}>
                    {CHAIN_LABEL[c] ?? c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-zinc-400">
              <input type="checkbox" checked={hideRisky} onChange={(e) => setHideRisky(e.target.checked)} /> Sembunyikan yang berisiko
            </label>
          </>
        )}
        <span className="ml-auto text-xs text-zinc-500">{view.length.toLocaleString("id-ID")} hasil · klik baris untuk lihat alasan</span>
      </div>

      <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900 text-xs text-zinc-400">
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
          <tbody className="divide-y divide-zinc-800/70">
            {tab === "cex"
              ? (cexView.slice(page * PAGE, page * PAGE + PAGE) as (CoinRow & { live: boolean })[]).map((r) => (
                  <CexRow key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
                ))
              : dexView.slice(page * PAGE, page * PAGE + PAGE).map((r) => <DexRowView key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
            {view.length === 0 && (
              <tr>
                <td colSpan={11} className="p-8 text-center text-zinc-500">
                  {coins || dex ? "Tidak ada yang cocok dengan filter." : "Memuat data…"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2 text-sm">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded border border-zinc-700 px-3 py-1 disabled:opacity-30">
          ← Sebelumnya
        </button>
        <span className="text-zinc-400">
          Halaman {page + 1} / {pages}
        </span>
        <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="rounded border border-zinc-700 px-3 py-1 disabled:opacity-30">
          Berikutnya →
        </button>
      </div>

      <footer className="mt-8 space-y-2 border-t border-zinc-800 pt-4 text-xs leading-relaxed text-zinc-500">
        <p>
          <b className="text-zinc-300">Bukan nasihat keuangan.</b> Sinyal dihitung otomatis dengan rumus dari indikator teknikal (tren EMA20/50, RSI14, MACD, lonjakan volume; untuk DEX: tekanan beli/jual, momentum, perputaran
          volume, dan tanda risiko). Sinyal bisa salah, terutama untuk koin kecil dan token baru. Selalu riset sendiri (DYOR) dan jangan pakai uang yang tidak siap hilang.
        </p>
        <p>
          Data: CoinGecko, CoinLore, Binance, OKX, Bitget, KuCoin, Gate, MEXC, GeckoTerminal. Skor: Strong Buy ≥ 4, Buy ≥ 2, Sell ≤ -2, Strong Sell ≤ -4. Koin dengan data transaksi terlalu sedikit diberi label &quot;Data kurang&quot;.
        </p>
      </footer>
    </div>
  );
}

function Reasons({ why, extra }: { why: string[]; extra?: React.ReactNode }) {
  return (
    <ul className="list-inside list-disc space-y-0.5 text-zinc-300">
      {why.length ? why.map((w) => <li key={w}>{reasonText(w)}</li>) : <li>Semua indikator netral</li>}
      {extra}
    </ul>
  );
}

function CexRow({ r, open, onToggle }: { r: CoinRow & { live: boolean }; open: boolean; onToggle: () => void }) {
  const tv = r.q && r.ex ? `https://www.tradingview.com/chart/?symbol=${TV_EX[r.ex]}:${r.q}USDT` : null;
  return (
    <>
      <tr onClick={onToggle} className="cursor-pointer hover:bg-zinc-900/80">
        <td className="px-2 py-1.5 text-zinc-500 tabular-nums">{r.rk ?? "-"}</td>
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-2">
            {r.img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={IMG + r.img} alt="" width={20} height={20} loading="lazy" decoding="async" className="h-5 w-5 rounded-full" />
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-700 text-[9px]">{r.s.slice(0, 2)}</span>
            )}
            <span className="font-semibold text-zinc-100">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-zinc-500">{r.n}</span>
          </div>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-zinc-100">
          {fmtPrice(r.p)}
          {r.live && <span title="harga live" className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />}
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
        <td className="px-2 py-1.5 text-right tabular-nums text-zinc-300">{fmtUsd(r.v)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums text-zinc-300">{fmtUsd(r.mc)}</td>
        <td className={`px-2 py-1.5 text-right tabular-nums ${r.rsi == null ? "text-zinc-600" : r.rsi < 30 ? "text-emerald-400" : r.rsi > 70 ? "text-rose-400" : "text-zinc-300"}`}>{r.rsi ?? "-"}</td>
        <td className="px-2 py-1.5 text-right">
          <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
        </td>
      </tr>
      {open && (
        <tr className="bg-zinc-900/60">
          <td />
          <td colSpan={9} className="px-2 py-3 text-xs">
            <div className="flex flex-wrap gap-8">
              <div>
                <div className="mb-1 font-semibold text-zinc-200">
                  Kenapa {SIGNAL_LABEL[sigKey(r.sig)]}? (skor {r.sc > 0 ? "+" : ""}
                  {r.sc})
                </div>
                <Reasons why={r.why} />
                <div className="mt-2 text-zinc-500">
                  {r.src === "k" ? `Dianalisa dari 200 candle 1 jam di ${EX_NAME[r.ex ?? ""] ?? r.ex}.` : r.src === "s" ? "Dianalisa dari grafik harga 7 hari (per jam) CoinGecko, tanpa data volume." : "Tidak cukup data untuk dianalisa."}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                {!r.id.startsWith("x:") && (
                  <a className="text-emerald-400 hover:underline" href={`https://www.coingecko.com/en/coins/${r.id}`} target="_blank" rel="noreferrer">
                    Lihat di CoinGecko ↗
                  </a>
                )}
                {tv && (
                  <a className="text-emerald-400 hover:underline" href={tv} target="_blank" rel="noreferrer">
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
      <tr onClick={onToggle} className="cursor-pointer hover:bg-zinc-900/80">
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">{CHAIN_LABEL[r.ch] ?? r.ch}</span>
            <span className="font-semibold text-zinc-100">{r.s}</span>
            <span className="max-w-40 truncate text-xs text-zinc-500">{r.n}</span>
            {r.risk.length > 0 && (
              <span title={r.risk.map((k) => RISK_TEXT[k]).join(", ")} className="text-amber-400">
                ⚠
              </span>
            )}
          </div>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums text-zinc-100">{fmtPrice(r.p)}</td>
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
        <td className="px-2 py-1.5 text-right tabular-nums text-zinc-300">{fmtUsd(r.v24)}</td>
        <td className={`px-2 py-1.5 text-right tabular-nums ${(r.liq ?? 0) < 10_000 ? "text-amber-400" : "text-zinc-300"}`}>{fmtUsd(r.liq)}</td>
        <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-zinc-300">{fmtAge(r.age)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {buyPct == null ? (
            <span className="text-zinc-600">-</span>
          ) : (
            <span className={buyPct >= 60 ? "text-emerald-400" : buyPct <= 40 ? "text-rose-400" : "text-zinc-300"}>
              {r.b1}/{r.s1} ({buyPct}%)
            </span>
          )}
        </td>
        <td className="px-2 py-1.5 text-right">
          <SignalBadge s={r.sig} stable={r.why[0] === "stable"} />
        </td>
      </tr>
      {open && (
        <tr className="bg-zinc-900/60">
          <td colSpan={11} className="px-2 py-3 text-xs">
            <div className="flex flex-wrap gap-8">
              <div>
                <div className="mb-1 font-semibold text-zinc-200">
                  Kenapa {SIGNAL_LABEL[sigKey(r.sig)]}? (skor {r.sc > 0 ? "+" : ""}
                  {r.sc})
                </div>
                <Reasons
                  why={r.why}
                  extra={r.risk.map((k) => (
                    <li key={k} className="text-amber-300">
                      Risiko: {RISK_TEXT[k]}
                    </li>
                  ))}
                />
                <div className="mt-2 text-zinc-500">
                  Market cap/FDV {fmtUsd(r.mc)} · transaksi 24j {r.b24} beli / {r.s24} jual
                </div>
                {r.tok && <div className="mt-1 break-all font-mono text-[10px] text-zinc-500">Kontrak: {r.tok}</div>}
              </div>
              <div className="flex flex-col gap-1">
                <a className="text-emerald-400 hover:underline" href={`https://www.geckoterminal.com/${r.ch}/pools/${r.pool}`} target="_blank" rel="noreferrer">
                  Chart GeckoTerminal ↗
                </a>
                <a className="text-emerald-400 hover:underline" href={`https://dexscreener.com/${DS_CHAIN[r.ch] ?? r.ch}/${r.pool}`} target="_blank" rel="noreferrer">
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
