const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOpts {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  /** wait on HTTP 429 before retrying */
  backoff429Ms?: number;
  /** called on every HTTP 429, also when a retry works later */
  on429?: () => void;
}

/** GET JSON with timeout and retry (5xx, 429, network errors). Throws after the last try. */
export async function getJson<T = unknown>(url: string, o: FetchOpts = {}): Promise<T> {
  const { timeoutMs = 15_000, retries = 2, headers = {}, backoff429Ms = 20_000, on429 } = o;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json", "user-agent": "web-screener/0.1", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
      lastErr = new Error(`HTTP ${res.status} ${url}`);
      if (res.status === 429) on429?.();
      else if (res.status < 500) break; // other 4xx: no point retrying
      if (attempt < retries) await sleep((res.status === 429 ? backoff429Ms : 1000) * (attempt + 1));
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep(1000 * (attempt + 1));
    }
  }
  throw lastErr;
}

/** Run `fn` over items with at most `concurrency` in flight and `gapMs` between starts. */
export async function pool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
  gapMs = 0,
): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(items.length);
  let next = 0;
  let lastStart = 0;
  async function lane() {
    while (next < items.length) {
      const i = next++;
      if (gapMs) {
        const wait = lastStart + gapMs - Date.now();
        lastStart = Math.max(Date.now(), lastStart + gapMs);
        if (wait > 0) await sleep(wait);
      }
      try {
        out[i] = await fn(items[i]);
      } catch {
        out[i] = undefined;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
  return out;
}

export { sleep };
