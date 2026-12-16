# Crypto Screener — Design Spec (approved by Bimo 2026-12-16)

## Goal
A public web screener covering ~10,000 crypto coins across all chains, with an automatic
rule-based Buy/Sell signal and reasons, live 24/7, free hosting.

## Users & success criteria
- Bimo (and visitors) open one URL and see coins with price, % change, volume, market cap, signal.
- Prices refresh every 30-60 s; analysis refreshes every ~15 min; site up 24/7 with PC off.
- Every signal shows its reasons and a "not financial advice" note. Thin data => "Data kurang".

## Data layers (verified reachable 2026-12-16)
| Layer | Source | Coverage | Refresh |
|---|---|---|---|
| Live CEX prices | All-tickers: Binance (data-api.binance.vision), OKX, Gate, MEXC | ~2,900 unique coins (USDT pairs) | 30 s, Next API route, CDN cached |
| Deep CEX analysis | 1h klines (200) from best exchange per coin | ~2,000 coins with >= $10k 24h volume | worker, 15 min |
| Wide coverage | CoinGecko /coins/markets + 7d sparkline, 40 pages | 10,000 coins (names, rank, mcap, logo) | worker, hourly |
| DEX tokens | GeckoTerminal trending + new pools, ~10 networks | ~800-1,200 pools | worker, 15 min |

## Signal model (rule-based score)
CEX / sparkline coins (hourly closes):
- Trend: price > EMA50 and EMA20 > EMA50 => +2; mirrored => -2.
- RSI14: < 30 +2, < 40 +1, > 70 -2, > 60 -1.
- MACD(12,26,9) histogram > 0 and rising +1; < 0 and falling -1.
- Volume (klines only): last-24h volume vs prior 7d daily avg > 2x: +1 if price up, -1 if down.
- Score >= 4 Strong Buy, >= 2 Buy, <= -2 Sell, <= -4 Strong Sell, else Neutral.
- < 60 closes or no volume => "Data kurang".
DEX pools:
- Buy ratio h1 (buys/(buys+sells)) > 0.7 +2, > 0.6 +1, < 0.4 -1, < 0.3 -2.
- Momentum h1 and h6 both > 0 +1; both < 0 -1. h24 vol/liquidity > 1 +1.
- Risk flags: liquidity < $10k, age < 24h, h24 < -50% (possible rug). Liquidity < $10k caps to Neutral at best.

## Architecture
- `worker/` Node + TypeScript script, run by GitHub Actions cron `*/15 * * * *`.
  Writes `coins.json`, `dex.json`, `meta.json` and force-pushes to orphan branch `data`.
- `app/` Next.js (App Router, TS, Tailwind) on Vercel Hobby, functions region sin1.
  - `/api/coins` reads worker output from raw.githubusercontent (revalidate 60 s).
  - `/api/live` merges 4 all-ticker calls (revalidate 30 s).
  - UI: tabs CEX / DEX, search, filters (signal, min volume, min mcap, chain), sort, pagination 100 rows, auto refresh.
- Shared pure module `lib/indicators.ts` + `lib/score.ts` with unit tests (vitest).

## Error handling
- Each source fetched independently with timeout + retry/backoff; a failing source keeps last good data.
- Worker never publishes an empty file: if total coins < 50% of previous run, keep previous.
- UI shows "updated X min ago" per layer, and a banner if data is older than 1 h.

## Out of scope (v1)
Accounts, alerts, portfolio, history DB, WebSockets. Upgrade path: $5/mo always-on worker.
