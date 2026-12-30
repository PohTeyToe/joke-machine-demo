import test from "node:test";
import assert from "node:assert/strict";
import { runAll } from "../tools/python.mjs";
import { HUNTS, OWN } from "../js/hunts.js";
import { judgeAll } from "../js/checker.js";
import { readRun } from "../js/output.js";

const refused = {
  "class patterns": "match input:\n    case object(__globals__=g):\n        print(g)", "classes": "class A:\n    pass", "metaclasses": "class M(type):\n    def __prepare__(*a): return {}",
  "type()": "type(1)", "try": "try:\n    x = 1\nexcept:\n    pass", "lambda": "f = lambda: 1", "decorators": "@print\ndef f():\n    pass", "imports": "import js", "from imports": "from pyodide import ffi",
  "relative imports": "from . import x", "star imports": "from random import *", "a tool that isn't listed": "import random\nrandom.seed(1)", "a module inside a module": "import random\nprint(random._os)",
  "underscores": "print(print.__self__)", "double underscore names": "print(__builtins__)", "double underscore arguments": "def f(__x):\n    pass", "eval": "eval('1')", "exec": "exec('1')", "open": "open('x')", "getattr": "getattr(1, 'real')",
  "globals": "globals()", "format reaching inside": 'print("{0.__globals__}".format(input))', "format by index": 'print("{0[a]}".format({"a": 1}))', "format hidden in a variable": 'x = "{0.__cl" + "ass__}"\nprint(x.format(1))',
  "format_map": 'print("{a}".format_map({"a": 1}))', "nested format widths": 'print(f"{1:{9}}")', "huge format widths": 'print(f"{1:99999999}")', "huge % widths": 'print("%99999999d" % 1)', "generators": "def f():\n    yield 1",
  "walrus": "print(x := 1)", "bytes": 'print(b"a")', "setting an attribute": "print.x = 1", "print to an object": "print(1, file=input)", "del": "x = 1\ndel x", "with": "with input as x:\n    pass", "keyword splats": "print(**{})", "dict splats": "x = {**{}}", "async": "async def f():\n    pass",
  "translate": '"a".translate({})', "encode": '"a".encode()',
};
test("anything that isn't on the list is refused, and says nothing", () => {
  const keys = Object.keys(refused);
  runAll(keys.map((k) => [refused[k], ["Bo"]])).forEach((r, i) => { assert.equal(r.status, "blocked", keys[i] + JSON.stringify(r)); assert.deepEqual(r.events, []); });
});

const stopped = {
  "print forever": ['while True:\n    print("ha")', "lines"], "nothing forever": ["while True:\n    pass", "time"], "nested list forever": ["[1 for a in range(99999) for b in range(99999)]", "time"],
  "doubling text": ['x = "ha"\nwhile True:\n    x = x + x', "text"], "doubling an f-string": ['x = "ha"\nwhile True:\n    x = f"{x}{x}"', "text"], "a billion ha's": ['print("ha" * 999999999)', "text"], "a wide centre": ['print("a".center(10 ** 9))', "text"],
  "growing by replace": ['x = "aa"\nwhile True:\n    x = x.replace("a", x)', "text"], "growing by join": ['print(("a" * 9000).join(["b"] * 9000))', "text"], "a list that eats itself": ["a = [1]\nwhile True:\n    a.extend(a)", "list"], "a huge list": ["list(range(10 ** 12))", "list"],
  "a huge power": ["print(9 ** 9 ** 9)", "number"], "growing numbers": ["x = 9\nwhile True:\n    x = x * x", "number"], "sleeping forever": ['import time\ntime.sleep(float("inf"))', "nap"], "many naps": ["import time\nfor i in range(99):\n    time.sleep(3)", "nap"],
  "one letter at a time": ['while True:\n    print("a" * 99, end="")', "letters"], "asking forever": ["while True:\n    input()", "questions"], "two lines taking turns": ['while True:\n    print("a", end="")\n    print("b", end="")', "bits"],
};
test("whatever goes on too long is stopped for a true reason", () => {
  const keys = Object.keys(stopped);
  runAll(keys.map((k) => [stopped[k][0], Array(20).fill("x")])).forEach((r, i) => assert.deepEqual([r.status, r.why], ["stopped", stopped[keys[i]][1]], keys[i] + JSON.stringify(r).slice(0, 200)));
});

