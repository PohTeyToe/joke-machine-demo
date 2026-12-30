"""Runs one joke program and writes down what it said.

A guest program may use only the Python listed here. Everything else is refused before it runs.
Method calls and arithmetic go through call() and op(), which check the real values as it runs, so
there is no attribute, class or pattern a program could use to reach Python's insides.

This list is the first wall. The second is sandbox/frame.html, which gives every program its own
throwaway Python with no network and no way to touch the page.
"""
import ast
import builtins
import json
import math
import operator
import random
import re
import string
import sys
import time
import warnings

FILE = "<joke>"
SECONDS = 1.5          # thinking time for one telling
LINES = 60             # lines it may say
LETTERS = 100_000      # letters it may say, and the longest text or list it may build
NAPS = 10              # seconds of time.sleep
QUESTIONS = 10         # calls to input()
BITS = 2_000           # separate pieces it may say them in


class Stop(BaseException):
    """We stopped it. `why` and `n` are facts about what it had done, for an honest message."""

    def __init__(self, why, n=0):
        self.why, self.n = why, n


class NeedAnswer(BaseException):
    """input() was called and nobody has answered yet."""


class Blocked(Exception):
    """Python the machine doesn't run."""

    def __init__(self, what, line=0):
        self.what, self.line = what, line


# ---------------------------------------------------------------- what a program may contain

STATEMENTS = (ast.Module, ast.Expr, ast.Assign, ast.AugAssign, ast.If, ast.For, ast.While, ast.Break,
              ast.Continue, ast.Pass, ast.FunctionDef, ast.arguments, ast.arg, ast.Return, ast.Import, ast.ImportFrom)
EXPRESSIONS = (ast.Constant, ast.Name, ast.Load, ast.Store, ast.JoinedStr, ast.FormattedValue, ast.BinOp, ast.UnaryOp,
               ast.BoolOp, ast.Compare, ast.IfExp, ast.Call, ast.keyword, ast.Starred, ast.List, ast.Tuple, ast.Dict,
               ast.Subscript, ast.Slice, ast.Attribute, ast.ListComp, ast.GeneratorExp, ast.comprehension)
SIGNS = (ast.And, ast.Or, ast.Not, ast.USub, ast.UAdd, ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE,
         ast.In, ast.NotIn, ast.Is, ast.IsNot)
ALLOWED = frozenset(STATEMENTS + EXPRESSIONS + SIGNS)
OPERATORS = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.FloorDiv: "//", ast.Mod: "%", ast.Pow: "**"}
WORDS = {ast.ClassDef: "class", ast.Match: "match", ast.Try: "try", ast.TryStar: "try", ast.With: "with", ast.Lambda: "lambda",
         ast.Delete: "del", ast.Global: "global", ast.Nonlocal: "nonlocal", ast.Raise: "raise", ast.Assert: "assert",
         ast.NamedExpr: ":=", ast.Yield: "yield", ast.YieldFrom: "yield", ast.Await: "await", ast.AsyncFunctionDef: "async",
         ast.AsyncFor: "async", ast.AsyncWith: "async", ast.Set: "a set", ast.SetComp: "a set", ast.DictComp: "a dict comprehension",
         ast.AnnAssign: "a type hint", ast.TypeAlias: "type"}

TOOLBOXES = {"random": ("choice", "randint", "random", "shuffle", "sample", "uniform"),
             "time": ("sleep",), "math": ("floor", "ceil", "sqrt", "pi")}
METHODS = {
    str: set("""upper lower title capitalize swapcase casefold strip lstrip rstrip replace split splitlines join format
        startswith endswith find index count isdigit isnumeric isalpha isalnum isupper islower isspace center ljust rjust
        zfill removeprefix removesuffix""".split()),
    list: set("append extend insert pop remove sort reverse index count copy clear".split()),
    tuple: {"index", "count"},
    dict: {"get", "keys", "values", "items", "pop"},
}
WIDE_SPEC = re.compile(r"[{}*]|\d{4}")


