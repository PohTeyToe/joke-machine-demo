// Small made-up noises, off until somebody turns them on. No voices, no files, nothing sent anywhere.
let ctx = null, on = false;
const tone = (f, t, len, type = "triangle", vol = 0.12, to = f) => {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
};
let lastBlip = 0;
export const sound = {
  get on() { return on; },
  toggle() { on = !on; if (on) { ctx ??= new AudioContext(); ctx.resume(); this.good(); } return on; },
  blip(ch) { if (!on || ctx.currentTime - lastBlip < 0.055 || !/\w/.test(ch)) return; lastBlip = ctx.currentTime; tone(230 + (ch.toLowerCase().charCodeAt(0) % 13) * 21, ctx.currentTime, 0.07, "square", 0.035); },
  good() { if (on) [392, 523, 659, 784].forEach((f, i) => tone(f, ctx.currentTime + i * 0.09, 0.22)); },
  bad() { if (on) { tone(300, ctx.currentTime, 0.18, "sawtooth", 0.06, 210); tone(220, ctx.currentTime + 0.19, 0.45, "sawtooth", 0.06, 95); } },
  pop() { if (on) tone(320, ctx.currentTime, 0.1, "sine", 0.15, 900); },
  laugh(n) { if (on) for (let i = 0; i < Math.min(n, 24); i++) tone(520 - (i % 6) * 34, ctx.currentTime + i * 0.13, 0.1, "square", 0.05, 330); },
};
