import { readFileSync } from "node:fs";
import { addTrades, countFlow, isBot, isSmart, type Ledger, MIN_USD, normWallet, pickPools, pruneLedger, scoreFlow, type Trade } from "../lib/flow";
import type { DexRow, FlowInfo, FlowRow, SignalRow } from "../lib/types";
import { gtJson } from "./dex";

const API = "https://api.geckoterminal.com/api/v2/networks";
const PAGE_MAX = 300; // trades per call

/** Saved between runs as wallets.json (not sent to the website). */
export interface FlowState {
  since: number;
  cur: Record<string, number>; // pool id -> time of the newest trade already in the ledger
  w: Ledger;
}

export function parseTrades(data: any[]): Trade[] {
  const out: Trade[] = [];
  for (const { attributes: a } of data ?? []) {
    const t = Date.parse(a.block_timestamp);
    const usd = Number(a.volume_in_usd);
    const amt = Number(a.kind === "buy" ? a.to_token_amount : a.from_token_amount);
    if (!a.tx_from_address || a.is_anomalous || !Number.isFinite(t) || !(usd >= MIN_USD) || !(amt > 0)) continue;
    out.push({ t, w: normWallet(a.tx_from_address), side: a.kind === "buy" ? "b" : "s", usd, amt });
  }
  return out;
}

function loadKols(log: (s: string) => void) {
  const m = new Map<string, string>();
  try {
    const f = JSON.parse(readFileSync(new URL("../config/kol.json", import.meta.url), "utf8"));
    for (const k of f.wallets ?? []) if (k?.address && k?.name) m.set(`${k.chain ?? "solana"}:${normWallet(String(k.address).trim())}`, String(k.name).slice(0, 40));
  } catch (e) {
    log(`kol.json: ${(e as Error).message}`);
  }
  return m;
}

/** Read the latest big trades of the busiest DEX tokens and count who is buying and selling. One call per token, no new calls after `stopAt`. */
export async function fetchFlow(dex: DexRow[], prev: FlowState | null, max: number, stopAt: number, log: (s: string) => void) {
  const state: FlowState = prev ?? { since: Date.now(), cur: {}, w: {} };
  const kols = loadKols(log);
  const picked = pickPools(dex, max);
  const got: { r: DexRow; trades: Trade[]; full: boolean; at: number }[] = [];
  for (const [i, r] of picked.entries()) {
    if (Date.now() >= stopAt) {
      log(`flow: out of time, skipped the last ${picked.length - i} tokens`);
      break;
    }
    try {
      const d = await gtJson<{ data: any[] }>(`${API}/${r.ch}/pools/${r.pool}/trades?trade_volume_in_usd_greater_than=${MIN_USD}`);
      const trades = parseTrades(d.data);
      const at = Date.now();
      const cur = state.cur[r.id] ?? 0;
      addTrades(state.w, `${r.ch}:${r.tok}`, trades.filter((t) => t.t > cur));
      state.cur[r.id] = trades.reduce((m, t) => Math.max(m, t.t), cur);
      got.push({ r, trades, full: (d.data?.length ?? 0) >= PAGE_MAX, at });
    } catch (e) {
      log(`flow ${r.id} failed: ${(e as Error).message}`);
    }
  }
  const now = Date.now();
  state.w = pruneLedger(state.w, now, 40_000);
  for (const [k, t] of Object.entries(state.cur)) if (t < now - 14 * 86_400_000) delete state.cur[k];

  const smartSet = new Set(Object.keys(state.w).filter((w) => isSmart(state.w[w])));
  const rows = got.map(({ r, trades, full, at }): FlowRow => {
    const f = countFlow(trades, at, full, (w) => smartSet.has(w), (w) => isBot(state.w[w]), (w) => kols.get(`${r.ch}:${w}`));
    const base = { ...f, ub: r.ub1 ?? 0, us: r.us1 ?? 0, c1: r.c1, c6: r.c6 };
    const { id, ch, pool, s, n, p, c24, v24, liq, mc, age, risk } = r;
    return { id, ch, pool, tok: r.tok!, s, n, p, c24, v24, liq, mc, age, risk, ...base, ...scoreFlow(base) };
  });
  const info: FlowInfo = { minUsd: MIN_USD, smart: smartSet.size, tracked: Object.keys(state.w).length, since: state.since, kols: kols.size };
  log(`flow: ${rows.length}/${picked.length} tokens, ${info.tracked} wallets tracked, ${info.smart} smart, ${info.kols} KOL`);
  return { rows, state, info };
}

/** Current price of DEX pools that dropped out of the trending lists (up to 30 per call and network). */
export async function fetchPoolPrices(items: SignalRow[], log: (s: string) => void): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const byNet = new Map<string, string[]>();
  for (const x of items) if (x.ch && x.pool) byNet.set(x.ch, [...(byNet.get(x.ch) ?? []), x.pool]);
  for (const [ch, pools] of byNet)
    for (let i = 0; i < pools.length; i += 30) {
      try {
        const d = await gtJson<{ data: any[] }>(`${API}/${ch}/pools/multi/${pools.slice(i, i + 30).join(",")}`);
        for (const { attributes: a } of d.data ?? []) if (Number(a.base_token_price_usd) > 0) out.set(`${ch}:${a.address}`, Number(a.base_token_price_usd));
      } catch (e) {
        log(`pool prices ${ch} failed: ${(e as Error).message}`);
      }
      }
  return out;
}