class Rewriter(ast.NodeTransformer):
    """Refuses anything not listed, and sends the rest through the checked helpers.

    The helpers have names like $call, which nobody can type in a program.
    """

    def refuse(self, what, node):
        raise Blocked(what, getattr(node, "lineno", 0))

    def visit(self, node):
        kind = type(node)
        if kind not in ALLOWED:
            self.refuse(WORDS.get(kind, kind.__name__), node)
        return super().visit(node)

    def helper(self, name, node, *args, keywords=()):
        new = ast.Call(ast.Name("$" + name, ast.Load()), list(args), list(keywords))
        return ast.fix_missing_locations(ast.copy_location(new, node))

    def name(self, name, node):
        if name.startswith("__"):
            self.refuse(name, node)

    def visit_Name(self, node):
        self.name(node.id, node)
        if isinstance(node.ctx, ast.Load) and node.id not in GUEST and node.id not in self.made and hasattr(builtins, node.id):
            self.refuse(node.id, node)
        return node

    def visit_Constant(self, node):
        if type(node.value) not in (str, int, float, bool, type(None)):
            self.refuse(repr(node.value)[:20], node)
        node.kind = None
        return node

    def visit_FunctionDef(self, node):
        self.name(node.name, node)
        if node.decorator_list or node.returns or getattr(node, "type_params", None):
            self.refuse("that kind of def", node)
        return self.generic_visit(node)

    def visit_arg(self, node):
        self.name(node.arg, node)
        if node.annotation:
            self.refuse("a type hint", node)
        return node

    def modules(self, node, pairs):
        return [ast.copy_location(ast.Assign([ast.Name(as_name, ast.Store(), lineno=node.lineno, col_offset=0)], value), node)
                for as_name, value in pairs]

    def visit_Import(self, node):
        for a in node.names:
            if a.name not in TOOLBOXES:
                self.refuse(f"import {a.name}", node)
            self.name(a.asname or a.name, node)
        return self.modules(node, [(a.asname or a.name, self.helper("toolbox", node, ast.Constant(a.name))) for a in node.names])

    def visit_ImportFrom(self, node):
        for a in node.names:
            if node.level or a.name not in TOOLBOXES.get(node.module, ()):
                self.refuse(f"from {node.module} import {a.name}", node)
            self.name(a.asname or a.name, node)
        return self.modules(node, [(a.asname or a.name, self.helper("get", node, self.helper("toolbox", node, ast.Constant(node.module)), ast.Constant(a.name)))
                                   for a in node.names])

    def visit_Attribute(self, node):
        if not isinstance(node.ctx, ast.Load) or node.attr.startswith("_"):
            self.refuse("." + node.attr, node)
        return self.helper("get", node, self.visit(node.value), ast.Constant(node.attr))

    def visit_Call(self, node):
        if any(k.arg is None for k in node.keywords):
            self.refuse("**", node)
        for k in node.keywords:
            self.name(k.arg, node)
        keywords = [ast.keyword(k.arg, self.visit(k.value)) for k in node.keywords]
        args = [ast.Starred(self.visit(a.value), ast.Load()) if isinstance(a, ast.Starred) else self.visit(a) for a in node.args]
        if isinstance(node.func, ast.Attribute):
            if node.func.attr.startswith("_"):
                self.refuse("." + node.func.attr, node)
            return self.helper("call", node, self.visit(node.func.value), ast.Constant(node.func.attr), *args, keywords=keywords)
        return ast.fix_missing_locations(ast.copy_location(ast.Call(self.visit(node.func), args, keywords), node))

    def visit_Dict(self, node):
        if None in node.keys:
            self.refuse("**", node)
        return self.generic_visit(node)

    def visit_Starred(self, node):
        self.refuse("*", node)

    def sign(self, node):
        if type(node.op) not in OPERATORS:
            self.refuse(type(node.op).__name__, node)
        return ast.Constant(OPERATORS[type(node.op)])

    def visit_BinOp(self, node):
        return self.helper("op", node, self.sign(node), self.visit(node.left), self.visit(node.right))

    def visit_AugAssign(self, node):
        if not isinstance(node.target, (ast.Name, ast.Subscript)):
            self.refuse("that kind of +=", node)
        read = ast.parse(ast.unparse(node.target), mode="eval").body
        for n in ast.walk(read):
            ast.copy_location(n, node)
        value = self.helper("op", node, self.sign(node), self.visit(read), self.visit(node.value))
        return ast.copy_location(ast.Assign([self.visit(node.target)], value), node)

    def visit_JoinedStr(self, node):
        for part in node.values:
            if isinstance(part, ast.FormattedValue) and part.format_spec:
                spec = part.format_spec.values
                if any(not isinstance(s, ast.Constant) or WIDE_SPEC.search(s.value) for s in spec):
                    self.refuse("that kind of { : }", node)
        parts = [ast.copy_location(ast.FormattedValue(self.visit(p.value), p.conversion, p.format_spec), p)
                 if isinstance(p, ast.FormattedValue) else p for p in node.values]
        return self.helper("fits", node, ast.copy_location(ast.JoinedStr(parts), node))

    def visit_GeneratorExp(self, node):
        return self.visit(ast.copy_location(ast.ListComp(node.elt, node.generators), node))


# ---------------------------------------------------------------- the checked helpers

SIZED = (str, list, tuple, dict, range)


