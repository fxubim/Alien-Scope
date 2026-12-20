# Design system + SEO audit — 2026-12-20

## Design system (before)
Score ~55/100. No tokens: 100% raw Tailwind palette (zinc/emerald/rose/amber) in one 560-line component; system font only;
no brand mark; table header not sticky; search/select/checkbox without labels; sort headers without aria-sort; expandable rows
mouse-only; "Memuat data..." text instead of skeleton; no market overview.

## Fixed
- Tokens in app/globals.css `@theme`: canvas, surface, surface-2, line, line-strong, ink, ink-2, muted, brand (lime), up, down, warn. Screener uses only tokens.
- Geist + Geist Mono via next/font. Alien logo (app/icon.svg = favicon), gradient brand title, live/analysis status pills.
- Market pulse cards: buy/neutral/sell mood bar, BTC/ETH, top 4 gainers/losers 24h (vol >= $1M), click = search.
- Sticky table header in scroll box, keyboard-expandable rows (Enter/Space, aria-expanded), aria-sort, aria-pressed chips, labelled search with icon, skeleton loading, focus-visible ring, reduced-motion.

## SEO (before) — evidence via curl (bdata CLI not installed)
- /robots.txt 404, /sitemap.xml 404
- no canonical, no Open Graph/Twitter tags, no share image, no favicon, no JSON-LD
- title "Crypto Screener Live — ..." without brand; ~237 words of server-rendered text

## Fixed
- app/robots.ts (disallow /api/), app/sitemap.ts, metadataBase + canonical, OG + Twitter, app/opengraph-image.tsx (1200x630)
- JSON-LD WebApplication + FAQPage; new server-rendered "Tentang Alien Scope" + FAQ section
- Title "Alien Scope: Crypto Screener Live, Sinyal Buy/Sell 13.000+ Koin", longer Indonesian description + keywords

## Out of scope / next
- Submit sitemap in Google Search Console (needs Bimo's Google account); Core Web Vitals field data via PageSpeed Insights.
- Custom domain would rank better than *.vercel.app.
- Per-coin pages (/koin/btc) would be the biggest SEO gain (programmatic SEO) — separate project.
