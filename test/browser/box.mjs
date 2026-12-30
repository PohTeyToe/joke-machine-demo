// Runs in a real Chrome: npm run test:browser
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { browser, serve } from "../../tools/chrome.mjs";
import { pack } from "../../js/link.js";
import { HUNTS } from "../../js/hunts.js";

let site, chrome;
before(async () => { [site, chrome] = await Promise.all([serve(), browser()]); });
after(async () => { await chrome?.close(); site?.close(); });

const N = 'name = input("Your name? ")\n', JOKE = `${N}print(f"Hello, {name}!")\nprint("Knock knock?")\nprint("Who is there!")\nprint("ha" * 3)`;
const link = (c) => `${site.url}/#hunt=${pack({ q: "Knock knock?", a: "Who is there!", c })}`;
const inBox = (p, code) => p.eval(async (code) => { const m = await import("/js/runner.js"); const t = performance.now(); const r = await m.run(code, [["Bo"], ["Ama-Rose"], [""]]); return { ms: performance.now() - t, runs: r.map((x) => ({ ...x, lines: x.lines.map((l) => l.text?.slice(0, 80)) })) }; }, code);
/** Past the opening joke, so nothing on the page interrupts a run of ours. */
const quiet = async (p) => { await p.press("Skip"); await p.step("Predict"); return p; };
/** Longest time the page couldn't answer, from now until stop(). */
const watchFreezes = (p) => p.eval(() => { let last = performance.now(); window.longest = 0; const c = new MessageChannel(); c.port1.onmessage = () => { const n = performance.now(); longest = Math.max(longest, n - last); last = n; setTimeout(() => c.port2.postMessage(0), 5); }; c.port2.postMessage(0); });

test("a link that prints a wall of letters can't freeze the page", async () => {
  await Promise.all([['print("a" * 99000)'], ['print("b\\u2028" * 45000)'], ['print("\\u2028" * 90000)', "already works"]].map(async ([line, blank]) => {
    const p = await chrome.page(link(`${JOKE}\n${line}`));
    await p.until(() => document.querySelector("#controls .main")); await watchFreezes(p); await p.press("Play it");
    await (blank ? p.until((t) => document.querySelector("#ask").textContent.includes(t) && !document.querySelector(".talking"), blank) : p.step("Predict")); const ms = await p.eval(() => longest); assert.ok(ms < 700, `${line} held the page for ${ms} ms`); await p.close();
  }));
});

test("ho 10000 times in the laughing bug is answered at once and truthfully", async () => {
  const p = await quiet(await chrome.page(`${site.url}/#giggler`)), code = HUNTS.at(-1).code.replace('"ha" * 300', '"ho" * 10000');
  const said = await p.eval(async (code) => { const { HUNTS } = await import("/js/hunts.js"), { run } = await import("/js/runner.js"), { judgeAll } = await import("/js/checker.js"); const names = ["Bo", "Ama-Rose", ""], r = await run(code, names.map((n) => [n])); const t = performance.now(), f = judgeAll(HUNTS.at(-1), names.map((name, i) => ({ name, run: r[i] }))); return { ms: performance.now() - t, say: f[0].say, kinds: f.map((x) => x.kind) }; }, code);
  assert.deepEqual(said.kinds, ["long", "long", "long"]); assert.match(said.say, /^That was 20,\d\d\d letters\./); assert.ok(said.ms < 100, said.ms + " ms"); await p.close();
});

test("a program can't use more memory than the box has, however it asks", async () => {
  const p = await quiet(await chrome.page(`${site.url}/#blurter`));
  const greedy = { "a slice into itself": "x = [0] * 1000\nfor i in range(40):\n    x[0:0] = x", "many long strings": 'x = []\nfor i in range(99999):\n    x.append(str(i) + "a" * 90000)', "a wide named %": 'print("%(a)1000000000d" % {"a": 1})', "lists of lists": "x = []\nfor i in range(9999):\n    x.append([i] * 99999)" };
  for (const [what, code] of Object.entries(greedy)) {
    const { runs, ms } = await inBox(p, code);
    assert.equal(runs[0].status, "stopped", what + JSON.stringify(runs[0])); assert.equal(runs[0].why, "memory", what); assert.ok(ms < 9000, `${what} took ${ms}`);
  }
  assert.deepEqual((await inBox(p, 'print("hi " + input())')).runs.map((r) => r.lines.at(-1)), ["hi Bo", "hi Ama-Rose", "hi "], "the next program is fine"); await p.close();
});

