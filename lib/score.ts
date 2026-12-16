import { ema, macdHist, rsi } from "./indicators";
import type { Analysis, Signal } from "./types";

export const MIN_CLOSES = 60;

export function toSignal(score: number): Signal {
  if (score >= 4) return 2;
  if (score >= 2) return 1;
  if (score <= -4) return -2;
  if (score <= -2) return -1;
  return 0;
}

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

/**
 * Score a coin from hourly closes (oldest first). `quoteVol` (same length) is optional;
 * without it the volume rule is skipped (sparkline data).
 */
export function scoreCandles(closes: number[], quoteVol?: number[]): Analysis {
  const clean = closes.filter((x) => Number.isFinite(x) && x > 0);
  if (clean.length < MIN_CLOSES) return { score: 0, sig: null, why: ["data"], rsi: null };

  // Stablecoins (pegged to ~$1) have no trend to trade: no signal.
  if (clean.every((x) => x > 0.97 && x < 1.03)) return { score: 0, sig: null, why: ["stable"], rsi: null };

  const why: string[] = [];
  let score = 0;
  const last = clean[clean.length - 1];

  const e20 = ema(clean, 20).at(-1)!;
  const e50 = ema(clean, 50).at(-1)!;
  if (last > e50 && e20 > e50) {
    score += 2;
    why.push("up");
  } else if (last < e50 && e20 < e50) {
    score -= 2;
    why.push("down");
  }

  const r = rsi(clean);
  if (r !== null) {
    if (r < 30) score += 2;
    else if (r < 40) score += 1;
    else if (r > 70) score -= 2;
    else if (r > 60) score -= 1;
    if (r < 40 || r > 60) why.push(`rsi:${Math.round(r)}`);
  }

  const h = macdHist(clean);
  if (h) {
    const [prev, now] = h;
    if (now > 0 && now > prev) {
      score += 1;
      why.push("macd+");
    } else if (now < 0 && now < prev) {
      score -= 1;
      why.push("macd-");
    }
  }

  if (quoteVol && quoteVol.length === closes.length && quoteVol.length >= 48) {
    const n = quoteVol.length;
    const last24 = quoteVol.slice(n - 24).reduce((a, b) => a + b, 0);
    const prior = quoteVol.slice(Math.max(0, n - 24 - 168), n - 24);
    const priorDaily = (prior.reduce((a, b) => a + b, 0) / prior.length) * 24;
    const chg = closes[n - 1] / closes[n - 25] - 1;
    if (priorDaily > 0) {
      const ratio = last24 / priorDaily;
      if (ratio > 2) {
        if (chg > 0) {
          score += 1;
          why.push(`volup:${round(ratio)}`);
        } else if (chg < 0) {
          score -= 1;
          why.push(`voldn:${round(ratio)}`);
        }
      }
    }
  }

  return { score, sig: toSignal(score), why, rsi: r === null ? null : round(r) };
}

export interface DexInput {
  p?: number | null;
  c1?: number | null;
  c6?: number | null;
  c24?: number | null;
  v24?: number | null;
  liq?: number | null;
  ageH?: number | null;
  b1?: number;
  s1?: number;
}

export function scoreDex(d: DexInput): Analysis & { risk: string[] } {
  const why: string[] = [];
  const risk: string[] = [];
  let score = 0;
  const trades = (d.b1 ?? 0) + (d.s1 ?? 0);

  if (trades >= 10) {
    const ratio = (d.b1 ?? 0) / trades;
    const pct = Math.round(ratio * 100);
    if (ratio > 0.7) score += 2;
    else if (ratio > 0.6) score += 1;
    else if (ratio < 0.3) score -= 2;
    else if (ratio < 0.4) score -= 1;
    if (ratio > 0.6 || ratio < 0.4) why.push(`buys:${pct}`);
  }
  if (d.c1 != null && d.c6 != null) {
    if (d.c1 > 0 && d.c6 > 0) {
      score += 1;
      why.push("mom+");
    } else if (d.c1 < 0 && d.c6 < 0) {
      score -= 1;
      why.push("mom-");
    }
  }
  if (d.v24 != null && d.liq != null && d.liq > 0 && d.v24 / d.liq > 1) {
    score += 1;
    why.push(`turn:${round(d.v24 / d.liq)}`);
  }

  if (d.liq == null || d.liq < 10_000) risk.push("liq");
  if (d.ageH != null && d.ageH < 24) risk.push("new");
  if (d.c24 != null && d.c24 < -50) risk.push("dump");

  const stable = d.p != null && d.p > 0.97 && d.p < 1.03 && Math.abs(d.c24 ?? 0) < 3 && Math.abs(d.c6 ?? 0) < 2;
  if (stable) return { score: 0, sig: null, why: ["stable"], rsi: null, risk };
  if (trades < 10 && (d.v24 ?? 0) < 1000) return { score: 0, sig: null, why: ["data"], rsi: null, risk };

  let sig = toSignal(score);
  if (risk.includes("liq") && sig !== null && sig > 0) sig = 0;
  if (risk.includes("dump") && sig !== null && sig > 0) sig = 0;
  return { score, sig, why, rsi: null, risk };
}
