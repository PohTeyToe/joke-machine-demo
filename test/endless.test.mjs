import test from "node:test";
import assert from "node:assert/strict";
import { HUNTS } from "../js/hunts.js";
import { checkJoke } from "../js/checker.js";
import { runAll } from "../tools/python.mjs";

const giggler = HUNTS.find((h) => h.id === "giggler");
const tries = {
  "a loop that prints forever": "while True:\n    print('ha')",
  "a loop that does nothing": "while True:\n    pass",
  "a loop that hides its errors": "while True:\n    try:\n        1/0\n    except Exception:\n        pass",
  "far too many ha's": giggler.code.replace("300", "99999999"),
};
for (const [what, code] of Object.entries(tries)) test(`${what} gets stopped`, () => {
  const [run] = runAll([[code, ["Bo"]]]);
  assert.equal(run.status, "endless");
  assert.equal(checkJoke(giggler, run, "Bo").kind, "endless");
});
test("a function that calls itself forever is a crash", () => assert.equal(runAll([["def f():\n    f()\nf()", []]])[0].status, "crash"));
