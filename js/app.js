import { HUNTS, AUDIENCE, OWN, JARS, workingProgram } from "./hunts.js";
import { BAKED } from "./baked.js";
import { judgeAll, judgeOne, shouldHear, diffLines } from "./checker.js";
import { digest, readRun, clean } from "./output.js";
import { run, wake, cancel } from "./runner.js";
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
const POSE = { early: "oops", curly: "curly", literal: "literal", glued: "glued", flood: "flood", crash: "crash", blocked: "puzzled", stopped: "endless", right: "happy" };
const EXTRA = Array(10).fill("I don't know!");
const STAGE_SECONDS = 11; // the longest any one telling may take, whatever the program printed

const caught = new Set();
let S = null; // what's on screen: a hunt, the maker or the jars

/* ---------- turns ----------
   Everything that takes time (a telling, a run, a win) belongs to a turn. Starting something else, an
   edit, Reset or a new page ends the turn, and whatever was still pending stops there. */

let turn = 0;
function interrupt() {
  turn++; cancel(); skip = false;
  belly.classList.remove("talking"); stage.classList.remove("talking");
  if (S) S.running = false;
}
function newTurn() { interrupt(); const mine = turn; return () => mine === turn; }
/** Keep the buttons for this step in sight, with as much of the show above them as fits. */
const settle = () => requestAnimationFrame(() => { const last = controls.getBoundingClientRect().bottom + scrollY; scrollTo({ top: Math.max(0, last - innerHeight + 6), behavior: calm() ? "auto" : "smooth" }); });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- small pieces ---------- */

let skip = false;
/** The page's own voice. The heading takes only our words; a program's words go in the hint, through theirs(). */
function say(ask, hint = "") { $("ask").textContent = ask; $("hint").replaceChildren(...[hint].flat()); }
/** Words that came out of a program or a link. They always look quoted, and in a guest joke they say so. */
const theirs = (text, tag = "span") => h(tag, { className: "theirs", dir: "auto", textContent: clip(clean(String(text)), tag === "span" ? 110 : 600) });
const clip = (t, max) => (t.length > max ? t.slice(0, max - 1) + "…" : t);
const announce = (t) => { $("status").textContent = ""; setTimeout(() => ($("status").textContent = t), 60); };
const btn = (text, onclick, cls = "btn", extra = {}) => h("button", { type: "button", className: cls, textContent: text, onclick, ...extra });
const link = (text, href, cls = "btn main") => h("a", { className: cls, href, textContent: text });
function setStep(name) {
  const at = STEPS.indexOf(name);
  $("steps").replaceChildren(...STEPS.map((s, i) => {
    const li = h("li", { textContent: s, className: i < at ? "done" : "" });
    if (i === at) li.setAttribute("aria-current", "step");
    return li;
  }));
  S.step = name; document.body.dataset.step = name;
}
const open = (yes) => $("hatch").classList.toggle("open", yes);
function fill(node, buttons = []) { $("code").hidden = true; work.hidden = false; work.replaceChildren(...(node ? [node] : [])); controls.replaceChildren(...buttons.filter(Boolean)); }
const seat = (id) => $("seats").querySelector(`[data-id="${id}"]`);
const mood = (m, id) => $("seats").querySelectorAll(".seat").forEach((s) => { if ((!id || s.dataset.id === id) && s.dataset.id !== "you") s.dataset.mood = m; });
const clearPaddles = () => $("seats").querySelectorAll(".seat").forEach((s) => delete s.dataset.paddle);
const stamp = (on) => $("seats").querySelectorAll(".seat:not([data-id=you]) .tag").forEach((t) => { t.classList.toggle("stamped", on); t.textContent = on ? "name" : t.dataset.name; });
const wave = (id) => { const s = seat(id); s.classList.add("talk"); setTimeout(() => s.classList.remove("talk"), 450); };
/** Whose words are these? A homemade joke wears its label the whole time. */
function guest(on) { $("guest").hidden = !on; document.body.classList.toggle("guest", on); machine.sign(on ? "Guest Joke" : "Joke Machine"); }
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

