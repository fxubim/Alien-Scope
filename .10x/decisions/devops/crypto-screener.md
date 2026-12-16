# DevOps — crypto-screener
- Repo: public GitHub (free Actions). Workflow analyze.yml cron */15, timeout 20, concurrency group, pushes orphan `data` branch.
- Web: Vercel (team "FXU TEAM" connected), region sin1, env DATA_BASE_URL=https://raw.githubusercontent.com/<user>/<repo>/data.
- Deploy = push to main (Vercel Git integration). Rollback = Vercel "Promote" previous deployment.
