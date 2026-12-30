// The Joke Machine: a drawn face on springs. It only animates while something is moving.
const INK = "#2d1145", BODY = "#ff6a55", DARK = "#e2473a", SUN = "#ffc928", GREEN = "#1fae74";

const glove = (id) => `<g id="${id}"><circle r="21" fill="#fff"/><g fill="#fff"><rect x="-19" y="-38" width="12" height="28" rx="6" transform="rotate(-12)"/><rect x="-6" y="-42" width="12" height="30" rx="6"/><rect x="7" y="-38" width="12" height="28" rx="6" transform="rotate(12)"/><rect x="14" y="-12" width="26" height="12" rx="6" transform="rotate(24)"/></g><path d="M-9 4v9M0 6v9M9 4v9" stroke="#d9cfe6" stroke-width="3" stroke-linecap="round"/></g>`;

const bulbs = Array.from({ length: 11 }, (_, i) => {
  const a = Math.PI + (Math.PI * i) / 10;
  return `<circle class="bulb" style="--i:${i}" cx="${(200 + 121 * Math.cos(a)).toFixed(1)}" cy="${(166 + 121 * Math.sin(a)).toFixed(1)}" r="6.5"/>`;
}).join("");

const eye = (k, x, y, r) => `<g transform="translate(${x} ${y})">
  <circle r="${r}" fill="#fff"/>
  <g class="eye-dot" id="pupil${k}"><circle r="${r * 0.5}" fill="${INK}"/><circle cx="${r * 0.17}" cy="${-r * 0.18}" r="${r * 0.15}" fill="#fff"/></g>
  <text class="eye-curly" y="${r * 0.5}" text-anchor="middle" font-size="${r * 1.7}" font-weight="800" fill="${INK}">${k === "L" ? "{" : "}"}</text>
  <path class="eye-happy" d="M${-r * 0.55} ${r * 0.18}Q0 ${-r * 0.75} ${r * 0.55} ${r * 0.18}" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
  <path class="eye-spiral" d="M0 0a5 5 0 0 1 8 5a12 12 0 0 1-20-2a17 17 0 0 1 28-13a24 24 0 0 1 4 32" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
  <path class="eye-cross" d="M-15-15l30 30M15-15l-30 30" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
  <clipPath id="clip${k}"><circle r="${r + 1}"/></clipPath>
  <g clip-path="url(#clip${k})"><rect id="lid${k}" x="${-r - 2}" y="${-3 * r}" width="${2 * r + 4}" height="${2 * r}" fill="${DARK}"/></g></g>`;

const drawing = `
<g id="rig">
  <path id="spring" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle id="knob" r="14" fill="${SUN}"/>
  <path d="M60 420V166a140 140 0 0 1 280 0v254z" fill="${BODY}"/>
  <path d="M340 420V166a140 140 0 0 0-46-104c26 60 22 210 14 358z" fill="${DARK}" opacity=".55"/>
  ${bulbs}
  <g transform="translate(200 98)"><rect x="-92" y="-21" width="184" height="40" rx="12" fill="${INK}"/><text id="sign" text-anchor="middle" y="7" font-size="22.500" font-weight="800" fill="${SUN}">Joke Machine</text></g>
  ${eye("L", 146, 208, 46)}${eye("R", 252, 212, 38)}
  <path id="browL" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path id="browR" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
  <g class="tears" fill="#4fb8f5"><path d="M112 236c-16 22-14 40 0 40s16-18 0-40z"/><path d="M286 232c-14 20-12 36 0 36s14-16 0-36z"/></g>
  <circle cx="203" cy="258" r="14" fill="${GREEN}"/><circle cx="198" cy="253" r="4" fill="#fff" opacity=".8"/>
  <clipPath id="mouthClip"><path id="mouthClipPath"/></clipPath>
  <path id="mouth" fill="${INK}"/>
  <g clip-path="url(#mouthClip)"><g id="teeth" fill="#fff"><rect x="128" y="0" width="34" height="24" rx="5"/><rect x="165" y="0" width="34" height="28" rx="5"/><rect x="209" y="0" width="30" height="22" rx="5"/><rect x="242" y="0" width="32" height="26" rx="5"/></g><ellipse id="tongue" cx="206" rx="44" ry="24" fill="#ff9dbb"/></g>
  <g class="goo" fill="none" stroke="#8fdc3c" stroke-linecap="round"><path id="goo1" stroke-width="13"/><path id="goo2" stroke-width="9"/><path id="goo3" stroke-width="15"/></g>
  <g class="smoke" fill="#8d7f9c"><circle cx="110" cy="70" r="20"/><circle cx="290" cy="66" r="24"/><circle cx="200" cy="40" r="17"/></g>
</g>
<path id="armL" fill="none" stroke="${SUN}" stroke-width="17" stroke-linecap="round"/><path id="armR" fill="none" stroke="${SUN}" stroke-width="17" stroke-linecap="round"/>
<g id="handL">${glove("gl")}</g><g id="handR">${glove("gr")}</g>`;

