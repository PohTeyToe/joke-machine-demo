// Decides, from what Python really printed, whether each listener heard the joke told right.
// It never looks at the code, so any fix that makes the machine say the right thing passes. What a
// listener should hear is worked out here, never by the program being checked.

/** Turn raw events into the lines the audience hears. */
export function toLines(events) {
  const out = [];
  let cur = null;
  const push = () => { if (cur) out.push(cur); cur = null; };
  for (const e of events) {
    if (e.k === "wait") { push(); out.push({ kind: "wait", s: e.s, from: [e.line] }); continue; }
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

/** What this listener should hear when the joke is told right. */
export const shouldHear = (hunt, name) => [
  ...(hunt.punch.includes("{name}") && !hunt.own ? [] : [`Hello, ${name}!`]),
  hunt.setup, hunt.own ? hunt.punch : hunt.punch.replace("{name}", name), "hahaha"];

const straight = (s) => s.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const plain = (s) => straight(s).toLowerCase();
const words = (s) => plain(s).replace(/[^\p{L}\p{N}\p{M}{}'-]+/gu, " ").trim().split(" ").filter((w) => /[\p{L}\p{N}{}]/u.test(w));
const has = (list, part, from = 0) => {
  if (!part.length) return -1;
  for (let i = from; i <= list.length - part.length; i++) if (part.every((w, j) => list[i + j] === w)) return i;
  return -1;
};
const count = (list, part) => { let n = 0, i = -1; while ((i = has(list, part, i + 1)) >= 0) n++; return n; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isLaugh = (w) => /^(ha[-']?)+h?$/.test(w);
export const haCount = (text) => words(text).filter(isLaugh).reduce((n, w) => n + w.match(/ha/g).length, 0);
export const quoted = (s) => (s.length > 60 ? s.slice(0, 58) + "…" : s);

const HELLO = "hello|hi|hiya|hey|howdy|yo|welcome|greetings|bonjour|salut|goodbye|bye";

/** Where a name meets the next word with no space: "Bodid", "Hello,Bo", "Bo,did". */
function gluedBit(text, name) {
  if (name.trim().length < 2) return text.match(/^\s*([,.;:!?]\p{L}[\p{L}\p{N}]*)/mu)?.[1] ?? null;
  const n = esc(name.trim());
  const m = text.match(new RegExp(`[\\p{L}\\p{N}]+[,.;:!?]*${n}(?![\\p{L}\\p{N}])|[,.;:!?]+${n}(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])${n}[,.;:!?]*[\\p{L}\\p{N}]+`, "u"));
  return m && m[0];
}

function trouble(run) {
  if (run.status === "ok") return null;
  if (run.status === "asking") return { kind: "stopped", why: "questions", n: 10 };
  const { status: kind, why, n, type, message, line } = run;
  return { kind, why, n, type, message, line };
}

/** One listener, one telling. `others` are the names that belong to somebody else. */
function judge(hunt, run, name, others) {
  const bad = trouble(run);
  if (bad) return bad;
  const lines = toLines(run.events), spoken = lines.filter((l) => l.kind === "say").map((l) => l.text);
  const text = spoken.join("\n"), said = words(text), who = words(name);
  const list = words(lines.filter((l) => l.kind === "say" || l.kind === "ask").map((l) => l.text).join("\n"));
  const should = shouldHear(hunt, name), byName = hunt.punch.includes("{name}");
  const nameLine = byName ? should[1] : should[0];
  const about = (bit) => ({ bit, heard: spoken.find((l) => l.includes(bit)), should: nameLine });

  if (!said.length) return { kind: "silent", say: "It didn't say a word." };
  const ha = haCount(text) - (who.length && has(said, who) >= 0 ? haCount(name) : 0);
  if (ha > 20) return { kind: "flood", n: ha, say: `That was ${ha.toLocaleString("en-CA")} ha's.` };
  const curly = text.match(/\{[^}\n]*\}?/);
  if (curly && !/[{}]/.test(name)) return { kind: "curly", ...about(curly[0]), say: `It said ${quoted(curly[0])} out loud, brackets and all.` };
  const glue = gluedBit(text, name);
  if (glue) return { kind: "glued", ...about(glue), say: `It said ‘${quoted(glue)}’. Something is missing in the middle.` };
  const wrong = others.find((o) => has(said, words(o)) >= 0 && has(who, words(o)) < 0);
  if (wrong) return { kind: "wrongname", heard: spoken.find((l) => has(words(l), words(wrong)) >= 0), should: nameLine, say: byName ? `It blamed ${wrong}. That's not me.` : `It said hello to ${wrong}. That's not me.` };
  // The word "name" is only wrong where a name belongs, so "I like your name!" is fine.
  const literal = !who.includes("name") && spoken.find((l) => new RegExp(byName ? "\\bname\\W+did\\b" : `\\b(${HELLO})\\W+name\\b`, "i").test(l));
  if (literal) return { kind: "literal", bit: literal.match(/name/i)[0], heard: literal, should: nameLine, say: "It called somebody ‘name’." };

  const setup = words(hunt.setup), punch = words(hunt.punch.replace("{name}", name));
  const q = has(list, setup), a = has(list, punch, byName && q >= 0 ? q + setup.length : 0);
  if (q < 0) return { kind: "different", say: `I never heard the question: ${hunt.setup}` };
  if (a < 0) {
    if (byName) return { kind: "noname", heard: spoken.find((l) => has(words(l), setup) < 0), should: nameLine, say: "It never said who did it." };
    return { kind: "different", say: `I never heard the answer: ${hunt.punch}` };
  }
  if (a < q) return { kind: "early", say: "I heard the answer before the question!" };
  const after = list.slice(q + setup.length);
  if (count(list, setup) > 1 || (who.length || !byName ? count(after, punch) > 1 : false)) return { kind: "twice", say: "It told part of the joke twice." };
  if (!byName && who.length && has(list.slice(q + setup.length, a), who) >= 0) return { kind: "different", say: "It said my name in the middle of the joke." };
  if (who.length && has(list, who) < 0) return { kind: "noname", heard: spoken[0], should: nameLine, say: "It never said my name." };
  if (ha < 1) return { kind: "nolaugh", say: "It didn't laugh at its own joke." };
  if (!list.slice(a + punch.length).some(isLaugh)) return { kind: "different", say: "It laughed before the answer." };
  return { kind: "right" };
}

/** A homemade joke has to come out exactly as its maker's working program would say it. */
function compare(hunt, run, name) {
  const bad = trouble(run);
  if (bad) return bad;
  const tidy = (l) => straight(l).trim().replace(/\s+/g, " ").replace(/\s+([!?.,])/g, "$1");
  const spoken = toLines(run.events).filter((l) => l.kind === "say").map((l) => l.text);
  const want = shouldHear(hunt, name).map(tidy), got = spoken.map(tidy);
  if (want.join(" ") === got.join(" ")) return { kind: "right" };
  const all = got.join("\n"), wantAll = want.join("\n");
  if (!got.length) return { kind: "silent", say: "It didn't say a word." };
  let i = got.findIndex((l, j) => l !== want[j]);
  const pair = { heard: got[i], should: want[i] };
  const ha = haCount(all);
  if (ha > 20 && haCount(wantAll) <= 20) return { kind: "flood", n: ha, say: `That was ${ha.toLocaleString("en-CA")} ha's.` };
  const curly = got[i]?.match(/\{[^}\n]*\}?/), times = (t) => t.split(curly[0]).length;
  if (curly && times(all) > times(wantAll)) return { kind: "curly", bit: curly[0], ...pair, say: `It said ${quoted(curly[0])} out loud, brackets and all.` };
  const glue = gluedBit(all, name);
  if (glue && !wantAll.includes(glue)) return { kind: "glued", bit: glue, ...pair, say: `It said ‘${quoted(glue)}’. Something is missing in the middle.` };
  if (/^hello\W+name\b/im.test(all) && !words(name).includes("name")) return { kind: "literal", bit: "name", ...pair, say: "It called somebody ‘name’." };
  const sorted = (l) => l.map(plain).sort().join("\n");
  if (sorted(want) === sorted(got) && want.map(plain).join() !== got.map(plain).join()) return { kind: "early", say: "The right lines came out in the wrong order." };
  if (i < 0) return { kind: "different", say: "It stopped before the joke was finished." };
  return { kind: "different", ...pair, say: want[i] === undefined ? `It added ‘${quoted(got[i])}’ at the end.` : `It said ‘${quoted(got[i])}’. That's not how the joke goes.` };
}

/** Everybody who listened: [{ name, run }] in, one finding each out. A telling that never happened is never right. */
export function judgeAll(hunt, people) {
  const others = (me) => people.map((p) => p.name).filter((n) => n.trim() && n !== me);
  const out = people.map((p) => (!p.run ? { kind: "unheard" } : hunt.own ? compare(hunt, p.run, p.name) : judge(hunt, p.run, p.name, others(p.name))));
  const text = (p) => toLines(p.run.events).filter((l) => l.kind === "say").map((l) => l.text).join("\n");
  // A blank name can't be missing, so compare: a joke that says the same thing to everybody greets nobody.
  people.forEach((p, i) => {
    if (out[i].kind !== "right" || p.name.trim()) return;
    if (people.some((o, j) => j !== i && o.run && ["noname", "wrongname", "literal"].includes(out[j].kind) && text(o) === text(p)))
      out[i] = { kind: "noname", say: "It says the same thing to everybody." };
  });
  return out;
}
/** Whoever sat down in the empty chair. */
export const judgeOne = (hunt, run, name, others) => (hunt.own ? compare(hunt, run, name) : judge(hunt, run, name, others));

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