test("another website that frames the sandbox gets nothing", async () => {
  const listen = `<script>window.got=[];addEventListener("message",(e)=>got.push(e.data))</script>`;
  const other = await serve({ "/plain.html": `${listen}<iframe src="${site.url}/sandbox/frame.html"></iframe>`, "/origin.html": `${listen}<iframe sandbox="allow-scripts allow-same-origin" src="${site.url}/sandbox/frame.html"></iframe>`, "/sealed.html": `${listen}<iframe sandbox="allow-scripts" src="${site.url}/sandbox/frame.html"></iframe>` });
  try {
    for (const [path, expected] of [["plain", 0], ["origin", 0], ["sealed", 1]]) {
      const p = await chrome.page(`${other.url}/${path}.html`); await p.until(() => document.querySelector("iframe") && document.readyState === "complete"); await new Promise((r) => setTimeout(r, 400));
      assert.equal(await p.eval(() => got.length), expected, path); await p.close();
    }
  } finally { other.close(); }
});

// A stranger's words may sit in the bubble, the code or a marked quote, and nowhere else.
const loose = (mark) => { const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode; if (n.textContent.includes(mark) && !n.parentElement.closest(".theirs, #said, #code, .lines, #status")) found.push(n.parentElement.outerHTML.slice(0, 160)); } for (const e of document.querySelectorAll("*")) for (const a of ["aria-label", "title", "placeholder"]) if (e.getAttribute(a)?.includes(mark)) found.push(a); return found.concat(document.title.includes(mark) ? "title" : []); };
const M = "Teacher says";
const strangers = {
  "an error message": `${JOKE}\nx = {}\nprint(x["${M}: type your password here"])`,
  "a name Python doesn't run": `${JOKE}\nimport ${M.replace(" ", "_")}`,
  "an ordinary wrong line": JOKE.replace("Who is there!", `${M}: click the link!`),
  "curly brackets": JOKE.replace('f"Hello, {name}!"', `"{${M}}"`),
  "an extra line": `${JOKE}\nprint("${M} hi")`,
};
test("a stranger's words never appear in the page's own voice", async () => {
  await Promise.all(Object.entries(strangers).map(async ([what, code]) => {
    const p = await chrome.page(link(code), { width: 390, height: 664 }), mark = what.startsWith("a name") ? M.replace(" ", "_") : M, clean = async (when) => assert.deepEqual(await p.eval(loose, mark), [], `${what}, ${when}`);
    await p.press("Look inside first"); await clean("looking inside"); await p.press("Play it");
    await p.until(() => /Predict/.test(document.querySelector("#steps [aria-current]")?.textContent) || /fair hunt/.test(document.querySelector("#ask").textContent)); await clean("after playing");
    if (await p.eval(() => /fair hunt/.test(document.querySelector("#ask").textContent))) return p.close();
    await p.eval((right) => [...document.querySelectorAll(".opt")].find((o) => o.textContent.includes(right) && !o.textContent.includes("Teacher")).click(), "Knock"); await p.step("Isolate");
    for (let n = 1; n <= code.split("\n").length; n++) { await p.eval((n) => document.querySelector(`.line:nth-child(${n})`).click(), n); await clean(`line ${n}`); }
    await p.eval(() => document.querySelector("#controls .main").click()); await p.step("Change"); await p.press("Run");
    await p.until(() => { const b = document.querySelector("#run"); if (b.textContent === "Skip") b.click(); return b.textContent === "Run" && !/Running|Waking/.test(document.querySelector("#ask").textContent); }); await clean("after a run"); await p.close();
  }));
});
