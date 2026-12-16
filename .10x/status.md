# Status

**Phase:** 0 — Brainstorming (started 2026-12-16)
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
