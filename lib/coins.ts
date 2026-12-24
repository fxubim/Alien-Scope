import type { CoinRow, DataFile } from "./types";

/** What meta.json tells the page: when the robot finished, and the times inside coins.json (c) and dex.json (d). */
export interface Meta {
  t: number;
  c?: number;
  d?: number;
}

/**
 * coins.json with only the coins the table shows by default (about a third of the file). `info.total` and
 * `info.quiet` count what was left out; the page asks for the full file when somebody searches or wants quiet coins.
 */
export function lightCoins(text: string): string | null {
  try {
    const f = JSON.parse(text) as DataFile<CoinRow>;
    const known = (r: CoinRow) => r.sig != null || r.why[0] === "stable";
    const rows = f.rows.filter((r) => known(r) || (r.v ?? 0) >= 1_000_000); // busy ones can be a top mover
    const quiet = f.rows.length - rows.length;
    return JSON.stringify({ ...f, rows, info: { ...f.info, total: f.rows.length, quiet } });
  } catch {
    return null;
  }
}

export const isLight = (f: DataFile<CoinRow>) => f.info?.total != null;

/**
 * Is the file the page has (made at `have`) older than the robot's newest one? GitHub and the CDN can serve the
 * previous file for some minutes after meta.json changed, so compare the files' own times, not "meta changed".
 */
export function outdated(have: number | null, meta: Meta, file: "c" | "d"): boolean {
  if (have === null) return true;
  // meta.json from before c/d existed: both files are written in the last 10 minutes of a run
  return have < (meta[file] ?? meta.t - 10 * 60_000);
}
