# DBA — crypto-screener
No database in v1 (ADR-001). Storage = JSON files on git branch `data`, force-pushed single commit (no history growth).
Schema: DataFile {v:1, t, rows, info}; row types in lib/types.ts. Shrink guard: never replace with < 50% rows.
