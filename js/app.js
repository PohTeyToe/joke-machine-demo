import { HUNTS, AUDIENCE, OWN, workingProgram } from "./hunts.js";
import { BAKED } from "./baked.js";
import { toLines, checkJoke, checkAgainst, diffLines, haCount } from "./checker.js";
import { run, wake } from "./runner.js";
import { createMachine } from "./machine.js";
import { createFlood } from "./flood.js";
import { PEOPLE, bug } from "./drawings.js";
import { pack, unpack, MAX } from "./link.js";
import { sound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e && k !== "list" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.filter((k) => k != null));
  return e;
};
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const calm = () => motion.matches;
const machine = createMachine($("machine"), { calm });
const flood = createFlood($("flood"), { calm });
const stage = $("stage"), belly = $("belly"), said = $("said"), work = $("work"), controls = $("controls");
const STEPS = ["Read", "Predict", "Isolate", "Change", "Run", "Explain"];
const POSE = { early: "oops", curly: "curly", literal: "literal", glued: "glued", flood: "flood", crash: "crash", blocked: "puzzled", endless: "endless", right: "happy" };
const EXTRA = ["I don't know!", "I don't know!", "I don't know!"];

const caught = new Set();
let S = null; // the hunt on screen
let show = 0; // goes up whenever a new performance starts, so an old one stops

/* ---------- small pieces ---------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, skip ? 0 : calm() ? Math.min(ms, 350) : ms));
let skip = false;
function say(ask, hint = "") { $("ask").textContent = ask; $("hint").textContent = hint; }
const announce = (t) => { $("status").textContent = ""; setTimeout(() => ($("status").textContent = t), 60); };
const btn = (text, onclick, cls = "btn", extra = {}) => h("button", { type: "button", className: cls, textContent: text, onclick, ...extra });
function setStep(name) {
  const at = STEPS.indexOf(name);
  $("steps").replaceChildren(...STEPS.map((s, i) => {
    const li = h("li", { textContent: s, className: i < at ? "done" : "" });
    if (i === at) li.setAttribute("aria-current", "step");
    return li;
  }));
  S.step = name;
}
const open = (yes) => $("hatch").classList.toggle("open", yes);
function fill(node, buttons = []) { $("code").hidden = true; work.hidden = false; work.replaceChildren(...(node ? [node] : [])); controls.replaceChildren(...buttons.filter(Boolean)); }
const seat = (id) => $("seats").querySelector(`[data-id="${id}"]`);
const mood = (m, id) => $("seats").querySelectorAll(".seat").forEach((s) => { if ((!id || s.dataset.id === id) && s.dataset.id !== "you") s.dataset.mood = m; });
const clearPaddles = () => $("seats").querySelectorAll(".seat").forEach((s) => delete s.dataset.paddle);
const stamp = (on) => $("seats").querySelectorAll(".seat:not([data-id=you]) .tag").forEach((t) => { t.classList.toggle("stamped", on); t.textContent = on ? "name" : t.dataset.name; });
async function copy(text, button) {
  const was = button.dataset.was ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied!"; }
  catch {
    const t = h("textarea", { value: text }); document.body.append(t); t.select();
    button.textContent = document.execCommand("copy") ? "Copied!" : "Couldn't copy"; t.remove(); button.focus();
  }
  setTimeout(() => (button.textContent = was), 1800);
}

/* ---------- the performance ---------- */

