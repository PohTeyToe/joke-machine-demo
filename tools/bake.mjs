// Records what each broken program really prints for Bo, so the first joke plays while Python loads.
import { writeFileSync } from "node:fs";
import { HUNTS } from "../js/hunts.js";
import { runAll } from "./python.mjs";
const runs = runAll(HUNTS.map((h) => [h.code, ["Bo"]]));
const out = Object.fromEntries(HUNTS.map((h, i) => [h.id, runs[i]]));
writeFileSync(new URL("../js/baked.js", import.meta.url),
  `// Made by \`npm run bake\`: real Python output of the broken programs. Checked by the tests.\nexport const BAKED = ${JSON.stringify(out, null, 1)};\n`);
