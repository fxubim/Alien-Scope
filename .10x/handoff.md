# Handoff

Brainstorming in progress. Research notes for the Architect:
- DexScreener public API: no key, 300 req/min on pairs/tokens/search, 60/min on profiles/boosts. No candles.
- GeckoTerminal public API: no key, ~10-30 req/min, has OHLCV candles and trades.
- CoinGecko Demo: free key, 100 req/min but only 10,000 calls/month (too small to poll 24/7 directly; must cache).
- Default hosting idea: Next.js on Vercel (free Hobby, always on, server-side caching so many visitors share one API call).
