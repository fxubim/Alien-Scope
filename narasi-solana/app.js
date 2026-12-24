import { risks } from "./engine/narrative.js";
import { enter, grow, roll, shift, SPRING, trace } from "./motion.js";
import { createScene, heatColor } from "./scene.js";

const $ = (s) => document.querySelector(s);
/** Semua teks koin berasal dari orang asing, jadi hanya masuk sebagai teks, tidak pernah sebagai HTML. */
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== "role" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.filter((x) => x != null && x !== false));
  return e;
}
const nf = (x, d = 0) => x.toLocaleString("id-ID", { maximumFractionDigits: d });
const usd = (x) => (x >= 1e9 ? `$${nf(x / 1e9, 1)} M` : x >= 1e6 ? `$${nf(x / 1e6, 1)} jt` : x >= 1e3 ? `$${nf(x / 1e3, x < 1e4 ? 1 : 0)} rb` : `$${nf(x)}`);
const pct = (x, d = 0) => Math.abs(x) < 0.5 * 10 ** -d ? "0%" : `${x > 0 ? "+" : ""}${nf(x, d)}%`;
const ago = (ms) => {
  const s = Math.max(0, ms / 1000);
  return s < 60 ? `${Math.round(s)} detik` : s < 3570 ? `${Math.round(s / 60)} menit` : `${nf(s / 3600, 1)} jam`;
};
const out = (href, text) => el("a", { href, target: "_blank", rel: "noopener noreferrer nofollow" }, text);
const STATE = { sepi: "Masih sepi", gerak: "Mulai bergerak", cepat: "Naik cepat", viral: "Sudah viral", redup: "Meredup" };
const narrow = matchMedia("(max-width: 900px)");

let S = null, call = null, tab = "narasi", picked = null, holdUntil = 0;
const view = $("#view");
const scene = createScene($("#sea"), $("#water"), {
  onPick: (k) => k && open(k),
  onHover: (k) => {
    for (const r of view.querySelectorAll("[data-key]")) r.classList.toggle("on", r.dataset.key === k);
  },
});

function open(key) {
  picked = key;
  tab = "narasi";
  scene.pick(key);
  render(true);
  view.scrollTop = 0;
  if (narrow.matches) $(".book").scrollIntoView({ behavior: scene.still() ? "auto" : "smooth" });
  view.focus({ preventScroll: true });
}
function close() {
  const k = picked;
  picked = null;
  scene.pick(null);
  render(true);
  view.querySelector(`[data-key="${CSS.escape(k)}"]`)?.focus();
}

function summary(x) {
  const p = [];
  if (x.launches) p.push(`${x.launches} pembuat`);
  if (x.isNew) p.push("baru terlihat");
  else if (x.ratio >= 1.5) p.push(`${nf(x.ratio, 1)}× biasanya`);
  if (x.tr5) p.push(`${nf(x.tr5)} trader`);
  return p.length ? p.join(", ") : `${x.size} koin, belum ada gerakan baru`;
}

const good = new Set(), bad = new Map(); // alamat gambar yang sudah pernah berhasil atau gagal
function pic(c, cls = "ic") {
  const letter = () => el("span", { className: cls, "aria-hidden": "true" }, [...c.s.replace("$", "")][0] ?? "?");
  if (!c.ic || Date.now() - bad.get(c.ic) < 120_000) return letter();
  const im = el("img", { className: cls, alt: "", loading: good.has(c.ic) ? "eager" : "lazy", decoding: "sync", referrerPolicy: "no-referrer" });
  im.onload = () => good.add(c.ic);
  im.onerror = () => {
    bad.set(c.ic, Date.now());
    im.replaceWith(letter());
  };
  im.src = c.ic;
  return im;
}
/** Sampai tiga gambar koin yang berbeda, mewakili narasinya. */
function stack(x) {
  const pics = new Map();
  for (const c of x.coins) if (pics.size < 3 && !pics.has(c.ic ?? c.s)) pics.set(c.ic ?? c.s, c);
  return el("span", { className: "stack" }, ...[...pics.values()].map((c) => pic(c)));
}
function state(x) {
  const dot = el("i", { "aria-hidden": "true" });
  dot.style.background = heatColor(x.heat);
  return el("span", { className: `state ${x.status}` }, dot, STATE[x.status]);
}
function wire(b, x) {
  b.dataset.key = x.key;
  b.onclick = () => open(x.key);
  b.onmouseenter = b.onfocus = () => scene.hover(x.key);
  b.onmouseleave = b.onblur = () => scene.hover(null);
  return b;
}