const REST = { lx: 42, ly: 392, rx: 358, ry: 392, la: 180, ra: 180, open: 0.06, smile: 0.5, wide: 1, lid: 0.12, px: 0, py: 0, bl: 0, br: 0, by: 0, tilt: 0, hop: 0, squash: 0 };
const POSES = {
  rest: {},
  ask: { rx: 352, ry: 206, ra: 60, bl: -5, br: -5, by: -10, tilt: 4, smile: 0.7, px: 0.5 },
  tell: { rx: 372, ry: 300, ra: 70, smile: 0.7, by: -4, px: 0.5 },
  oops: { lx: 160, ly: 338, rx: 244, ry: 338, la: 35, ra: -35, lid: 0, by: -13, open: 0.4, wide: 0.6, smile: 0, py: -0.2, eyes: "dot" },
  curly: { lx: 20, ly: 300, rx: 380, ry: 300, la: -40, ra: 40, lid: 0, by: -12, smile: -0.4, open: 0.25, wide: 0.7, eyes: "curly" },
  literal: { rx: 392, ry: 270, ra: 90, lid: 0.3, smile: 1, open: 0.2, bl: -8, br: -8, px: 0.8 },
  glued: { lx: 120, ly: 330, rx: 284, ry: 330, la: 60, ra: -60, lid: 0, by: -12, smile: -0.2, open: 0.8, wide: 0.9, goo: true },
  flood: { lx: 110, ly: 372, rx: 290, ry: 372, la: 80, ra: -80, open: 1, smile: 1, wide: 1.2, lid: -0.2, eyes: "happy", tears: true, shake: true },
  crash: { lx: 20, ly: 392, rx: 380, ry: 392, smile: -0.8, open: 0.1, tilt: -7, lid: -0.2, eyes: "cross", smoke: true },
  endless: { lx: 30, ly: 250, rx: 370, ry: 250, la: -30, ra: 30, smile: -0.2, open: 0.5, lid: -0.2, eyes: "spiral" },
  puzzled: { rx: 330, ry: 150, ra: -30, bl: 9, br: -9, by: -6, tilt: 5, smile: -0.3, wide: 0.7, px: -0.3, py: -0.3 },
  happy: { lx: 24, ly: 214, rx: 376, ry: 214, la: -20, ra: 20, open: 0.75, smile: 1, wide: 1.15, by: -8, lid: -0.2, eyes: "happy" },
  nervous: { lx: 158, ly: 352, rx: 246, ry: 352, la: 20, ra: -20, bl: 11, br: 11, by: -4, smile: -0.6, wide: 0.8, open: 0.12, lid: 0, py: 0.4 },
  sleepy: { lid: 0.86, smile: 0.2, open: 0.2, wide: 0.5, tilt: -4 },
};

