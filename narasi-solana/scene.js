// Lautan. Kedalaman = seberapa ramai narasi itu; warna dan gelembung = seberapa cepat naiknya.
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
const RAMP = [[159, 216, 210], [255, 212, 94], [255, 107, 74]];
function heatColor(h, a = 1) {
  const t = Math.max(0, Math.min(1, (h - 15) / 45)) * 2, i = Math.min(1, Math.floor(t)), f = t - i;
  return `rgba(${RAMP[i].map((v, k) => Math.round(lerp(v, RAMP[i + 1][k], f)))},${a})`;
}
const DEPTH = [[0.8, "Permukaan: sudah viral"], [0.55, "Ramai"], [0.3, "Mulai dikenal"], [0.04, "Baru lahir"]];

export function createScene(canvas, { onPick, onHover }) {
  const g = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const nodes = new Map(), icons = new Map(), seen = new Set();
  const born = [], fizz = [], plankton = [];
  let W = 0, H = 0, top = 0, bed = 0, t = 0, last = 0, raf = 0, paused = false, first = true;
  let back = null, picked = null, hover = null;

  const yOf = (fame) => lerp(bed - 46, top + 4, Math.min(1, fame / 0.8));

  function size() {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    for (const n of nodes.values()) (n.x *= r.width / W), (n.y *= r.height / H);
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * d);
    canvas.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    top = W < 600 ? 112 : 132;
    bed = H - 74;
    // latar digambar sekali per ukuran
    back = document.createElement("canvas");
    back.width = canvas.width;
    back.height = canvas.height;
    const b = back.getContext("2d");
    b.scale(d, d);
    const sea = b.createLinearGradient(0, top, 0, H);
    for (const [o, c] of [[0, "#1f7a8c"], [0.22, "#155e78"], [0.5, "#0c3f5e"], [0.8, "#08284a"], [1, "#071a33"]]) sea.addColorStop(o, c);
    b.fillStyle = sea;
    b.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      // cahaya dari permukaan
      const x = W * (0.08 + i * 0.21), w = 40 + hash("r" + i) * 90, l = H * (0.45 + hash("l" + i) * 0.35);
      const ray = b.createLinearGradient(0, top, 0, top + l);
      ray.addColorStop(0, "rgba(216,235,230,.13)");
      ray.addColorStop(1, "rgba(216,235,230,0)");
      b.fillStyle = ray;
      b.beginPath();
      b.moveTo(x, top);
      b.lineTo(x + w, top);
      b.lineTo(x + w * 1.9 + 60, top + l);
      b.lineTo(x + 40, top + l);
      b.fill();
    }
    for (const [c, up, f, ph] of [["#0a2340", 26, 0.006, 0], ["#050f20", 10, 0.011, 40]]) {
      // dasar palung
      b.fillStyle = c;
      b.beginPath();
      b.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) b.lineTo(x, bed + 16 - up - Math.sin(x * f + ph) * 13 - Math.sin(x * f * 2.7 + ph) * 5);
      b.lineTo(W + 8, H);
      b.fill();
    }
  }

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
    const max = W < 600 ? 8 : 14, show = [];
    for (const x of state.list) {
      if (x.kind === "tema" && !x.home && x.key !== picked) continue; // semua koinnya sudah tampil di kelompok yang lebih khusus
      if (show.length < max || x.key === picked) show.push(x);
    }
    const keys = new Set(show.map((x) => x.key));
    const k = Math.min(1, Math.max(0.62, Math.sqrt((W * (bed - top)) / 620000)));
    for (const x of show) {
      let n = nodes.get(x.key);
      if (!n) {
        n = { x: W * (0.12 + 0.76 * hash(x.key)), y: first ? yOf(x.fame) : bed, vx: 0, vy: 0, r: first ? 14 : 2, a: 0, hit: 0, ph: hash(x.key + "p") * TAU };
        nodes.set(x.key, n);
      }
      n.d = x;
      n.gone = false;
      n.R = k * Math.min(84, 20 + Math.sqrt(x.size) * 6.5);
    }
    for (const [key, n] of nodes) if (!keys.has(key)) n.gone = true;
    let q = 0;
    for (const c of [...state.feed].reverse()) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      if (first && c.home) continue;
      born.push({ x: W * Math.random(), y: bed + 10, to: nodes.has(c.home) ? c.home : null, wait: first ? 0 : q++ * 0.35, a: 0, vx: 0, vy: 0 });
    }
    if (seen.size > 5000) {
      seen.clear();
      for (const c of state.feed) seen.add(c.id);
    }
    first = false;
    if (still.matches || paused) {
      // tanpa gerak: langsung ke susunan akhir
      for (let i = 0; i < 240; i++) step(1 / 30);
      fizz.length = 0;
      draw();
    }
  }

  function step(dt) {
    t += dt;
    for (const [key, n] of nodes) {
      n.a += ((n.gone ? 0 : 1) - n.a) * Math.min(1, dt * 2.2);
      n.r += ((n.gone ? 4 : n.R) - n.r) * Math.min(1, dt * 1.6);
      n.hit = Math.max(0, n.hit - dt * 1.6);
      if (n.gone && n.a < 0.03) {
        nodes.delete(key);
        continue;
      }
      const ty = Math.min(yOf(n.d.fame), bed - n.r * 0.6) + Math.sin(t * 0.6 + n.ph) * 4;
      n.vy += (ty - n.y) * dt * 1.3;
      n.vx += Math.sin(t * 0.23 + n.ph) * dt * 2.5;
      const lo = n.r + (W < 600 ? 22 : 172), hi = W - n.r - 22; // sisi kiri untuk keterangan kedalaman
      if (n.x < lo) n.vx += (lo - n.x) * dt * 5;
      if (n.x > hi) n.vx += (hi - n.x) * dt * 5;
    }
    const list = [...nodes.values()];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x || 0.1, dy = (b.y - a.y) * 0.8;
        const d = Math.hypot(dx, dy), min = a.r + b.r + (W < 600 ? 46 : 38);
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
      if (Math.random() < hot * dt * 9 && fizz.length < 260) fizz.push({ x: n.x + (Math.random() - 0.5) * n.r * 1.3, y: n.y - n.r * 0.6, r: 1 + Math.random() * 2.6, h: n.d.heat, l: 1, p: Math.random() * TAU });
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
      const n = b.to && nodes.get(b.to);
      if (n) {
        const dr = Math.exp(-dt * 1.7);
        b.vx = (b.vx + (n.x - b.x) * dt * 1.6) * dr;
        b.vy = (b.vy + (n.y - b.y) * dt * 1.6) * dr;
        b.x += b.vx * dt * 1.4;
        b.y += b.vy * dt * 1.4;
        if (Math.hypot(n.x - b.x, n.y - b.y) < n.r * 0.7) {
          n.hit = 1;
          born.splice(i, 1);
        }
      } else {
        plankton.push({ x: b.x, y: bed + 6, ty: bed - 8 - Math.random() * 58, p: Math.random() * TAU, a: 0 });
        if (plankton.length > (W < 600 ? 50 : 110)) plankton.shift();
        born.splice(i, 1);
      }
    }
    for (const p of plankton) {
      p.a = Math.min(1, p.a + dt * 0.6);
      p.y += (p.ty - p.y) * dt * 0.5;
      p.x += Math.sin(t * 0.4 + p.p) * dt * 6;
    }
  }

  const font = (px, w = 700) => (g.font = `${w} ${px}px Archivo, "Segoe UI", sans-serif`);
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

  function bubble(n, on, dim) {
    const { x, y, r } = n, h = n.d.heat, halo = r * (1.35 + h / 130);
    g.globalAlpha = n.a * dim;
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, halo);
    glow.addColorStop(0, heatColor(h, 0.1 + h / 190));
    glow.addColorStop(1, heatColor(h, 0));
    g.fillStyle = glow;
    dot(x, y, halo);
    // selaput yang bergoyang
    const wob = r * 0.022 + n.hit * 2.5;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU, q = r + Math.sin(a * 3 + t * 1.5 + n.ph) * wob + Math.sin(a * 2 - t * 1.1) * wob;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.fillStyle = "rgba(9,45,72,.5)";
    g.fill();
    g.fillStyle = heatColor(h, 0.14 + n.hit * 0.2);
    g.fill();
    g.strokeStyle = heatColor(h, 0.95);
    g.lineWidth = on ? 4 : 1.8;
    g.stroke();
    // koin di dalam: yang teraktif memakai gambarnya, sisanya titik di tepi
    const cs = n.d.coins, big = Math.min(7, cs.length), core = big > 4;
    const ir = Math.min(17, r * (core ? 0.25 : 0.32)), spin = t * 0.09 + n.ph;
    g.fillStyle = "rgba(230,243,243,.65)";
    for (let i = big; i < cs.length; i++) {
      const a = i * 2.39996 + spin, q = r * (0.83 + 0.07 * Math.sin(i * 9));
      dot(x + Math.cos(a) * q, y + Math.sin(a) * q, 1.7);
    }
    for (let i = 0; i < big; i++) {
      const a = (i / (core ? big - 1 : big)) * TAU + spin, q = (core && i === 0) || big === 1 ? 0 : r * (core ? 0.52 : 0.42);
      const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q, im = icon(cs[i].ic);
      g.save();
      g.fillStyle = "#0b3a56";
      dot(px, py, ir);
      if (im) {
        g.clip();
        g.drawImage(im, px - ir, py - ir, ir * 2, ir * 2);
      } else {
        g.fillStyle = "#d8ebe6";
        g.textAlign = "center";
        font(ir * 0.95);
        g.fillText([...cs[i].s.replace("$", "")][0] ?? "?", px, py + 1);
      }
      g.restore();
    }
    g.fillStyle = "rgba(255,255,255,.4)";
    g.beginPath();
    g.ellipse(x - r * 0.42, y - r * 0.68, r * 0.17, r * 0.07, -0.6, 0, TAU);
    g.fill();
  }

  function draw() {
    if (!back) return;
    g.globalAlpha = 1;
    g.drawImage(back, 0, 0, W, H);
    // udara dan ombak
    g.fillStyle = "#d8ebe6";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(W, 0);
    for (let x = W + 6; x >= -6; x -= 6) g.lineTo(x, top + Math.sin(x * 0.018 + t * 0.9) * 3.5 + Math.sin(x * 0.043 - t * 0.6) * 2);
    g.fill();

    g.textAlign = "left";
    g.textBaseline = "middle";
    font(12.5, 500);
    g.fillStyle = "rgba(216,235,230,.85)";
    for (const [f, s] of DEPTH) g.fillText(W < 600 && f === 0.8 ? "Sudah viral" : s, W < 600 ? 18 : 28, yOf(f) + (f === 0.8 ? 18 : 0));

    g.fillStyle = "#9fd8d2";
    for (const p of plankton) {
      g.globalAlpha = p.a * (0.45 + 0.3 * Math.sin(t * 1.3 + p.p));
      dot(p.x, p.y, 2.1);
    }
    g.globalAlpha = 1;
    g.lineWidth = 1.1;
    for (const b of fizz) {
      g.strokeStyle = heatColor(b.h, b.l * 0.75);
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, TAU);
      g.stroke();
    }

    const focus = picked && nodes.has(picked) ? picked : null;
    const all = [...nodes.values()].sort((a, b) => b.r - a.r);
    const isOn = (n) => n.d.key === focus || n.d.key === hover;
    for (const n of all) bubble(n, isOn(n), focus && !isOn(n) ? 0.4 : 1);
    g.fillStyle = "#fff3c4";
    for (const b of born)
      if (b.wait <= 0) {
        g.globalAlpha = b.a;
        dot(b.x, b.y, 3.4);
        g.globalAlpha = b.a * 0.25;
        dot(b.x, b.y, 8);
      }
    // nama di atas semua gelembung
    g.textAlign = "center";
    g.lineJoin = "round";
    g.lineWidth = 4;
    for (const n of all) {
      g.globalAlpha = n.a * (focus && !isOn(n) ? 0.45 : 1);
      const px = Math.max(13, Math.min(19, 10 + n.r * 0.12));
      font(px);
      const lines = wrap(n.d.label, Math.max(W < 600 ? 104 : 170, n.r * 2.2));
      const y0 = Math.min(n.y + n.r + px * 0.95, H - 52 - (lines.length - 1) * px);
      const half = Math.max(...lines.map((s) => g.measureText(s).width)) / 2 + 6;
      const x = Math.max(half, Math.min(W - half, n.x)); // jangan terpotong tepi layar
      g.strokeStyle = "rgba(7,32,56,.75)";
      g.fillStyle = "#fff";
      lines.forEach((s, i) => g.strokeText(s, x, y0 + i * px * 1.05));
      lines.forEach((s, i) => g.fillText(s, x, y0 + i * px * 1.05));
    }
    g.globalAlpha = 1;
  }

  function frame(ms) {
    raf = requestAnimationFrame(frame);
    step(Math.min(0.05, Math.max(0, (ms - last) / 1000)));
    last = ms;
    draw();
  }
  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!paused && !still.matches && !document.hidden) {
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
  canvas.addEventListener("pointermove", (e) => setHover(at(e)));
  canvas.addEventListener("pointerleave", () => setHover(null));
  canvas.addEventListener("click", (e) => onPick(at(e)));
  new ResizeObserver(() => {
    size();
    if (!raf) draw();
  }).observe(canvas);
  document.addEventListener("visibilitychange", run);
  still.addEventListener("change", run);
  size();
  run();
  return {
    update,
    pick(k) {
      picked = k;
      if (!raf) draw();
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