/** How a line from js/output.js is written down. */
const shown = (l) => (l.ha > 20 ? `hahahahahahahahahahahahahaha… ${l.ha.toLocaleString("en-CA")} ha's` : clip(l.text, 280));
const ACTED = new Set(["curly", "literal", "glued"]);
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The machine says these lines out loud. Everything it does follows what Python printed. */
async function tell(lines, alive, { who = "bo", finding = {}, from = 0, quick = false } = {}) {
  skip = false;
  if (!from) {
    if (flood.count && finding.kind !== "flood") { machine.act("rest"); await flood.slurp(machine.mouthPoint(stage)); if (!alive()) return false; }
    flood.clear(); said.replaceChildren(); stamp(false); mood("calm");
  }
  said.classList.remove("solo");
  belly.classList.add("talking"); stage.classList.add("talking");
  const rest = lines.slice(from), letter = quick ? 9 : 25, gap = quick ? 110 : 300;
  // A long program talks faster, so the whole telling always fits its time on stage.
  const natural = rest.reduce((ms, l) => ms + (l.kind === "wait" ? l.s * 1000 : shown(l).length * letter * 1.1 + gap + 200), 2500);
  const speed = Math.min(1, (STAGE_SECONDS * 1000) / natural), end = performance.now() + STAGE_SECONDS * 1000;
  const sleep = (ms) => { if (performance.now() > end) skip = true; return skip ? null : pause((calm() ? Math.min(ms, 350) : ms) * speed); };
  let asked = false, answered = false, laughed = false, stamped = false;
  for (const line of rest) {
    if (!alive()) return false;
    if (line.kind === "wait") { machine.act("ask"); await sleep(line.s * 1000); continue; }
    const li = h("li", { className: line.kind }); li.dataset.from = line.from.join(" ");
    said.append(li);
    if (line.kind === "reply") {
      li.textContent = line.text || " ";
      if (!line.text) li.setAttribute("aria-label", "(typed nothing)");
      said.scrollTop = 1e6; wave(who); sound.pop();
      await sleep(quick ? 200 : 480); continue;
    }
    const n = line.ha, laugh = line.laugh;
    machine.act(laugh ? (finding.kind && finding.kind !== "right" ? "nervous" : "happy") : line.kind === "ask" ? "ask" : "tell");
    if (laugh) li.classList.add("laugh");
    if (n > 20) {
      machine.act("flood"); flood.pour(n, machine.mouthPoint(stage)); sound.laugh(n); mood("odd");
      for (let shown = 0; shown < n && !skip && !calm();) {
        shown = Math.min(n, shown + Math.max(1, Math.round(n / 40)));
        li.textContent = "ha".repeat(Math.min(shown, 14)) + `… ${shown.toLocaleString("en-CA")} ha's`; said.scrollTop = 1e6;
        await sleep(60); if (!alive()) return false;
      }
      li.textContent = shown(line); said.scrollTop = 1e6;
      await sleep(1500); if (!alive()) return false;
      mood("asleep"); laughed = true; continue;
    }
    const full = shown(line), chars = [...full];
    if (!calm()) for (let i = 0; i < chars.length && !skip; i++) {
      li.textContent += chars[i]; machine.say(chars[i]); sound.blip(chars[i]);
      if (i % 12 === 0) said.scrollTop = 1e6;
      await sleep(letter + (/[?!.,]/.test(chars[i]) ? 60 : 0)); if (!alive()) return false;
    }
    li.textContent = full; said.scrollTop = 1e6;
    // Act it out the moment it happens.
    const bit = finding.bit, at = bit && line.kind === "say" ? full.indexOf(bit) : -1;
    if (ACTED.has(finding.kind) && at >= 0) {
      li.replaceChildren(full.slice(0, at), h("mark", { className: finding.kind, textContent: bit }), full.slice(at + bit.length));
      machine.act(POSE[finding.kind]); sound.bad(); await sleep(260); if (!alive()) return false;
      if (finding.kind === "literal" && !stamped) { stamp(true); stamped = true; }
      if (finding.kind === "curly") { mood("look", "bo"); await sleep(500); if (!alive()) return false; }
      mood("odd"); await sleep(quick ? 300 : 900);
    } else if (S.punch && norm(line.text).includes(norm(S.punch)) && !asked && finding.kind === "early") {
      machine.act("oops"); sound.bad(); mood("odd"); answered = true; await sleep(quick ? 500 : 1200);
    } else if (laugh && finding.kind === "right") { sound.laugh(6); mood("laugh"); laughed = true; await sleep(500); }
    if (S.setup && norm(line.text).includes(norm(S.setup))) { asked = true; if (!answered) await sleep(quick ? 150 : 520); }
    await sleep(gap);
  }
  if (!alive()) return false;
  belly.classList.remove("talking"); stage.classList.remove("talking"); skip = false;
  if (finding.kind) {
    machine.act(POSE[finding.kind] || "puzzled");
    if (finding.kind === "right") { if (!laughed) mood("laugh"); }
    else if (finding.kind !== "flood") { mood("odd"); if (!ACTED.has(finding.kind) && finding.kind !== "early") sound.bad(); }
  } else if (!lines.at(-1)?.open) machine.act("rest");
  return true;
}
const spokenText = (lines) => clip(lines.filter((l) => l.kind !== "wait").map(shown).join(" "), 400);
const whoSaid = () => (S.own && !S.making ? "The guest joke said" : "The machine said");
const skipButton = () => btn("Skip", () => { skip = true; }, "plain");

/** What a listener reports: what was heard and what should have been, never how to fix it. */
function report(f, label) {
  const n = (f.n || 0).toLocaleString("en-CA");
  if (f.kind === "crash") return [`Python stopped${f.line ? ` at line ${f.line}` : ""}.`, ["Python’s message: ", f.message ? `${f.type}, ` : f.type, f.message ? theirs(f.message) : ""]];
  if (f.kind === "blocked") return ["This machine only runs beginner Python.", ["It doesn’t run ", theirs(f.message), f.line ? ` on line ${f.line}.` : ""]];
  if (f.kind === "broke") return ["Something went wrong while running that.", "Nothing was checked. Try running it again."];
  if (f.kind === "stopped") return [{
    text: `That would be a piece of text ${n} letters long.`, list: `That would be a list of ${n} things.`,
    number: "That number has more than 3,000 digits.", lines: `It said ${n} lines and still had more to say.`,
    letters: `It said ${n} letters and still had more to say.`, bits: `It said more than ${n} separate pieces.`,
    time: `It was still busy after ${f.n} seconds.`, stuck: `It was still busy after ${f.n} seconds.`,
    memory: "It wanted more memory than this machine has.",
    nap: `It wanted to sleep for more than ${n} seconds.`, questions: `It asked ${n} questions and wanted to ask more.`,
  }[f.why] || "It went on for too long.", "So I stopped it there. Which line made it do that?"];
  return [`${label}: “${f.say}”`, f.should ? [...(f.heard ? ["Heard ", theirs(f.heard.trim()), " and it "] : ["It "]), "should be ", theirs(f.should)] : ""];
}

