"use client";

import { Fragment, useMemo, useState } from "react";
import { fmtAge, fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { CHAIN_LABEL, reasonText, RISK_TEXT } from "@/lib/reasons";
import type { FlowInfo, FlowRow } from "@/lib/types";

type Side = "buy" | "sell";
const SORTS = {
  wal: ["Dompet besar", (r: FlowRow) => r.wb - r.ws],
  smart: ["Smart wallet", (r: FlowRow) => r.sb - r.ss],
  kol: ["KOL", (r: FlowRow) => r.kb - r.ks],
  usd: ["Uang bersih", (r: FlowRow) => r.bu - r.su],
} as const;
type Sort = keyof typeof SORTS;

const field = "rounded-lg border border-line-strong bg-surface px-2 py-2 text-ink outline-none focus:border-brand";

function Change({ x }: { x: number | null | undefined }) {
  return <span className={`tabular-nums ${x == null || x === 0 ? "text-muted" : x > 0 ? "text-up" : "text-down"}`}>{fmtPct(x)}</span>;
}

/** Buyers pull right, sellers pull left, on one scale for the whole table. */
function Tug({ b, s, max }: { b: number; s: number; max: number }) {
  const w = (n: number) => `${Math.max(n ? 3 : 0, (n / max) * 100)}%`;
  return (
    <div className="grid grid-cols-[2.25rem_1fr_1fr_2.25rem] items-center gap-1.5" role="img" aria-label={`${b} dompet beli, ${s} dompet jual`}>
      <span className="text-right font-semibold text-down tabular-nums">{s}</span>
      <span className="flex h-3 justify-end border-r border-ink-2/60">
        <span className="h-full rounded-l-sm bg-down" style={{ width: w(s) }} />
      </span>
      <span className="-ml-1.5 flex h-3">
        <span className="h-full rounded-r-sm bg-up" style={{ width: w(b) }} />
      </span>
      <span className="font-semibold text-up tabular-nums">{b}</span>
    </div>
  );
}

function Pair({ b, s }: { b: number; s: number }) {
  if (!b && !s) return <span className="text-muted">-</span>;
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className={b ? "text-up" : "text-muted"}>{b} beli</span>
      <br />
      <span className={s ? "text-down" : "text-muted"}>{s} jual</span>
    </span>
  );
}

