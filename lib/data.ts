import { readFile } from "node:fs/promises";
import { join } from "node:path";

const RAW = (owner: string, repo: string) => `https://raw.githubusercontent.com/${owner}/${repo}/data`;

/** Where the robot's files live: DATA_BASE_URL, else (on Vercel) this repo's `data` branch, else ./data. */
export function dataBase(): string {
  const e = process.env;
  const set = (e.DATA_BASE_URL ?? "").trim().replace(/\/$/, "");
  if (/^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/data$/.test(set)) return set;
  if (e.VERCEL) return RAW(e.VERCEL_GIT_REPO_OWNER || "fxubim", e.VERCEL_GIT_REPO_SLUG || "Alien-Scope");
  return set;
}

export let lastError = "";

/** Read one of the robot's files (remote on Vercel, local ./data on your PC). */
export async function loadDataText(name: string): Promise<string | null> {
  const base = dataBase();
  try {
    if (base) {
      const res = await fetch(`${base}/${name}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${base}/${name}`;
        return null;
      }
      return await res.text();
    }
    return await readFile(join(process.cwd(), "data", name), "utf8");
  } catch (err) {
    lastError = `${(err as Error).message} (${base || "./data"}/${name})`;
    return null;
  }
}

export async function loadJson<T>(name: string): Promise<T | null> {
  const s = await loadDataText(name);
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export function jsonResponse(body: string | null, maxAge: number, stale = maxAge * 5) {
  if (body === null)
    return new Response(JSON.stringify({ error: "data not ready", detail: lastError }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  return new Response(body, {
    headers: {
      "content-type": "application/json",
      "cache-control": `public, s-maxage=${maxAge}, stale-while-revalidate=${stale}`,
    },
  });
}