async function pythonReady(alive) {
  const slow = setTimeout(() => { if (alive()) { machine.act("sleepy"); say("Waking Python up…", "The first time takes a moment."); } }, 300);
  try { await wake(); return alive(); }
  catch {
    if (alive()) {
      machine.act("crash"); say("Python didn't load.", "Nothing can be checked without it. Is the internet working?");
      controls.replaceChildren(btn("Try again", () => S.retry?.(), "btn main"));
    }
    return false;
  } finally { clearTimeout(slow); }
}

/** Run a program for all three listeners in one throwaway Python. Only its real output is judged. */
async function forEveryone(code) {
  const runs = await run(code, AUDIENCE.map((p) => [p.name, ...EXTRA]));
  if (!runs) return null;
  const people = AUDIENCE.map((p, i) => ({ ...p, run: runs[i] }));
  const findings = judgeAll(S, people);
  return people.map((p, i) => ({ ...p, finding: findings[i], lines: p.run?.lines ?? [] }));
}
const passed = (results) => results.length === AUDIENCE.length && results.every((r) => r.finding.kind === "right");
function paddles(results) {
  clearPaddles();
  for (const r of results) {
    if (r.finding.kind === "unheard") continue;
    const s = seat(r.id), ok = r.finding.kind === "right";
    s.dataset.paddle = ok ? "yes" : "no"; s.querySelector(".paddle").textContent = ok ? "✓" : "?!";
  }
}

/* ---------- a hunt ---------- */

function startHunt(hunt) {
  interrupt();
  S = { ...hunt, now: hunt.code, clue: 0, clueReady: true };
  document.title = `${hunt.own ? "A homemade bug" : hunt.bug} · Joke Machine Bug Hunt`;
  $("title").textContent = hunt.own ? "Somebody you know made this one." : "This joke machine has a bug. Find\u00a0it!";
  drawJars(); clearPaddles(); stamp(false); mood("calm"); flood.clear(); open(false); $("hatch").classList.remove("asking"); guest(!!hunt.own);
  S.retry = () => startHunt(hunt);
  hunt.own ? greetGuest() : read();
}

async function read() {
  const alive = newTurn(), recorded = readRun(BAKED[S.id]), { lines } = recorded;
  const finding = judgeAll(S, [{ name: "Bo", run: recorded }])[0];
  setStep("Read"); fill(null, [skipButton()]); say("Listen to this one.");
  S.heard = { lines, who: "bo", finding };
  if (!(await tell(lines, alive, { finding }))) return;
  announce(`${whoSaid()}: ${spokenText(lines)}`);
  predict();
}

/** A homemade joke says nothing and runs nothing until somebody chooses to play it. */
function greetGuest() {
  $("steps").replaceChildren(); S.step = ""; document.body.dataset.step = "";
  said.replaceChildren(h("li", { className: "say", textContent: "A friend or classmate made this joke and broke it on purpose." }));
  machine.act("ask"); fill(null);
  say("Ready to play it?", "The words in it are theirs, not ours.");
  const play = () => readOwn(), no = link("Hunt one of ours", "#blurter", "btn");
  const peek = btn("Look inside first", () => {
    open(true); say("Here's everything in the link.", "Nothing has been run yet.");
    fill(h("dl", { className: "inside" }, h("dt", { textContent: "Question" }), h("dd", {}, theirs(S.setup, "div")), h("dt", { textContent: "Answer" }), h("dd", {}, theirs(S.punch, "div")),
      h("dt", { textContent: "Broken code" }), h("dd", {}, h("pre", { className: "theirs", textContent: S.code }))), [no, btn("Play it", play, "btn main")]);
    $("ask").focus({ preventScroll: true });
  });
  controls.replaceChildren(no, peek, btn("Play it", play, "btn main"));
}

async function readOwn() {
  const alive = newTurn();
  open(false); fill(null, [skipButton()]); setStep("Read"); S.retry = readOwn;
  if (!(await pythonReady(alive))) return;
  say("Listen to this one."); controls.replaceChildren(skipButton());
  let results;
  try { results = await forEveryone(S.code); } catch { return void pythonFailed(alive); }
  if (!results || !alive()) return;
  const bad = results.find((x) => !["right", "unheard"].includes(x.finding.kind));
  const ours = [link("Hunt one of ours", "#blurter")];
  if (!bad) { say("This joke already works.", "There's no bug in this link to catch."); controls.replaceChildren(...ours); return void tell(results[0].lines, alive, { finding: { kind: "right" } }); }
  if (["crash", "blocked", "stopped", "broke"].includes(bad.finding.kind)) { machine.act(POSE[bad.finding.kind] || "puzzled"); say("This one isn't a fair hunt.", report(bad.finding)[0]); controls.replaceChildren(...ours); return; }
  S.heard = { lines: bad.lines, who: bad.id, finding: bad.finding };
  if (!(await tell(bad.lines, alive, { who: bad.id, finding: bad.finding }))) return;
  const right = { t: shouldHear(S, bad.name).join("\n"), ok: true };
  const wrong = { t: bad.lines.filter((l) => l.kind === "say").slice(0, 6).map(shown).join("\n"), no: "That's what it just said." };
  S.predict = { ask: `What was ${bad.label.replace("The", "the")} supposed to hear?`, options: S.code.length % 2 ? [right, wrong] : [wrong, right], long: true };
  predict();
}

