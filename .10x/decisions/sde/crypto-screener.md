# SDE — crypto-screener (built 2026-12-16)
- lib/: indicators (ema, rsi, macdHist), score (scoreCandles, scoreDex, stablecoin rule), tickers (4-exchange all-tickers merge),
  http (getJson retry/timeout, pool limiter), data (local fs or DATA_BASE_URL), reasons/format (Indonesian UI text).
- worker/: run.ts orchestrator; klines.ts (bn via data-api.binance.vision, okx, gate, mexc); coingecko.ts; dex.ts (GeckoTerminal, 11 networks).
- app/: api/coins, api/dex (CDN 60 s), api/live (CDN 30 s); components/Screener.tsx client table.
- .github/workflows/analyze.yml: cron */15, pushes data/ to orphan `data` branch.
Deviations from plan: CoinGecko keyless hits 429 often -> rotate 10 pages per run (full 10k refresh ~hourly) instead of 40 pages at once.
Added: stablecoin rule (all closes within $0.97-1.03 -> no signal, "Stablecoin" badge).
Tech debt: symbol collisions between CEX tickers and CoinGecko coins resolved by highest market cap only.
