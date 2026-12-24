import type { Metadata } from "next";
import { connection } from "next/server";
import AutoRefresh from "@/components/AutoRefresh";
import { loadJson } from "@/lib/data";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { CHAIN_LABEL, reasonText } from "@/lib/reasons";
import { change } from "@/lib/signals";
import { SHARE_IMAGE } from "@/lib/site";
import type { ActiveSignal, SignalFile, SignalStats } from "@/lib/types";

const title = "Sinyal Koin Crypto Hari Ini: Kandidat Beli & Hasilnya";
const description = "Koin bursa dan token DEX yang lolos saringan sinyal beli saat ini, lengkap dengan alasannya, plus catatan terbuka hasil setiap sinyal setelah 24 jam dibanding Bitcoin.";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/sinyal" },
  openGraph: { type: "website", url: "/sinyal", title, description, locale: "id_ID", images: SHARE_IMAGE },
  twitter: { card: "summary_large_image", title, description, images: SHARE_IMAGE },
};

const tone = (x: number | null | undefined) => (x == null || x === 0 ? "text-muted" : x > 0 ? "text-up" : "text-down");
const when = (t: number) => new Date(t).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const link = (x: { kind: string; id: string; ch?: string; pool?: string }) =>
  x.kind === "dex" ? `https://www.geckoterminal.com/${x.ch}/pools/${x.pool}` : x.id.startsWith("x:") ? null : `https://www.coingecko.com/en/coins/${x.id}`;

