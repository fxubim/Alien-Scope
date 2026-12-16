import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Read one of the robot's files. On Vercel, DATA_BASE_URL points at the `data` branch on
 * raw.githubusercontent.com; on your PC it is empty and we read ./data.
 */
export async function loadDataText(name: string): Promise<string | null> {
  const e = process.env;
  // On Vercel, fall back to this repo's `data` branch so a missing env var cannot break the site.
  const base =
    e.DATA_BASE_URL ||
    (e.VERCEL
      ? `https://raw.githubusercontent.com/${e.VERCEL_GIT_REPO_OWNER || "fxubim"}/${e.VERCEL_GIT_REPO_SLUG || "Alien-Scope"}/data`
      : "");
  try {
    if (base) {
      const res = await fetch(`${base.replace(/\/$/, "")}/${name}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      return res.ok ? await res.text() : null;
    }
    return await readFile(join(process.cwd(), "data", name), "utf8");
  } catch {
    return null;
  }
}

export function jsonResponse(body: string | null, maxAge: number) {
  if (body === null)
    return new Response(JSON.stringify({ error: "data not ready" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  return new Response(body, {
    headers: {
      "content-type": "application/json",
      "cache-control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 5}`,
    },
  });
}