export default function Leaderboard({ rows, info }: { rows: FlowRow[]; info: FlowInfo }) {
  const [side, setSide] = useState<Side>("buy");
  const [sort, setSort] = useState<Sort>("wal");
  const [chain, setChain] = useState("all");
  const [safe, setSafe] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const chains = useMemo(() => [...new Set(rows.map((r) => r.ch))], [rows]);
  const max = useMemo(() => Math.max(1, ...rows.flatMap((r) => [r.wb, r.ws])), [rows]);
  const view = useMemo(() => {
    const dir = side === "buy" ? 1 : -1;
    const val = SORTS[sort][1];
    return rows
      .filter((r) => (chain === "all" || r.ch === chain) && (!safe || r.risk.length === 0) && val(r) * dir > 0)
      .sort((a, b) => (val(b) - val(a)) * dir || (b.bu - b.su - (a.bu - a.su)) * dir);
  }, [rows, side, sort, chain, safe]);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm">
        <div className="inline-flex rounded-lg border border-line-strong p-1" role="group" aria-label="Arah transaksi">
          {(
            [
              ["buy", "Lebih banyak dibeli", "bg-up"],
              ["sell", "Lebih banyak dijual", "bg-down"],
            ] as const
          ).map(([k, label, bg]) => (
            <button key={k} onClick={() => setSide(k)} aria-pressed={side === k} className={`rounded-md px-3 py-1.5 font-medium ${side === k ? `${bg} text-black` : "text-ink-2 hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>
        <label className="text-muted">
          Urutkan{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={field}>
            {Object.entries(SORTS).map(([k, [label]]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-muted">
          Chain{" "}
          <select value={chain} onChange={(e) => setChain(e.target.value)} className={field}>
            <option value="all">Semua</option>
            {chains.map((c) => (
              <option key={c} value={c}>
                {CHAIN_LABEL[c] ?? c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-muted">
          <input type="checkbox" className="accent-[var(--color-brand)]" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> Sembunyikan yang berisiko
        </label>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-surface/40">
        <table className="w-full text-sm">
          <thead className="bg-surface text-xs text-muted">
            <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
              <th scope="col" className="text-left">Token</th>
              <th scope="col" className="w-[34%] min-w-52">
                <span className="grid grid-cols-2">
                  <span className="text-down">Dompet besar jual</span>
                  <span className="text-up">Dompet besar beli</span>
                </span>
              </th>
              <th scope="col" className="text-left">Smart wallet</th>
              <th scope="col" className="text-left">KOL</th>
              <th scope="col" className="text-right">Uang bersih</th>
              <th scope="col" className="hidden text-right md:table-cell">Semua pembeli / penjual</th>
              <th scope="col" className="text-right">1 jam</th>
              <th scope="col" className="hidden text-right sm:table-cell">24 jam</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {view.map((r) => {
              const isOpen = open === r.id;
              const net = r.bu - r.su;
              return (
                <Fragment key={r.id}>
                  <tr onClick={() => setOpen(isOpen ? null : r.id)} className={`cursor-pointer hover:bg-surface-2 [&>td]:px-3 [&>td]:py-2.5 ${isOpen ? "bg-surface-2" : ""}`}>
                    <td>
                      <button aria-expanded={isOpen} className="text-left" onClick={(e) => (e.stopPropagation(), setOpen(isOpen ? null : r.id))}>
                        <span className="font-semibold text-ink">{r.s}</span>
                        {r.risk.length > 0 && (
                          <span title={r.risk.map((k) => RISK_TEXT[k]).join(", ")} className="ml-1.5 text-warn">
                            ⚠<span className="sr-only"> berisiko</span>
                          </span>
                        )}
                        <span className="block whitespace-nowrap text-xs text-muted">
                          {CHAIN_LABEL[r.ch] ?? r.ch}, {fmtPrice(r.p)}
                        </span>
                      </button>
                    </td>
                    <td>
                      <Tug b={r.wb} s={r.ws} max={max} />
                      {r.min < 60 && <p className="text-center text-xs text-muted">{r.min} menit terakhir</p>}
                    </td>
                    <td className="text-xs"><Pair b={r.sb} s={r.ss} /></td>
                    <td className="text-xs"><Pair b={r.kb} s={r.ks} /></td>
                    <td className={`whitespace-nowrap text-right font-medium tabular-nums ${net > 0 ? "text-up" : net < 0 ? "text-down" : "text-muted"}`}>
                      {net > 0 ? "+" : net < 0 ? "-" : ""}
                      {fmtUsd(Math.abs(net))}
                    </td>
                    <td className="hidden whitespace-nowrap text-right text-ink-2 tabular-nums md:table-cell">
                      {r.ub.toLocaleString("id-ID")} / {r.us.toLocaleString("id-ID")}
                    </td>
                    <td className="text-right"><Change x={r.c1} /></td>
                    <td className="hidden text-right sm:table-cell"><Change x={r.c24} /></td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-surface-2/70">
                      <td colSpan={8} className="px-3 py-3 text-xs">
                        <div className="flex flex-wrap gap-x-10 gap-y-3">
                          <ul className="list-inside list-disc space-y-0.5 text-ink-2">
                            {r.why.map((w) => <li key={w}>{reasonText(w)}</li>)}
                            {r.why.length === 0 && <li>Beli dan jual seimbang</li>}
                            {r.top >= 0.4 && <li className="text-warn">Satu dompet = {Math.round(r.top * 100)}% dari semua pembelian besar</li>}
                            {r.risk.map((k) => <li key={k} className="text-warn">Risiko: {RISK_TEXT[k]}</li>)}
                          </ul>
                          <div className="space-y-0.5 text-ink-2">
                            <p>Likuiditas {fmtUsd(r.liq)}, volume 24 jam {fmtUsd(r.v24)}, market cap/FDV {fmtUsd(r.mc)}</p>
                            <p>Umur pool {fmtAge(r.age)}, transaksi yang terbaca: {r.min} menit terakhir</p>
                            {r.kol && <p>KOL: {r.kol.map((k) => `${k.slice(1)} ${k[0] === "+" ? "beli" : "jual"}`).join(", ")}</p>}
                            <p className="font-mono break-all text-muted">{r.tok}</p>
                          </div>
                          <a className="text-brand hover:underline" href={`https://www.geckoterminal.com/${r.ch}/pools/${r.pool}`} target="_blank" rel="noreferrer">
                            Buka chart di GeckoTerminal
                          </a>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {view.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted">
                  {sort === "kol" && !info.kols
                    ? "Daftar dompet KOL belum diisi. Pilih urutan lain."
                    : sort === "smart" && !info.smart
                      ? "Belum ada dompet yang lolos syarat smart wallet. Robot masih mengumpulkan riwayat, pilih urutan Dompet besar dulu."
                      : "Tidak ada token yang cocok. Ganti chain atau urutan."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