let shown = "0"; // skor sorotan terakhir yang tampil, supaya angkanya bergulir dari sana
function meter(n) {
  const e = el("span", { className: "score", title: "Skor sinyal awal, 0 sampai 100" });
  e.dataset.v = shown;
  roll(e, (shown = String(n)));
  return e;
}
function narasi() {
  if (!S.list.length) return [el("p", { className: "none" }, "Belum ada tiga koin dengan tema yang sama. Biarkan halaman ini terbuka, daftar terisi sendiri.")];
  const lead =
    S.cov < 25
      ? `Baru memantau ${S.cov} menit. Lonjakan peluncuran bisa dibandingkan setelah sekitar 25 menit, jadi skor sekarang masih sementara.`
      : "Urut dari sinyal awal terkuat: bergerak cepat, tapi belum banyak yang tahu. Pembuat dihitung selama 10 menit terakhir, trader selama 5 menit.";
  const star = S.list.find((x) => x.key === call) ?? S.list[0];
  return [
    wire(el("button", { className: "star", type: "button" },
      stack(star),
      meter(star.signal),
      el("span", { className: "name" }, star.label),
      el("span", { className: "why" }, `Sinyal awal terkuat, sedang disorot UFO. ${summary(star)}`)), star),
    el("p", { className: "lead" }, lead),
    el("ul", { className: "rows" }, ...S.list.filter((x) => x !== star).slice(0, 30).map((x) => {
      const b = el("button", { className: "row", type: "button" },
        stack(x),
        el("span", { className: "name" }, x.label),
        el("span", { className: "score", title: "Skor sinyal awal, 0 sampai 100" }, String(x.signal)),
        el("span", { className: "why" }, summary(x)),
        state(x));
      return el("li", { "data-flip": x.key }, wire(b, x));
    })),
  ];
}

function coinRow(c, line, extra) {
  const rk = risks(c);
  return el("li", { className: "coin", "data-flip": c.id }, pic(c),
    el("div", {},
      el("b", {}, c.n), c.s.toLowerCase() === c.n.toLowerCase() ? null : ` ${c.s}`,
      el("small", {}, line ?? `Lahir ${ago(S.now - c.t)} lalu, ${nf(c.h)} pemegang, ${nf(c.tr5)} trader dalam 5 menit`),
      extra,
      rk.length ? el("small", { className: "risk" }, rk.join(". ") + ".") : null,
      el("span", { className: "links" }, out(`https://dexscreener.com/solana/${encodeURIComponent(c.id)}`, "Grafik"), out(`https://rugcheck.xyz/tokens/${encodeURIComponent(c.id)}`, "Cek keamanan"), c.tw && out(c.tw, "X"), c.web && out(c.web, "Situs"))),
    el("div", { className: "num" }, c.mc ? usd(c.mc) : "–",
      c.pc5 != null && el("small", { className: c.pc5 >= 0 ? "up-t" : "down-t" }, `${pct(c.pc5, 1)} / 5 mnt`)));
}