/** The machine says these lines out loud. Everything it does follows what Python printed. */
async function tell(lines, { who = "bo", finding = {}, from = 0, quick = false } = {}) {
  const mine = ++show;
  skip = false;
  const gone = () => mine !== show;
  if (!from) {
    if (flood.count && finding.kind !== "flood") { machine.act("rest"); await flood.slurp(machine.mouthPoint(stage)); if (gone()) return false; }
    flood.clear(); said.replaceChildren(); stamp(false); mood("calm");
  }
  said.classList.remove("solo");
  belly.classList.add("talking"); stage.classList.add("talking");
  const pace = quick ? 9 : 25;
  let asked = false, answered = false, laughed = false;
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const line of lines.slice(from)) {
    if (gone()) return false;
    if (line.kind === "wait") { machine.act("ask"); await sleep(Math.max(0, Math.min(3, line.s)) * 1000); continue; }
    const li = h("li", { className: line.kind }); li.dataset.from = line.from.join(" ");
    if (line.kind === "reply") {
      li.className = "reply"; li.textContent = line.text || " ";
      if (!line.text) li.setAttribute("aria-label", "(typed nothing)");
      said.append(li); said.scrollTop = 1e6; const s = seat(who); s?.classList.add("talk"); setTimeout(() => s?.classList.remove("talk"), 500); sound.pop();
      await sleep(quick ? 200 : 480); continue;
    }
    const n = haCount(line.text), laugh = n > 0 && /^[\sha!.'-]+$/i.test(line.text);
    machine.act(laugh ? (finding.kind && finding.kind !== "right" ? "nervous" : "happy") : line.kind === "ask" ? "ask" : "tell");
    said.append(li);
    if (laugh) li.classList.add("laugh");
    if (n > 20) {
      machine.act("flood"); flood.pour(n, machine.mouthPoint(stage)); sound.laugh(n); mood("odd");
      let shown = 0;
      const step = Math.max(1, Math.round(n / 40));
      while (shown < n) { shown = Math.min(n, shown + step); li.textContent = "ha".repeat(Math.min(shown, 14)) + `… ${shown} ha's`; said.scrollTop = 1e6; if (calm() || skip) { shown = n; li.textContent = `hahahahahahahahahahahahahaha… ${n} ha's`; } else { await sleep(60); if (gone()) return false; } }
      await sleep(1500); if (gone()) return false;
      mood("asleep"); laughed = true; continue;
    }
    const chars = [...line.text];
    if (calm()) li.textContent = line.text;
    else for (let i = 0; i < chars.length; i++) {
      if (gone()) return false;
      if (skip) { li.textContent = line.text; break; }
      li.textContent += chars[i]; machine.say(chars[i]); sound.blip(chars[i]);
      if (i % 12 === 0) said.scrollTop = 1e6;
      await sleep(pace + (/[?!.,]/.test(chars[i]) ? 60 : 0));
    }
    said.scrollTop = 1e6;
    // Act it out the moment it happens.
    const bit = finding.bit;
    if (bit && line.kind === "say" && line.text.includes(bit)) {
      const at = line.text.indexOf(bit);
      li.replaceChildren(line.text.slice(0, at), h("mark", { className: finding.kind, textContent: bit }), line.text.slice(at + bit.length));
      machine.act(POSE[finding.kind]); sound.bad(); await sleep(260);
      if (finding.kind === "literal") stamp(true);
      if (finding.kind === "curly") mood("look", "bo"), await sleep(500);
      mood("odd"); await sleep(quick ? 300 : 900);
    } else if (S.punch && norm(line.text).includes(norm(S.punch)) && !asked && finding.kind === "early") {
      machine.act("oops"); sound.bad(); mood("odd"); answered = true; await sleep(quick ? 500 : 1200);
    } else if (laugh && finding.kind === "right") { sound.laugh(6); mood("laugh"); laughed = true; await sleep(500); }
    if (S.setup && norm(line.text).includes(norm(S.setup))) { asked = true; if (!answered) await sleep(quick ? 150 : 520); }
    await sleep(quick ? 110 : 300);
  }
  if (gone()) return false;
  belly.classList.remove("talking"); stage.classList.remove("talking");
  if (finding.kind) {
    machine.act(POSE[finding.kind] || "puzzled");
    if (finding.kind === "right") { if (!laughed) mood("laugh"); }
    else if (finding.kind !== "flood") { mood("odd"); if (!bitKinds.has(finding.kind) && finding.kind !== "early") sound.bad(); }
  } else if (!lines.at(-1)?.open) machine.act("rest");
  return true;
}
const bitKinds = new Set(["curly", "literal", "glued"]);
const spokenText = (lines) => lines.map((l) => (l.kind === "wait" ? "" : haCount(l.text) > 20 ? `${haCount(l.text)} ha's` : l.text)).filter(Boolean).join(" ");
const check = (r, name) => (S.good ? checkAgainst(S.good[name] ?? S.good.any, r, name) : checkJoke(S, r, name));

/** What a listener reports: what was heard, never how to fix it. */
function report(f, label) {
  if (f.kind === "crash") return [`Python stopped${f.line ? ` at line ${f.line}` : ""}.`, `It said: ${f.type}: ${f.message}`];
  if (f.kind === "blocked") return ["This machine only speaks beginner Python.", `It won't run “${f.message}”.`];
  if (f.kind === "endless") return ["It was never going to stop, so I pulled the plug.", "What tells this program when to finish?"];
  if (f.kind === "unfinished") return ["It keeps asking questions and never finishes the joke.", ""];
  if (f.kind === "flood") return [`${label}: “${f.say} I fell asleep.”`, ""];
  return [`${label}: “${f.say}”`, ""];
}

