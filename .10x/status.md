# Status

**Phase:** 6 — Delivery complete, live (2026-12-16)
**Project:** Crypto screener web app, live 24/7 with real market data

## Findings
- Folder was empty at start (no code, no git). Fresh project.
- Tools on machine: Node 24.19, npm 12, git 2.55, Python 3.14.

## Scope answer from Bimo (2026-12-16)
All coins, all chains, plus analysis that concludes buy or sell, live 24/7, guide until the site is done.

## Proposed design (awaiting approval)
- Two tabs: Major coins (CEX candles: Binance public API, fallback CoinGecko/OKX) and DEX tokens all chains (DexScreener).
- Rule-based signal score (Strong Buy..Strong Sell) from RSI, EMA trend, MACD, volume spike; DEX adds liquidity, buy/sell ratio, age, risk flags. Always shown with reasons + "not financial advice".
- Next.js on Vercel Hobby, on-demand fetch + 30-60s server cache, functions pinned to Singapore region.
- Upgrade path: always-on worker + DB (~$5/mo) for alerts/history.

## Next
Finish brainstorming -> write spec in .10x/specs/ -> Phase 1.

## Revision 2026-12-16 17:05 — Bimo wants 1,000-10,000 coins, all analyzed
Proposed (awaiting OK):
- Live prices for ~10,000 coins via bulk ticker endpoints (CoinGecko markets pages, Binance/Gate/MEXC all-tickers, DexScreener) every 30-60s.
- Full indicator analysis for ~3,000-5,000 coins with real volume, computed in a background batch job every 15 min (GitHub Actions cron, free) writing results JSON to storage; site reads it.
- Coins with too little trading data get "Data kurang" instead of a fake signal.

## Delivery log 2026-12-16
- Code pushed to github.com/fxubim/Alien-Scope (public). Workflow first run: success in 450 s, all 4 exchanges reachable from GitHub runners, 3,406 coins (grows to ~10k within an hour via CG rotation), 630 DEX pools. Data at raw.githubusercontent.com/fxubim/Alien-Scope/data.
- Vercel connector got 403 creating the project; Bimo asked to import via vercel.com/new with DATA_BASE_URL env.
- 18:25: LIVE at https://alien-scope.vercel.app — coins 5,588 (growing to ~10k), DEX 631, live prices from all 4 exchanges via sin1.
  Fix: DATA_BASE_URL on Vercel was not usable; loader now validates it and falls back to the repo `data` branch. 503s now include a `detail` reason.

## v1.1 (2026-12-18) — complete data, fix stale robot, speed (local, awaiting Bimo OK to push)
Found: GitHub cron ran only every 4-6 h; CoinGecko blocked from GitHub runners since 2026-12-16 (rotation stuck at page 11), so % changes/mcap were 2 days old.
- Robot restarts itself via workflow_dispatch ~every 15 min (hourly cron as backup, dedupe by active-run count).
- New sources: Bitget + KuCoin (tickers + 1h candles), CoinLore (fresh price/%1h/24h/7d/mcap/rank for ~12k coins every run).
- Candle analysis: KLINE_MIN_VOL $3k, MAX 5000 -> ~4,700 coins (was 1,759). c1/c7 from candles fill gaps. Stale sparkline signals (>12 h) and stale % changes are dropped, not shown.
- Web: /api/meta (75 B) polled each 60 s; big files re-downloaded only when robot output changes. Null fields stripped. Low-activity coins hidden by default (toggle). Search deferred.