function detail(x) {
  const fact = (up, ...t) => el("li", { className: up ? "up" : "" }, el("span", {}, ...t));
  const f = [];
  if (x.source?.url) f.push(fact(true, `${x.source.n} koin merujuk ke sumber yang sama: `, out(x.source.url, "buka unggahannya"), "."));
  f.push(fact(x.isNew || x.ratio >= 1.5, `${x.launches} pembuat berbeda meluncurkan koin dalam 10 menit terakhir${x.isNew ? ". Sebelumnya belum terlihat selama dipantau" : x.ratio != null ? `, ${nf(x.ratio, 1)}× laju sejam sebelumnya` : ""}.`));
  f.push(fact(x.tr5 >= 60, `${nf(x.tr5)} trader aktif dalam 5 menit, dijumlah dari semua koinnya. Satu orang bisa terhitung di beberapa koin.`));
  if (x.volX != null) f.push(fact(x.volX >= 1.5, `Volume 5 menit terakhir ${nf(x.volX, 1)}× rata-rata sejam.`));
  if (x.buyShare != null) f.push(fact(x.buyShare >= 0.58, `${nf(x.buyShare * 100)}% volume adalah pembelian.`));
  if (x.mature >= 3) f.push(fact(x.alive / x.mature >= 0.3, `${x.alive} dari ${x.mature} koin yang berumur lebih dari 10 menit masih ramai diperdagangkan.`));
  const hi = Math.max(1, ...x.bins);
  const bars = el("div", { className: "bars", role: "img", "aria-label": `Koin baru per 5 menit selama sejam terakhir: ${x.bins.map((n) => n ?? "belum terpantau").join(", ")}` },
    ...x.bins.map((n) => {
      const i = el("i", { title: n == null ? "Belum terpantau" : `${n} koin`, className: n == null ? "blank" : "" });
      i.style.height = n == null ? "100%" : `${(n / hi) * 100}%`;
      return i;
    }));
  return [
    el("button", { className: "back", type: "button", onclick: close }, "Kembali ke semua narasi"),
    el("div", { className: "head" }, stack(x), el("h2", {}, x.label)),
    el("p", { className: "sub" }, `${STATE[x.status]}. Sinyal awal ${x.signal}, kecepatan ${x.heat} dari 100.${x.theme ? ` Tema: ${x.theme}.` : ""}${x.kind === "tema" ? " Ini tema luas dari daftar kata tetap." : ""}`),
    el("ul", { className: "facts" }, ...f),
    el("h3", {}, "Koin baru per 5 menit"), bars,
    el("div", { className: "axis" }, el("span", {}, "60 menit lalu"), el("span", {}, x.bins.includes(null) ? "abu-abu: belum terpantau" : `tertinggi ${hi}`), el("span", {}, "sekarang")),
    el("h3", {}, x.size > x.coins.length ? `${x.coins.length} koin teraktif dari ${nf(x.size)}` : `${x.size} koin`),
    el("ul", { className: "rows" }, ...x.coins.map((c) => coinRow(c))),
    el("p", { className: "note" }, "Skor dihitung dari aturan tetap dan belum terbukti bisa meramal harga. Sebagian besar koin baru jatuh mendekati nol. Ini bukan saran keuangan."),
  ];
}

const baru = () => [
  el("p", { className: "lead" }, S.perMin ? `Sekitar ${nf(S.perMin)} koin baru lahir di Solana tiap menit.` : "Koin Solana yang baru saja lahir."),
  el("ul", { className: "rows" }, ...S.feed.map((c) => coinRow(c, `Lahir ${ago(S.now - c.t)} lalu${c.homeLabel ? `, masuk narasi ${c.homeLabel}` : ", belum punya narasi"}`))),
];

