// Talks to the sealed sandbox in sandbox/frame.html. Every program gets its own Python there, and it
// is thrown away afterwards. Whatever comes back is treated as text from a stranger: checked, cut to
// size and never trusted to say whether a joke was right. js/checker.js decides that.
const HARD_LIMIT = 6; // seconds, for a Python too stuck to keep its own time limit
const LOAD_LIMIT = 120; // seconds
const base = new URL("../", import.meta.url);

let files, frame, ready, current = null, nextId = 0;

const fetchParts = () => (files ??= (async () => {
  const get = async (path, as) => {
    const r = await fetch(new URL(path, base));
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r[as]();
  };
  const [loader, asm, lock, machine, wasm, stdlib] = await Promise.all([
    get("vendor/pyodide/pyodide.mjs", "text"), get("vendor/pyodide/pyodide.asm.mjs", "text"), get("vendor/pyodide/pyodide-lock.json", "text"),
    get("py/machine.py", "text"), get("vendor/pyodide/pyodide.asm.wasm", "arrayBuffer"), get("vendor/pyodide/python_stdlib.zip", "arrayBuffer")]);
  return { loader, asm, lock, machine, wasm, stdlib };
})().catch((e) => { files = null; throw e; }));

/** Start Python in a fresh sealed frame. Safe to call again at any time. */
export function wake() {
  return (ready ??= new Promise((resolve, reject) => {
    const f = (frame = document.createElement("iframe"));
    f.setAttribute("sandbox", "allow-scripts"); // no allow-same-origin: it can't see this page or its address
    f.hidden = true; f.title = "Python sandbox"; f.src = new URL("sandbox/frame.html", base).href;
    const fail = (why) => { clearTimeout(timer); if (frame === f) throwAway(); reject(new Error(why)); };
    const timer = setTimeout(() => fail("Python took too long to load"), LOAD_LIMIT * 1000);
    f.heard = (m) => {
      if (m.open) fetchParts().then((parts) => f.contentWindow?.postMessage({ parts }, "*"), (e) => fail(String(e)));
      else if (m.ready) { clearTimeout(timer); resolve(); }
      else if (m.failed && !m.id) fail(String(m.failed));
      else if (current && m.id === current.id) current.on(m);
    };
    document.body.append(f);
  }));
}
addEventListener("message", (e) => { if (frame && e.source === frame.contentWindow && e.data && typeof e.data === "object") frame.heard(e.data); });

function throwAway() { frame?.remove(); frame = null; ready = null; }

/** Stop whatever is running. Its caller gets null. */
export function cancel() {
  if (!current) return;
  const c = current; current = null; clearTimeout(c.timer);
  frame?.contentWindow?.postMessage({ stop: c.id }, "*"); frame?.contentWindow?.postMessage({ warm: true }, "*");
  c.done(null);
}

const STATUS = new Set(["ok", "asking", "stopped", "blocked", "crash"]);
const REASONS = new Set(["text", "list", "number", "lines", "letters", "bits", "time", "nap", "questions"]);
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const whole = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

/** Read one reply. Anything that isn't exactly the expected shape counts as broken, never as right. */
function readResult(r) {
  if (!r || typeof r !== "object" || !STATUS.has(r.status) || !Array.isArray(r.events) || r.events.length > 2100) return null;
  let letters = 0;
  const events = [];
  for (const e of r.events) {
    if (!e || typeof e !== "object") return null;
    const line = whole(e.line, 2000);
    if (e.k === "wait") events.push({ k: "wait", s: Math.min(10, Math.max(0, Number(e.s) || 0)), line });
    else if (e.k === "say" || e.k === "ask") {
      if (typeof e.t !== "string" || (letters += e.t.length) > 110000) return null;
      events.push(typeof e.a === "string" ? { k: e.k, t: e.t, a: e.a.slice(0, 200), line } : { k: e.k, t: e.t, line });
    } else return null;
  }
  return { status: r.status, why: REASONS.has(r.why) ? r.why : "time", n: whole(r.n, 1e15), type: text(r.type, 40), message: text(r.message, 300), line: whole(r.line, 2000), events };
}

/** Tell one program's joke once per list of typed answers. Gives one result per list, or null if cancelled. */
export async function run(code, jobs) {
  cancel();
  const mine = (current = { id: ++nextId, on() {}, done() {} });
  const broke = [{ status: "broke", events: [] }];
  const finished = new Promise((resolve) => { mine.done = resolve; });
  wake().then(() => {
    if (current !== mine) return;
    const end = (value) => { if (current !== mine) return; current = null; clearTimeout(mine.timer); mine.done(value); };
    mine.on = (m) => {
      if (m.failed) { mine.done(Promise.reject(new Error(String(m.failed)))); current = null; throwAway(); return; }
      if (m.started) {
        mine.timer = setTimeout(() => {
          frame?.contentWindow?.postMessage({ stop: mine.id }, "*"); frame?.contentWindow?.postMessage({ warm: true }, "*");
          end([{ status: "stopped", why: "stuck", n: HARD_LIMIT, events: [] }]);
        }, HARD_LIMIT * 1000);
      } else if (typeof m.result === "string") {
        let list = null;
        try { if (m.result.length < 2e6) list = JSON.parse(m.result); } catch {}
        const read = Array.isArray(list) && list.length && list.length <= jobs.length ? list.map(readResult) : [null];
        end(read.includes(null) ? broke : read);
      }
    };
    frame.contentWindow.postMessage({ id: mine.id, code: String(code), jobs: JSON.stringify(jobs) }, "*");
  }, (e) => { if (current === mine) current = null; mine.done(Promise.reject(e)); });
  return finished;
}
