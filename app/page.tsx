import Screener from "@/components/Screener";
import { SITE_DESC, SITE_NAME, SITE_URL } from "@/lib/site";

const FAQ: [string, string][] = [
  [
    "Bagaimana sinyal Buy dan Sell dihitung?",
    "Untuk koin di bursa, robot mengambil 200 candle 1 jam lalu memberi skor dari tren EMA20/EMA50, RSI14, histogram MACD dan lonjakan volume. Skor +4 ke atas menjadi Strong Buy, +2 Buy, -2 Sell dan -4 ke bawah Strong Sell. Untuk token DEX dipakai tekanan beli/jual, momentum harga, perputaran volume dan tanda risiko.",
  ],
  [
    "Seberapa sering datanya diperbarui?",
    "Analisa lengkap diperbarui sekitar setiap 15 menit, 24 jam sehari. Harga dan perubahan 24 jam koin yang ada di bursa diperbarui setiap 30 detik saat halaman dibuka.",
  ],
  [
    "Koin dan bursa apa saja yang dicakup?",
    "Lebih dari 10.000 koin dari CoinGecko dan CoinLore, dengan harga dan candle dari Binance, OKX, Bitget, KuCoin, Gate dan MEXC, ditambah ratusan token DEX yang sedang ramai di Solana, Ethereum, BSC, Base, Arbitrum, Polygon, Avalanche, Optimism, TON, Sui dan Tron.",
  ],
  [
    "Apa itu smart wallet di Alien Scope?",
    "Dompet yang terbukti untung dari transaksi DEX yang dilihat robot sendiri selama 14 hari terakhir. Halaman Leaderboard wallet menghitung berapa smart wallet, dompet besar, dan KOL yang beli atau jual tiap token dalam 1 jam terakhir.",
  ],
  [
    "Apakah sinyal ini saran investasi?",
    "Bukan. Sinyal dihitung otomatis dari rumus indikator teknikal dan bisa salah, terutama untuk koin kecil dan token baru. Gunakan sebagai bahan riset, bukan perintah beli atau jual.",
  ],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESC,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      inLanguage: "id",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Screener />
      <section className="mx-auto max-w-[1500px] px-3 pb-12 sm:px-6" aria-labelledby="about">
        <div className="grid gap-8 rounded-2xl border border-line bg-surface/60 p-6 md:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="about" className="text-lg font-semibold text-ink">
              Tentang Alien Scope
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              Alien Scope adalah screener crypto gratis berbahasa Indonesia. Satu tabel untuk memantau ribuan koin dari bursa besar dan token DEX dari banyak chain, lengkap
              dengan sinyal teknikal otomatis dan alasannya. Klik baris mana pun untuk melihat kenapa sebuah koin diberi sinyal Buy, Sell atau Netral.
            </p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-ink">Pertanyaan umum</h2>
            <div className="mt-2 divide-y divide-line">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-2">
                  <summary className="cursor-pointer list-none py-1 text-sm font-medium text-ink marker:hidden">
                    <span className="mr-2 inline-block text-brand transition-transform group-open:rotate-90">›</span>
                    {q}
                  </summary>
                  <p className="pl-5 text-sm leading-relaxed">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
