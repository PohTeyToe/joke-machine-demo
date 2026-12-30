// Decides, from what Python really printed, whether the joke was told right.
// It never looks at the code, so any fix that makes the machine say the right thing passes.

/** Turn raw events into the lines the audience hears. */
export function toLines(events) {
  const out = [];
  let cur = null;
  const push = () => { if (cur) out.push(cur); cur = null; };
  for (const e of events) {
    if (e.k === "wait") { push(); out.push({ kind: "wait", s: e.s }); continue; }
    if (e.k === "ask") {
      if (cur) { cur.kind = "ask"; cur.text += e.t; if (!cur.from.includes(e.line)) cur.from.push(e.line); }
      else cur = { kind: "ask", text: e.t, from: [e.line] };
      const line = cur; push();
      if ("a" in e) out.push({ kind: "reply", text: e.a, from: [e.line] });
      else line.open = true;
      continue;
    }
    const parts = e.t.split(/\r\n|\n|\r/);
    parts.forEach((p, i) => {
      if (p) {
        cur ??= { kind: "say", text: "", from: [] };
        cur.text += p;
        if (!cur.from.includes(e.line)) cur.from.push(e.line);
      }
      if (i < parts.length - 1) push();
    });
  }
  push();
  return out.filter((l) => l.kind !== "say" || l.text.trim());
}

