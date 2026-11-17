"""Structure: turn converted lines into a heading tree and render it as Markdown.

Levels are fixed for every document:
  1 = chapter, 2 = entry (a substance, an interaction pair: the parent unit for expansion),
  3 = label (a subsection: the chunk unit).

Each document has a rules module (ingest/rules/<name>.py) with a `classify(line, ctx)` function
that says whether a line is a heading, should be dropped, or is body text. Overrides from
ingest/overrides.yaml are applied first.

Every word the source has and the Markdown doesn't must be accounted for: heading rewrites
("1) Álcool + GHB" -> "Álcool + GHB") and drops are recorded as `Removal`s, which Verify uses.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, field
from types import ModuleType
from typing import Literal

from ingest.convert import Line
from ingest.normalize import tokens


@dataclass
class Heading:
    level: Literal[1, 2, 3]
    title: str
    rest: str = ""  # body text after the label on the same line ("Classe: Estimulante.")


@dataclass
class Drop:
    reason: str


@dataclass
class Context:
    chapter: str | None = None
    entry: str | None = None
    label: str | None = None
    next: Line | None = None  # lookahead, for rules that depend on what follows


@dataclass
class Removal:
    text: str  # the removed words, as text
    reason: str
    line_index: int


@dataclass
class Node:
    level: int  # 0 = document root
    title: str
    blocks: list[tuple[str, str]] = field(default_factory=list)  # (kind, markdown)
    children: list[Node] = field(default_factory=list)
    line_index: int = -1

    def walk(self):
        yield self
        for c in self.children:
            yield from c.walk()

    def body_chars(self) -> int:
        return sum(len(md) for _, md in self.blocks)

    def total_chars(self) -> int:
        return sum(n.body_chars() for n in self.walk())


END = "__END__"  # `until` value meaning "to the end of the document"


@dataclass
class Override:
    text: str
    reason: str
    until: str | None = None  # drop from `text` up to (not including) this line, or END
    move_before: str | None = None  # instead of dropping, move the line before this one
    prefix: bool = False  # match lines that start with `text`
    matched: int = 0

    def matches(self, text: str) -> bool:
        return text == self.text or (self.prefix and text.startswith(self.text))


@dataclass
class Structured:
    root: Node
    removals: list[Removal]
    images: list[dict]  # {path, context}
    unused_bold: list[dict]  # whole-bold lines that ended up as body text {path, text}
    unmatched_overrides: list[Override]
    moved: list[str]  # text of moved lines: missing at their source position, added at the target


class RulesError(Exception):
    pass


def norm_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def label_match(text: str, vocab: list[str]) -> tuple[str, str] | None:
    """Match "Label", "Label:" or "Label: value" against a fixed vocabulary (longest first)."""
    for label in sorted(vocab, key=len, reverse=True):
        if text == label:
            return label, ""
        if text.startswith(label):
            m = re.match(r"\s*:\s*(.*)$", text[len(label) :], re.S)
            if m:
                return label, m.group(1).strip()
    return None


def _removed_words(source: str, kept: list[str], line_index: int) -> str:
    """Words in `source` that are not in `kept`. Errors if `kept` adds a word."""
    have = Counter(tokens(source))
    want = Counter(t for k in kept for t in tokens(k))
    added = want - have
    if added:
        raise RulesError(f"line {line_index}: rewrite adds words {sorted(added)} to {source!r}")
    return " ".join(sorted((have - want).elements()))


def _md_escape_cell(text: str) -> str:
    return text.replace("|", "\\|")


def render_line(line: Line) -> tuple[str, str]:
    if line.kind == "li":
        return "li", "  " * line.level + "- " + line.text
    if line.kind == "box":
        out = []
        for i, row in enumerate(line.rows):
            if i:
                out.append(">")
            for j, text in enumerate(row):
                # The first short line of a box is its title ("Nota técnica:", "BOX 5").
                if i == 0 and j == 0 and len(row) > 1 and len(text) <= 60:
                    text = f"**{text}**"
                out.append(f"> {text}")
        return "box", "\n".join(out)
    if line.kind == "table":
        rows = line.rows
        width = max(len(r) for r in rows)
        rows = [r + [""] * (width - len(r)) for r in rows]
        md = ["| " + " | ".join(_md_escape_cell(c) for c in rows[0]) + " |"]
        md.append("|" + " --- |" * width)
        md += ["| " + " | ".join(_md_escape_cell(c) for c in r) + " |" for r in rows[1:]]
        return "table", "\n".join(md)
    if line.bold and len(line.text) <= 160 and "**" not in line.text:
        return "p", f"**{line.text}**"
    return "p", line.text


def structure(lines: list[Line], rules: ModuleType, overrides: list[Override]) -> Structured:
    all_overrides = overrides
    root = Node(level=0, title="")
    stack: list[Node] = [root]
    ctx = Context()
    removals: list[Removal] = []
    images: list[dict] = []
    unused_bold: list[dict] = []

    def path() -> str:
        return " › ".join(n.title for n in stack[1:])

    def remove(text: str, reason: str, idx: int) -> None:
        if tokens(text):
            removals.append(Removal(text=text, reason=reason, line_index=idx))

    lines, moved = _apply_moves(lines, [o for o in overrides if o.move_before])
    for line in lines:
        if line.index in moved:
            removals.append(Removal(text=line.text, reason="moved by override", line_index=line.index))
    overrides = [o for o in overrides if not o.move_before]

    dropping: Override | None = None
    for i, line in enumerate(lines):
        ctx.next = lines[i + 1] if i + 1 < len(lines) else None

        if line.kind == "image":
            images.append({"path": path(), "context": line.text})
            continue

        if line.drop:
            remove(_line_text(line), line.drop, line.index)
            continue

        text = norm_text(line.text) if line.kind in ("p", "li") else ""

        if dropping is not None:
            if text and text == dropping.until:
                dropping = None
            else:
                remove(_line_text(line), dropping.reason, line.index)
                continue

        if text:
            ov = next((o for o in overrides if o.matches(text)), None)
            if ov is not None:
                ov.matched += 1
                remove(line.text, ov.reason, line.index)
                if ov.until:
                    dropping = ov
                continue

            if not tokens(text):
                continue  # separators like "_____" or a lone "•"

            result = rules.classify(line, ctx)
        else:
            result = None

        if isinstance(result, Drop):
            remove(line.text, result.reason, line.index)
            continue

        if isinstance(result, Heading) and result.level == 3 and _repeats_label(stack, result.title):
            # "Dicas de redução de danos: one line" right before "Dicas de redução de danos:" + list.
            remove(result.title, "label repeated right after itself (merged)", line.index)
            if result.rest:
                stack[-1].blocks.append(("p", result.rest))
            continue

        if isinstance(result, Heading):
            dropped = _removed_words(line.text, [result.title, result.rest], line.index)
            if dropped:
                remove(dropped, "heading rewrite", line.index)
            while stack[-1].level >= result.level:
                stack.pop()
            node = Node(level=result.level, title=result.title, line_index=line.index)
            stack[-1].children.append(node)
            stack.append(node)
            ctx.chapter = stack[1].title if len(stack) > 1 else None
            ctx.entry = stack[2].title if len(stack) > 2 else None
            ctx.label = stack[3].title if len(stack) > 3 else None
            if result.rest:
                node.blocks.append(("p", result.rest))
            continue

        if line.kind in ("p", "li") and line.bold:
            unused_bold.append({"path": path(), "text": text})
        if line.kind == "box" and len(line.rows) > 1:
            # One block per box row, so Chunk can split a long box between rows.
            for row in line.rows:
                stack[-1].blocks.append(render_line(Line(kind="box", rows=[row], index=line.index)))
            continue
        stack[-1].blocks.append(render_line(line))

    if dropping is not None and dropping.until != END:
        raise RulesError(f"override {dropping.text!r}: end line {dropping.until!r} never found")

    return Structured(
        root=root,
        removals=removals,
        images=images,
        unused_bold=unused_bold,
        unmatched_overrides=[o for o in all_overrides if o.matched == 0],
        moved=[l.text for l in lines if l.index in moved],
    )


def _repeats_label(stack: list[Node], title: str) -> bool:
    cur = stack[-1]
    return cur.level == 3 and cur.title == title and stack[-2].children[-1] is cur


def _apply_moves(lines: list[Line], moves: list[Override]) -> tuple[list[Line], set[int]]:
    lines = list(lines)
    moved: set[int] = set()
    for ov in moves:
        src = [i for i, l in enumerate(lines) if l.kind in ("p", "li") and ov.matches(norm_text(l.text))]
        if len(src) != 1:
            raise RulesError(f"move override {ov.text!r}: expected 1 matching line, found {len(src)}")
        line = lines.pop(src[0])
        dst = [i for i, l in enumerate(lines) if l.kind in ("p", "li") and norm_text(l.text) == ov.move_before]
        if len(dst) != 1:
            raise RulesError(f"move override target {ov.move_before!r}: expected 1 line, found {len(dst)}")
        lines.insert(dst[0], line)
        moved.add(line.index)
        ov.matched += 1
    return lines, moved


def _line_text(line: Line) -> str:
    if line.kind in ("box", "table"):
        return " ".join(t for row in line.rows for t in row)
    return line.text


def blocks_md(blocks: list[tuple[str, str]]) -> str:
    """Join rendered blocks: list items on consecutive lines, everything else blank-line separated."""
    out: list[str] = []
    prev = None
    for kind, md in blocks:
        if prev is not None and not (prev == "li" and kind == "li"):
            out.append("")
        out.append(md)
        prev = kind
    return "\n".join(out)


def render_markdown(root: Node, frontmatter: dict) -> str:
    out = ["---"]
    for k, v in frontmatter.items():
        out.append(f"{k}: {'' if v is None else v}")
    out.append("---")
    out.append("")

    def emit_blocks(node: Node) -> None:
        if node.blocks:
            out.append(blocks_md(node.blocks))
            out.append("")

    def emit(node: Node) -> None:
        if node.level:
            out.append("#" * node.level + " " + node.title)
            out.append("")
        emit_blocks(node)
        for c in node.children:
            emit(c)

    emit(root)
    return "\n".join(x for x in out if x is not None).rstrip() + "\n"