def fits(value):
    """Text and lists stay small enough to handle."""
    if type(value) in SIZED:
        try:
            n = len(value)
        except OverflowError:
            n = value.stop
        if n > LETTERS:
            raise Stop("text" if type(value) is str else "list", n)
    elif type(value) is int and value.bit_length() > 10_000:
        raise Stop("number")
    return value


def op(sign, a, b):
    ta, tb = type(a), type(b)
    if sign == "*":
        for text, times in ((a, b), (b, a)):
            if type(text) in (str, list, tuple) and type(times) in (int, bool) and times > 0 and len(text) * times > LETTERS:
                raise Stop("text" if type(text) is str else "list", len(text) * times)
    elif sign == "**" and ta in (int, bool) and tb in (int, bool) and b > 0 and abs(a) > 1 and a.bit_length() * b > 10_000:
        raise Stop("number")
    elif sign == "%" and ta is str:
        if re.search(r"%[^a-zA-Z%]*(\*|\d{4})", a):
            raise Blocked("that kind of %")
    return fits(SIGNS_DO[sign](a, b))


SIGNS_DO = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv,
            "//": operator.floordiv, "%": operator.mod, "**": operator.pow}


class Toolbox:
    """What `import random`, `import time` and `import math` hand over: only the listed tools."""

    def __init__(self, name, tools):
        self.name, self.tools = name, tools

    def __repr__(self):
        return f"<module '{self.name}'>"


class Tool:
    """A method somebody mentioned without calling it, as in print(name.upper)."""

    def __init__(self, call, owner, name):
        self.go, self.text = lambda *a, **k: call(owner, name, *a, **k), f"<built-in method {name} of {type(owner).__name__} object>"

    def __call__(self, *a, **k):
        return self.go(*a, **k)

    def __repr__(self):
        return self.text


def call(owner, name, /, *args, **named):
    kind = type(owner)
    if kind is Toolbox:
        tool = owner.tools.get(name)
        if not callable(tool):
            raise Blocked(f"{owner.name}.{name}")
        return tool(*args, **named)
    if name not in METHODS.get(kind, ()):
        if not hasattr(kind, name):
            raise AttributeError(f"'{kind.__name__}' object has no attribute '{name}'")
        raise Blocked("." + name)
    args = [fits(a) for a in args]
    if kind is str:
        if name in ("center", "ljust", "rjust", "zfill") and args and type(args[0]) is int and args[0] > LETTERS:
            raise Stop("text", args[0])
        if name == "replace" and len(args) > 1 and type(args[0]) is type(args[1]) is str:
            size = len(owner) + (owner.count(args[0])) * (len(args[1]) - len(args[0]))
            if size > LETTERS:
                raise Stop("text", size)
        if name == "join" and args and type(args[0]) in (list, tuple):
            size = len(owner) * len(args[0]) + sum(len(x) for x in args[0] if type(x) is str)
            if size > LETTERS:
                raise Stop("text", size)
        if name == "format":
            for _, field, spec, _ in string.Formatter().parse(owner):
                if field and not re.fullmatch(r"\w+", field) or spec and WIDE_SPEC.search(spec):
                    raise Blocked("that kind of {}")
    if name == "extend" and args and type(args[0]) in SIZED and len(owner) + len(args[0]) > LETTERS:
        raise Stop("list", len(owner) + len(args[0]))
    result = getattr(owner, name)(*args, **named)
    return fits(list(result) if kind is dict and name in ("keys", "values", "items") else result)


def get(owner, name):
    if type(owner) is Toolbox:
        if name not in owner.tools:
            raise Blocked(f"{owner.name}.{name}")
        return owner.tools[name]
    if name in METHODS.get(type(owner), ()):
        return Tool(call, owner, name)
    if hasattr(type(owner), name):
        raise Blocked("." + name)
    raise AttributeError(f"'{type(owner).__name__}' object has no attribute '{name}'")


def careful(function, whole=False):
    """A built-in that first checks it isn't handed something enormous."""

    def checked(*args, **named):
        result = function(*[fits(a) for a in args], **named)
        return fits(list(result) if whole else result)

    checked.__name__ = checked.__qualname__ = function.__name__
    return checked


GUEST = {f.__name__: careful(f) for f in (str, int, float, bool, list, tuple, dict, len, abs, round, sum, min, max, sorted, ord, chr, any, all)}
GUEST |= {f.__name__: careful(f, whole=True) for f in (enumerate, zip, reversed)}
GUEST |= {"range": lambda *a: range(*a), "print": None, "input": None}


# ---------------------------------------------------------------- one telling