async function pythonReady() {
  let slow = setTimeout(() => { machine.act("sleepy"); say("Waking Python up…", "The first time takes a moment."); }, 250);
  try { await wake(); return true; }
  catch {
    machine.act("crash");
    say("Python didn't load.", "Nothing can be checked without it. Is the internet working?");
    controls.replaceChildren(btn("Try again", () => { S.retry?.(); }, "btn main"));
    return false;
  } finally { clearTimeout(slow); }
}

/** Run the program for all three listeners. Only real output decides. */
async function runForEveryone(code) {
  const results = [];
  for (const p of AUDIENCE) {
    const r = await run(code, [p.name, ...EXTRA]);
    results.push({ ...p, run: r, lines: toLines(r.events), finding: check(r, p.name) });
    if (r.status === "endless" || r.status === "crash" || r.status === "blocked") break;
  }
  return results;
}
const paddles = (results) => { clearPaddles(); for (const r of results) { const s = seat(r.id); s.dataset.paddle = r.finding.kind === "right" ? "yes" : "no"; s.querySelector(".paddle").textContent = r.finding.kind === "right" ? "✓" : "?!"; } };

/* ---------- a hunt ---------- */

function startHunt(hunt) {
  S = { ...hunt, now: hunt.code, clue: 0, clueReady: true, said: null };
  document.title = `${hunt.own ? "A homemade bug" : hunt.bug} · Joke Machine Bug Hunt`;
  $("title").textContent = "This joke machine has a bug. Find\u00a0it!";
  drawJars(); clearPaddles(); open(false); setStep("Read"); $("hatch").classList.remove("asking");
  fill(null);
  S.retry = () => startHunt(hunt);
  return hunt.own ? readOwn() : read();
}
const here = (s) => S === s;

async function read() {
  const s = S;
  const r = BAKED[S.id], lines = toLines(r.events), finding = checkJoke(S, r, "Bo");
  S.heard = { lines, code: S.code };
  say("Listen to this one.");
  controls.replaceChildren(btn("Skip", () => { skip = true; }, "plain"));
  if (!(await tell(lines, { finding })) || !here(s)) return;
  announce(`The machine said: ${spokenText(lines)}`);
  predict();
}

async function readOwn() {
  const s = S;
  said.replaceChildren(); flood.clear(); stamp(false);
  if (!(await pythonReady()) || !here(s)) return;
  say("Somebody broke this one on purpose.", "Listen.");
  const good = {};
  for (const p of AUDIENCE) good[p.name] = await run(S.working, [p.name, ...EXTRA]);
  if (!here(s)) return;
  S.good = good;
  const results = await runForEveryone(S.code);
  if (!here(s)) return;
  const bad = results.find((x) => x.finding.kind !== "right");
  const next = [h("a", { className: "btn main", href: "#blurter", textContent: "Hunt one of ours" })];
  if (!bad) { say("This joke already works.", "There's no bug in this link to catch."); controls.replaceChildren(...next); return void tell(results[0].lines, { finding: { kind: "right" } }); }
  if (["crash", "blocked", "endless"].includes(bad.finding.kind)) { machine.act(POSE[bad.finding.kind]); say("This one can't run at all.", "A fair bug runs and tells the joke wrong."); controls.replaceChildren(...next); return; }
  S.heard = { lines: bad.lines, code: S.code };
  controls.replaceChildren(btn("Skip", () => { skip = true; }, "plain"));
  if (!(await tell(bad.lines, { who: bad.id, finding: bad.finding })) || !here(s)) return;
  const text = (r) => toLines(r.events).filter((l) => l.kind === "say").map((l) => (haCount(l.text) > 20 ? `${haCount(l.text)} ha's` : l.text)).join("\n");
  const pair = [{ t: text(good[bad.name]), ok: true }, { t: text(bad.run), no: "That's what it just said." }];
  S.predict = { ask: `What was ${bad.label} supposed to hear?`, options: S.code.length % 2 ? pair : pair.reverse(), long: true };
  predict();
}

function predict() {
  const s = S;
  setStep("Predict"); $("hatch").classList.add("asking");
  say(S.predict.ask);
  const list = h("div", { className: "options" + (S.predict.long ? " long" : "") });
  S.predict.options.forEach((o, i) => {
    const b = btn("", async () => {
      if (b.classList.contains("no")) return;
      if (!o.ok) { b.classList.add("no"); say(S.predict.ask, o.no); announce(o.no); machine.act("puzzled"); return; }
      b.classList.add("yes"); sound.pop(); machine.hop(); machine.act("rest"); list.inert = true;
      await new Promise((r) => setTimeout(r, 420));
      if (here(s)) isolate();
    }, "opt");
    b.append(h("b", { textContent: "ABC"[i] }), h("span", { textContent: o.t }));
    list.append(b);
  });
  fill(list, [btn("Play it again", replay, "plain")]);
}
async function replay() {
  const f = S.heard; clearPaddles();
  await tell(f.lines, { who: f.who || "bo", finding: f.finding ?? check({ status: "ok", events: BAKED[S.id]?.events ?? [] }, "Bo") });
}

