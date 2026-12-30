"""Runs one joke program and writes down what it said.

Loaded once into Pyodide. The page calls run_json(code, answers_json) and gets back a list of
events (said, asked, paused) with the line number that caused each one.
"""
import ast
import builtins
import json
import math
import random
import re
import sys
import time
import types

FILE = "<joke>"
MAX_CHARS = 6000

SAFE = """abs all any ascii bin bool chr dict divmod enumerate filter float format frozenset hash hex
int isinstance issubclass iter len list map max min next oct ord pow range repr reversed round set
slice sorted str sum tuple zip object type super property staticmethod classmethod
True False None NotImplemented Ellipsis __build_class__ print
ArithmeticError AssertionError AttributeError EOFError Exception IndexError KeyError
KeyboardInterrupt LookupError MemoryError NameError NotImplementedError OverflowError
RecursionError RuntimeError StopIteration SyntaxError TypeError UnicodeError ValueError
ZeroDivisionError""".split()

HIDDEN = re.compile(r"^(_|gi_|f_|cr_|tb_|ag_|co_|func_|mro$|with_traceback$)")


class Stop(BaseException):
    """The joke went on too long."""


class NeedAnswer(BaseException):
    """input() was called and nobody has answered yet."""


class Blocked(Exception):
    pass


def guard(tree):
    """Only plain Python gets in: no way to reach the page, the network or Python's insides."""
    for node in ast.walk(tree):
        line = getattr(node, "lineno", 1)
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            mods = [a.name for a in node.names] if isinstance(node, ast.Import) else [node.module]
            for m in mods:
                if m not in ("random", "time", "math"):
                    raise Blocked(f"import {m}", line)
        name = None
        if isinstance(node, ast.Attribute):
            name = node.attr
        elif isinstance(node, ast.Name) and node.id.startswith("__") and node.id != "__name__":
            name = node.id
        elif isinstance(node, ast.MatchClass):
            name = next((k for k in node.kwd_attrs if HIDDEN.match(k)), None)
        if name and (HIDDEN.match(name) or name.startswith("__")):
            raise Blocked(name, line)


class Recorder:
    def __init__(self):
        self.events = []
        self.chars = 0

    def write(self, text):
        text = str(text)
        frame = sys._getframe(1)
        while frame and frame.f_code.co_filename != FILE:
            frame = frame.f_back
        line = frame.f_lineno if frame else 0
        room = MAX_CHARS - self.chars
        self.chars += len(text)
        self.events.append({"k": "say", "t": text[:max(room, 0)], "line": line})
        if self.chars > MAX_CHARS:
            raise Stop("chatter")
        return len(text)

    def flush(self):
        pass


def run(code, answers, budget=1.5):
    rec = Recorder()
    answers = list(answers)
    asked = [0]

    def fake_input(prompt=""):
        line = sys._getframe(1).f_lineno
        prompt = str(prompt)[:400]
        if asked[0] >= len(answers):
            rec.events.append({"k": "ask", "t": prompt, "line": line})
            raise NeedAnswer
        value = str(answers[asked[0]])
        asked[0] += 1
        rec.events.append({"k": "ask", "t": prompt, "a": value, "line": line})
        return value

    def fake_sleep(seconds):
        rec.events.append({"k": "wait", "s": float(seconds), "line": sys._getframe(1).f_lineno})

    def pick(module, *names):
        return types.SimpleNamespace(**{n: getattr(module, n) for n in names})

    dice = random.Random(7)
    modules = {
        "random": pick(dice, "choice", "randint", "random", "shuffle", "sample", "uniform"),
        "time": types.SimpleNamespace(sleep=fake_sleep),
        "math": pick(math, "floor", "ceil", "sqrt", "pi"),
    }

    def fake_import(name, g=None, l=None, fromlist=(), level=0):
        return modules[name]

    env = {n: getattr(builtins, n) for n in SAFE}
    env["input"] = fake_input
    env["__import__"] = fake_import

    result = {"status": "ok"}
    old_out = sys.stdout
    deadline = time.monotonic() + budget
    ticks = [0]

    def watch(frame, event, arg):
        if frame.f_code.co_filename != FILE:
            return None
        ticks[0] += 1
        if ticks[0] & 63 == 0 and time.monotonic() > deadline:
            raise Stop("forever")
        return watch

    try:
        tree = ast.parse(code, FILE)
        guard(tree)
        compiled = compile(tree, FILE, "exec")
        sys.stdout = rec
        sys.settrace(watch)
        try:
            exec(compiled, {"__builtins__": env, "__name__": "__main__"})
        finally:
            sys.settrace(None)
            sys.stdout = old_out
    except NeedAnswer:
        result["status"] = "asking"
    except Stop as e:
        result["status"] = "endless"
        result["why"] = str(e)
    except Blocked as e:
        result.update(status="blocked", message=e.args[0], line=e.args[1])
    except SyntaxError as e:
        result.update(status="crash", type=type(e).__name__, message=e.msg, line=e.lineno or 0)
    except (SystemExit, KeyboardInterrupt):
        pass
    except BaseException as e:
        line = 0
        tb = e.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == FILE:
                line = tb.tb_lineno
            tb = tb.tb_next
        result.update(status="crash", type=type(e).__name__, message=str(e)[:300], line=line)
    result["events"] = rec.events
    return result


def run_json(code, answers_json):
    return json.dumps(run(code, json.loads(answers_json)))
