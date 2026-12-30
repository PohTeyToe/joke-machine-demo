// Talks to the Python sandbox. A program that hangs even Python's own time limit gets its whole
// worker thrown away, so the page never freezes.
import { workerSource } from "./worker-source.js";

const HARD_LIMIT = 4000;
const LOAD_LIMIT = 90000;
const base = new URL("../", import.meta.url).href;
const url = URL.createObjectURL(new Blob([workerSource(base)], { type: "text/javascript" }));

let worker, ready, nextId = 0;
let queue = Promise.resolve();

export function wake() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    const w = (worker = new Worker(url, { type: "module" }));
    const fail = (why) => { clearTimeout(timer); w.terminate(); if (worker === w) ready = null; reject(new Error(why)); };
    const timer = setTimeout(() => fail("Python took too long to load"), LOAD_LIMIT);
    w.onerror = (e) => fail(e.message || "worker error");
    w.onmessage = ({ data }) => {
      if (data.ready) { clearTimeout(timer); w.onerror = null; resolve(); }
      else if (data.failed) fail(data.failed);
    };
  });
  ready.catch(() => {});
  return ready;
}

function restart() {
  worker.terminate();
  ready = null;
  wake();
}

async function once(code, answers) {
  await wake();
  const w = worker, id = ++nextId;
  return new Promise((resolve) => {
    let timer;
    const done = (r) => { clearTimeout(timer); w.removeEventListener("message", on); resolve(r); };
    const on = ({ data }) => {
      if (data.id !== id) return;
      if (data.result) done(JSON.parse(data.result));
      else if (data.error) { done({ status: "crash", type: "Crash", message: data.error, line: 0, events: [] }); restart(); }
    };
    w.addEventListener("message", on);
    timer = setTimeout(() => { done({ status: "endless", why: "forever", events: [] }); restart(); }, HARD_LIMIT);
    w.postMessage({ id, code, answers });
  });
}

/** Run a program with these typed answers. Runs queue up, one at a time. */
export function run(code, answers) {
  const p = queue.then(() => once(code, answers));
  queue = p.catch(() => {});
  return p;
}
