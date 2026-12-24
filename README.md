# Crypto Screener Live

Screener crypto 24/7: ~10.000 koin (CoinGecko, CoinLore, Binance, OKX, Bitget, KuCoin, Gate, MEXC) dan token DEX di 11 chain
(GeckoTerminal), dengan sinyal Buy/Sell otomatis dari indikator teknikal. **Bukan nasihat keuangan.**

## Cara kerja
- `worker/` = robot analisa. GitHub Actions menjalankannya tiap 15 menit dan menyimpan hasil
  (`coins.json`, `dex.json`) ke branch `data`.
- `app/` = website Next.js (di Vercel). Membaca hasil robot + harga live 6 exchange tiap 30 detik.
- `lib/score.ts` = rumus sinyal (lihat `.10x/specs/` untuk detail).

- `lib/flow.ts` = hitung dompet beli/jual dan syarat smart wallet; `lib/signals.ts` = saringan sinyal koin
  dan catatan hasil 24 jam. Robot menyimpannya di `smart.json`, `wallets.json`, `signals.json`.
- `config/kol.json` = daftar dompet KOL. Isi `name`, `chain`, `address`, lalu push.

## Jalankan di PC
```
npm install
npm run worker   # sekali, isi folder data/ (± 12 menit)
npm run dev      # buka http://localhost:3000
npm test         # tes rumus
```

## Online
- Vercel env `DATA_BASE_URL=https://raw.githubusercontent.com/<user>/<repo>/data`
- GitHub secret opsional `COINGECKO_DEMO_KEY`
