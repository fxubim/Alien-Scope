import type { Metadata } from "next";
import { connection } from "next/server";
import AutoRefresh from "@/components/AutoRefresh";
import Leaderboard from "@/components/Leaderboard";
import { loadJson } from "@/lib/data";
import { BOT_TRADES, SMART } from "@/lib/flow";
import { SHARE_IMAGE } from "@/lib/site";
import type { DataFile, FlowInfo, FlowRow } from "@/lib/types";

const title = "Leaderboard Wallet Crypto: Token yang Dibeli & Dijual Smart Wallet";
const description = "Token DEX yang sedang ramai, diurutkan dari jumlah dompet besar, smart wallet, dan KOL yang beli atau jual dalam 1 jam terakhir di Solana, Ethereum, BSC, Base, dan chain lain.";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/leaderboard" },
  openGraph: { type: "website", url: "/leaderboard", title, description, locale: "id_ID", images: SHARE_IMAGE },
  twitter: { card: "summary_large_image", title, description, images: SHARE_IMAGE },
};

export default async function Page() {
  await connection();
  const f = await loadJson<DataFile<FlowRow>>("smart.json");
  const info = f?.info as unknown as FlowInfo | undefined;
  return (
    <main className="mx-auto max-w-[1500px] px-3 py-6 sm:px-6">
      <h1 className="text-[1.65rem] leading-tight font-semibold text-ink sm:text-3xl">Siapa beli, siapa jual</h1>
      <p className="mt-2 max-w-[70ch] text-sm leading-relaxed">
        Token DEX paling ramai dalam 1 jam terakhir, dihitung per dompet. Dompet besar adalah dompet dengan transaksi minimal ${info?.minUsd ?? 300}.
      </p>
      {f && info ? (
        <>
          <div className="mt-2">
            <AutoRefresh t={f.t} />
          </div>
          <Leaderboard rows={f.rows} info={info} />
          <section className="mt-10 max-w-[75ch] space-y-3 text-sm leading-relaxed" aria-labelledby="cara">
            <h2 id="cara" className="text-lg font-semibold text-ink">Cara angka ini dihitung</h2>
            <p>
              <b className="text-ink">Smart wallet</b> dinilai dari transaksi yang dilihat robot ini sendiri selama {SMART.days} hari: minimal {SMART.tokens} token sudah dijual, {SMART.winRate * 100}% atau
              lebih untung, dan total untung minimal ${SMART.profitUsd.toLocaleString("id-ID")}. Sekarang {info.smart.toLocaleString("id-ID")} dari {info.tracked.toLocaleString("id-ID")} dompet lolos. Pencatatan
              dimulai {new Date(info.since).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}, jadi angkanya makin lengkap tiap hari.
            </p>
            <p>
              <b className="text-ink">KOL</b> dicocokkan dengan daftar dompet yang diisi pengelola. {info.kols ? `Saat ini ada ${info.kols} dompet di daftar.` : "Daftarnya masih kosong, jadi kolom KOL belum terisi."}
            </p>
            <p>
              Sumber data memberi paling banyak 300 transaksi per token. Untuk token yang sangat ramai itu tidak sampai 1 jam, dan menitnya ditulis di bawah angkanya.
            </p>
            <p>
              Satu dompet dihitung beli kalau pembeliannya lebih besar dari penjualannya. Dompet dengan {BOT_TRADES} transaksi besar atau lebih per jam di satu token dianggap bot dan tidak dihitung. Satu orang bisa
              punya banyak dompet, jadi jumlah dompet bukan jumlah orang.
            </p>
          </section>
        </>
      ) : (
        <p className="mt-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Data dompet belum ada. Robot mengisinya pada putaran berikutnya, sekitar 15 menit lagi.</p>
      )}
      <p className="mt-6 text-xs text-muted">
        Data transaksi dari{" "}
        <a className="underline hover:text-ink" href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">GeckoTerminal</a>. Bukan nasihat keuangan.
      </p>
    </main>
  );
}
