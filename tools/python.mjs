// Runs programs through the same py/machine.py the page uses, on this computer's Python 3.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readRun } from "../js/output.js";
const dir = fileURLToPath(new URL("../py", import.meta.url));
const script = `import sys, json
sys.path.insert(0, ${JSON.stringify(dir)})
sys.dont_write_bytecode = True
import machine
print(json.dumps([machine.run(c, [a])[0] for c, a in json.load(sys.stdin)]))`;
export const runAll = (jobs) => JSON.parse(execFileSync("python3", ["-c", script], { input: JSON.stringify(jobs), maxBuffer: 1e9 }));

/** The same runs, as the page would hear them. */
export const listen = (runs) => runs.map(readRun);
