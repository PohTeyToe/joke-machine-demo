import test from "node:test";
import assert from "node:assert/strict";
import { HUNTS, AUDIENCE, workingProgram } from "../js/hunts.js";
import { BAKED } from "../js/baked.js";
import { checkJoke, checkAgainst, toLines, diffLines } from "../js/checker.js";
import { runAll } from "../tools/python.mjs";

const N = 'name = input("Your name? ")\n';
const H = 'print(f"Hello, {name}!")\n';
const Q = Object.fromEntries(HUNTS.map((h) => [h.id, h]));
const swap = (id, a, b) => { assert.ok(Q[id].code.includes(a), a); return Q[id].code.replace(a, () => b); };
const S = 'print("Why did the chicken cross the playground?")\n', P = 'print("To get to the other slide!")\n', L = 'print("ha" * 3)';

const right = {
  blurter: [
    N + H + S + P + L,
    N + H + 'q = "Why did the chicken cross the playground?"\na = "To get to the other slide!"\nprint(q)\nprint(a)\nprint("ha" * 3)',
    N + H + 'print("Why did the chicken cross the playground?\\nTo get to the other slide!")\nprint("haha!")',
    N + H + 'print("Why did the chicken cross the playground?", "To get to the other slide!")\n' + L,
    N + H + 'input("Why did the chicken cross the playground? ")\n' + P + L,
    N + H + S + "import time\ntime.sleep(2)\n" + P + 'print("Ha! Ha! Ha!")',
    N + H + S + 'print("Hmm...")\n' + 'print("to get to the other slide".upper())\n' + L,
  ],
  curly: ['f"Hello, {name}!"', '"Hello, " + name + "!"', '"Hello,", name, "!"', '"Hello, {}!".format(name)', '"Hello, {name}!".format(name=name)', "F'Hi {name}'", '"Hello, {name}!".replace("{name}", name)', '"Hello, %s!" % name'].map((x) => swap("curly", '"Hello, {name}!"', x)),
  same: ['"Hello, " + name + "!"', 'f"Hello, {name}!"', '"Hello,", name', '"Hello, " + name.upper() + "!"'].map((x) => swap("same", '"Hello, " + "name" + "!"', x)),
  gluey: ['name + " did!"', 'name + " " + "did!"', 'name, "did!"', 'f"{name} did!"', '(name or "Nobody") + " did!"', 'name, "did", "it!"'].map((x) => swap("gluey", 'name + "did!"', x)),
  giggler: ['"ha" * 3', '"ha" * 5', '"hahaha"', '"ha ha ha!"', '3 * "ha"', '"Ha" + "ha"', '"ha-ha-ha"'].map((x) => swap("giggler", '"ha" * 300', x)),
};
right.giggler.push(swap("giggler", 'print("ha" * 300)', 'for i in range(3):\n    print("ha")'));

const wrong = {
  blurter: [
    [Q.blurter.code, "early"], [N + H + S + L, "different"], [N + H + P + S + P + L, "early"], [N + H + S + P + P + L, "twice"],
    [N + H + S + P, "nolaugh"], [N + S + P + L, "noname"], ['name = "Bo"\n' + H + S + P + L, "noname"], [N + S + H + P + L, "different"],
    [N + H + S + L + "\n" + P, "different"], [N + H + S + "print(To get to the other slide!)\n" + L, "crash"], ["", "silent"],
    ['if True:\n    print("x")\n  print("y")', "crash"],
  ],
  curly: [[Q.curly.code, "curly"], [swap("curly", "{name}", "(name)"), "literal"], [swap("curly", "{name}", "Bo"), "noname"], [swap("curly", '"Hello, {name}!"', 'f"Hello, {nane}!"'), "crash"], [swap("curly", '"Hello, {name}!"', '"Hello,"+name'), "glued"], [swap("curly", '"Hello, {name}!"', 'f"Hello, {{name}}!"'), "curly"]],
  same: [[Q.same.code, "literal"], [swap("same", '"name"', '"Ama-Rose"'), "noname"], [swap("same", '"name"', "'name'"), "literal"], [swap("same", '"name"', "nam"), "crash"], [swap("same", 'print("Hello, " + "name" + "!")\n', ""), "noname"]],
  gluey: [[Q.gluey.code, "glued"], [swap("gluey", "did!", "Did!"), "glued"], [swap("gluey", 'name + "did!"', '"Bo did!"'), "noname"], [swap("gluey", 'name + "did!"', '"name did!"'), "literal"], [swap("gluey", 'print(name + "did!")', 'print(name)'), "different"]],
  giggler: [[Q.giggler.code, "flood"], [swap("giggler", "300", "30"), "flood"], [swap("giggler", "300", "0"), "nolaugh"], [swap("giggler", '* 300', "+ 3"), "crash"], [swap("giggler", '* 300', "* 300\")"), "crash"], [swap("giggler", 'print("ha" * 300)', ""), "nolaugh"]],
};