async function isolate() {
  const s = S;
  if (!(await loadEditor()) || !here(s)) return;
  setStep("Isolate"); open(true); show++; belly.classList.remove("talking"); stage.classList.remove("talking"); skip = true;
  flood.slurp(machine.mouthPoint(stage)); drawAll(S.heard.lines);
  say("Which line did that?", "Tap a line to hear what it said.");
  $("ask").focus({ preventScroll: true });
  const list = h("div", { className: "lines", role: "group", "aria-label": "The program, line by line" });
  S.now.split("\n").forEach((text, i) => {
    const n = i + 1;
    const b = h("button", { type: "button", className: "line", "aria-pressed": "false", onclick: () => {
      list.querySelectorAll(".line").forEach((x) => x.setAttribute("aria-pressed", x === b));
      const words = light(n);
      machine.act(words ? "tell" : "puzzled"); if (words) { machine.say("a"); sound.pop(); }
      say(words ? `Line ${n} said: ${words}` : `Line ${n} didn't say anything.`);
      announce($("ask").textContent);
      controls.replaceChildren(btn(`Blame line ${n}`, (e) => here(s) && change(n, e.detail === 0), "btn main"));
    } }, h("i", { textContent: n }), h("span", {}, lib.paintLine(text)));
    list.append(b);
  });
  fill(list, []);
}
/** Put a finished performance back in the bubble without acting it out. */
function drawAll(lines) {
  stamp(false);
  said.replaceChildren(...lines.filter((l) => l.kind !== "wait").map((l) => { const n = haCount(l.text); const li = h("li", { className: n > 0 && l.kind === "say" && /^[\sha!.'-]+$/i.test(l.text) ? "say laugh" : l.kind, textContent: n > 20 ? `hahahahahahahahahahahahahaha… ${n} ha's` : l.text || " " }); li.dataset.from = l.from.join(" "); return li; }));
}
function light(n) {
  const words = [];
  said.classList.toggle("solo", !!n);
  for (const li of said.children) { const on = !!n && (li.dataset.from || "").split(" ").includes(String(n)); li.classList.toggle("lit", on); if (on && !li.classList.contains("reply")) words.push(li.textContent.trim()); }
  if (n && !words.length) said.classList.remove("solo");
  return words.join(" ");
}

/* ---------- changing and running ---------- */

// The editor is big, so it loads while the first joke is already playing.
let editor, lib = null;
async function loadEditor() {
  if (lib) return true;
  try { const m = await import("./editor.js"); if (!lib) { lib = m; m.mountColors(); } return true; }
  catch { say("Part of this page didn't load.", "Check the internet, then reload the page."); return false; }
}
function useEditor(text, line) {
  editor ??= lib.createEditor($("code"), { onRun: () => S.pull?.(), onEdit: () => { clearPaddles(); if (S) S.now = editor.code; } });
  work.hidden = true; work.replaceChildren(); $("code").hidden = false;
  editor.set(text, line); S.now = text;
}
const mover = () => h("span", { className: "mover", role: "group", "aria-label": "Move the line you're on" }, h("em", { textContent: "Move line" }), btn("↑", () => editor.move(true), "btn", { ariaLabel: "Move line up" }), btn("↓", () => editor.move(false), "btn", { ariaLabel: "Move line down" }));

function change(line, byKeyboard) {
  setStep("Change"); light(0); machine.act("nervous"); open(true);
  controls.replaceChildren(); useEditor(S.now, line);
  say(`You blame line ${line}. Change one thing, then run it.`);
  S.pull = pull;
  controls.replaceChildren(mover(), btn("Clue", clue, "btn", { id: "clue" }), btn("Reset", () => { editor.set(S.code, line); S.ran = null; clearPaddles(); say("Back to the broken one.", "Change one thing, then run it."); }, "btn"), btn("Run", pull, "btn main", { id: "run" }));
  if (byKeyboard || matchMedia("(hover: hover)").matches) editor.focus(); else $("ask").focus({ preventScroll: true });
}
function clue() {
  if (S.busy) return;
  if (S.clue >= S.clues.length) return say("That's every clue I have.", "Ask somebody to read the code out loud to you, one line at a time.");
  if (!S.clueReady) return say("Test that clue first.", "Run something, then I'll have another one.");
  say(S.clues[S.clue++], `Clue ${S.clue} of ${S.clues.length}`);
  S.clueReady = false; announce($("ask").textContent); machine.act("ask");
}

async function pull() {
  if (S.busy) return;
  const s = S, code = editor.code, before = S.ran ?? S.code;
  S.busy = true; S.retry = pull; $("run").setAttribute("aria-disabled", "true"); editor.mark(0);
  try {
    if (!(await pythonReady()) || !here(s)) { return; }
    if (!$("run")) change(1);
    setStep("Run"); say("Running it for everybody…"); machine.hop();
    const results = await runForEveryone(code);
    if (!here(s)) return;
    const bad = results.find((r) => r.finding.kind !== "right"), first = bad || results[0];
    S.heard = { lines: first.lines, code, who: first.id, finding: first.finding };
    if (!(await tell(first.lines, { who: first.id, finding: first.finding, quick: !!bad && !!S.ran })) && !here(s)) return;
    if (!here(s)) return;
    if (editor.code !== code) { clearPaddles(); setStep("Change"); return say("You changed the code while it was talking.", "Run it again."); }
    paddles(results); S.clueReady = true;
    if (bad) {
      setStep("Change"); S.ran = code;
      const [ask, hint] = report(first.finding, first.label);
      if (first.finding.line) editor.mark(first.finding.line);
      const size = diffLines(before, code).size, okay = results.filter((r) => r.finding.kind === "right");
      say(ask, hint || (code === before ? "You didn't change anything yet." : size > 1 ? `You changed ${size} lines at once. Which one did it?` : S.said === spokenText(first.lines) ? "It said exactly the same thing as before." : okay.length ? `${okay.map((r, i) => (i ? r.label.replace("The", "the") : r.label)).join(" and ")} heard nothing wrong. Why?` : "Not yet. What did that tell you?"));
      S.said = spokenText(first.lines);
      announce(`The machine said: ${spokenText(first.lines)} ${ask} ${$("hint").textContent}`);
      return;
    }
    // Everybody else gets their own greeting too, so all three checks can be seen.
    for (const r of [...results.slice(1), results[0]]) {
      await new Promise((ok) => setTimeout(ok, calm() ? 0 : 420));
      if (!here(s)) return;
      const rows = [...said.children], heard = r.lines.filter((l) => l.kind !== "wait");
      if (rows.length === heard.length) rows.forEach((li, i) => { li.textContent = heard[i].text || "\u00a0"; });
      machine.hop(160); seat(r.id).classList.add("talk"); setTimeout(() => seat(r.id).classList.remove("talk"), 450);
    }
    win(code);
  } finally { s.busy = false; $("run")?.removeAttribute("aria-disabled"); }
}

function win(code) {
  const s = S, d = diffLines(S.code, code);
  setStep("Explain"); S.pull = null;
  stage.classList.remove("party"); void stage.offsetWidth; stage.classList.add("party"); setTimeout(() => stage.classList.remove("party"), 3200);
  flood.confetti(); sound.good(); machine.act("happy"); mood("laugh");
  if (!S.own) { flyToJar(S); caught.add(S.id); }
  say("Everybody got the joke!", "How did you know which line it was?");
  announce(`Fixed. All three listeners heard the joke the right way. You caught ${S.bug}.`);
  const moved = d.gone.length === 1 && d.fresh.length === 1 && d.gone[0].t.trim() === d.fresh[0].t.trim();
  const words = moved ? `Moved line ${d.gone[0].n} to line ${d.fresh[0].n}.` : null;
  const line = h("p", { className: "change" }, h("strong", { textContent: `${S.bug}, caught! ` }));
  if (moved) line.append(words);
  else if (d.gone.length === 1 && d.fresh.length === 1) line.append(h("br"), h("code", { textContent: d.gone[0].t.trim() }), " became ", h("code", { textContent: d.fresh[0].t.trim() }));
  else line.append(`You changed ${d.size} lines.`);
  const box = h("textarea", { id: "why", rows: 2, maxLength: 300, placeholder: "I knew because…" });
  const card = h("div", { className: "caught-card" });
  card.innerHTML = bug(S.look); card.append(line, h("label", { htmlFor: "why", textContent: "Say it out loud, or write it here:" }), box);
  const summary = () => [`I caught ${S.bug} in the Joke Machine!`, `What I changed: ${words || (d.gone.length === 1 && d.fresh.length === 1 ? `${d.gone[0].t.trim()}  →  ${d.fresh[0].t.trim()}` : `${d.size} lines`)}`, box.value.trim() && `How I knew: ${box.value.trim()}`].filter(Boolean).join("\n");
  const next = HUNTS.find((x) => !caught.has(x.id));
  const label = S.label && btn("Read the jar", () => { card.append(h("p", { className: "jar-label", textContent: s.label })); label.remove(); card.lastChild.scrollIntoView({ block: "nearest" }); }, "btn");
  const cp = btn("Copy for class chat", () => copy(summary(), cp));
  fill(card, [cp, label, h("a", { className: "btn main", href: next && !S.own ? `#${next.id}` : "#make", textContent: next && !S.own ? "Next bug" : "Break it yourself" })]);
  $("ask").focus({ preventScroll: true });
}

function flyToJar(s) {
  const jar = document.querySelector(`.jar[data-id="${s.id}"]`), to = jar.getBoundingClientRect(), m = machine.mouthPoint(document.body);
  const land = () => { jar.classList.add("caught"); jar.setAttribute("aria-label", `${s.bug}, caught`); };
  if (calm()) return land();
  const f = h("div", { className: "flying", "aria-hidden": "true" }); f.innerHTML = bug(s.look); document.body.append(f);
  const body = document.body.getBoundingClientRect(), x = m.x + body.left - 40, y = m.y + body.top - 40, ex = to.left + to.width / 2 - 40, ey = to.top + to.height / 2 - 36;
  f.animate([{ transform: `translate(${x}px,${y}px) scale(.2)` }, { transform: `translate(${x + 60}px,${y - 70}px) scale(1.7) rotate(-20deg)`, offset: 0.35 }, { transform: `translate(${x + 60}px,${y - 60}px) scale(1.7) rotate(16deg)`, offset: 0.55 }, { transform: `translate(${ex}px,${ey}px) scale(.42) rotate(360deg)` }], { duration: 1700, easing: "ease-in-out" }).finished.then(() => { f.remove(); land(); }, land);
}

/* ---------- telling it to one listener ---------- */

async function tellOne(id) {
  if (S.busy) return;
  const s = S, code = S.now, p = AUDIENCE.find((x) => x.id === id);
  if (S.step === "Read" && !S.heard) return;
  show++; S.busy = true; S.retry = () => {};
  const back = [$("ask").textContent, $("hint").textContent];
  try {
    if (!(await pythonReady()) || !here(s)) return;
    say(...back); clearPaddles();
    if (p) {
      const r = await run(code, [p.name, ...EXTRA]); if (!here(s)) return;
      const f = S.making ? {} : check(r, p.name), lines = toLines(r.events);
      S.busy = false;
      if (!(await tell(lines, { who: id, finding: f })) || !here(s)) return;
      if (f.kind) { paddles([{ id, finding: f }]); }
      announce(`The machine said: ${spokenText(lines)}`);
      if (["crash", "endless", "blocked"].includes(f.kind)) say(...report(f, p.label));
      return;
    }
    // The empty chair: a real input(), answered by whoever is at the keyboard.
    const answers = []; let from = 0;
    for (let turn = 0; turn < 12; turn++) {
      const r = await run(code, answers); if (!here(s)) return;
      const lines = toLines(r.events); S.busy = false;
      if (!(await tell(lines, { who: "you", from })) || !here(s)) return;
      if (r.status !== "asking") { const f = S.making || S.good ? { kind: r.status === "ok" ? "done" : r.status } : check(r, answers[0] ?? ""); if (r.status !== "ok") say(...report({ ...r, kind: r.status }, "You")); machine.act(POSE[f.kind] || "rest"); if (f.bit === "name") stamp(true); announce(`The machine said: ${spokenText(lines)}`); return; }
      from = lines.length;
      const mine = show, answer = await askHere(lines.at(-1)?.text);
      if (answer === null || mine !== show || !here(s)) return;
      answers.push(answer);
    }
  } finally { if (here(s)) S.busy = false; }
}
function askHere(prompt) {
  return new Promise((resolve) => {
    const input = h("input", { type: "text", maxLength: 40, autocomplete: "off", ariaLabel: prompt || "Your answer", placeholder: "any made-up name" });
    const li = h("li", { className: "typing" }, h("form", { onsubmit: (e) => { e.preventDefault(); li.remove(); resolve(input.value); } }, input, h("button", { className: "btn main", textContent: "Enter", style: "margin:0;font-size:1rem" })));
    said.append(li); said.scrollTop = 1e6; input.focus({ preventScroll: true });
    new MutationObserver((_, o) => { if (!li.isConnected) { o.disconnect(); resolve(null); } }).observe(said, { childList: true });
  });
}

/* ---------- break it yourself ---------- */

function make() {
  S = { making: true, setup: "", punch: "", clue: 0, step: "", now: "" };
  const s = S;
  document.title = "Break it yourself · Joke Machine Bug Hunt";
  $("title").textContent = "Your turn to be the bug.";
  show++; flood.clear(); said.replaceChildren(h("li", { textContent: "Please be gentle." })); clearPaddles(); stamp(false); mood("calm"); drawJars(); $("hatch").classList.remove("asking"); belly.classList.remove("talking"); stage.classList.remove("talking");
  $("steps").replaceChildren(); machine.act("nervous"); open(true); wake().catch(() => {});
  say("First, give the machine a joke.");
  const q = h("input", { value: draft.q, maxLength: MAX.q, autocomplete: "off" }), a = h("input", { value: draft.a, maxLength: MAX.a, autocomplete: "off" });
  const go = () => {
    if (!q.value.trim() || !a.value.trim()) { say("A joke needs both halves.", "Write a question and an answer."); return (q.value.trim() ? a : q).focus(); }
    draft = { q: q.value.trim(), a: a.value.trim() };
    if (here(s)) breakIt();
  };
  const form = h("form", { className: "fields", onsubmit: (e) => { e.preventDefault(); go(); } }, h("label", {}, "Question", q), h("label", {}, "Answer", a), h("p", { textContent: "Leave out real names. The link will carry your joke." }), h("button", { hidden: true }));
  fill(form, [btn("Now break it", go, "btn main")]);
  $("ask").focus({ preventScroll: true });
}
let draft = { q: "What do you call a cow with no legs?", a: "Ground beef!" };

async function breakIt(broken) {
  const s = S;
  if (!(await loadEditor()) || !here(s)) return;
  S.setup = draft.q; S.punch = draft.a; S.working = workingProgram(draft.q, draft.a);
  controls.replaceChildren(); useEditor(broken || S.working, 2);
  say("This one works. Break it!", "Swap two lines. Lose an f. Squash two words. Change a number.");
  S.pull = testBug;
  controls.replaceChildren(mover(), btn("Fix it again", () => editor.set(S.working, 2)), btn("Change the joke", make), btn("Test my bug", testBug, "btn main", { id: "run" }));
  async function testBug() {
    if (S.busy) return;
    const mine = editor.code; S.busy = true; S.retry = testBug; editor.mark(0);
    try {
      if (!(await pythonReady()) || !here(s)) return;
      say("Trying it on everybody…");
      S.good = {}; for (const p of AUDIENCE) S.good[p.name] = await run(S.working, [p.name, ...EXTRA]);
      const results = await runForEveryone(mine); if (!here(s)) return;
      const bad = results.find((r) => r.finding.kind !== "right"), f = bad?.finding;
      await tell((bad || results[0]).lines, { who: (bad || results[0]).id, finding: f || { kind: "right" } });
      if (!here(s)) return;
      if (editor.code !== mine) return say("You changed the code while it was talking.", "Test it again.");
      paddles(results);
      if (!bad) return say("It still tells the joke right.", "Break it a bit more.");
      if (f.kind === "crash" || f.kind === "blocked") { if (f.line) editor.mark(f.line); return say("That stops Python, so it's too easy.", "Python would point at the line. Make a bug that runs."); }
      if (f.kind === "endless" || f.kind === "unfinished") return say("That one never ends.", "Nobody could hear the joke. Make a bug that finishes.");
      shareIt(mine);
    } finally { S.busy = false; }
  }
}
function shareIt(code) {
  const s = S; S.pull = null;
  const link = `${location.href.split("#")[0]}#hunt=${pack({ ...draft, c: code })}`;
  say("Sneaky! It runs, and it's wrong.", "Send this to a friend and see if they catch it.");
  const field = h("input", { value: link, readOnly: true, onfocus: (e) => e.target.select() }), cp = btn("Copy link", () => copy(link, cp), "btn main");
  fill(h("div", { className: "share" }, h("label", {}, "Your bug hunt", field), h("p", { textContent: "The joke and the broken code are inside the link. Nothing is saved anywhere else." })),
    [btn("Keep editing", () => here(s) && breakIt(code)), h("a", { className: "btn", href: link, target: "_blank", rel: "noopener", textContent: "Try it" }), cp]);
  $("ask").focus({ preventScroll: true });
}

/* ---------- the frame around it ---------- */

function drawJars() {
  $("jars").replaceChildren(...HUNTS.map((x, i) => {
    const a = h("a", { className: "jar" + (caught.has(x.id) ? " caught" : ""), href: `#${x.id}`, "aria-label": caught.has(x.id) ? `${x.bug}, caught` : `Bug ${i + 1}` });
    a.dataset.id = x.id; if (S.id === x.id) a.setAttribute("aria-current", "true");
    a.innerHTML = `<svg viewBox="0 0 40 47" aria-hidden="true"><path class="glass" d="M8 9h24q6 5 6 12v19q0 6-6 6H8q-6 0-6-6V21q0-7 6-12z"/><rect class="lid" x="7" y="1" width="26" height="8" rx="3"/></svg><span class="in">${bug(x.look)}</span><span class="n">${i + 1}</span>`;
    a.onclick = () => { if (location.hash === `#${x.id}` || (!location.hash && S.id === x.id)) route(); };
    return h("li", {}, a);
  }));
}
function drawSeats() {
  for (const p of [...AUDIENCE, { id: "you", name: "you", label: "you" }]) {
    const b = h("button", { type: "button", className: "seat", ariaLabel: p.id === "you" ? "Sit down and type a name yourself" : `Tell it to ${p.label === "The ghost" ? "the ghost, whose name is blank" : p.label}`, onclick: () => tellOne(p.id) });
    b.innerHTML = PEOPLE[p.id]; b.dataset.id = p.id; b.dataset.mood = "calm";
    const tag = h("span", { className: "tag", textContent: p.name }); tag.dataset.name = p.name;
    b.prepend(h("span", { className: "paddle", "aria-hidden": "true" })); b.append(tag); $("seats").append(b);
  }
}
function teacher() {
  const d = $("lesson"), base = location.href.split("#")[0];
  const row = (x) => { const b = btn("Copy link", () => copy(`${base}#${x.id}`, b), "btn", { ariaLabel: `Copy link to ${x.bug}` }); return h("li", {}, h("span", { textContent: `${x.bug}: ${{ blurter: "line order", curly: "f-strings", same: "variables and quotes", gluey: "joining text", giggler: "repeating text" }[x.id]}` }), b); };
  d.replaceChildren(h("h2", { id: "lessonTitle", textContent: "A two-minute round" }),
    h("ol", { className: "round" }, ...["Share your screen. The machine tells the joke wrong.", "Everybody types A, B or C in the chat.", "One child finds the line, changes it and runs it.", "Another child explains how they knew."].map((t) => h("li", { textContent: t }))),
    h("h3", { textContent: "One link per bug" }), h("ul", { className: "links" }, ...HUNTS.map(row)),
    h("p", {}, "The six steps come from ", h("a", { href: "https://www.kidslearnai.ca/blog/teach-kids-to-debug-python", target: "_blank", rel: "noopener", textContent: "Kids Learn AI's debugging article" }), ". The listeners follow its advice on testing names: a short one, a hyphenated one and a blank one."),
    h("p", { textContent: "Real Python runs inside this page, and what it prints decides whether a fix works. No sign-up. Nothing a child types is saved or sent." }),
    btn("Close", () => d.close(), "btn main"));
  d.showModal();
}

function route() {
  const hash = location.hash.slice(1);
  if ($("lesson").open) $("lesson").close();
  if (hash === "make") return make();
  if (hash.startsWith("hunt=")) {
    const got = unpack(hash.slice(5));
    if (got) return startHunt({ ...OWN, id: "own", own: true, setup: got.q, punch: got.a, code: got.c, working: workingProgram(got.q, got.a) });
    startHunt(HUNTS[0]);
    return say("That link is broken in the wrong way.", "Here's one of ours.");
  }
  startHunt(HUNTS.find((x) => x.id === hash) || HUNTS[0]);
}

drawSeats();
$("bubble").onclick = (e) => { if (!e.target.closest("form")) skip = true; };
$("teach").onclick = teacher;
$("sound").onclick = (e) => { const on = sound.toggle(); e.target.textContent = `Sound is ${on ? "on" : "off"}`; e.target.setAttribute("aria-pressed", on); };
addEventListener("hashchange", route);
addEventListener("pointermove", (e) => machine.lookAt(e.clientX, e.clientY), { passive: true });
const begin = () => { route(); setTimeout(() => { loadEditor(); wake().catch(() => {}); }, 60); };
document.fonts.ready.then(() => { if (!document.hidden) return begin(); document.addEventListener("visibilitychange", begin, { once: true }); });
