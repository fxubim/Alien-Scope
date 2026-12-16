# Architect — crypto-screener
See ADR-001 and spec. Components: worker (sources/, analyze, publish), lib (indicators, score — pure, shared),
app (api/coins, api/live, UI). Boundary = JSON files on `data` branch (schema versioned `v:1`).
Failure modes: source down -> keep last good; partial run -> refuse to shrink >50%; stale -> UI banner.