export function createMachine(svg, { calm }) {
  svg.innerHTML = drawing;
  const $ = (id) => svg.querySelector("#" + id);
  const el = Object.fromEntries(["rig", "spring", "knob", "pupilL", "pupilR", "lidL", "lidR", "browL", "browR", "mouth", "mouthClipPath", "teeth", "tongue", "goo1", "goo2", "goo3", "armL", "armR", "handL", "handR"].map((k) => [k, $(k)]));
  const now = { ...REST }, vel = Object.fromEntries(Object.keys(REST).map((k) => [k, 0]));
  let goal = { ...REST }, pose = "rest", raf = 0, last = 0, mouthUntil = 0, blinkUntil = 0, look = { x: 0, y: 0 }, knob = 0, knobV = 0;

  function draw() {
    const m = now, s = 1 - m.squash * 0.06;
    const jitter = POSES[pose].shake && !calm() ? Math.sin(last / 22) * 4 : 0;
    el.rig.setAttribute("transform", `translate(${jitter} ${-m.hop}) translate(200 400) rotate(${m.tilt}) scale(${2 - s} ${s}) translate(-200 -400)`);
    const kx = 200 + knob, zig = [0, 1, 2, 3, 4].map((i) => `L${200 + (knob * i) / 5 + (i % 2 ? 10 : -10)} ${34 - i * 5.6}`).join("");
    el.spring.setAttribute("d", `M200 40${zig}L${kx} 6`);
    el.knob.setAttribute("cx", kx); el.knob.setAttribute("cy", 0);
    el.pupilL.setAttribute("transform", `translate(${m.px * 20} ${m.py * 20})`);
    el.pupilR.setAttribute("transform", `translate(${m.px * 16} ${m.py * 16})`);
    const lid = performance.now() < blinkUntil ? 1 : m.lid;
    el.lidL.setAttribute("transform", `translate(0 ${92 * lid})`); el.lidR.setAttribute("transform", `translate(0 ${76 * lid})`);
    el.browL.setAttribute("d", `M108 ${156 + m.by + m.bl}Q142 ${138 + m.by} 176 ${156 + m.by - m.bl}`);
    el.browR.setAttribute("d", `M224 ${165 + m.by - m.br}Q252 ${150 + m.by} 282 ${165 + m.by + m.br}`);
    const w = 74 * m.wide, top = 312 - m.smile * 14, dip = 312 + m.smile * 16, o = Math.max(0, m.open) * 62;
    const d = `M${204 - w} ${top}Q204 ${dip} ${204 + w} ${top}C${204 + w * 1.04} ${top + 22 + o * 0.9} ${204 + w * 0.5} ${dip + 10 + o} 204 ${dip + 10 + o}C${204 - w * 0.5} ${dip + 10 + o} ${204 - w * 1.04} ${top + 22 + o * 0.9} ${204 - w} ${top}Z`;
    el.mouth.setAttribute("d", d); el.mouthClipPath.setAttribute("d", d);
    const mid = (top + dip) / 2;
    el.teeth.setAttribute("transform", `translate(0 ${mid - 8})`);
    el.tongue.setAttribute("cy", dip + 16 + o);
    [["goo1", -34], ["goo2", 4], ["goo3", 34]].forEach(([k, x]) => el[k].setAttribute("d", `M${204 + x} ${mid}q${x / 5} ${o / 2} 0 ${o + 6}`));
    const arm = (sx, hx, hy, out) => `M${sx} 352Q${(sx + hx) / 2 + out} ${Math.max(352, hy) + 34} ${hx} ${hy}`;
    el.armL.setAttribute("d", arm(66, m.lx, m.ly - m.hop, -46)); el.armR.setAttribute("d", arm(334, m.rx, m.ry - m.hop, 46));
    el.handL.setAttribute("transform", `translate(${m.lx} ${m.ly - m.hop}) rotate(${m.la}) scale(-1 1)`);
    el.handR.setAttribute("transform", `translate(${m.rx} ${m.ry - m.hop}) rotate(${m.ra})`);
  }

  function frame(t) {
    const dt = Math.min(0.032, (t - last) / 1000 || 0.016);
    last = t;
    let busy = POSES[pose].shake || performance.now() < mouthUntil + 60 || performance.now() < blinkUntil + 30;
    for (const k in REST) {
      let g = goal[k];
      if (k === "open" && t < mouthUntil) g = Math.max(g, mouthTarget);
      if (k === "px") g = Math.max(-0.9, Math.min(0.9, g + look.x)); if (k === "py") g = Math.max(-0.9, Math.min(0.9, g + look.y));
      const stiff = k === "open" ? 900 : 190, damp = k === "open" ? 42 : 17;
      vel[k] += ((g - now[k]) * stiff - vel[k] * damp) * dt;
      now[k] += vel[k] * dt;
      if (Math.abs(g - now[k]) > 0.004 || Math.abs(vel[k]) > 0.02) busy = true;
    }
    knobV += (-knob * 120 - knobV * 4.5 - vel.tilt * 6 + (vel.hop > 0 ? 6 : 0)) * dt; knob += knobV * dt;
    if (Math.abs(knob) > 0.1 || Math.abs(knobV) > 0.5) busy = true;
    draw();
    raf = busy ? requestAnimationFrame(frame) : 0;
  }
  let mouthTarget = 0;
  const go = () => {
    if (calm()) { for (const k in REST) now[k] = goal[k]; knob = 0; draw(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };

  const api = {
    act(name) {
      pose = POSES[name] ? name : "puzzled";
      const p = POSES[pose];
      goal = { ...REST };
      for (const k in REST) if (k in p) goal[k] = p[k];
      svg.dataset.eyes = p.eyes || "dot";
      svg.classList.toggle("has-goo", !!p.goo); svg.classList.toggle("has-tears", !!p.tears); svg.classList.toggle("has-smoke", !!p.smoke);
      if (!calm()) { vel.squash += 9; knobV += 160; }
      go();
    },
    say(letter) { mouthTarget = /[aeiou]/i.test(letter) ? 0.85 : 0.4; mouthUntil = performance.now() + 85; if (!calm()) go(); },
    sign(text) { $("sign").textContent = text; svg.setAttribute("aria-label", `The ${text} machine`.replace("Machine machine", "Machine")); },
    hop(v = 260) { if (!calm()) { vel.hop += v; vel.squash -= 8; go(); } },
    lookAt(x, y) { if (calm()) return; const r = svg.getBoundingClientRect(); look = { x: Math.max(-1, Math.min(1, (x - r.left - r.width / 2) / 500)) * 0.7, y: Math.max(-1, Math.min(1, (y - r.top - r.height * 0.45) / 400)) * 0.7 }; go(); },
    mouthPoint(within) { const r = svg.getBoundingClientRect(), o = within.getBoundingClientRect(); return { x: r.left - o.left + r.width * 0.51, y: r.top - o.top + r.height * (svg.viewBox.baseVal.height ? (332 - svg.viewBox.baseVal.y) / svg.viewBox.baseVal.height : 0.8) }; },
  };
  (function blink() { setTimeout(() => { if (!document.hidden && !calm()) { blinkUntil = performance.now() + 110; go(); } blink(); }, 2600 + Math.random() * 3200); })();
  api.act("rest");
  return api;
}
