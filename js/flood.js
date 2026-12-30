// Every "ha" Python prints falls out of the mouth and piles up. Confetti uses the same canvas.
const COLORS = ["#2d1145", "#ff6a55", "#8a5bd6", "#1fae74", "#e84f93", "#1f7fd1"];
export function createFlood(canvas, { calm }) {
  const ctx = canvas.getContext("2d");
  let bits = [], piles = [], W = 0, H = 0, raf = 0, last = 0, mode = "", sprites = [], mouth = { x: 0, y: 0 }, done = null;
  const CELL = 13;

  function size() {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = W * d; canvas.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    sprites = COLORS.map((c) => {
      const s = document.createElement("canvas"); s.width = 44 * d; s.height = 34 * d;
      const x = s.getContext("2d"); x.scale(d, d); x.font = "800 25px Shantell, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
      x.lineWidth = 5; x.lineJoin = "round"; x.strokeStyle = "#fff"; x.strokeText("ha", 22, 17); x.fillStyle = c; x.fillText("ha", 22, 17);
      return s;
    });
  }
  const paint = () => {
    ctx.clearRect(0, 0, W, H);
    for (const b of bits) {
      if (b.wait > 0) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); if (b.s !== 1) ctx.scale(b.s, b.s);
      if (b.paper) { ctx.fillStyle = b.c; ctx.fillRect(-5, -3.5 * Math.abs(Math.cos(b.f)), 10, 7 * Math.abs(Math.cos(b.f)) + 1); }
      else ctx.drawImage(sprites[b.k], -22, -17, 44, 34);
      ctx.restore();
    }
  };
  const land = (b) => {
    const c = Math.max(0, Math.min(piles.length - 1, Math.floor(b.x / CELL)));
    let best = c;
    for (const o of [-1, 1, -2, 2, -3, 3]) if (piles[c + o] !== undefined && piles[c + o] < piles[best] - 6) best = c + o;
    if (b.y >= H - 9 - piles[best]) {
      b.x += (best - c) * CELL; b.y = H - 9 - piles[best]; b.rest = true;
      piles[best] = Math.min(H * 0.62, piles[best] + 11);
    }
  };
  function frame(t) {
    const dt = Math.min(0.032, (t - last) / 1000 || 0.016); last = t;
    let live = false;
    for (const b of bits) {
      if (b.wait > 0) { b.wait -= dt; live = true; continue; }
      if (b.rest && mode !== "slurp") continue;
      live = true;
      if (mode === "slurp") {
        const dx = mouth.x - b.x, dy = mouth.y - b.y, d = Math.hypot(dx, dy) || 1;
        b.v = (b.v || 60) + 2600 * dt; b.x += (dx / d) * Math.min(d, b.v * dt); b.y += (dy / d) * Math.min(d, b.v * dt); b.s = Math.min(1, d / 90 + 0.2);
        if (d < 14) b.gone = true;
        continue;
      }
      b.vy += (b.paper ? 420 : 900) * dt; if (b.paper) { b.vx *= 0.985; b.vy = Math.min(b.vy, 170); b.f += dt * 9; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
      if (b.x < 12) { b.x = 12; b.vx *= -0.5; } if (b.x > W - 12) { b.x = W - 12; b.vx *= -0.5; }
      if (b.paper) { if (b.y > H + 20) b.gone = true; } else if (b.vy > 0) land(b);
    }
    bits = bits.filter((b) => !b.gone);
    paint();
    raf = live && bits.length ? requestAnimationFrame(frame) : 0;
    if (!raf && done) { const d = done; done = null; d(); }
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  addEventListener("resize", () => { if (bits.length) { bits = []; piles.fill(0); } size(); });
  size();
  return {
    pour(n, from) {
      size(); mode = "pour"; bits = []; piles = new Array(Math.ceil(W / CELL)).fill(0);
      const total = Math.min(n, 400);
      for (let i = 0; i < total; i++) bits.push({ x: from.x, y: from.y, vx: 40 + Math.random() * (W - from.x) * 1.15 - (Math.random() < 0.25 ? from.x * 1.6 : 0), vy: -260 - Math.random() * 330, a: 0, w: (Math.random() - 0.5) * 8, k: i % COLORS.length, s: 1, wait: calm() ? 0 : (i / total) * Math.min(3.4, total / 60) });
      if (calm()) { bits.forEach((b, i) => { b.x = 14 + ((i * 37) % (W - 28)); b.y = H; b.vy = 1; b.a = ((i % 7) - 3) / 8; land(b); }); paint(); return; }
      start();
    },
    slurp(to) {
      if (!bits.some((b) => !b.paper)) return Promise.resolve();
      if (calm()) { bits = []; paint(); return Promise.resolve(); }
      mode = "slurp"; mouth = to; bits.forEach((b) => { b.wait = Math.random() * 0.5; b.v = 0; });
      return new Promise((r) => { done = r; start(); });
    },
    confetti() {
      if (calm()) return;
      size(); mode = "party"; bits = [];
      for (let i = 0; i < 90; i++) bits.push({ paper: true, x: Math.random() * W, y: -10 - Math.random() * 40, vx: (Math.random() - 0.5) * 120, vy: Math.random() * 60, a: Math.random() * 6, w: (Math.random() - 0.5) * 7, f: Math.random() * 6, s: 1, c: COLORS[1 + (i % 5)], wait: Math.random() * 0.8 });
      start();
    },
    clear() { bits = []; mode = ""; paint(); if (done) { const d = done; done = null; d(); } },
    get count() { return bits.filter((b) => !b.paper).length; },
  };
}
