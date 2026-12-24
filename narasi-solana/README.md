# Alien Call

Buka langsung: https://alien-call.vercel.app

Web animasi yang memantau koin Solana yang baru lahir dan mengelompokkannya per narasi, secara langsung. Terpisah dari Alien Scope.

## Membuka

```
node serve.mjs
```

Jalankan dari folder ini, lalu buka http://localhost:4321. Tidak ada pustaka yang perlu dipasang, tidak ada akun, tidak ada kunci API.

## Membaca layarnya

- Satu gelembung adalah satu narasi. Isinya koin, titik terang dari dasar adalah koin yang baru lahir.
- Kedalaman menunjukkan seberapa ramai narasi itu (trader per jam dan nilai pasar koin terbesarnya). Di permukaan berarti sudah viral.
- Warna dan gelembung kecil menunjukkan kecepatan. Merah berarti naik cepat.
- UFO menyorot narasi dengan sinyal awal paling kuat, atau narasi yang sedang kamu buka.
- Yang dicari: merah tapi masih dalam. Daftar di samping diurutkan dengan cara itu.

## Dari mana narasinya

1. Muncul sendiri: minimal tiga pembuat berbeda memakai kata yang sama, atau menautkan unggahan X/TikTok yang sama.
2. Tema luas dari daftar kata di `engine/lexicon.js` (AI, politik, anjing, Natal, dan lain-lain).

## Skor

`kecepatan` = lonjakan peluncuran (30), trader 5 menit (30), volume dibanding rata-rata sejam (20), porsi pembelian (10), koin yang bertahan (10).
`sinyal awal` = kecepatan × (1 − 0,7 × keramaian).
Bobotnya pilihan aturan, belum diuji terhadap hasil pasar. Tab Riwayat mencatat hasilnya supaya bisa dinilai.

## Koin pantauan

Koin berumur 3 menit sampai 6 jam dari narasi mana pun, diurutkan dari yang paling aktif: jumlah trader 5 menit (55%), porsi pembelian (25%), jumlah pemegang (20%), dikurangi 8 poin per tanda risiko.
Disaring keluar: pembuat masih bisa membekukan dompet atau menambah pasokan, likuiditas di bawah $1.000, pemegang terbesar menguasai 70% ke atas, atau harga jatuh 25% atau lebih dalam 5 menit.
Setiap koin yang masuk dicatat, dan rapornya memakai harga sejam sesudahnya. Ini bahan riset, bukan saran beli.

## Batasan

- Data hanya terkumpul selama halaman terbuka (tab boleh di belakang) dan disimpan di browser itu saja.
- Kalau situs dibuka di dua tab, hanya tab pertama yang mengumpulkan data. Tab lain menampilkan hasil yang sama.
- Lonjakan peluncuran baru bisa dihitung setelah sekitar 25 menit pemantauan.
- Isi unggahan X tidak dibaca, hanya tautan yang dipasang pembuat koin.

Sumber: Jupiter Tokens API V2 dan DexScreener. Uji: `node --test test/narrative.check.mjs`.