const verdicts = (hunt, codes) => {
  const names = AUDIENCE.map((a) => a.name);
  const runs = runAll(codes.flatMap((c) => names.map((n) => [c, [n, "I don't know", "I don't know"]])));
  return codes.map((c, i) => names.map((n, j) => checkJoke(hunt, runs[i * names.length + j], n)));
};

for (const h of HUNTS) {
  test(`${h.id}: runs without an error and is wrong`, () => {
    const [v] = verdicts(h, [h.code]);
    assert.ok(!["crash", "endless", "right"].includes(v[0].kind));
    assert.notEqual(v[1].kind, "right");
  });
  test(`${h.id}: every correct fix passes for every listener`, () =>
    verdicts(h, right[h.id]).forEach((v, i) => assert.deepEqual(v.map((x) => x.kind), ["right", "right", "right"], right[h.id][i] + JSON.stringify(v))));
  test(`${h.id}: wrong fixes fail, with the right reaction`, () =>
    verdicts(h, wrong[h.id].map((w) => w[0])).forEach((v, i) => {
      const kinds = v.map((x) => x.kind).filter((k) => k !== "right");
      assert.ok(kinds.length, "passed: " + wrong[h.id][i][0]);
      assert.equal(kinds[0], wrong[h.id][i][1], wrong[h.id][i][0]);
    }));
}

test("the blank name can't catch Gluey", () => {
  const [v] = verdicts(Q.gluey, [Q.gluey.code]);
  assert.deepEqual(v.map((x) => x.kind), ["glued", "glued", "right"]);
});

test("the recorded first joke is what Python says", () =>
  assert.deepEqual(BAKED, Object.fromEntries(HUNTS.map((h) => [h.id, runAll([[h.code, ["Bo"]]])[0]]))));

test("odd names don't confuse the checks", () => {
  for (const name of ["name", "Hahaha", "{x}", "Zoë", "李", "Mary Ann", "O'Neil", "<b>x</b>", "Bo\\"])
    for (const h of HUNTS) {
      const [run] = runAll([[right[h.id][0], [name]]]);
      assert.equal(checkJoke(h, run, name).kind, "right", h.id + " " + name);
    }
});

test("homemade jokes: compared with the working program", () => {
  const good = workingProgram('What did the "0" say to the 8?', "Nice belt\\!");
  const breaks = {
    right: [good, good.replace('f"Hello, {name}!"', '"Hello, " + name + "!"'), good.replace('f"Hello, {name}!"', '"Hello,", name, "!"')],
    curly: [good.replace("print(f", "print(")], flood: [good.replace("* 3", "* 50")], literal: [good.replace("{name}", "name")],
    early: [good.split("\n").map((l, i, a) => a[[0, 1, 3, 2, 4][i]]).join("\n")], different: [good.replace("* 3", "* 2"), good.replace("belt", "hat")],
    crash: [good.replace("name}", "nme}")],
  };
  const [g] = runAll([[good, ["Bo"]]]);
  for (const [kind, codes] of Object.entries(breaks)) for (const c of codes)
    assert.equal(checkAgainst(g, runAll([[c, ["Bo"]]])[0], "Bo").kind, kind, c);
});

test("the sandbox keeps Python's insides and the page out of reach", () => {
  const tries = ["import js", "from pyodide import x", "import os", "print(().__class__)", "__import__('js')", "print(__builtins__)",
    "g = (x for x in [1])\nprint(g.gi_frame)", "open('x')", "eval('1')", "exec('1')", "getattr(1, 'x')", "import time.sleep", "from . import x",
    "match 1:\n    case object(__class__=c):\n        print(c)", "try:\n    1/0\nexcept Exception as e:\n    print(e.__traceback__)", "globals()", "print.__self__"];
  runAll(tries.map((t) => [t, []])).forEach((r, i) => assert.ok(["blocked", "crash"].includes(r.status), tries[i] + JSON.stringify(r)));
});

test("input() asks, waits and carries on", () => {
  const code = N + 'pet = input("Pet? ")\nprint(name, pet)';
  assert.equal(runAll([[code, ["Bo"]]])[0].status, "asking");
  assert.equal(toLines(runAll([[code, ["Bo", "cat"]]])[0].events).at(-1).text, "Bo cat");
});

test("a moved line counts as one change", () => assert.equal(diffLines(Q.blurter.code, right.blurter[0]).size, 1));
