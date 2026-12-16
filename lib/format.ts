export function fmtPrice(p: number | null | undefined): string {
  if (p == null || !Number.isFinite(p)) return "-";
  if (p >= 1000) return "$" + p.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (p >= 1) return "$" + p.toLocaleString("en-US", { maximumFractionDigits: 3 });
  if (p >= 0.01) return "$" + p.toFixed(4);
  if (p === 0) return "$0";
  // tiny prices: 0.0₅123 style
  const s = p.toExponential(3);
  const [m, e] = s.split("e");
  const zeros = -Number(e) - 1;
  const digits = m.replace(".", "").replace("-", "").slice(0, 4);
  return `$0.0${String(zeros).split("").map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]).join("")}${digits}`;
}

export function fmtUsd(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "-";
  const a = Math.abs(x);
  if (a >= 1e12) return `$${(x / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(x / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(x / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(x / 1e3).toFixed(1)}K`;
  return `$${x.toFixed(0)}`;
}

export function fmtPct(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "-";
  return `${x > 0 ? "+" : ""}${x.toFixed(Math.abs(x) >= 100 ? 0 : 2)}%`;
}

export function ago(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return "-";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s} detik lalu`;
  if (s < 3600) return `${Math.round(s / 60)} menit lalu`;
  return `${Math.round(s / 3600)} jam lalu`;
}

export function fmtAge(h: number | null | undefined): string {
  if (h == null) return "-";
  if (h < 1) return "< 1 jam";
  if (h < 48) return `${h} jam`;
  return `${Math.round(h / 24)} hari`;
}