class Recorder:
    def __init__(self):
        self.events, self.letters, self.lines, self.naps, self.asked = [], 0, 0, 0, 0

    def add(self, event, letters=0):
        self.letters += letters
        last = self.events[-1] if self.events else None
        if last and event["k"] == last["k"] == "say" and event["line"] == last["line"]:
            last["t"] += event["t"]
        else:
            self.events.append(event)
        if len(self.events) > BITS:
            raise Stop("bits", BITS)
        if self.letters > LETTERS:
            raise Stop("letters", LETTERS)
        if self.lines > LINES:
            raise Stop("lines", LINES)

    def write(self, text):
        line = here()
        self.lines += text.count("\n")
        self.add({"k": "say", "t": [text[:LETTERS]], "line": line}, len(text))


def here():
    frame = sys._getframe(1)
    while frame and frame.f_code.co_filename != FILE:
        frame = frame.f_back
    return frame.f_lineno if frame else 0


def tell(compiled, answers):
    rec = Recorder()
    dice = random.Random(7)  # the same luck every time, so a telling can be repeated

    def guest_print(*args, **named):
        if "file" in named:
            raise Blocked("print(file=)")
        print(*args, **named, file=rec)

    def guest_input(prompt="", /):
        line, prompt = here(), str(prompt)[:400]
        rec.asked += 1
        rec.lines += 1
        if rec.asked > QUESTIONS:
            raise Stop("questions", QUESTIONS)
        if rec.asked > len(answers):
            rec.add({"k": "ask", "t": prompt, "line": line})
            raise NeedAnswer
        rec.add({"k": "ask", "t": prompt, "a": answers[rec.asked - 1], "line": line}, len(prompt))
        return answers[rec.asked - 1]

    def sleep(seconds):
        if type(seconds) not in (int, float, bool):
            raise TypeError(f"'{type(seconds).__name__}' object cannot be interpreted as an integer")
        if seconds != seconds:
            raise ValueError("Invalid value NaN (not a number)")
        if seconds < 0:
            raise ValueError("sleep length must be non-negative")
        rec.naps += seconds
        if rec.naps > NAPS:
            raise Stop("nap", NAPS)
        rec.add({"k": "wait", "s": float(seconds), "line": here()})

    tools = {"random": {n: careful(getattr(dice, n)) for n in TOOLBOXES["random"]}, "time": {"sleep": sleep},
             "math": {n: getattr(math, n) for n in TOOLBOXES["math"]}}
    env = {**GUEST, "print": guest_print, "input": guest_input, "$call": call, "$get": get, "$op": op, "$fits": fits,
           "$toolbox": lambda name: Toolbox(name, tools[name])}
    end = time.monotonic() + SECONDS
    ticks = 0

    def watch(frame, event, arg):
        nonlocal ticks
        if frame.f_code.co_filename != FILE:
            return None
        ticks += 1
        if ticks % 64 == 0 and time.monotonic() > end:
            raise Stop("time", SECONDS)
        return watch

    result, space = {"status": "ok"}, {"__builtins__": env}
    try:
        sys.settrace(watch)
        try:
            exec(compiled, space)
        finally:
            sys.settrace(None)
    except NeedAnswer:
        result["status"] = "asking"
    except Stop as e:
        result.update(status="stopped", why=e.why, n=min(e.n, 10**15))
    except Blocked as e:
        result.update(status="blocked", message=str(e.what)[:60], line=e.line or line_of(e))
    except MemoryError:
        result.update(status="stopped", why="memory", n=0)
    except BaseException as e:
        result.update(status="crash", type=type(e).__name__, message=str(e)[:300], line=line_of(e))
    space.clear()
    result["events"] = [{**e, "t": "".join(e["t"])} if e["k"] == "say" else e for e in rec.events]
    return result


def line_of(error):
    line, tb = 0, error.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    return line


def run(code, jobs):
    """Tell one program's joke once for each list of typed answers."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            tree = ast.parse(code, FILE)
            rewriter = Rewriter()
            rewriter.made = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
            rewriter.made |= {n.name for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)} | {n.arg for n in ast.walk(tree) if isinstance(n, ast.arg)}
            rewriter.made |= {a.asname or a.name for n in ast.walk(tree) if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names}
            compiled = compile(ast.fix_missing_locations(rewriter.visit(tree)), FILE, "exec")
    except Blocked as e:
        early = {"status": "blocked", "message": str(e.what)[:60], "line": e.line}
    except SyntaxError as e:
        early = {"status": "crash", "type": type(e).__name__, "message": str(e.msg)[:300], "line": e.lineno or 0}
    except (RecursionError, MemoryError, ValueError) as e:
        early = {"status": "crash", "type": type(e).__name__, "message": str(e)[:300], "line": 0}
    else:
        results = []
        for answers in jobs:
            results.append(tell(compiled, answers))
            if results[-1]["status"] == "stopped":
                break  # it would only be stopped again, and the class is waiting
        return results
    return [{**early, "events": []}]


def run_json(code, jobs_json):
    return json.dumps(run(str(code), json.loads(jobs_json)))