const svg = (tag, a = {}, ...kids) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
/** Perubahan tengah sejak masuk daftar. Titik hanya digambar kalau minimal lima koin terbaca pada menit itu. */
function chart(curve) {
  const MINN = 5, W = 400, H = 176, L = 48, R = 12, T = 12, B = 28;
  const pts = (k) => [{ k: 0, v: 0, n: null }, ...curve.filter((p) => p[k].n >= MINN).map((p) => ({ k: p.k, v: p[k].median * 100, n: p[k].n }))];
  const a = pts("a"), b = pts("b"), vs = [...a, ...b].map((p) => p.v);
  if (a.length < 3) return null;
  const span = Math.max(...vs) - Math.min(...vs), step = [5, 10, 20, 25, 50, 100, 200, 500, 1000].find((s) => span / s <= 4) ?? 5000;
  const lo = Math.floor(Math.min(...vs) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...vs) / step) * step);
  const x = (k) => L + (k / 60) * (W - L - R), y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": "Perubahan harga tengah sejak masuk daftar, angkanya ada di tabel di bawah" });
  for (let v = lo; v <= hi; v += step) {
    const t = svg("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, pct(v));
    s.append(svg("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? "zero" : "grid" }), t);
  }
  for (const k of [0, 15, 30, 60]) s.append(svg("text", { x: x(k), y: H - 6, "text-anchor": k === 60 ? "end" : "middle" }, k === 0 ? "masuk" : k === 60 ? "60 menit" : k));
  for (const [ps, cls, who] of [[b, "rand", "Koin acak"], [a, "pick", "Koin pantauan"]]) {
    if (ps.length > 1) s.append(svg("path", { d: "M" + ps.map((p) => `${x(p.k)} ${y(p.v)}`).join("L"), pathLength: 1, class: `line ${cls}` }));
    for (const p of ps.slice(1)) s.append(svg("circle", { cx: x(p.k), cy: y(p.v), r: 4, class: cls }), svg("circle", { cx: x(p.k), cy: y(p.v), r: 14, class: "hit" }, svg("title", {}, `${who}, menit ke-${p.k}: ${pct(p.v)} dari ${p.n} koin`)));
  }
  return s;
}
function rapor(r) {
  const val = (v) => (v.n ? pct(v.median * 100) : "–"), num = (v) => el("td", {}, v.n < 5 ? "–" : val(v), el("small", {}, `${nf(v.n)} koin`));
  const head = (...t) => el("tr", {}, ...t.map((s) => el("th", { scope: "col" }, s)));
  const row = (name, cls, k) => el("tr", {}, el("th", { scope: "row" }, el("i", { className: `key ${cls}`, "aria-hidden": "true" }), name), ...r.curve.map((p) => num(p[k])));
  const c = chart(r.curve), ready = r.traits.filter((t) => t.yes.n >= 5 && t.no.n >= 5).sort((a, b) => b.yes.median - b.no.median - (a.yes.median - a.no.median));
  return [
    el("h3", {}, "Rapor daftar ini"),
    el("p", { className: "say-it" }, r.picks.n
      ? `${nf(r.picks.up)} dari ${nf(r.picks.n)} koin lebih tinggi sejam setelah masuk daftar. Perubahan tengahnya ${val(r.picks)}${r.control.n >= 5 ? `, sedangkan koin yang diambil acak ${val(r.control)}` : ""}.${r.peak != null && r.picks.n >= 5 ? ` Separuhnya mencapai puncak sebelum menit ke-${Math.max(1, Math.round(r.peak))}.` : ""}`
      : "Rapor mulai terisi sejam setelah koin pertama masuk, selama halaman tetap terbuka."),
    c ?? el("p", { className: "why" }, "Grafiknya muncul setelah minimal lima koin terbaca di dua titik waktu."),
    el("table", { className: "curve" }, el("caption", {}, "Perubahan tengah sejak masuk daftar, diisi mulai lima koin"), el("thead", {}, head("Menit ke-", ...r.curve.map((p) => p.k))), el("tbody", {}, row("Pantauan", "pick", "a"), row("Acak", "rand", "b"))),
    el("h3", {}, "Ciri yang membedakan hasil"),
    ready.length
      ? el("table", {}, el("caption", {}, "Perubahan tengah sejam, koin dengan ciri itu dibanding tanpa"), el("thead", {}, head("Ciri saat masuk", "Ya", "Tidak")),
          el("tbody", {}, ...ready.map((t) => el("tr", {}, el("th", { scope: "row" }, t.label, t.points ? el("small", { className: t.points > 0 ? "up-t" : "down-t" }, `Terbukti, ${t.points > 0 ? "+" : "−"}${Math.abs(t.points)} poin`) : el("small", {}, "Belum terbukti")), num(t.yes), num(t.no)))))
      : el("p", { className: "why" }, "Enam ciri sedang diuji, misalnya pembeli organik dan rekam jejak pembuat. Hasil tiap ciri tampil setelah ada minimal lima koin dengan ciri itu dan lima tanpa, dan ikut menentukan skor setelah terbukti pada minimal 20 dan 20."),
    ready.length ? el("p", { className: "why" }, "Ciri baru mengubah urutan daftar setelah terbukti: minimal 20 koin di tiap sisi dan selisihnya terlalu jelas untuk disebut kebetulan. Kalau berhenti membantu, poinnya lepas sendiri.") : null,
  ];
}

function pantauan() {
  const now = new Set(S.hot.map((x) => x.c.id)), past = S.picks.filter((e) => !now.has(e.id));
  const since = new Map(S.picks.map((e) => [e.id, e]));
  return [
    el("p", { className: "lead" }, "Koin baru yang paling aktif diperdagangkan dari semua narasi. Ini bahan riset, bukan saran beli."),
    S.hot.length
      ? el("ul", { className: "rows" }, ...S.hot.map((x) => {
          const c = x.c, e = since.get(c.id);
          const to = el("button", { className: "to", type: "button", onclick: () => open(x.key) }, x.label);
          to.dataset.to = c.id;
          return coinRow(c, `${nf(c.tr5)} trader dalam 5 menit, ${c.ob5 ? `${nf(c.ob5)} pembeli organik` : "tanpa pembeli organik"}, ${nf(x.buy * 100)}% volumenya pembelian. ${nf(c.h)} pemegang, likuiditas ${usd(c.liq)}, lahir ${ago(S.now - c.t)} lalu.`,
            el("small", {}, "Narasi ", to, e && `. Masuk daftar ${ago(S.now - e.t)} lalu, sejak itu ${pct((e.last / e.mc0 - 1) * 100)}.`));
        }))
      : el("p", { className: "none" }, "Belum ada koin yang lolos saringan. Daftar terisi sendiri selama halaman terbuka."),
    ...rapor(S.rep),
    past.length ? el("h3", {}, "Pernah masuk daftar") : null,
    past.length ? el("ul", { className: "rows" }, ...past.map((e) => {
      const p = (e.last / e.mc0 - 1) * 100;
      return el("li", { className: "row" },
        el("span", { className: "name" }, out(`https://dexscreener.com/solana/${encodeURIComponent(e.id)}`, e.n)),
        el("span", { className: `score ${p >= 0 ? "up-t" : "down-t"}` }, pct(p)),
        el("span", { className: "why" }, `Masuk ${ago(S.now - e.t)} lalu. Dari ${usd(e.mc0)} ke ${usd(e.last)}, puncak ${pct((e.peak / e.mc0 - 1) * 100)}.${e.gone ? " Harganya tidak lagi tersedia." : S.now - e.seen > 15 * 60_000 ? ` Harga terakhir dibaca ${ago(S.now - e.seen)} lalu.` : ""}`));
    })) : null,
    el("p", { className: "note" }, "Tidak ditampilkan: koin yang pembuatnya masih bisa membekukan dompet atau menambah pasokan, likuiditasnya di bawah $1.000, pemegang terbesarnya menguasai 70% ke atas, atau harganya jatuh 25% ke atas dalam 5 menit. Lolos saringan bukan berarti aman. Jumlah trader bisa dipalsukan dengan bot, dan sebagian besar koin baru jatuh mendekati nol. Pembeli organik adalah penilaian Jupiter atas pembeli yang bukan bot."),
  ].filter(Boolean);
}

function riwayat() {
  const lead = el("p", { className: "lead" }, "Setiap narasi yang mencapai status Naik cepat dicatat di sini bersama koin teraktifnya, supaya kamu bisa menilai apakah sinyalnya berguna.");
  if (!S.log.length) return [lead, el("p", { className: "none" }, "Belum ada sinyal. Pencatatan mulai setelah sekitar 25 menit pemantauan.")];
  // yang baru muncul belum punya hasil, jadi belum ikut dihitung
  const done = S.log.filter((e) => e.seen - e.t > 15 * 60_000), up = done.filter((e) => e.last > e.mc0).length;
  return [
    lead,
    el("p", { className: "tally" }, done.length ? `${up} dari ${done.length} koin lebih tinggi daripada saat sinyal muncul. Hanya sinyal yang sudah lewat 15 menit yang dihitung.` : "Hasilnya mulai dihitung 15 menit setelah sinyal muncul."),
    el("ul", { className: "rows" }, ...S.log.map((e) => {
      const p = (e.last / e.mc0 - 1) * 100;
      return el("li", { className: "row" },
        el("span", { className: "name" }, e.label),
        el("span", { className: `score ${p >= 0 ? "up-t" : "down-t"}` }, pct(p)),
        el("span", { className: "why" }, `${ago(S.now - e.t)} lalu. ${e.s} dari ${usd(e.mc0)} ke ${usd(e.last)}, puncak ${pct((e.peak / e.mc0 - 1) * 100)}.`));
    })),
  ];
}

const ink = $("#ink");
/** Garis di bawah tab meluncur ke tab yang aktif. */
function slide() {
  const b = document.querySelector('[role=tab][aria-selected="true"]');
  ink.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
}
ink.style.transitionTimingFunction = SPRING;
addEventListener("resize", slide);
document.fonts.ready.then(slide);

let page0 = null; // halaman yang sedang tampil, untuk tahu kapan isinya benar-benar baru
function render(force) {
  if (!S) return;
  // jangan geser isi saat orang sedang menunjuk atau menggulir daftar
  if (!force && Date.now() < holdUntil) return;
  for (const b of document.querySelectorAll("[role=tab]")) {
    const on = b.dataset.tab === tab;
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
    if (on) view.setAttribute("aria-labelledby", b.id);
  }
  const x = tab === "narasi" && picked && S.list.find((n) => n.key === picked);
  if (picked && !x) {
    picked = null;
    scene.pick(null);
  }
  const y = view.scrollTop, had = view.contains(document.activeElement) && document.activeElement !== view ? document.activeElement : null;
  const sel = had?.dataset.key ? `[data-key="${CSS.escape(had.dataset.key)}"]` : had?.classList.contains("back") ? ".back" : had?.dataset.to ? `[data-to="${CSS.escape(had.dataset.to)}"]` : had?.getAttribute("href") ? `a[href="${CSS.escape(had.getAttribute("href"))}"]` : null;
  // catat posisi lama supaya baris yang berganti peringkat terlihat bergeser, bukan melompat
  const rows = () => [...view.querySelectorAll("[data-flip]")];
  const was = new Map(rows().map((b) => [b.dataset.flip, b.offsetTop]));
  view.replaceChildren(...(tab === "pantauan" ? pantauan() : tab === "baru" ? baru() : tab === "riwayat" ? riwayat() : x ? detail(x) : narasi()));
  view.scrollTop = y;
  slide();
  const page = `${tab} ${picked}`;
  if (page !== page0) {
    page0 = page;
    enter([...view.children].flatMap((e) => (e.matches("ul") ? [...e.children] : [e])));
    grow(view.querySelectorAll(".bars i"));
    trace(view.querySelectorAll(".line"));
  } else if (was.size) for (const b of rows()) shift(b, was.has(b.dataset.flip) ? was.get(b.dataset.flip) - b.offsetTop : null);
  if (sel) (view.querySelector(sel) ?? view).focus({ preventScroll: true });
}
for (const ev of ["pointermove", "pointerdown", "wheel", "touchmove"]) view.addEventListener(ev, () => (holdUntil = Date.now() + 2500), { passive: true });
view.addEventListener("pointerleave", () => (holdUntil = 0));

const tabs = [...document.querySelectorAll("[role=tab]")];
const go = (b) => {
  tab = b.dataset.tab;
  picked = null;
  scene.pick(null);
  render(true);
  view.scrollTop = 0;
};
tabs.forEach((b, i) => {
  b.onclick = () => go(b);
  b.onkeydown = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    const n = tabs[(i + d + tabs.length) % tabs.length];
    n.focus();
    go(n);
  };
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && picked) close();
});
let halted = false;
$("#pause").onclick = (e) => {
  halted = !halted;
  e.target.textContent = halted ? "Lanjutkan animasi" : "Jeda animasi";
  scene.pause(halted);
};

