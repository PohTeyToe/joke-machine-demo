// Drives a real, headless Chrome with nothing installed: Node's own WebSocket speaks its debugging protocol.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
export const serve = (extra = {}) => new Promise((done) => {
  const s = createServer(async (q, r) => {
    const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname));
    try { const body = extra[path] ?? await readFile(join(root, path === "/" ? "index.html" : path)); r.setHeader("content-type", extra[path] ? "text/html" : TYPES[extname(path)] ?? (path === "/" ? "text/html" : "text/plain")); r.end(body); }
    catch { r.statusCode = 404; r.end(); }
  }).listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } }));
});

const chrome = process.env.CHROME ?? ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
export async function browser() {
  if (!chrome) throw new Error("Set CHROME to the path of Chrome or Chromium");
  const dir = await mkdtemp(join(tmpdir(), "joke-machine-")), p = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((ok, no) => { let t = ""; p.stderr.on("data", (d) => { t += d; const m = t.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); p.on("exit", () => no(new Error("Chrome didn't start: " + t.slice(-300)))); });
  const ws = new WebSocket(address), waiting = new Map(); let id = 0;
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return {
    pid: p.pid,
    async page(url, { width = 683, height = 640, mobile = false } = {}) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      const s = (m, q) => send(m, q, sessionId);
      await s("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 }); await s("Emulation.setFocusEmulationEnabled", { enabled: true }); await s("Page.enable"); await s("Page.navigate", { url });
      const page = {
        /** Run a function in the page. */
        async eval(f, ...args) { const r = await s("Runtime.evaluate", { expression: `(${f})(${args.map((a) => JSON.stringify(a)).join(",")})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
        async until(f, ...args) { const end = Date.now() + 40000; while (Date.now() < end) { try { const v = await page.eval(f, ...args); if (v) return v; } catch (e) { if (!/context|navigat/i.test(e.message)) throw e; } await new Promise((r) => setTimeout(r, 60)); } throw new Error("waited too long for " + f + " | page says: " + await page.eval(() => document.querySelector("#ask")?.textContent)); },
        step: (name) => page.until((n) => document.querySelector("#steps [aria-current]")?.textContent === n && !document.querySelector(".talking"), name),
        press: (label) => page.until((l) => { const b = [...document.querySelectorAll("button, a")].find((e) => e.checkVisibility() && (e.textContent.trim() === l || e.ariaLabel === l)); b?.click(); return !!b; }, label),
        shot: async () => Buffer.from((await s("Page.captureScreenshot")).data, "base64"),
        close: () => send("Target.closeTarget", { targetId }),
      };
      return page;
    },
    async close() { p.removeAllListeners("exit"); const gone = new Promise((r) => p.on("exit", r)); p.kill(); await gone; await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); },
  };
}