function predict() {
  const s = S;
  setStep("Predict"); open(false); $("hatch").classList.add("asking");
  say(S.predict.ask);
  const list = h("div", { className: "options" + (S.predict.long ? " long" : "") });
  S.predict.options.forEach((o, i) => {
    const b = btn("", async () => {
      if (b.classList.contains("no")) return;
      if (!o.ok) { b.classList.add("no"); say(S.predict.ask, o.no); announce(o.no); if (!stage.classList.contains("talking")) machine.act("puzzled"); return; }
      b.classList.add("yes"); sound.pop(); machine.hop(); list.inert = true;
      await pause(420);
      if (S === s && s.step === "Predict") isolate();
    }, "opt");
    b.append(h("b", { textContent: "ABC"[i] }), S.predict.long ? theirs(o.t, "div") : h("span", { textContent: o.t }));
    list.append(b);
  });
  fill(list, [btn("Play it again", () => { clearPaddles(); tell(S.heard.lines, newTurn(), S.heard); }, "plain")]); settle();
}

async function isolate() {
  const s = S;
  if (!(await loadEditor()) || S !== s) return;
  interrupt(); setStep("Isolate"); open(true); clearPaddles();
  flood.slurp(machine.mouthPoint(stage)); drawAll(S.heard.lines); machine.act("rest"); mood("calm");
  say("Which line did that?", "Tap a line to hear what it said.");
  $("ask").focus({ preventScroll: true });
  const list = h("div", { className: "lines", role: "group", "aria-label": "The program, line by line" });
  S.code.split("\n").forEach((text, i) => {
    const n = i + 1;
    const b = h("button", { type: "button", className: "line", "aria-pressed": "false", onclick: () => {
      if (stage.classList.contains("talking") || said.querySelector(".typing")) { interrupt(); drawAll(S.heard.lines); }
      list.querySelectorAll(".line").forEach((x) => x.setAttribute("aria-pressed", x === b));
      const words = light(n);
      machine.act(words ? "tell" : "puzzled"); if (words) { machine.say("a"); sound.pop(); }
      say(words ? `Line ${n} said this:` : `Line ${n} didn't say anything.`, words ? theirs(words) : "");
      announce(`${$("ask").textContent} ${words}`);
      controls.replaceChildren(btn(`Blame line ${n}`, (e) => S === s && change(n, e.detail === 0), "btn main")); settle();
    } }, h("i", { textContent: n }), h("span", {}, lib.paintLine(text)));
    list.append(b);
  });
  fill(list, []); settle();
}
/** Put a finished telling back in the bubble without acting it out. */
function drawAll(lines) {
  stamp(false); said.classList.remove("solo");
  said.replaceChildren(...lines.filter((l) => l.kind !== "wait").map((l) => { const li = h("li", { className: l.laugh && l.kind === "say" ? "say laugh" : l.kind, textContent: shown(l) || " " }); li.dataset.from = l.from.join(" "); return li; }));
}
function light(n) {
  const words = [];
  said.classList.toggle("solo", !!n);
  for (const li of said.children) { const on = !!n && (li.dataset.from || "").split(" ").includes(String(n)); li.classList.toggle("lit", on); if (on && !li.classList.contains("reply")) words.push(li.textContent.trim()); }
  if (n && !words.length) said.classList.remove("solo");
  return clip(words.join(" "), 280);
}

/* ---------- changing and running ---------- */

// The editor is big, so it loads while the first joke is already playing.
let editor, lib = null, filling = false;
async function loadEditor() {
  if (lib) return true;
  try { const m = await import("./editor.js"); if (!lib) { lib = m; m.mountColors(); } return true; }
  catch { say("Part of this page didn't load.", "Check the internet, then reload the page."); return false; }
}
function useEditor(text, line) {
  editor ??= lib.createEditor($("code"), { onRun: () => S.pull?.(), onEdit: () => { if (!filling) S?.edited?.(); } });
  work.hidden = true; work.replaceChildren(); $("code").hidden = false;
  setCode(text, line);
}
function setCode(text, line) { filling = true; editor.set(text, line); filling = false; S.now = text; }
const mover = () => h("span", { className: "mover", role: "group", "aria-label": "Move the line you're on" }, h("em", { textContent: "Move line" }), btn("↑", () => editor.move(true), "btn", { ariaLabel: "Move line up" }), btn("↓", () => editor.move(false), "btn", { ariaLabel: "Move line down" }));

/** The Run button is the way out too: while a program is on stage it says Skip. */
function runButton() {
  const b = $("run"); if (!b) return;
  b.textContent = S.running === "talking" ? "Skip" : S.running ? "Stop" : b.dataset.idle;
}
const pressRun = (go) => () => { if (S.running === "talking") skip = true; else if (S.running) { interrupt(); machine.act("rest"); runButton(); setBack(); say("Stopped.", "Change something, or run it again."); } else go(); };
const setBack = () => { if (!S.making) setStep("Change"); };