const plain = (s) => s.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').toLowerCase();
const words = (s) => plain(s).replace(/[^\p{L}\p{N}\p{M}{}'-]+/gu, " ").trim().split(" ").filter((w) => /[\p{L}\p{N}{}]/u.test(w));
const has = (list, part, from = 0) => {
  if (!part.length) return -1;
  for (let i = from; i <= list.length - part.length; i++) if (part.every((w, j) => list[i + j] === w)) return i;
  return -1;
};
const count = (list, part) => { let n = 0, i = -1; while ((i = has(list, part, i + 1)) >= 0) n++; return n; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const isLaugh = (w) => /^(ha[-']?)+h?$/.test(w);
export const haCount = (text) => words(text).filter(isLaugh).reduce((n, w) => n + w.match(/ha/g).length, 0);

const spoken = (lines, kinds = ["say"]) => lines.filter((l) => kinds.includes(l.kind)).map((l) => l.text).join("\n");

/** Two pieces with no gap where the name meets another word: "Bodid", "Hello,Bo". */
export function gluedBit(text, name) {
  if (name.trim().length < 2) return null;
  const n = esc(name.trim());
  const m = text.match(new RegExp(`[\\p{L}\\p{N}]+[,.!?]?${n}(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])${n}[\\p{L}\\p{N}]+`, "u"));
  return m && m[0];
}

function trouble(run) {
  if (run.status === "crash") return { kind: "crash", type: run.type, message: run.message, line: run.line };
  if (run.status === "blocked") return { kind: "blocked", message: run.message, line: run.line };
  if (run.status === "endless") return { kind: "endless" };
  if (run.status !== "ok") return { kind: "unfinished" };
  return null;
}

const quoted = (s) => (s.length > 46 ? s.slice(0, 44) + "…" : s);

/** Built-in jokes: the question, then the answer, then a short laugh, to the right person. */
export function checkJoke(hunt, run, name) {
  const bad = trouble(run);
  if (bad) return bad;
  const lines = toLines(run.events);
  const text = spoken(lines);
  const list = words(spoken(lines, ["say", "ask"]));
  const said = words(text);
  const who = words(name);
  const ha = haCount(text) - (who.length && has(said, who) >= 0 ? haCount(name) : 0);

  if (!said.length) return { kind: "silent", say: "It didn't say a word." };
  if (ha > 20) return { kind: "flood", n: ha, say: `That was ${ha} ha's.` };
  const curly = text.match(/\{[^}\n]*\}?/);
  if (curly && !/[{}]/.test(name)) return { kind: "curly", bit: curly[0], say: `It said ${quoted(curly[0])} out loud, brackets and all.` };
  if (!who.includes("name") && said.includes("name")) return { kind: "literal", bit: "name", say: "It called somebody ‘name’." };
  const glue = gluedBit(text, name);
  if (glue) return { kind: "glued", bit: glue, say: `It said ‘${quoted(glue)}’. That's two words stuck together.` };

  const setup = words(hunt.setup);
  const byName = hunt.punch.includes("{name}");
  const punch = words(hunt.punch.replace("{name}", name));
  const q = has(list, setup), a = has(list, punch);
  if (q < 0) return { kind: "different", say: `I never heard the question: ${hunt.setup}` };
  if (a < 0) {
    if (byName && who.length && has(said, who) < 0 && !said.includes(who[0])) return { kind: "noname", say: "It never said who did it." };
    return { kind: "different", say: byName ? "I heard the question, but the answer came out odd." : `I never heard the answer: ${hunt.punch}` };
  }
  if (a < q) return { kind: "early", say: "I heard the answer before the question!" };
  if (count(list, setup) > 1 || (!byName && count(list, punch) > 1)) return { kind: "twice", say: "It told part of the joke twice." };
  const middle = list.slice(q + setup.length, a);
  if (!byName && who.length && has(middle, who) >= 0) return { kind: "different", say: "It said hello in the middle of the joke." };
  if (who.length && has(list, who) < 0) return { kind: "noname", say: "It never said my name." };
  if (ha < 1) return { kind: "nolaugh", say: "It didn't laugh at its own joke." };
  if (!list.slice(a + punch.length).some(isLaugh)) return { kind: "different", say: "It laughed before the answer." };
  return { kind: "right" };
}

/** Homemade jokes: compare with what the maker's working program really printed. */
export function checkAgainst(good, run, name) {
  const bad = trouble(run);
  if (bad) return bad;
  const tidy = (r) => toLines(r.events).filter((l) => l.kind === "say").map((l) => l.text.trim().replace(/\s+/g, " ").replace(/\s+([!?.,])/g, "$1"));
  const want = tidy(good), got = tidy(run);
  if (want.join(" ") === got.join(" ")) return { kind: "right" };
  const text = got.join("\n"), wantText = want.join("\n");
  if (!got.length) return { kind: "silent", say: "It didn't say a word." };
  const ha = haCount(text);
  if (ha > 20 && haCount(wantText) <= 20) return { kind: "flood", n: ha, say: `That was ${ha} ha's.` };
  const curly = text.match(/\{[^}\n]*\}?/);
  if (curly && !wantText.includes(curly[0])) return { kind: "curly", bit: curly[0], say: `It said ${quoted(curly[0])} out loud, brackets and all.` };
  const glue = gluedBit(text, name);
  if (glue && !wantText.includes(glue)) return { kind: "glued", bit: glue, say: `It said ‘${quoted(glue)}’. That's two words stuck together.` };
  if (words(text).includes("name") && !words(wantText).includes("name")) return { kind: "literal", bit: "name", say: "It called somebody ‘name’." };
  const lower = (l) => l.map(plain);
  if ([...lower(want)].sort().join("\n") === [...lower(got)].sort().join("\n") && lower(want).join() !== lower(got).join())
    return { kind: "early", say: "All the right lines came out, in the wrong order." };
  const i = got.findIndex((l, j) => l !== want[j]);
  if (i < 0) return { kind: "different", say: "It stopped before the joke was finished." };
  return { kind: "different", say: want[i] === undefined ? `It added ‘${quoted(got[i])}’ at the end.` : `It said ‘${quoted(got[i])}’. That's not how the joke goes.` };
}

/** Lines that changed between two programs. */
export function diffLines(a, b) {
  a = a.split("\n"); b = b.split("\n");
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const gone = [], fresh = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
    else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) gone.push({ n: i + 1, t: a[i++] });
    else fresh.push({ n: j + 1, t: b[j++] });
  }
  const real = (l) => l.filter((x) => x.t.trim());
  return { gone: real(gone), fresh: real(fresh), size: Math.max(real(gone).length, real(fresh).length) };
}