function List({ rows, empty }: { rows: ActiveSignal[]; empty: string }) {
  if (!rows.length) return <p className="mt-3 border-l-2 border-line-strong py-1 pl-4 text-sm text-muted">{empty}</p>;
  return (
    <ul className="mt-3 divide-y divide-line border-y border-line">
      {rows.map((r) => {
        const since = (r.p / r.p0 - 1) * 100;
        const href = link(r);
        return (
          <li key={r.id} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[11rem_1fr_auto]">
            <div>
              <h3 className="text-lg leading-tight font-semibold text-ink">{href ? <a href={href} target="_blank" rel="noreferrer" className="hover:text-brand">{r.s}</a> : r.s}</h3>
              <p className="truncate text-xs text-muted">{r.ch ? (CHAIN_LABEL[r.ch] ?? r.ch) : r.n}</p>
              <p className="mt-1 text-sm text-ink-2">Skor +{r.sc}</p>
            </div>
            <ul className="list-inside list-disc text-sm leading-relaxed">
              {r.why.map((w) => <li key={w}>{reasonText(w)}</li>)}
            </ul>
            <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-0.5 text-sm tabular-nums sm:justify-items-end [&>dt]:text-muted">
              <dt>Harga</dt>
              <dd className="text-ink">{fmtPrice(r.p)}</dd>
              <dt>Sejak sinyal {when(r.t)} WIB</dt>
              <dd className={tone(since)}>{fmtPct(since)}</dd>
              <dt>24 jam</dt>
              <dd className={tone(r.c24)}>{fmtPct(r.c24)}</dd>
              <dt>{r.kind === "dex" ? "Likuiditas" : "Volume 24 jam"}</dt>
              <dd className="text-ink-2">{fmtUsd(r.kind === "dex" ? r.liq : r.v)}</dd>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function Record({ name, s }: { name: string; s: SignalStats }) {
  return (
    <tr className="[&>td]:px-3 [&>td]:py-2 [&>th]:px-3 [&>th]:py-2">
      <th scope="row" className="text-left font-medium text-ink">{name}</th>
      <td className="text-right tabular-nums">{s.n}</td>
      <td className="text-right tabular-nums">{s.n ? `${s.up} (${Math.round((s.up / s.n) * 100)}%)` : "-"}</td>
      <td className="text-right tabular-nums">{s.n ? `${s.beat} (${Math.round((s.beat / s.n) * 100)}%)` : "-"}</td>
      <td className={`text-right tabular-nums ${tone(s.med)}`}>{fmtPct(s.med)}</td>
      <td className="text-right tabular-nums">{s.miss}</td>
    </tr>
  );
}

export default async function Page() {
  await connection();
  const f = await loadJson<SignalFile>("signals.json");
  const done = f?.history.filter((x) => x.p1 || x.miss).slice(-30).reverse() ?? [];
  const few = f && f.stats.cex.n + f.stats.dex.n < 100;
  return (
    <main className="mx-auto max-w-[1100px] px-3 py-6 sm:px-6">
      <h1 className="text-xl leading-tight font-semibold text-ink sm:text-2xl">Koin yang lolos saringan beli</h1>
      <p className="mt-2 max-w-[70ch] text-sm leading-relaxed">
        Robot menyaring semua koin tiap ±15 menit dan hanya menampilkan yang lolos semua syarat. Setiap sinyal dicatat, lalu harganya dicek lagi 24 jam kemudian. Hasilnya ada di bawah, termasuk yang rugi.
      </p>
      {!f ? (
        <p className="mt-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Sinyal belum ada. Robot mengisinya pada putaran berikutnya, sekitar 15 menit lagi.</p>
      ) : (
        <>
          <div className="mt-2">
            <AutoRefresh t={f.t} />
          </div>
          <section className="mt-8" aria-labelledby="bursa">
            <h2 id="bursa" className="text-xl font-semibold text-ink">Koin di bursa</h2>
            <p className="mt-1 text-sm text-muted">Tren naik, volume di atas $1 juta, market cap di atas $20 juta, dan belum naik terlalu tinggi. Saham token, ETF, emas, dan salinan koin lain (wrapped/staked) tidak ikut.</p>
            <List rows={f.active.filter((x) => x.kind === "cex")} empty="Tidak ada koin bursa yang lolos saat ini. Menunggu juga pilihan." />
          </section>
          <section className="mt-10" aria-labelledby="dex">
            <h2 id="dex" className="text-xl font-semibold text-ink">Token DEX, risiko tinggi</h2>
            <p className="mt-1 text-sm text-muted">Lebih banyak dompet besar beli daripada jual, likuiditas di atas $50 ribu, umur di atas 24 jam, dan pembelian tidak dikuasai satu dompet.</p>
            <List rows={f.active.filter((x) => x.kind === "dex")} empty="Tidak ada token DEX yang lolos saat ini." />
          </section>
          <section className="mt-10" aria-labelledby="hasil">
            <h2 id="hasil" className="text-xl font-semibold text-ink">Hasil sinyal setelah 24 jam</h2>
            <p className="mt-1 max-w-[75ch] text-sm leading-relaxed">
              Rumus koin bursa juga diuji ke harga masa lalu: 252 koin Binance, Juni sampai November 2026. Dalam 24 jam, koin yang lolos rata-rata 0,3% sampai 0,5% di bawah Bitcoin. Jadi pakai daftar ini untuk memilih
              koin yang mau diriset, bukan sebagai tanda harga pasti naik. Sinyal token DEX belum bisa diuji dengan cara ini.
            </p>
            <p className="mt-1 max-w-[75ch] text-sm text-muted">Catatan di bawah tetap memuat saham token yang sempat lolos sebelum 24 Desember 2026.</p>
            {few && <p className="mt-1 text-sm text-warn">Hasil yang terkumpul masih di bawah 100 sinyal, jadi belum cukup untuk menilai apakah rumus ini bagus.</p>}
            <div className="mt-3 overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface text-xs text-muted">
                  <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-right [&>th]:font-medium">
                    <th scope="col"><span className="sr-only">Jenis</span></th>
                    <th scope="col">Sinyal selesai</th>
                    <th scope="col">Naik</th>
                    <th scope="col">Mengalahkan BTC</th>
                    <th scope="col">Median</th>
                    <th scope="col">Harga hilang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  <Record name="Koin bursa" s={f.stats.cex} />
                  <Record name="Token DEX" s={f.stats.dex} />
                </tbody>
              </table>
            </div>
            {done.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-medium text-ink">Lihat {done.length} hasil terakhir</summary>
                <ul className="mt-2 divide-y divide-line/70">
                  {done.map((x) => (
                    <li key={`${x.id}${x.t}`} className="flex justify-between gap-4 py-1.5">
                      <span><b className="font-medium text-ink">{x.s}</b> <span className="text-muted">{when(x.t)} WIB</span></span>
                      <span className={`tabular-nums ${tone(change(x))}`}>{x.miss ? "harga hilang" : fmtPct(change(x))}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </>
      )}
      <p className="mt-10 max-w-[75ch] text-sm leading-relaxed text-muted">
        <b className="text-ink-2">Bukan nasihat keuangan.</b> Sinyal adalah hasil rumus dan bisa salah. Token DEX bisa turun ke nol dalam hitungan menit. Riset sendiri dan jangan pakai uang yang tidak siap hilang. Data: CoinGecko, CoinLore, bursa, dan{" "}
        <a className="underline hover:text-ink" href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">GeckoTerminal</a>.
      </p>
    </main>
  );
}