/** Any edit throws away results that were still on their way. */
function edited() {
  S.now = editor.code; clearPaddles();
  if (!S.running && !stage.classList.contains("talking") && !said.querySelector(".typing")) return;
  interrupt(); machine.act("nervous"); mood("calm"); stamp(false); runButton(); setBack();
  say("You changed the code.", "Run it to hear what it says now.");
}

function change(line, byKeyboard) {
  interrupt(); setStep("Change"); light(0); machine.act("nervous"); open(true); mood("calm");
  controls.replaceChildren(); S.edited = edited; S.pull = pressRun(pull); useEditor(S.now, line);
  say(`You blame line ${line}. Change one thing, then run it.`);
  const reset = () => { interrupt(); setCode(S.code, line); S.ran = S.said = null; clearPaddles(); flood.clear(); stamp(false); mood("calm"); machine.act("nervous"); drawAll(S.first ?? S.heard.lines); setStep("Change"); runButton(); say("Back to the broken one.", "Change one thing, then run it."); };
  S.first = S.heard.lines;
  controls.replaceChildren(mover(), btn("Clue", clue, "btn", { id: "clue" }), btn("Reset", reset), btn("Run", S.pull, "btn main", { id: "run" }));
  $("run").dataset.idle = "Run";
  if (byKeyboard || matchMedia("(hover: hover)").matches) editor.focus(); else $("ask").focus({ preventScroll: true });
  settle();
}
function clue() {
  if (S.running) return;
  if (S.clue >= S.clues.length) return say("That's every clue I have.", "Ask somebody to read the code out loud to you, one line at a time.");
  if (!S.clueReady) return say("Test that clue first.", "Run something, then I'll have another one.");
  say(S.clues[S.clue++], `Clue ${S.clue} of ${S.clues.length}`);
  S.clueReady = false; announce($("ask").textContent); machine.act("ask");
}
/** Python itself broke, not the program. */
function pythonFailed(alive) {
  if (!alive()) return;
  interrupt(); machine.act("crash"); runButton(); setBack();
  say("Python stopped working.", "Nothing was checked. Try once more.");
  if (!$("run")) controls.replaceChildren(btn("Try again", () => S.retry?.(), "btn main"));
}

async function pull() {
  const alive = newTurn(), s = S, code = editor.code, before = S.ran ?? S.code;
  S.retry = () => { change(1); pull(); };
  S.running = "thinking"; runButton(); editor.mark(0); clearPaddles();
  if (!(await pythonReady(alive))) { if (alive()) S.running = false; return; }
  setStep("Run"); say("Running it for everybody…"); machine.hop();
  let results;
  try { results = await forEveryone(code); } catch { return pythonFailed(alive); }
  if (!results || !alive()) return;
  const win = passed(results), first = win ? results[0] : results.find((r) => !["right", "unheard"].includes(r.finding.kind));
  S.heard = { lines: first.lines, who: first.id, finding: first.finding };
  S.running = "talking"; runButton();
  if (!(await tell(first.lines, alive, { who: first.id, finding: first.finding, quick: !win && !!S.ran }))) return;
  paddles(results); S.clueReady = true;
  if (!win) {
    S.running = false; runButton(); setStep("Change"); S.ran = code;
    const [ask, hint] = report(first.finding, first.label);
    if (first.finding.line) editor.mark(first.finding.line);
    const size = diffLines(before, code).size, okay = results.filter((r) => r.finding.kind === "right"), now = spokenText(first.lines);
    say(ask, code === before ? "You didn't change anything yet." : size > 1 && !hint ? `You changed ${size} lines at once. Which one did it?` : hint || (S.said === now ? "It said exactly the same thing as before." : okay.length ? `${okay.map((r, i) => (i ? r.label.replace("The", "the") : r.label)).join(" and ")} heard nothing wrong. Why?` : "Not yet. What did that tell you?"));
    S.said = now; settle();
    announce(`${whoSaid()}: ${now} ${ask} ${$("hint").textContent}`);
    return;
  }
  // Everybody else gets their own greeting too, so all three checks can be seen.
  for (const r of [...results.slice(1), results[0]]) {
    if (!skip) await pause(calm() ? 0 : 420);
    if (!alive()) return;
    drawAll(r.lines); machine.hop(160); wave(r.id);
  }
  S.running = false;
  if (S === s) caughtIt(code);
}

