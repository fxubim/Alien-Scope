# SRE — crypto-screener
- SLO: site up 99%+ (Vercel); analysis age < 30 min most of the time; prices < 60 s.
- Monitoring: UI banner when analysis > 1 h old; data/status.json per run; GitHub Actions emails on failed runs.
- Runbook: stale data -> check Actions tab, re-run "Analisa koin" manually; one source down -> others keep data (shrink guard).
- Note: GitHub disables scheduled workflows after 60 days with no repo activity; the data-branch push does not count for the default branch, so commit something or re-enable if disabled.
