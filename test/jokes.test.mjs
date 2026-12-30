import test from "node:test";
import assert from "node:assert/strict";
import { HUNTS, AUDIENCE, OWN, workingProgram } from "../js/hunts.js";
import { BAKED } from "../js/baked.js";
import { judgeAll, judgeOne, shouldHear, diffLines } from "../js/checker.js";
import { pack, unpack } from "../js/link.js";
import { runAll as rawRuns, listen } from "../tools/python.mjs";
const runAll = (jobs) => listen(rawRuns(jobs));

const N = 'name = input("Your name? ")\n', H = 'print(f"Hello, {name}!")\n', L = 'print("ha" * 3)';
const S = 'print("Why did the chicken cross the playground?")\n', P = 'print("To get to the other slide!")\n';
const Q = Object.fromEntries(HUNTS.map((h) => [h.id, h]));
const swap = (id, a, b) => { assert.ok(Q[id].code.includes(a), a); return Q[id].code.replace(a, () => b); };
const hello = { curly: '"Hello, {name}!"', same: '"Hello, " + "name" + "!"' };
const names = AUDIENCE.map((a) => a.name), more = Array(10).fill("I don't know!");
const verdicts = (hunt, codes) => {
  const runs = runAll(codes.flatMap((c) => names.map((n) => [c, [n, ...more]])));
  return codes.map((c, i) => judgeAll(hunt, names.map((name, j) => ({ name, run: runs[i * names.length + j] }))));
};

const right = {
  blurter: [N + H + S + P + L,
    N + H + 'q = "Why did the chicken cross the playground?"\na = "To get to the other slide!"\nprint(q)\nprint(a)\nprint("ha" * 3)',
    N + H + 'print("Why did the chicken cross the playground?\\nTo get to the other slide!")\nprint("haha!")',
    N + H + 'print("Why did the chicken cross the playground?", "To get to the other slide!")\n' + L,
    N + H + 'input("Why did the chicken cross the playground? ")\n' + P + L,
    N + H + S + "import time\ntime.sleep(2)\n" + P + 'print("Ha! Ha! Ha!")',
    N + H + S + 'print("Hmm...")\nprint("...to get to the other slide".upper())\n' + L,
    N + 'def joke():\n    print("Why did the chicken cross the playground?")\n    print("To get to the other slide!")\n' + H + "joke()\n" + L],
  curly: ['f"Hello, {name}!"', '"Hello, " + name + "!"', '"Hello,", name, "!"', '"Hello, {}!".format(name)', '"Hello, {name}!".format(name=name)', "F'Hi {name}'",
    '"Hello, {name}!".replace("{name}", name)', '"Hello, %s!" % name', 'f"Hello, {name}! I like your name!"', 'f"What a great name, {name}!"', 'f"Hello, {name or \'friend\'}!"'].map((x) => swap("curly", hello.curly, x)),
  same: ['"Hello, " + name + "!"', 'f"Hello, {name}!"', '"Hello,", name', '"Hello, " + name.upper() + "!"', '" ".join(["Hello,", name])'].map((x) => swap("same", hello.same, x)),
  gluey: ['name + " did!"', 'name + " " + "did!"', 'name, "did!"', 'f"{name} did!"', '(name or "Nobody") + " did!"', 'name, "did", "it!"'].map((x) => swap("gluey", 'name + "did!"', x)),
  giggler: ['"ha" * 3', '"ha" * 20', '"hahaha"', '"ha ha ha!"', '3 * "ha"', '"Ha" + "ha"', '"ha-ha-ha"'].map((x) => swap("giggler", '"ha" * 300', x)),
};
right.giggler.push(swap("giggler", 'print("ha" * 300)', 'for i in range(3):\n    print("ha")'));

// [program, what Bo, Ama-Rose and the ghost say]
const wrong = {
  blurter: [[Q.blurter.code, "early early early"], [N + H + S + L, "different different different"], [N + H + P + S + P + L, "early early early"], [N + H + S + P + P + L, "twice twice twice"],
    [N + H + S + P, "nolaugh nolaugh nolaugh"], [N + S + P + L, "noname noname noname"], ['name = "Bo"\n' + H + S + P + L, "right wrongname wrongname"], [N + S + H + P + L, "different different right"],
    [N + H + S + "print(To get to the other slide!)\n" + L, "crash crash crash"], ["", "silent silent silent"]],
  curly: [[Q.curly.code, "curly curly curly"], [swap("curly", "{name}", "(name)"), "literal literal literal"], [swap("curly", "{name}", "Bo"), "right wrongname wrongname"],
    [swap("curly", "{name}", "Bo and Ama-Rose"), "wrongname wrongname wrongname"], [swap("curly", "{name}", "Zoe"), "noname noname noname"], [swap("curly", "{name}", "everybody"), "noname noname noname"],
    [swap("curly", hello.curly, 'f"Hello, {nane}!"'), "crash crash crash"], [swap("curly", hello.curly, '"Hello,"+name'), "glued glued right"], [swap("curly", hello.curly, 'f"Hello, {{name}}!"'), "curly curly curly"]],
  same: [[Q.same.code, "literal literal literal"], [swap("same", '"name"', '"Ama-Rose"'), "wrongname right wrongname"], [swap("same", 'print("Hello, " + "name" + "!")\n', ""), "noname noname noname"]],
  gluey: [[Q.gluey.code, "glued glued right"], [swap("gluey", 'name + "did!"', '"Bo did!"'), "right wrongname wrongname"], [swap("gluey", 'name + "did!"', '"name did!"'), "literal literal literal"],
    [swap("gluey", 'name + "did!"', 'name + ",did!"'), "glued glued glued"], [swap("gluey", 'print(name + "did!")', 'print(name, "did!")\nprint(name, "did!")'), "twice twice"], [swap("gluey", 'print(name + "did!")', "print(name)"), "noname noname noname"]],
  giggler: [[Q.giggler.code, "flood flood flood"], [swap("giggler", "300", "5000"), "flood flood flood"], [swap("giggler", "300", "21"), "flood flood flood"], [swap("giggler", "300", "0"), "nolaugh nolaugh nolaugh"], [swap("giggler", "* 300", "+ 3"), "crash crash crash"]],
};