function status() {
  if (!S) return;
  $("#live").textContent = `${nf(S.total)} koin dipantau`;
  if (S.perMin) {
    roll($("#rate"), String(Math.round(S.perMin)));
    $("#hook").textContent = " koin lahir tiap menit";
  }
  const stale = Date.now() - S.lastOk;
  const bad = S.lastOk ? stale > 60_000 : !!S.error;
  $("#alert").hidden = !bad;
  if (bad) $("#alert").textContent = `Data baru belum masuk${S.lastOk ? ` sejak ${ago(stale)} lalu` : ""}. ${S.error ?? "Koneksi terputus"}. Halaman mencoba lagi sendiri.`;
}
setInterval(status, 5000);

const w = new Worker(new URL("./collector.js", import.meta.url), { type: "module" });
w.onmessage = ({ data }) => {
  S = data;
  // pindah sorotan hanya kalau selisihnya jelas, supaya UFO tidak bolak-balik
  const top = S.list[0], cur = S.list.find((x) => x.key === call);
  if (!cur || top.signal > cur.signal + 3) call = top?.key ?? null;
  S.call = call;
  if (S.total) $("#wait").hidden = true;
  scene.update(S);
  render();
  status();
};
w.onerror = () => {
  $("#alert").hidden = false;
  $("#alert").textContent = "Pengumpul data gagal dimulai. Muat ulang halaman ini.";
};
