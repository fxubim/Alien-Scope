# Audit Alien Scope, 22 Desember 2026

Situs: https://alien-scope.vercel.app/ (1 halaman publik). Halaman diambil dengan Firecrawl (JavaScript dijalankan),
karena Bright Data CLI (`bdata`) tidak terpasang. Data robot dibaca dari branch `data`.

## Ringkasan
Dasar SEO sudah benar. Hambatan terbesar: hanya ada satu halaman, dan mesin pencari tampaknya belum mengindeksnya.

## Temuan

### 1. Belum terlihat di pencarian (prioritas tinggi)
- Bukti: pencarian `site:alien-scope.vercel.app` (Firecrawl search) mengembalikan `"web": []`. Ini petunjuk, bukan bukti pasti.
- Perbaikan: daftarkan situs dan kirim sitemap di Google Search Console. Butuh akun Google pemilik.

### 2. Hanya satu halaman untuk semua kata kunci (tinggi)
- Bukti: `/sitemap.xml` hanya berisi `<loc>https://alien-scope.vercel.app</loc>`.
- Perbaikan: ditambah `/leaderboard` dan `/sinyal`, dirender di server, dengan title, description, canonical, dan gambar share sendiri.
- Berikutnya: halaman per koin (`/koin/btc`).

### 3. Klik koin di kartu ringkasan menyaring tabel tanpa jejak (tinggi, fungsi)
- Bukti: `components/Screener.tsx`, `<input type="search">` tidak punya `value`, sedangkan `MarketPulse` memanggil `setQ(sym)`.
  Tabel tersaring, tetapi kotak cari tetap kosong, jadi tidak ada yang bisa dihapus.
- Perbaikan: `value={q}`.

### 4. Alamat kontrak Polygon salah (sedang, fungsi)
- Bukti: `dex.json` berisi `"tok":"pos_0xa225d99e..."` karena id `polygon_pos_0x..` dipotong di garis bawah pertama.
- Perbaikan: awalan jaringan dipotong utuh.

### 5. `lastmod` sitemap memakai waktu build (rendah)
- Bukti: `<lastmod>2026-12-20T06:47:38.803Z</lastmod>` padahal data berubah tiap 15 menit.
- Perbaikan: `lastmod` dihapus, `changefreq` tetap.

## Sudah baik
robots.txt (200, `/api/` ditutup), canonical, 1 H1, meta description, Open Graph, Twitter card, JSON-LD WebApplication + FAQPage,
`lang="id"`, `robots: index, follow`.

## Tidak diukur
- Kecepatan (Core Web Vitals): PageSpeed Insights.
- Status indeks resmi dan kata kunci: Google Search Console.
- Backlink: Ahrefs atau Semrush.

## Sumber data dompet
- GeckoTerminal API publik: transaksi per pool dengan alamat dompet dan filter nilai. Dipakai. Wajib mencantumkan sumber.
- MadeOnSol: punya jumlah KOL siap pakai, tetapi paket gratis hanya untuk pemakaian internal. Tampil di web publik butuh paket Business (EUR 400/bulan).
- Kolscan: ketentuannya melarang scraping. Tidak dipakai.
- Jadi: smart wallet dihitung sendiri dari transaksi yang dilihat robot; KOL dicocokkan dengan `config/kol.json` yang diisi pemilik.