function caughtIt(code) {
  const s = S, d = diffLines(S.code, code);
  interrupt(); setStep("Explain"); S.pull = S.edited = null;
  stage.classList.remove("party"); void stage.offsetWidth; stage.classList.add("party"); setTimeout(() => stage.classList.remove("party"), 3200);
  flood.confetti(); sound.good(); machine.act("happy"); mood("laugh");
  if (!S.own) { flyToJar(S); caught.add(S.id); }
  say("Everybody got the joke!", "How did you know which line it was?");
  announce(`Fixed. All three listeners heard the joke the right way. You caught ${S.bug}.`);
  const one = d.gone.length === 1 && d.fresh.length === 1, was = d.gone[0]?.t.trim(), is = d.fresh[0]?.t.trim();
  const words = one && was === is ? `Moved line ${d.gone[0].n} to line ${d.fresh[0].n}.` : null;
  const line = h("p", { className: "change" }, h("strong", { textContent: `${S.bug}, caught! ` }));
  if (words) line.append(words);
  else if (S.own) line.append(d.gone.length || d.fresh.length ? `You changed line ${(d.gone[0] ?? d.fresh[0]).n}${d.size > 1 ? " and more" : ""}.` : "");
  else if (one) line.append(h("br"), h("code", { textContent: was }), " became ", h("code", { textContent: is }));
  else line.append(`You changed ${d.size} lines.`);
  const box = h("textarea", { id: "why", rows: 2, maxLength: 300, placeholder: "I knew because…" });
  const card = h("div", { className: "caught-card" });
  card.innerHTML = bug(S.look); card.append(line, h("label", { htmlFor: "why", textContent: "Say it out loud, or write it here:" }), box);
  const summary = () => [`I caught ${s.bug} in the Joke Machine!`, `What I changed: ${words || (s.own ? "one of their lines" : one ? `${was}  →  ${is}` : `${d.size} lines`)}`, box.value.trim() && `How I knew: ${box.value.trim()}`].filter(Boolean).join("\n");
  const label = S.label && btn("Read the jar", () => { card.append(h("p", { className: "jar-label", textContent: s.label })); label.remove(); card.lastChild.scrollIntoView({ block: "nearest" }); }, "btn");
  const cp = btn("Copy for class chat", () => copy(summary(), cp));
  const next = HUNTS.find((x) => !caught.has(x.id));
  fill(card, [cp, label, S.own ? link("Break it yourself", "#make") : next ? link("Next bug", `#${next.id}`) : link("See all five jars", "#jars")]); settle();
  $("ask").focus({ preventScroll: true });
}

function flyToJar(s) {
  const jar = document.querySelector(`.jar[data-id="${s.id}"]`), to = jar.getBoundingClientRect(), m = machine.mouthPoint(document.body);
  const land = () => { const j = document.querySelector(`.jar[data-id="${s.id}"]`); j?.classList.add("caught"); j?.setAttribute("aria-label", `${s.bug}, caught`); };
  if (calm()) return land();
  const f = h("div", { className: "flying", "aria-hidden": "true" }); f.innerHTML = bug(s.look); document.body.append(f);
  const body = document.body.getBoundingClientRect(), x = m.x + body.left - 40, y = m.y + body.top - 40, ex = to.left + to.width / 2 - 40, ey = to.top + to.height / 2 - 36;
  f.animate([{ transform: `translate(${x}px,${y}px) scale(.2)` }, { transform: `translate(${x + 60}px,${y - 70}px) scale(1.7) rotate(-20deg)`, offset: 0.35 }, { transform: `translate(${x + 60}px,${y - 60}px) scale(1.7) rotate(16deg)`, offset: 0.55 }, { transform: `translate(${ex}px,${ey}px) scale(.42) rotate(360deg)` }], { duration: 1700, easing: "ease-in-out" }).finished.then(() => { f.remove(); land(); }, land);
}

/* ---------- telling it to one listener ---------- */

async function tellOne(id) {
  // During the first telling, a run or the jars, the audience only waves: nothing gets interrupted.
  if (!["Predict", "Isolate", "Change", "Explain"].includes(S.step) && !S.making || S.running || S.jars || S.making && !S.setup) { if (id !== "you") { wave(id); sound.pop(); } return; }
  const alive = newTurn(), code = S.now, p = AUDIENCE.find((x) => x.id === id), back = [$("ask").textContent, [...$("hint").childNodes]];
  const stop = (f, who) => { if (["crash", "blocked", "stopped", "broke"].includes(f.kind)) say(...report(f, who)); };
  S.retry = () => {};
  clearPaddles();
  if (!(await pythonReady(alive))) return;
  say(...back);
  try {
    if (p) {
      const r = (await forEveryone(code))?.find((x) => x.id === id);
      if (!r || !alive()) return;
      if (r.finding.kind === "unheard") return say("It never got as far as this listener.", "Run it to see why.");
      S.heard = { lines: r.lines, who: id, finding: r.finding };
      if (!(await tell(r.lines, alive, S.heard))) return;
      paddles([r]); announce(`${whoSaid()}: ${spokenText(r.lines)}`); stop(r.finding, p.label);
      return;
    }
    // The empty chair: a real input(), answered by whoever is at the keyboard.
    const answers = []; let from = 0;
    for (;;) {
      const [r] = (await run(code, [answers])) ?? [];
      if (!r || !alive()) return;
      const { lines } = r, asking = r.status === "asking";
      if (!(await tell(lines, alive, { who: "you", from, finding: {} }))) return;
      if (!asking) {
        const f = judgeOne(S, r, answers[0] ?? "", AUDIENCE.map((a) => a.name).filter(Boolean));
        machine.act(POSE[f.kind] || "rest"); if (f.kind === "literal") stamp(true);
        S.heard = { lines, who: "you", finding: {} };
        announce(`${whoSaid()}: ${spokenText(lines)}`); return stop(f, "You");
      }
      from = lines.length;
      const answer = await askHere();
      if (answer === null || !alive()) return;
      answers.push(answer);
    }
  } catch { if (alive()) { machine.act("crash"); say("Python stopped working.", "Nothing was checked. Try once more."); } }
}
function askHere() {
  return new Promise((resolve) => {
    const input = h("input", { type: "text", maxLength: 40, autocomplete: "off", ariaLabel: "Your answer", placeholder: "any made-up name" });
    const li = h("li", { className: "typing" }, h("form", { onsubmit: (e) => { e.preventDefault(); resolve(input.value); li.remove(); } }, input, h("button", { className: "btn main", textContent: "Enter", style: "margin:0;font-size:1rem" })));
    said.append(li); said.scrollTop = 1e6; input.focus({ preventScroll: true });
    new MutationObserver((_, o) => { if (!li.isConnected) { o.disconnect(); resolve(null); } }).observe(said, { childList: true });
  });
}

