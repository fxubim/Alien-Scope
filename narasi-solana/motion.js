// Gerakan antarmuka: memakai animasi bawaan browser, tanpa pustaka.
const still = matchMedia("(prefers-reduced-motion: reduce)");
export const OUT = "cubic-bezier(.22,1,.36,1)";

/** Pegas teredam yang dijadikan kurva CSS, supaya tetap dijalankan browser di luar JavaScript. */
function spring(bounce = 0.15) {
  const z = 1 - bounce, w = 9, d = w * Math.sqrt(1 - z * z), pts = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    pts.push((1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t))).toFixed(4));
  }
  pts[32] = 1;
  return `linear(${pts.join(",")})`;
}
export const SPRING = CSS.supports("transition-timing-function", "linear(0,1)") ? spring() : OUT;

const play = (e, frames, o) => (still.matches ? null : e.animate(frames, { easing: OUT, fill: "backwards", ...o }));

/** Isi baru naik sedikit, berurutan, paling banyak enam langkah. */
export function enter(els) {
  [...els].slice(0, 12).forEach((e, i) => play(e, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: Math.min(i, 5) * 45 }));
}
/** Baris yang berganti peringkat bergeser dari tempat lamanya; baris baru masuk dari kiri. */
export function shift(e, dy) {
  if (dy == null) play(e, [{ opacity: 0, transform: "translateX(-16px)" }, { opacity: 1, transform: "none" }], { duration: 420 });
  else if (dy) play(e, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 560, easing: SPRING });
}
export const grow = (els) => [...els].forEach((e, i) => play(e, [{ transform: "scaleY(0)" }, { transform: "none" }], { duration: 480, delay: i * 25 }));
export const trace = (els) => [...els].forEach((e, i) => play(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, delay: i * 140 }));

/** Angka bergulir seperti meteran: hanya digit yang berubah yang bergerak. */
export function roll(host, text) {
  const old = host.dataset.v ?? "";
  if (old === text && host.firstChild) return;
  host.dataset.v = text;
  const up = +text >= +old ? 1 : -1;
  const say = document.createElement("span");
  say.className = "say";
  say.textContent = text;
  host.replaceChildren(say, ...[...text].map((c, i) => {
    const was = old[old.length - text.length + i] ?? "", d = document.createElement("span"), now = document.createElement("span");
    d.className = "digit";
    d.setAttribute("aria-hidden", "true");
    now.textContent = c;
    d.append(now);
    if (c !== was && !still.matches) {
      const go = { duration: 620, delay: (text.length - 1 - i) * 60, easing: SPRING, fill: "both" };
      now.animate([{ transform: `translateY(${up * 105}%)` }, { transform: "none" }], go);
      if (was) {
        const out = document.createElement("span");
        out.className = "gone";
        out.textContent = was;
        d.append(out);
        out.animate([{ transform: "none" }, { transform: `translateY(${-up * 105}%)` }], go).onfinish = () => out.remove();
      }
    }
    return d;
  }));
}
