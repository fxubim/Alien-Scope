# Crypto Screener Live

Screener crypto 24/7: ~10.000 koin (CoinGecko + Binance/OKX/Gate/MEXC) dan token DEX di 11 chain
(GeckoTerminal), dengan sinyal Buy/Sell otomatis dari indikator teknikal. **Bukan nasihat keuangan.**

## Cara kerja
- `worker/` = robot analisa. GitHub Actions menjalankannya tiap 15 menit dan menyimpan hasil
  (`coins.json`, `dex.json`) ke branch `data`.
- `app/` = website Next.js (di Vercel). Membaca hasil robot + harga live 4 exchange tiap 30 detik.
- `lib/score.ts` = rumus sinyal (lihat `.10x/specs/` untuk detail).

## Jalankan di PC
```
npm install
npm run worker   # sekali, isi folder data/ (± 5-8 menit)
npm run dev      # buka http://localhost:3000
npm test         # tes rumus
```

## Online
- Vercel env `DATA_BASE_URL=https://raw.githubusercontent.com/<user>/<repo>/data`
- GitHub secret opsional `COINGECKO_DEMO_KEY`
