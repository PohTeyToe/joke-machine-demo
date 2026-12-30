// The sandbox. This text becomes a blob worker so it inherits the page's security policy:
// it can load Pyodide from this site and can't reach any other address.
export const workerSource = (base) => `
const base = ${JSON.stringify(base)};
(async () => {
  try {
    const { loadPyodide } = await import(base + "vendor/pyodide/pyodide.mjs");
    const [py, src] = await Promise.all([
      loadPyodide({ indexURL: base + "vendor/pyodide/" }),
      fetch(base + "py/machine.py").then((r) => { if (!r.ok) throw new Error("machine.py " + r.status); return r.text(); }),
    ]);
    py.runPython(src);
    const run = py.globals.get("run_json");
    run("print('ok')", "[]");
    for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "indexedDB", "caches", "BroadcastChannel", "importScripts", "Worker"]) {
      try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch {}
    }
    self.onmessage = ({ data }) => {
      self.postMessage({ id: data.id, started: true });
      try { self.postMessage({ id: data.id, result: run(data.code, JSON.stringify(data.answers)) }); }
      catch (e) { self.postMessage({ id: data.id, error: String(e) }); }
    };
    self.postMessage({ ready: true });
  } catch (e) { self.postMessage({ failed: String(e) }); }
})();`;