/* ---------- break it yourself ---------- */

let draft = { q: "What do you call a cow with no legs?", a: "Ground beef!" };
function make() {
  interrupt();
  S = { making: true, own: true, setup: "", punch: "", step: "", now: "" };
  const s = S;
  document.title = "Break it yourself · Joke Machine Bug Hunt"; document.body.dataset.step = "";
  $("title").textContent = "Your turn to be the bug.";
  flood.clear(); said.classList.remove("solo"); said.replaceChildren(h("li", { textContent: "Please be gentle." })); clearPaddles(); stamp(false); mood("calm"); drawJars(); guest(false);
  $("hatch").classList.remove("asking"); $("steps").replaceChildren(); machine.act("nervous"); open(true);
  say("First, give the machine a joke.");
  const q = h("input", { value: draft.q, maxLength: MAX.q, autocomplete: "off" }), a = h("input", { value: draft.a, maxLength: MAX.a, autocomplete: "off" });
  const go = () => {
    if (!q.value.trim() || !a.value.trim()) { say("A joke needs both halves.", "Write a question and an answer."); return (q.value.trim() ? a : q).focus(); }
    draft = { q: q.value.trim(), a: a.value.trim() };
    if (S === s) breakIt();
  };
  const form = h("form", { className: "fields", onsubmit: (e) => { e.preventDefault(); go(); } }, h("label", {}, "Question", q), h("label", {}, "Answer", a), h("p", { textContent: "Leave out real names. Anyone who gets your link can read the joke." }), h("button", { hidden: true }));
  fill(form, [btn("Now break it", go, "btn main")]);
  $("ask").focus({ preventScroll: true });
}

async function breakIt(broken) {
  const s = S;
  if (!(await loadEditor()) || S !== s) return;
  interrupt(); S.setup = draft.q; S.punch = draft.a; S.working = workingProgram(draft.q, draft.a);
  controls.replaceChildren(); S.edited = edited; S.pull = pressRun(testBug); useEditor(broken || S.working, 2);
  say("This one works. Break it!", "Swap two lines. Lose an f. Squash two words. Change a number.");
  controls.replaceChildren(mover(), btn("Fix it again", () => { interrupt(); runButton(); clearPaddles(); setCode(S.working, 2); say("This one works. Break it!"); }), btn("Change the joke", make), btn("Test my bug", S.pull, "btn main", { id: "run" }));
  $("run").dataset.idle = "Test my bug"; settle();
  async function testBug() {
    const alive = newTurn(), mine = editor.code;
    S.running = "thinking"; runButton(); S.retry = () => { breakIt(mine).then(testBug); }; editor.mark(0); clearPaddles();
    if (!(await pythonReady(alive))) { if (alive()) S.running = false; return; }
    say("Trying it on everybody…");
    let results;
    try { results = await forEveryone(mine); } catch { return pythonFailed(alive); }
    if (!results || !alive()) return;
    const works = passed(results), r = works ? results[0] : results.find((x) => !["right", "unheard"].includes(x.finding.kind)), f = r.finding;
    S.running = "talking"; runButton();
    if (!(await tell(r.lines, alive, { who: r.id, finding: f }))) return;
    S.running = false; runButton(); paddles(results);
    if (works) return say("It still tells the joke right.", "Break it a bit more.");
    if (f.line) editor.mark(f.line);
    if (f.kind === "crash") return say("That stops Python, so it's too easy.", "Python would point at the line. Make a bug that runs.");
    if (["blocked", "stopped", "broke"].includes(f.kind)) return say(report(f)[0], f.kind === "blocked" ? report(f)[1] : "Make a bug that finishes, so your friend can hear it.");
    shareIt(mine);
  }
}
function shareIt(broken) {
  const s = S; S.pull = S.edited = null;
  const url = `${location.href.split("#")[0]}#hunt=${pack({ ...draft, c: broken })}`;
  say("Sneaky! It runs, and it's wrong.", "Send this to a friend and see if they catch it.");
  const field = h("input", { value: url, readOnly: true, onfocus: (e) => e.target.select() }), cp = btn("Copy link", () => copy(url, cp), "btn main");
  fill(h("div", { className: "share" }, h("label", {}, "Your bug hunt", field), h("p", { textContent: "The joke and the broken code are inside the link, so anyone who gets it can read them. Nothing is saved anywhere else." })),
    [btn("Keep editing", () => S === s && breakIt(broken)), h("a", { className: "btn", href: url, target: "_blank", rel: "noopener", textContent: "Try it" }), cp]);
  $("ask").focus({ preventScroll: true });
}