for (const h of HUNTS) {
  test(`${h.id}: every correct fix passes for every listener`, () => verdicts(h, right[h.id]).forEach((v, i) => assert.deepEqual(v.map((x) => x.kind), ["right", "right", "right"], right[h.id][i] + JSON.stringify(v))));
  test(`${h.id}: every wrong one fails, and each listener reports the truth`, () => verdicts(h, wrong[h.id].map((w) => w[0])).forEach((v, i) => {
    const kinds = v.map((x) => x.kind).join(" ");
    assert.ok(kinds.startsWith(wrong[h.id][i][1]), `${wrong[h.id][i][0]}\n${kinds}`); assert.ok(v.some((x) => x.kind !== "right"));
  }));
}
test("5000 ha's are counted, not called endless", () => assert.match(verdicts(Q.giggler, [swap("giggler", "300", "5000")])[0][0].say, /5,000 ha's/));
test("a telling that never happened is never right", () => assert.deepEqual(judgeAll(Q.curly, [{ name: "Bo", run: runAll([[right.curly[0], ["Bo"]]])[0] }, { name: "", run: undefined }]).map((x) => x.kind), ["right", "unheard"]));
test("the recorded first joke is what Python says", () => assert.deepEqual(BAKED, Object.fromEntries(HUNTS.map((h, i) => [h.id, rawRuns(HUNTS.map((x) => [x.code, ["Bo"]]))[i]]))));

test("odd names in the empty chair", () => {
  const odd = ["name", "Hahaha", "{x}", "Zoë", "李", "Mary Ann", "O'Neil", "<b>x</b>", "Bo\\", "Bo Peep", "A", ""];
  const jobs = odd.flatMap((n) => HUNTS.map((h) => [h, n])), runs = runAll(jobs.map(([h, n]) => [right[h.id][0], [n]]));
  jobs.forEach(([h, n], i) => assert.equal(judgeOne(h, runs[i], n, ["Bo", "Ama-Rose"]).kind, "right", h.id + " " + n));
});

test("homemade jokes", () => {
  const q = 'What’s "0" to an 8?', a = "Nice {name} belt\\!", good = workingProgram(q, a), hunt = { ...OWN, setup: q, punch: a };
  const [g] = runAll([[good, ["Bo"]]]);
  assert.deepEqual(g.lines.filter((l) => l.kind === "say").map((l) => l.text), shouldHear(hunt, "Bo"), "what a listener should hear is what the working program says");
  const cases = { right: [good, good.replace('f"Hello, {name}!"', '"Hello, " + name + "!"'), good.replace('f"Hello, {name}!"', '"Hello,", name, "!"'), good.replace("’", "'")],
    curly: [good.replace("print(f", "print(")], flood: [good.replace("* 3", "* 50")], literal: [good.replace("Hello, {name}", "Hello, name")], early: [good.split("\n").map((l, i, x) => x[[0, 1, 3, 2, 4][i]]).join("\n")],
    different: [good.replace("* 3", "* 2"), good.replace("belt", "hat")], crash: [good.replace("Hello, {name}", "Hello, {nme}")] };
  for (const [kind, codes] of Object.entries(cases)) for (const c of codes) assert.equal(judgeAll(hunt, names.map((name) => ({ name, run: runAll([[c, [name]]])[0] })))[0].kind, kind, c);
});

test("links carry a joke, and nothing else gets through", () => {
  const h = { q: "What’s 1 + 1? 🐮", a: "A window!", c: N + H };
  assert.deepEqual(unpack(pack(h)), h);
  assert.deepEqual(unpack(pack({ q: "a\u202eb", a: "c\u200b", c: 'print("x\u2066y")\nprint(1)' })), { q: "ab", a: "c", c: 'print("xy")\nprint(1)' });
  assert.equal(unpack(pack({ q: "\u202e", a: "x", c: "x" })), null);
  assert.equal(unpack(pack({ q: "x", a: "x", c: "1\n".repeat(70) })), null);
  for (const bad of ["", "zzz", "%", pack({ q: "", a: "x", c: "x" }), pack({ q: "a\nb", a: "x", c: "x" }), pack({ q: "x".repeat(141), a: "x", c: "x" }), pack({ q: "x", a: "x", c: "x".repeat(1201) }), pack({ q: { a: 1 }, a: "x", c: "x" })]) assert.equal(unpack(bad), null);
});
test("input() asks, waits and carries on", () => {
  const code = N + 'pet = input("Pet? ")\nprint(name, pet)', [one, two] = runAll([[code, ["Bo"]], [code, ["Bo", "cat"]]]);
  assert.equal(one.status, "asking"); assert.equal(two.lines.at(-1).text, "Bo cat");
});
test("a moved line counts as one change", () => assert.equal(diffLines(Q.blurter.code, right.blurter[0]).size, 1));
