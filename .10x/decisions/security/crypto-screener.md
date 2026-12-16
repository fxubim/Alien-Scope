# Security — crypto-screener
- No user input reaches servers except static GET routes; no auth, no PII, no cookies.
- No secrets in repo; optional COINGECKO_DEMO_KEY only as GitHub Actions secret. Workflow uses built-in GITHUB_TOKEN with contents:write only.
- External links use rel=noreferrer. Token names from DEX are rendered as React text (escaped) — no XSS via token names.
- Risk: scam tokens appear in DEX list; mitigated by risk flags and disclaimer, not by vetting.
