// Lautan. Kedalaman = seberapa ramai narasi itu; warna = seberapa cepat naiknya; UFO = narasi yang sedang ditunjuk.
import { createWater } from "./water.js";

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
const RAMP = [[159, 216, 210], [255, 212, 94], [255, 107, 74]];
export function heatColor(h, a = 1) {
  const t = clamp((h - 15) / 45, 0, 1) * 2, i = Math.min(1, Math.floor(t)), f = t - i;
  return `rgba(${RAMP[i].map((v, k) => Math.round(lerp(v, RAMP[i + 1][k], f)))},${a})`;
}
const DEPTH = [[0.8, "Permukaan: sudah viral"], [0.55, "Ramai"], [0.3, "Mulai dikenal"], [0.04, "Baru lahir"]];
const VENTS = [0.17, 0.52, 0.84]; // cerobong di dasar, tempat koin baru keluar

export function createScene(canvas, waterCanvas, { onPick, onHover }) {
  const g = canvas.getContext("2d");
  const water = createWater(waterCanvas);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const nodes = new Map(), icons = new Map(), seen = new Set();
  const born = [], fizz = [], plankton = [], smoke = [], rings = [], fish = [];
  const hand = { x: 0, y: 0, on: false }; // jari atau kursor di dalam air
  let intro = 0; // UFO turun sekali saat halaman dibuka
  let W = 0, H = 0, top = 0, bed = 0, t = 0, last = 0, raf = 0, paused = false, first = true, small = false;
  let back = null, picked = null, hover = null, call = null;
  const ufo = { x: 0, vx: 0, bx: 0, by: 0, br: 40, set: false };

  const yOf = (fame) => lerp(bed - 46, top + 4, Math.min(1, fame / 0.8));
  const floorAt = (x) => bed - 10 - Math.sin(x * 0.006) * 13 - Math.sin(x * 0.0162) * 5;

  function size() {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    if (W) for (const n of nodes.values()) (n.x *= r.width / W), (n.y *= r.height / H);
    if (W) (ufo.x *= r.width / W), (ufo.bx *= r.width / W), (ufo.by *= r.height / H);
    if (W) for (const p of [...plankton, ...born]) (p.x *= r.width / W), (p.y += r.height - H), "tx" in p && ((p.tx *= r.width / W), (p.ty += r.height - H));
    if (W) for (const f of fish) (f.x *= r.width / W), (f.y *= r.height / H);
    W = r.width;
    H = r.height;
    small = W < 600;
    canvas.width = Math.round(W * d);
    canvas.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    water?.size(W, H);
    top = small ? 226 : 206;
    bed = H - 74;
    // latar tetap digambar sekali per ukuran
    back = document.createElement("canvas");
    back.width = canvas.width;
    back.height = canvas.height;
    const b = back.getContext("2d");
    b.scale(d, d);
    if (!water) {
      const sky = b.createLinearGradient(0, 0, 0, top);
      sky.addColorStop(0, "#d8ebe6");
      sky.addColorStop(1, "#f6e8cc");
      b.fillStyle = sky;
      b.fillRect(0, 0, W, top);
      const sea = b.createLinearGradient(0, top, 0, H);
      for (const [o, c] of [[0, "#288b98"], [0.22, "#155e78"], [0.5, "#0c3f5e"], [0.8, "#08284a"], [1, "#071a33"]]) sea.addColorStop(o, c);
      b.fillStyle = sea;
      b.fillRect(0, top, W, H - top);
    }
    const ground = (color, f) => {
      b.fillStyle = color;
      b.beginPath();
      b.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) b.lineTo(x, f(x));
      b.lineTo(W + 8, H);
      b.fill();
    };
    ground("#0a2745", (x) => bed - 26 - Math.sin(x * 0.009 + 2) * 16 - Math.sin(x * 0.021) * 6);
    for (const v of VENTS) {
      // cerobong bertingkat, bibirnya menyala
      const x = W * v, y = floorAt(x), h = 34 + hash("v" + v) * 20;
      b.fillStyle = "#061427";
      b.beginPath();
      b.moveTo(x - 30, y + 16);
      b.quadraticCurveTo(x - 12, y - h * 0.4, x - 9, y - h);
      b.lineTo(x + 9, y - h);
      b.quadraticCurveTo(x + 13, y - h * 0.35, x + 34, y + 16);
      b.fill();
      const glow = b.createRadialGradient(x, y - h, 0, x, y - h, 46);
      glow.addColorStop(0, "rgba(255,170,90,.55)");
      glow.addColorStop(1, "rgba(255,120,74,0)");
      b.fillStyle = glow;
      b.fillRect(x - 46, y - h - 46, 92, 92);
      b.fillStyle = "#ffb46b";
      b.beginPath();
      b.ellipse(x, y - h, 9, 2.6, 0, 0, TAU);
      b.fill();
    }
    ground("#050f20", floorAt);
  }
  /** Gelombang sonar: `r` jari-jari awal, `h` kecepatan narasi yang menentukan warnanya. */
  const ring = (x, y, r, h, wait = 0) => rings.length < 40 && rings.push({ x, y, r, h, l: 1, wait });
  const ping = (n) => {
    for (let i = 0; i < 3; i++) ring(n.x, n.y, n.r, n.d.heat, i * 0.28);
  };
  const vent = (i) => {
    const v = VENTS[i % VENTS.length], x = W * v;
    return { x, y: floorAt(x) - 34 - hash("v" + v) * 20 };
  };

  function icon(url) {
    if (!url) return null;
    let e = icons.get(url);
    if (!e) {
      if (icons.size > 400) icons.clear();
      e = { img: new Image(), ok: false };
      e.img.referrerPolicy = "no-referrer";
      e.img.onload = () => {
        e.ok = true;
        if (!raf) draw();
      };
      e.img.src = url;
      icons.set(url, e);
    }
    return e.ok ? e.img : null;
  }

  function update(state) {
    if (!W) return;
    const max = small ? 8 : 14, show = [], before = call;
    call = state.call;
    for (const x of state.list) {
      if (x.kind === "tema" && !x.home && x.key !== picked && x.key !== call) continue; // semua koinnya sudah tampil di kelompok yang lebih khusus
      if (show.length < max || x.key === picked || x.key === call) show.push(x);
    }
    const keys = new Set(show.map((x) => x.key));
    const k = clamp(Math.sqrt((W * (bed - top)) / 560000), 0.6, 1);
    for (const x of show) {
      let n = nodes.get(x.key);
      if (!n) {
        n = { x: W * (0.12 + 0.76 * hash(x.key)), y: first ? yOf(x.fame) : bed, vx: 0, vy: 0, r: first ? 14 : 2, a: 0, hit: 0, ph: hash(x.key + "p") * TAU };
        nodes.set(x.key, n);
      }
      if (!first && ((x.status === "cepat" && n.d && n.d.status !== "cepat") || (x.key === call && call !== before))) n.ping = true;
      n.d = x;
      n.gone = false;
      n.R = k * Math.min(90, 17 + Math.sqrt(x.size) * 8);
    }
    for (const [key, n] of nodes) if (!keys.has(key)) n.gone = true;
    let q = 0;
    for (const c of [...state.feed].reverse()) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      if (first && c.home) continue;
      const v = vent(Math.floor(hash(c.id) * 3));
      born.push({ x: first ? W * Math.random() : v.x, y: v.y, ic: c.ic, to: nodes.has(c.home) ? c.home : null, wait: first ? 0 : q++ * 0.35, a: 0, vx: (Math.random() - 0.5) * 60, vy: -40, now: first });
    }
    if (seen.size > 5000) {
      seen.clear();
      for (const c of state.feed) seen.add(c.id);
    }
    first = false;
    if (still.matches || paused) settle();
  }
  /** Tanpa gerak: langsung ke susunan akhir. */
  function settle() {
    const t0 = t;
    for (let i = 0; i < 240; i++) step(1 / 30);
    t = t0; // waktu tidak maju, supaya isi gelembung tidak melompat tiap data baru
    fizz.length = rings.length = 0;
    draw();
  }

  /** Ke mana sinar mengarah: pilihan orang, lalu narasi terkuat, lalu menyapu dasar selama menunggu data. */
  function aim() {
    const n = nodes.get(picked) ?? nodes.get(call);
    if (n && !n.gone) return { x: n.x, y: n.y, r: n.r };
    return { x: W * (0.5 + 0.32 * Math.sin(t * 0.5)), y: bed - 20, r: 46 };
  }

  function step(dt) {
    t += dt;
    intro = Math.min(1, intro + dt / 1.7);
    for (const [key, n] of nodes) {
      n.a += ((n.gone ? 0 : 1) - n.a) * Math.min(1, dt * 2.2);
      n.r += ((n.gone ? 4 : n.R * (n.d.key === hover ? 1.1 : 1)) - n.r) * Math.min(1, dt * (n.d.key === hover ? 7 : 1.6));
      if (n.ping) (n.ping = false), ping(n);
      // yang sedang naik cepat memancarkan sinyal sendiri
      if (n.d.status === "cepat" && !n.gone && (n.next = (n.next ?? 1 + n.ph) - dt) < 0) (n.next = 5), ring(n.x, n.y, n.r, n.d.heat);
      n.hit = Math.max(0, n.hit - dt * 1.6);
      if (n.gone && n.a < 0.03) {
        nodes.delete(key);
        continue;
      }
      const ty = clamp(yOf(n.d.fame), top + n.r * 0.5, bed - n.r * 0.6) + Math.sin(t * 0.6 + n.ph) * 4;
      n.vy += (ty - n.y) * dt * 1.3;
      n.vx += Math.sin(t * 0.23 + n.ph) * dt * 2.5;
      const lo = n.r + (small ? 22 : 172), hi = W - n.r - 26; // sisi kiri untuk keterangan kedalaman
      if (n.x < lo) n.vx += (lo - n.x) * dt * 5;
      if (n.x > hi) n.vx += (hi - n.x) * dt * 5;
    }
    const list = [...nodes.values()];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x || 0.1, dy = (b.y - a.y) * 0.8;
        const d = Math.hypot(dx, dy), min = a.r + b.r + (small ? 46 : 52);
        if (d < min) {
          const f = ((min - d) / d) * dt * 5;
          a.vx -= dx * f;
          b.vx += dx * f;
          a.vy -= dy * f * 0.35;
          b.vy += dy * f * 0.35;
        }
      }
    const drag = Math.exp(-dt * 2.4);
    for (const n of list) {
      n.vx *= drag;
      n.vy *= drag;
      n.x += n.vx * dt * 3;
      n.y += n.vy * dt * 3;
      const hot = Math.max(0, n.d.heat - 25) / 60;
      if (Math.random() < hot * dt * 9 && fizz.length < 260) fizz.push({ x: n.x + (Math.random() - 0.5) * n.r * 1.3, y: n.y - n.r * 0.6, r: 1 + Math.random() * 2.8, h: n.d.heat, l: 1, p: Math.random() * TAU });
    }

    const to = aim(), k = 1 - Math.exp(-dt * 1.7), kb = 1 - Math.exp(-dt * 3);
    if (!ufo.set) Object.assign(ufo, { x: to.x, bx: to.x, by: to.y, br: to.r, set: true });
    const x0 = ufo.x;
    ufo.x += (clamp(to.x, 60, W - 60) - ufo.x) * k;
    ufo.vx = lerp(ufo.vx, (ufo.x - x0) / dt, 0.15);
    ufo.bx += (to.x - ufo.bx) * kb;
    ufo.by += (to.y - ufo.by) * kb;
    ufo.br += (to.r - ufo.br) * kb;

    for (let i = rings.length; i--; ) {
      const o = rings[i];
      if ((o.wait -= dt) > 0) continue;
      if ((o.l -= dt / 1.5) <= 0) rings.splice(i, 1);
    }
    swim(dt);
    for (let i = 0; i < VENTS.length; i++)
      if (Math.random() < dt * 5 && smoke.length < 90) {
        const v = vent(i);
        smoke.push({ x: v.x + (Math.random() - 0.5) * 10, y: v.y, r: 0.8 + Math.random() * 1.6, l: 1, p: Math.random() * TAU });
      }
    for (let i = smoke.length; i--; ) {
      const s = smoke[i];
      s.y -= dt * 16;
      s.x += Math.sin(t * 1.4 + s.p) * dt * 9;
      if ((s.l -= dt * 0.3) <= 0) smoke.splice(i, 1);
    }
    for (let i = fizz.length; i--; ) {
      const b = fizz[i];
      b.y -= dt * (26 + b.r * 9);
      b.x += Math.sin(t * 3 + b.p) * dt * 9;
      b.l -= dt * 0.42;
      if (b.l <= 0 || b.y < top + 4) fizz.splice(i, 1);
    }
    for (let i = born.length; i--; ) {
      const b = born[i];
      if ((b.wait -= dt) > 0) continue;
      b.a = Math.min(1, b.a + dt * 1.6);
      const n = b.to && nodes.get(b.to), dr = Math.exp(-dt * 1.7);
      if (n) {
        b.vx = (b.vx + (n.x - b.x) * dt * 1.6) * dr;
        b.vy = (b.vy + (n.y - b.y) * dt * 1.6) * dr;
        b.x += b.vx * dt * 1.4;
        b.y += b.vy * dt * 1.4;
        if (Math.hypot(n.x - b.x, n.y - b.y) < n.r * 0.7) {
          n.hit = 1;
          born.splice(i, 1);
        }
      } else {
        // belum punya narasi: melayang di dekat dasar sebagai plankton
        plankton.push({ x: b.x, y: b.now ? bed - 30 : b.y, tx: b.now ? b.x : W * Math.random(), ty: bed - 26 - Math.random() * 62, p: Math.random() * TAU, a: 0 });
        if (plankton.length > (small ? 50 : 110)) plankton.shift();
        born.splice(i, 1);
      }
    }
    for (const p of plankton) {
      p.a = Math.min(1, p.a + dt * 0.6);
      p.y += (p.ty - p.y) * dt * 0.5;
      p.x += (p.tx - p.x) * dt * 0.25 + Math.sin(t * 0.4 + p.p) * dt * 6;
      if (hand.on) {
        const dx = p.x - hand.x, dy = p.y - hand.y, d = Math.hypot(dx, dy) || 1;
        if (d < 80) (p.x += (dx / d) * (80 - d) * dt * 3), (p.y += (dy / d) * (80 - d) * dt * 3);
      }
    }
  }

  /** Kawanan ikan: mengejar titik yang berkelana, saling jaga jarak, menghindari gelembung dan tangan. */
  function swim(dt) {
    const many = small ? 12 : 26;
    while (fish.length < many) fish.push({ x: -40 - Math.random() * 120, y: lerp(top, bed, 0.4) + Math.random() * 60, vx: 40, vy: 0, p: Math.random() * TAU });
    fish.length = many;
    const gx = W * (0.5 + 0.46 * Math.sin(t * 0.11 + 4.9)), gy = lerp(top, bed, 0.45 + 0.27 * Math.sin(t * 0.17));
    for (const f of fish) {
      let ax = (gx + Math.cos(f.p * 7) * 46 - f.x) * 0.5, ay = (gy + Math.sin(f.p * 5) * 26 - f.y) * 0.6;
      const away = (x, y, r, k) => {
        const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
        if (d < r) (ax += (dx / d) * (r - d) * k), (ay += (dy / d) * (r - d) * k);
      };
      for (const o of fish) if (o !== f) away(o.x, o.y, 17, 9);
      for (const n of nodes.values()) away(n.x, n.y, n.r + 22, 11);
      if (hand.on) away(hand.x, hand.y, 120, 16);
      f.vx += ax * dt;
      f.vy += ay * dt;
      const v = Math.hypot(f.vx, f.vy) || 1, lim = clamp(v * Math.exp(-dt * 0.5), 22, 190);
      f.vx *= lim / v;
      f.vy *= lim / v;
      f.x += f.vx * dt;
      f.y = clamp(f.y + f.vy * dt, top + 24, bed - 20);
    }
  }
  function school() {
    g.fillStyle = "rgba(196,232,226,.6)";
    for (const f of fish) {
      const wag = Math.sin(t * 9 + f.p) * 1.6;
      g.save();
      g.translate(f.x, f.y);
      g.rotate(Math.atan2(f.vy, f.vx));
      g.beginPath();
      g.moveTo(6, 0);
      g.quadraticCurveTo(1, -3.2, -5, 0);
      g.lineTo(-9, wag - 2.6);
      g.lineTo(-8, wag + 2.6);
      g.lineTo(-5, 0);
      g.quadraticCurveTo(1, 3.2, 6, 0);
      g.fill();
      g.restore();
    }
  }

  const font = (px, w = 600) => (g.font = `${w} ${px}px "Instrument Sans", "Segoe UI", sans-serif`);
  const dot = (x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };

  /** Paling banyak dua baris; sisanya dipotong. */
  function wrap(text, room) {
    const wide = (s) => g.measureText(s).width > room;
    const cut = (s) => {
      if (!wide(s)) return s;
      const c = [...s];
      while (c.length > 4 && wide(c.join("") + "…")) c.pop();
      return c.join("").trimEnd() + "…";
    };
    if (!wide(text)) return [text];
    const words = text.split(/\s+/);
    let one = words.shift();
    while (words.length && !wide(one + " " + words[0])) one += " " + words.shift();
    return words.length ? [cut(one), cut(words.join(" "))] : [cut(one)];
  }

  function token(c, x, y, r) {
    const im = icon(c.ic);
    g.save();
    g.fillStyle = "#0b3a56";
    dot(x, y, r);
    if (im) {
      g.clip();
      g.drawImage(im, x - r, y - r, r * 2, r * 2);
    } else if (c.s) {
      g.fillStyle = "#d8ebe6";
      g.textAlign = "center";
      font(r * 0.95);
      g.fillText([...c.s.replace("$", "")][0] ?? "?", x, y + 1);
    }
    g.restore();
    g.strokeStyle = "rgba(238,245,242,.75)";
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.stroke();
  }

  function bubble(n, on, dim) {
    const { x, y, r } = n, h = n.d.heat, halo = r * (1.4 + h / 110);
    g.globalAlpha = n.a * dim;
    const glow = g.createRadialGradient(x, y, r * 0.7, x, y, halo);
    glow.addColorStop(0, heatColor(h, 0.04 + h / 340));
    glow.addColorStop(1, heatColor(h, 0));
    g.fillStyle = glow;
    dot(x, y, halo);
    // selaput yang bergoyang: bening di tengah, berwarna di tepi seperti kaca
    const wob = r * 0.02 + n.hit * 2.5;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU, q = r + Math.sin(a * 3 + t * 1.5 + n.ph) * wob + Math.sin(a * 2 - t * 1.1) * wob;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    const glass = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * 1.02);
    glass.addColorStop(0, "rgba(9,50,78,.42)");
    glass.addColorStop(0.68, "rgba(8,40,66,.55)");
    glass.addColorStop(0.9, heatColor(h, 0.34));
    glass.addColorStop(1, heatColor(h, 0.62 + n.hit * 0.3));
    g.fillStyle = glass;
    g.fill();
    g.strokeStyle = heatColor(h, 1);
    g.lineWidth = on ? 4 : 1.6;
    g.stroke();
    // koin di dalam: yang teraktif memakai gambarnya, sisanya titik di tepi
    const cs = n.d.coins, big = Math.min(7, cs.length), core = big > 4;
    const ir = Math.min(20, r * (core ? 0.25 : 0.32)), spin = t * 0.09 + n.ph;
    g.fillStyle = "rgba(238,245,242,.7)";
    for (let i = big; i < cs.length; i++) {
      const a = i * 2.39996 + spin, q = r * (0.84 + 0.05 * Math.sin(i * 9));
      dot(x + Math.cos(a) * q, y + Math.sin(a) * q, 1.7);
    }
    for (let i = big; i--; ) {
      const a = (i / (core ? big - 1 : big)) * TAU + spin, q = (core && i === 0) || big === 1 ? 0 : r * (core ? 0.52 : 0.42);
      token(cs[i], x + Math.cos(a) * q, y + Math.sin(a) * q, core && i === 0 ? ir * 1.15 : ir);
    }
    // pantulan cahaya
    g.lineCap = "round";
    g.strokeStyle = "rgba(255,255,255,.72)";
    g.lineWidth = Math.max(1.6, r * 0.055);
    g.beginPath();
    g.arc(x, y, r * 0.86, Math.PI * 1.13, Math.PI * 1.37);
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,.24)";
    g.beginPath();
    g.arc(x, y, r * 0.88, Math.PI * 0.2, Math.PI * 0.42);
    g.stroke();
  }

  const ease = (x) => 1 - (1 - clamp(x, 0, 1)) ** 4;
  const craftY = () => top - (small ? 32 : 38) + Math.sin(t * 1.1) * 3 - (1 - ease(intro)) * top;

  function beam() {
    const y0 = craftY() + 7, { x, by } = ufo, on = ease((intro - 0.5) * 2), end = lerp(y0, by + ufo.br * 0.9, on), bx = lerp(x, ufo.bx, on), br = lerp(12, ufo.br, on);
    if (!on) return;
    for (const [w, a] of [[1.35, 0.1], [1.08, 0.14], [0.72, 0.16]]) {
      const f = g.createLinearGradient(0, y0, 0, end);
      f.addColorStop(0, `rgba(255,221,130,${a * 2.6})`);
      f.addColorStop(0.35, `rgba(255,232,165,${a * 1.25})`);
      f.addColorStop(1, `rgba(255,240,196,${a * 0.25})`);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(x - 15 * w, y0);
      g.lineTo(x + 15 * w, y0);
      g.lineTo(bx + br * w, end);
      g.lineTo(bx - br * w, end);
      g.fill();
    }
    g.fillStyle = "#fff3c4";
    for (let i = 0; i < 16; i++) {
      // butir yang tersedot naik
      const k = 1 - ((i / 16 + t * 0.09) % 1), side = Math.sin(i * 12.9) * 0.8;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.75;
      dot(lerp(x + side * 13, bx + side * br, k), lerp(y0, end, k), 1 + (i % 3) * 0.5);
    }
    g.globalAlpha = 1;
  }

  function craft() {
    const s = small ? 0.8 : 1;
    g.save();
    g.translate(ufo.x, craftY());
    g.rotate(clamp(ufo.vx / 900, -0.22, 0.22));
    g.scale(s, s);
    const dome = g.createLinearGradient(-14, -24, 16, 0);
    dome.addColorStop(0, "#eefaf6");
    dome.addColorStop(1, "#6fb9bd");
    g.fillStyle = dome;
    g.beginPath();
    g.ellipse(0, -5, 19, 19, 0, Math.PI, 0);
    g.fill();
    const hull = g.createLinearGradient(0, -10, 0, 12);
    hull.addColorStop(0, "#2a6378");
    hull.addColorStop(0.45, "#0f3a50");
    hull.addColorStop(1, "#06202f");
    g.fillStyle = hull;
    g.beginPath();
    g.ellipse(0, 0, 46, 11, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#ffe08a";
    g.beginPath();
    g.ellipse(0, 7, 16, 3.6, 0, 0, TAU);
    g.fill();
    for (let i = -2; i <= 2; i++) {
      const lit = Math.max(0, Math.sin(t * 3 - i * 1.1));
      g.fillStyle = `rgb(${Math.round(lerp(150, 255, lit))},${Math.round(lerp(62, 120, lit))},${Math.round(lerp(52, 84, lit))})`;
      dot(i * 16, 1.5 - Math.abs(i) * 1.1, 2.6);
    }
    g.restore();
  }

  function draw() {
    if (!back) return;
    g.globalAlpha = 1;
    water?.draw(t, top, W);
    g.clearRect(0, 0, W, H);
    g.drawImage(back, 0, 0, W, H);
    beam();

    g.textAlign = "left";
    g.textBaseline = "middle";
    font(13, 500);
    g.fillStyle = "rgba(226,241,237,.95)";
    for (const [f, s] of DEPTH) {
      const text = small && f === 0.8 ? "Sudah viral" : s, x = small ? 18 : 28, y = yOf(f) + (f === 0.8 ? 18 : 0), end = x + g.measureText(text).width;
      // memudar saat gelembung atau namanya lewat, supaya teks tidak bertumpuk
      let a = 1;
      for (const n of nodes.values()) {
        const side = n.x - Math.max(n.r, small ? 56 : 85) - end, below = n.y - n.r - y, above = y - (n.y + n.r + 42);
        a = Math.min(a, 1 - n.a * (1 - clamp(Math.max(side, below, above) / 24, 0, 1)));
      }
      g.globalAlpha = a;
      g.fillText(text, x, y);
    }
    g.globalAlpha = 1;

    for (const s of smoke) {
      g.fillStyle = `rgba(255,${Math.round(150 + 60 * s.l)},120,${s.l * 0.6})`;
      dot(s.x, s.y, s.r);
    }
    g.fillStyle = "#9fd8d2";
    for (const p of plankton) {
      g.globalAlpha = p.a * (0.5 + 0.35 * Math.sin(t * 1.3 + p.p));
      dot(p.x, p.y, 2.1);
    }
    g.globalAlpha = 1;
    g.lineWidth = 1.1;
    for (const b of fizz) {
      g.strokeStyle = heatColor(b.h, b.l * 0.8);
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, TAU);
      g.stroke();
    }

    school();
    const focus = picked && nodes.has(picked) ? picked : null;
    const all = [...nodes.values()].sort((a, b) => b.r - a.r);
    const isOn = (n) => n.d.key === focus || n.d.key === hover;
    g.lineWidth = 1.6;
    for (const o of rings)
      if (o.wait <= 0) {
        g.strokeStyle = heatColor(o.h, o.l * o.l * 0.8);
        g.beginPath();
        g.arc(o.x, o.y, o.r + (1 - o.l) * (22 + o.r * 0.9), 0, TAU);
        g.stroke();
      }
    for (const n of all) bubble(n, isOn(n), focus && !isOn(n) ? 0.4 : 1);
    for (const b of born)
      if (b.wait <= 0 && b.to) {
        const f = g.createRadialGradient(b.x, b.y, 2, b.x, b.y, 17);
        f.addColorStop(0, "rgba(255,236,170,.7)");
        f.addColorStop(1, "rgba(255,212,94,0)");
        g.globalAlpha = b.a;
        g.fillStyle = f;
        dot(b.x, b.y, 17);
        token(b, b.x, b.y, 7);
      }
    // nama di atas semua gelembung
    g.textAlign = "center";
    g.lineJoin = "round";
    for (const n of all) {
      g.globalAlpha = n.a * (focus && !isOn(n) ? 0.45 : 1);
      const px = clamp(9.5 + n.r * 0.13, 13, 20);
      font(px);
      const lines = wrap(n.d.label, Math.max(small ? 104 : 124, n.r * 2.2));
      const y0 = Math.min(n.y + n.r + px * 1.05, H - 52 - (lines.length - 1) * px);
      const half = Math.max(...lines.map((s) => g.measureText(s).width)) / 2 + 6;
      const x = clamp(n.x, half, W - half); // jangan terpotong tepi layar
      g.lineWidth = 4;
      g.strokeStyle = "rgba(7,32,56,.75)";
      g.fillStyle = "#fff";
      lines.forEach((s, i) => g.strokeText(s, x, y0 + i * px * 1.05));
      lines.forEach((s, i) => g.fillText(s, x, y0 + i * px * 1.05));
    }
    g.globalAlpha = 1;
    craft();
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    step(clamp((ms - last) / 1000, 0.001, 0.05));
    last = ms;
    draw();
  }
  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!paused && !still.matches && !document.hidden && inView) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else draw();
  }
  const at = (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = Infinity;
    for (const n of nodes.values()) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (!n.gone && d < n.r + 14 && d < bd) (best = n.d.key), (bd = d);
    }
    return best;
  };
  const setHover = (k) => {
    canvas.style.cursor = k ? "pointer" : "";
    if (k === hover) return;
    hover = k;
    onHover(k);
    if (!raf) draw();
  };
  const touch = (e) => {
    const r = canvas.getBoundingClientRect();
    Object.assign(hand, { x: e.clientX - r.left, y: e.clientY - r.top, on: true });
  };
  canvas.addEventListener("pointermove", (e) => (touch(e), setHover(at(e))));
  canvas.addEventListener("pointerdown", (e) => {
    touch(e);
    if (raf && hand.y > top) for (let i = 0; i < 2; i++) ring(hand.x, hand.y, 4, 0, i * 0.18);
  });
  for (const ev of ["pointerleave", "pointercancel", "pointerup"]) canvas.addEventListener(ev, (e) => {
    if (ev === "pointerup" && e.pointerType === "mouse") return;
    hand.on = false;
    setHover(null);
  });
  canvas.addEventListener("click", (e) => onPick(at(e)));
  new ResizeObserver(() => {
    size();
    if (!raf) draw();
  }).observe(canvas);
  let inView = true; // di HP peta bisa tergulir keluar layar
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    run();
  }).observe(canvas);
  document.addEventListener("visibilitychange", run);
  still.addEventListener("change", run);
  size();
  if (still.matches) settle();
  run();
  return {
    update,
    pick(k) {
      picked = k;
      if (raf && nodes.has(k)) ping(nodes.get(k));
      if (still.matches || paused) settle();
    },
    hover(k) {
      hover = k;
      if (!raf) draw();
    },
    pause(p) {
      paused = p;
      run();
    },
    still: () => still.matches,
  };
}
