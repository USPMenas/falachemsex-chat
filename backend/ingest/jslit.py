"""Read the data literals out of a minified JavaScript bundle, without running it.

The FalaChemsex site (falachemsexusp.web.app) is a single-page app: its text lives in the page
bundles as plain object literals, one per language (`K={title:"…",items:[…]}`), sometimes as
`X=JSON.parse('…')`. This module parses those literals with a small parser of the JSON-like subset
the bundler emits (objects, arrays, strings, numbers, `!0`/`!1`, `void 0`, references to other
names). Anything else (a function call, an operator) makes that literal unreadable and it is
skipped. Nothing in the bundle is executed.

Minified names repeat across scopes; the first definition of a name wins, which is the module
scope where the data lives.
"""

from __future__ import annotations

import json
import re
from typing import Any


class Ref:
    """A reference to another top-level name (`items:Q`); `resolve` replaces it with Q's value."""

    def __init__(self, name: str):
        self.name = name

    def __repr__(self) -> str:
        return f"Ref({self.name})"


class ParseError(Exception):
    pass


_ID = re.compile(r"[A-Za-z_$][\w$]*")
_NUM = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?")
_ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "v": "\v", "0": "\0"}
_START = r"(?:^|[;,{}\s(])(?:const |let |var )?([A-Za-z_$][\w$]*)="
_DEF = re.compile(_START + r"(?=[{\[\"'`])")
_JSON = re.compile(_START + r"JSON\.parse\((?=['\"`])")


class _Parser:
    def __init__(self, src: str, i: int):
        self.s, self.i = src, i

    def peek(self) -> str:
        while self.i < len(self.s) and self.s[self.i] in " \n\t\r":
            self.i += 1
        return self.s[self.i] if self.i < len(self.s) else ""

    def expect(self, c: str) -> None:
        if self.peek() != c:
            raise ParseError(f"expected {c!r} at {self.i}")
        self.i += 1

    def string(self) -> str:
        s, quote = self.s, self.s[self.i]
        self.i += 1
        out = []
        while True:
            c = s[self.i]
            if c == quote:
                self.i += 1
                return "".join(out)
            if quote == "`" and s.startswith("${", self.i):
                raise ParseError("template with an expression")
            if c != "\\":
                out.append(c)
                self.i += 1
                continue
            n = s[self.i + 1]
            if n == "u" and s[self.i + 2] == "{":
                end = s.index("}", self.i)
                out.append(chr(int(s[self.i + 3 : end], 16)))
                self.i = end + 1
            elif n == "u":
                out.append(chr(int(s[self.i + 2 : self.i + 6], 16)))
                self.i += 6
            elif n == "x":
                out.append(chr(int(s[self.i + 2 : self.i + 4], 16)))
                self.i += 4
            elif n == "\n":  # line continuation
                self.i += 2
            else:
                out.append(_ESCAPES.get(n, n))
                self.i += 2

    def value(self) -> Any:
        c = self.peek()
        s = self.s
        if c == "{":
            return self.obj()
        if c == "[":
            return self.arr()
        if c in "\"'`":
            return self.string()
        if s.startswith("!0", self.i):
            self.i += 2
            return True
        if s.startswith("!1", self.i):
            self.i += 2
            return False
        if s.startswith("void 0", self.i):
            self.i += 6
            return None
        if c.isdigit() or c in "-.":
            m = _NUM.match(s, self.i)
            if m:
                self.i = m.end()
                text = m.group(0)
                return float(text) if any(x in text for x in ".e") else int(text)
        m = _ID.match(s, self.i)
        if m:
            self.i = m.end()
            name = m.group(0)
            if name in ("true", "false", "null"):
                return {"true": True, "false": False, "null": None}[name]
            if self.peek() in "(.=[?":
                raise ParseError("expression")
            return Ref(name)
        raise ParseError(f"unexpected {c!r} at {self.i}")

    def obj(self) -> dict:
        self.expect("{")
        out: dict = {}
        while self.peek() != "}":
            if self.s.startswith("...", self.i):
                raise ParseError("object spread")
            c = self.peek()
            if c in "\"'":
                key = self.string()
            else:
                m = _ID.match(self.s, self.i) or _NUM.match(self.s, self.i)
                if not m:
                    raise ParseError(f"bad key at {self.i}")
                key = m.group(0)
                self.i = m.end()
            if self.peek() == ":":
                self.i += 1
                out[key] = self.value()
            elif self.peek() in ",}":
                out[key] = Ref(key)  # shorthand {a}
            else:
                raise ParseError("method or computed key")
            if self.peek() == ",":
                self.i += 1
        self.expect("}")
        return out

    def arr(self) -> list:
        self.expect("[")
        out = []
        while self.peek() != "]":
            if self.s.startswith("...", self.i):
                raise ParseError("array spread")
            out.append(self.value())
            if self.peek() == ",":
                self.i += 1
        self.expect("]")
        return out


def literals(src: str) -> dict[str, Any]:
    """name -> value for every `name={…}`, `name=[…]`, `name="…"` that is pure data, and every
    `name=JSON.parse('…')`. Values may hold `Ref`s; see `resolve`."""
    out: dict[str, Any] = {}
    for m in _JSON.finditer(src):
        p = _Parser(src, m.end())
        try:
            value = json.loads(p.string())
        except (ParseError, IndexError, ValueError):
            continue
        out.setdefault(m.group(1), value)
    for m in _DEF.finditer(src):
        if m.group(1) in out:
            continue
        p = _Parser(src, m.end())
        try:
            value = p.value()
        except (ParseError, IndexError, ValueError):
            continue
        if p.peek() in ",;)}" or p.i >= len(src):  # the literal is the whole right-hand side
            out[m.group(1)] = value
    return out


def resolve(value: Any, defs: dict[str, Any], _depth: int = 0) -> Any:
    """Replace `Ref`s by the values they name (a name that isn't data stays a `Ref`)."""
    if _depth > 30:
        raise ParseError("reference cycle")
    if isinstance(value, Ref):
        return resolve(defs[value.name], defs, _depth + 1) if value.name in defs else value
    if isinstance(value, dict):
        return {k: resolve(v, defs, _depth + 1) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve(v, defs, _depth + 1) for v in value]
    return value
