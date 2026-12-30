// The one door a program's output comes through. Nothing else on the page ever sees the raw text, so
// however much a program prints, everything after this works on a small, fixed amount.
const LINE = 400;   // letters kept of one line
const TOTAL = 2000; // letters kept of a whole telling
const LINES = 70;   // lines kept

const STATUS = new Set(["ok", "asking", "stopped", "blocked", "crash", "broke"]);
const REASONS = new Set(["text", "list", "number", "memory", "lines", "letters", "bits", "time", "nap", "questions", "stuck"]);
const ERRORS = new Set(["SyntaxError", "IndentationError", "TabError", "NameError", "UnboundLocalError", "TypeError", "ValueError", "AttributeError",
  "IndexError", "KeyError", "ZeroDivisionError", "OverflowError", "RecursionError", "MemoryError", "UnicodeError", "RuntimeError", "EOFError"]);

// Letters that are invisible, or that could turn or push around the text beside them.
const SNEAKY = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu;
export const clean = (s) => s.replace(SNEAKY, "").replace(/[\t\u2028\u2029]/g, " ").replace(/(\p{M}{2})\p{M}+/gu, "$1");

const text = (v, max) => (typeof v === "string" ? clean(v.slice(0, max)).replace(/\s+/g, " ") : "");
const whole = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

const words = (s) => s.toLowerCase().replace(/\u2019/g, "'").replace(/[^\p{L}\p{N}\p{M}'-]+/gu, " ").split(" ");
export const isLaugh = (w) => /^(ha[-']?)+h?$/.test(w);
export const haCount = (s) => words(s.slice(0, TOTAL)).filter(isLaugh).reduce((n, w) => n + w.match(/ha/g).length, 0);

/** Events in, the lines the audience hears out. `whole` is false if anything had to be left behind. */
export function digest(events) {
  const lines = [];
  let cur = null, room = TOTAL, letters = 0, complete = true;
  const push = () => {
    if (!cur) return;
    const l = cur; cur = null;
    const onlyHa = /^[\sha!.,'-]+$/i.test(l.text), ha = l.text.length > LINE ? (onlyHa ? (l.text.match(/ha/gi) || []).length : 0) : haCount(l.text);
    if (l.kind === "say" && !l.text.trim()) return;
    if (lines.length >= LINES || !room) { complete = false; return; }
    const keep = Math.min(LINE, room);
    if (l.text.length > keep) complete = false;
    const shown = clean(l.text.slice(0, keep)); room -= Math.min(keep, l.text.length);
    lines.push({ ...l, text: shown, from: l.from.slice(0, 40), ha, laugh: onlyHa && ha > 0, letters: l.text.length });
  };
  const add = (kind, t, line) => {
    cur ??= { kind, text: "", from: [] };
    cur.kind = kind; cur.text += t;
    if (cur.from.length < 40 && !cur.from.includes(line)) cur.from.push(line);
  };
  for (const e of events) {
    if (e.k === "wait") { push(); if (lines.length < LINES) lines.push({ kind: "wait", s: e.s, from: [e.line] }); continue; }
    letters += e.t.length;
    if (e.k === "ask") {
      add("ask", e.t.slice(0, LINE), e.line); push();
      if ("a" in e && lines.length < LINES) lines.push({ kind: "reply", text: clean(e.a), from: [e.line], ha: 0 });
      else if (lines.length) lines.at(-1).open = true;
      continue;
    }
    const parts = e.t.split(/\r\n|\n|\r/, LINES + 2);
    parts.forEach((p, i) => { if (p) add("say", p, e.line); if (i < parts.length - 1) push(); });
  }
  push();
  return { lines, letters, whole: complete };
}

/** Read one reply from the sandbox. Anything that isn't exactly the expected shape is null, never right. */
export function readRun(r) {
  if (!r || typeof r !== "object" || !STATUS.has(r.status) || !Array.isArray(r.events) || r.events.length > 2100) return null;
  let letters = 0;
  const events = [];
  for (const e of r.events) {
    if (!e || typeof e !== "object") return null;
    const line = whole(e.line, 2000);
    if (e.k === "wait") events.push({ k: "wait", s: Math.min(10, Math.max(0, Number(e.s) || 0)), line });
    else if (e.k === "say" || e.k === "ask") {
      if (typeof e.t !== "string" || (letters += e.t.length) > 110000) return null;
      events.push(typeof e.a === "string" ? { k: e.k, t: e.t, a: e.a.slice(0, 60), line } : { k: e.k, t: e.t, line });
    } else return null;
  }
  return { status: r.status, why: REASONS.has(r.why) ? r.why : "time", n: whole(r.n, 1e15), type: ERRORS.has(r.type) ? r.type : "an error", message: text(r.message, 200), line: whole(r.line, 2000), ...digest(events) };
}