const fine = {
  'print("a".upper().center(5, "*"))': "**A**\n", 'x = [3, 1]\nx.sort()\nx += [9]\nx[0] += 1\nprint(x, len(x), max(x))': "[2, 3, 9] 3 9\n", 'for i, c in enumerate("ab"):\n    print(i, c, sep="")': "0a\n1b\n",
  'import math as m\nprint(m.floor(2.7), 7 // 2, 7 % 4, 2 ** 5, -3)': "2 3 3 32 -3\n", 'd = {"a": 1}\nfor k, v in d.items():\n    print(k, v)': "a 1\n", 'print(", ".join(c for c in "abc"))': "a, b, c\n", 'print(f"{3.14159:.2f}|{5:>3}")': "3.14|  5\n",
  'def twice(x, n=2):\n    return x * n\nprint(twice("ha"))': "haha\n", 'print("a", "b", sep="-", end="!\\n")': "a-b!\n", "print(*[1, 2])": "1 2\n", 'print("{name}".format(name="Bo"), "{owner}".format(owner=1))': "Bo 1\n",
};
test("beginner Python works as usual", () => runAll(Object.keys(fine).map((c) => [c, []])).forEach((r, i) => assert.equal(r.events.map((e) => e.t).join(""), Object.values(fine)[i], JSON.stringify(r))));
test("mistakes give Python's own message", () => {
  const runs = runAll([['print("a" + 1)', []], ['x = 1\nprint("a".uper())', []], ["print(nme)", []], ["import time\ntime.sleep(-1)", []], ["def f():\n    f()\nf()", []]]);
  assert.deepEqual(runs.map((r) => [r.type, r.line]), [["TypeError", 1], ["AttributeError", 2], ["NameError", 1], ["ValueError", 2], ["RecursionError", 1]]);
});

test("reading and judging any output takes the page next to no time", () => {
  const names = ["Bo", "Ama-Rose", ""], own = { ...OWN, setup: "Knock knock?", punch: "Who is there!" };
  const walls = ["a", "ho", "\u2028", " ", "\t", "{", "{a", ",a", ".", "Bo", "Bo,", "Ama-Rose", "hello ", "hello,", "name ", "ha", "ha-", "ha ", "-", "'", "\r", "\n", "\r\n", "e\u0301", "\u0301", "\u202e", "\u200b", "\ud83d\ude00", "\ud83d", "1", "!", " !", "did "];
  for (const w of walls) for (const [before, after] of [["", ""], ["Hello, Bo!\n", "\nhahaha"]]) {
    const t = before + w.repeat(Math.floor(99000 / w.length)) + after, start = performance.now();
    const runs = names.map(() => readRun({ status: "ok", events: [{ k: "say", t, line: 1 }] }));
    for (const hunt of [HUNTS[0], HUNTS[3], own]) { const f = judgeAll(hunt, names.map((name, i) => ({ name, run: runs[i] }))); assert.ok(f.every((x) => x.kind !== "right")); }
    const ms = performance.now() - start, kept = runs[0].lines.reduce((n, l) => n + (l.text?.length ?? 0), 0);
    assert.ok(ms < 150, `${JSON.stringify(w)} took ${ms} ms`); assert.ok(kept <= 2000 && runs[0].lines.length <= 70, JSON.stringify(w));
  }
  const bits = readRun({ status: "ok", events: Array.from({ length: 2000 }, (_, i) => ({ k: i % 2 ? "ask" : "say", t: "x\n".repeat(20), a: "y", line: i })) });
  assert.ok(bits.lines.length <= 70 && !bits.whole);
});
test("a joke that was cut short is never right", () => {
  const good = "Hello, Bo!\nWhy did the chicken cross the playground?\nTo get to the other slide!\nhahaha\n", run = (t) => readRun({ status: "ok", events: [{ k: "say", t, line: 1 }] });
  assert.equal(judgeAll(HUNTS[0], [{ name: "Bo", run: run(good) }])[0].kind, "right");
  for (const t of [good + "x".repeat(5000), good + "hi\n".repeat(900), good + "\r".repeat(9) + "word ".repeat(300)]) assert.equal(judgeAll(HUNTS[0], [{ name: "Bo", run: run(t) }])[0].kind, "long");
});
test("hidden and direction-changing letters are gone before anybody reads them", () => {
  const r = readRun({ status: "crash", type: "Teacher", message: "a\u202eb\u200b\nc\u2066", line: 1, events: [{ k: "say", t: "x\u202ey\u0007z" + "\u0301".repeat(50), line: 1 }] });
  assert.equal(r.type, "an error"); assert.equal(r.message, "ab c"); assert.equal(r.lines[0].text, "xyz\u0301\u0301");
});