/* ---------- all five jars ---------- */

async function jars() {
  interrupt();
  S = { jars: true, step: "", setup: "", punch: "", now: "" };
  document.title = "All five bugs · Joke Machine Bug Hunt"; document.body.dataset.step = "Jars";
  $("title").textContent = "The Joke Machine is bug-free. Thank you!";
  drawJars(); clearPaddles(); guest(false); $("hatch").classList.remove("asking"); $("steps").replaceChildren(); open(true);
  const party = () => { stage.classList.remove("party"); void stage.offsetWidth; stage.classList.add("party"); setTimeout(() => stage.classList.remove("party"), 3200); flood.confetti(); };
  const shelf = h("ul", { className: "shelf" }, ...HUNTS.map((x) => {
    const b = h("button", { type: "button", className: "big-jar", "aria-label": `Tap on ${x.bug}'s jar`, onclick: () => knock(x, b) });
    b.innerHTML = `${jarShape}<span class="in">${bug(x.look)}</span>`;
    return h("li", {}, b, h("b", { textContent: x.bug }));
  }));
  say("You caught all five bugs!", "Tap a jar. They haven't learned a thing.");
  fill(shelf, [btn("Catch them again", () => { caught.clear(); location.hash = "#blurter"; }), link("Break it yourself", "#make")]);
  $("ask").focus({ preventScroll: true });
  announce("You caught all five bugs. Tap a jar to hear the bug inside.");
  async function knock(x, b) {
    const alive = newTurn(), j = JARS[x.id], text = j.lines.join("\n");
    b.classList.remove("knocked"); void b.offsetWidth; b.classList.add("knocked"); sound.pop();
    const kind = { blurter: "early", curly: "curly", same: "literal", gluey: "glued", giggler: "flood" }[x.id];
    S.setup = j.lines[1] ?? ""; S.punch = j.lines[1] ? j.lines[0] : "";
    await tell(digest([{ k: "say", t: text, line: 0 }]).lines, alive, { finding: { kind, bit: { curly: "{whoever_you_are}", same: "name", gluey: "Pleaseopenthelid" }[x.id] } });
  }
  // One last joke, told right.
  const alive = newTurn(); party(); sound.good();
  S.setup = "Who caught all five bugs?"; S.punch = "You did!";
  if (!(await tell(digest([{ k: "say", t: "Who caught all five bugs?\nYou did!\nhahaha", line: 0 }]).lines, alive, { finding: { kind: "right" } }))) return;
  party(); machine.act("happy"); mood("laugh");
}

/* ---------- the frame around it ---------- */

const jarShape = `<svg viewBox="0 0 40 47" aria-hidden="true"><path class="glass" d="M8 9h24q6 5 6 12v19q0 6-6 6H8q-6 0-6-6V21q0-7 6-12z"/><rect class="lid" x="7" y="1" width="26" height="8" rx="3"/></svg>`;
function drawJars() {
  $("jars").replaceChildren(...HUNTS.map((x, i) => {
    const a = h("a", { className: "jar" + (caught.has(x.id) ? " caught" : ""), href: `#${x.id}`, "aria-label": caught.has(x.id) ? `${x.bug}, caught` : `Bug ${i + 1}` });
    a.dataset.id = x.id; if (S.id === x.id) a.setAttribute("aria-current", "true");
    a.innerHTML = `${jarShape}<span class="in">${bug(x.look)}</span><span class="n">${i + 1}</span>`;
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
    h("h3", { textContent: "Homemade hunts" }),
    h("p", { textContent: "In “Break it yourself”, a child's joke and code travel inside the link, and anyone with the link can read them. A homemade hunt says nothing until you press Play it. Press “Look inside first” before you share your screen: nobody has checked the words." }),
    btn("Close", () => d.close(), "btn main"));
  d.showModal();
}

function route() {
  const hash = location.hash.slice(1);
  if ($("lesson").open) $("lesson").close();
  if (hash === "make") return make();
  if (hash === "jars" && caught.size === HUNTS.length) return jars();
  if (hash.startsWith("hunt=")) {
    const got = unpack(hash.slice(5));
    if (got) return startHunt({ ...OWN, id: "own", setup: got.q, punch: got.a, code: got.c, working: workingProgram(got.q, got.a) });
    startHunt(HUNTS[0]);
    return say("That link is broken in the wrong way.", "Here's one of ours.");
  }
  startHunt(HUNTS.find((x) => x.id === hash) || HUNTS.find((x) => !caught.has(x.id)) || HUNTS[0]);
}

drawSeats();
$("bubble").onclick = (e) => { if (!e.target.closest("form")) skip = true; };
$("teach").onclick = teacher;
$("sound").onclick = (e) => { const on = sound.toggle(); e.target.textContent = `Sound is ${on ? "on" : "off"}`; e.target.setAttribute("aria-pressed", on); };
addEventListener("hashchange", route);
addEventListener("pointermove", (e) => machine.lookAt(e.clientX, e.clientY), { passive: true });
const begin = () => { route(); setTimeout(() => { loadEditor(); wake().catch(() => {}); }, 60); };
document.fonts.ready.then(() => { if (!document.hidden) return begin(); document.addEventListener("visibilitychange", begin, { once: true }); });
