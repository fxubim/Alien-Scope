# ADR-001: GitHub Actions batch worker + live all-tickers on Vercel

**Status:** Accepted
**Date:** 2026-12-16
**Feature:** crypto-screener
**Author:** 10x-Team (Architect + Staff Engineer)

## Context
Bimo wants 1,000-10,000 coins analyzed, live 24/7, at zero cost. Computing indicators needs
candles per coin (~2,000+ requests); that cannot run per page view inside serverless limits,
and Vercel Hobby cron only runs once a day.

## Decision
Split into two layers. A GitHub Actions cron (every 15 min) fetches candles, computes signals,
and force-pushes compact JSON to an orphan `data` branch. The Next.js app on Vercel reads that JSON
(cached 60 s) and overlays live prices from four bulk all-ticker endpoints (cached 30 s).

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| On-demand analysis per request | Simplest | Thousands of calls per view, rate limits, timeouts | Infeasible at 1k+ coins |
| Always-on VPS/Railway worker + DB | 1-min analysis, alerts, history | ~$5/mo, more ops | Bimo wants free first; kept as upgrade path |
| Vercel cron + Blob storage | One platform | Hobby cron 1x/day | Too infrequent |

## Consequences
### Positive
- $0, no secrets needed beyond GitHub's built-in token; data history is cheap to inspect.
### Negative
- Repo should be public (free unlimited Actions minutes, raw URL readable). Cron can be delayed 5-15 min at busy times.
### Risks
- Exchange geo-blocks on GitHub (US) runners: mitigated by multi-exchange fallback (Binance mirror, OKX, Gate, MEXC).
- CoinGecko keyless 429s: spacing + retry; reuse last meta on failure.

## Dependencies
Public GitHub repo; Vercel account linked to GitHub.
