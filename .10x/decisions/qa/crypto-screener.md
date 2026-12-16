# QA — crypto-screener (2026-12-16)
- Unit: 17 vitest tests (ema/rsi/macd, score bands, uptrend/downtrend, volume spike, stablecoin CEX+DEX, DEX risk caps). All pass.
- Typecheck clean; `next build` passes.
- E2E local: worker run 1 (full 40 CG pages) 25 min -> 10,481 coins, 1,746 candle-analyzed, 850 DEX pools.
  Run 2 (parallel steps, 10 CG pages) 6.7 min -> 10,484 coins, 630 DEX pools. Fits 15-min cron.
- UI checked in browser: tabs, signal chips, search, sort, expand reasons, live price dots, pagination.
Bugs found+fixed: stablecoins got Buy (added stable rule); signals on ~$0 volume coins (now need >= $10k volume).
Known: GeckoTerminal public limit is the slowest step; CoinGecko keyless 429s handled by rotation.
