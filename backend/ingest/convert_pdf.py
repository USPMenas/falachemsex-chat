"""Convert a PDF (with a text layer) into the same logical lines as convert.py.

A PDF has no paragraphs, lists or headings: only positioned text. This step rebuilds them from
the layout, and the document's rules module classifies the result like any other document.

- Raw lines on the same baseline are merged ("1.<tab>" and the item text are separate runs).
- Consecutive raw lines become one paragraph when they share size, colour and weight and the
  vertical gap is a normal line gap (a list item's lines on its hanging indent may differ in
  weight); a paragraph cut by a page break is rejoined when it does not end a sentence and the
  next page goes on in lowercase.
- Soft hyphens (U+00AD) at line end are removed and the word rejoined; a line ending in "-" or
  "/" is joined without a space. With `hard_hyphenation = True` in the rules, a line-end "-" is
  taken as a word break too (see Hyphens).
- Lines starting with a bullet glyph become list items (the glyph is dropped; "ºº" and "□" are
  nested items).
- Tables found by PyMuPDF become tables (one column: boxes); their cell text is read from the
  text layer inside each cell, including tables printed sideways.
- Images are recorded for the report (not page backgrounds).

Optional hooks in the rules module:
  furniture(line) -> str | None   reason to drop a raw line (running headers, page numbers, cover
                                   pages…); the line is kept as a `drop` Line so Verify accounts for it
  page_regions(page) -> list[Rect] reading regions of a page in order (columns, halves of a
                                   two-page spread); default: the whole page
  paragraph_break(prev, line) -> bool | None
                                   True: `line` starts a new paragraph; False: it goes on the
                                   paragraph ending in `prev`; None: decide from the layout
  hard_hyphenation = True          the document breaks words with plain hyphens
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, replace
from pathlib import Path
from types import ModuleType

import pymupdf

from ingest.convert import Line, clean

_BOLD = re.compile(r"Bold|Black|Heavy|SemiBold|Semibold|Demi", re.I)
_BULLET = re.compile(r"^(?:[•●▪■◦○►➢✓]|ºº|□(?:\s*□)*)\s*")
# Nested-list glyphs and their level (Manual de Toxicologia: "•", then "ºº", then "□"; the "□" is
# printed twice, in two fonts, on top of each other).
_SUB_BULLETS = {"ºº": 1, "□": 2}
_SENTENCE_END = re.compile(r"[.!?:;…)\]»”\"]$")
# A line that cannot end a paragraph or title ("CONDROLARINGOPLASTIA / REDUÇÃO DA" | "MAÇÃ DE ADÃO").
_OPEN_END = re.compile(r"(?i)(?:\s|^)(?:a|o|as|os|da|de|do|das|dos|e|ou|em|com|para|por|/|—|–)$")


@dataclass
class _Raw:
    text: str
    font: str
    size: float
    color: int
    bold: bool
    x0: float
    y0: float
    x1: float
    y1: float
    page: int

    def as_line(self, **kw) -> Line:
        return Line(
            kind="p", text=self.text, bold=self.bold, page=self.page, font=self.font,
            size=self.size, color=self.color, x=self.x0, y=self.y0, **kw,
        )


def _span_lines(page, clip=None) -> list[dict]:
    d = page.get_text("dict", clip=clip, flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_MEDIABOX_CLIP)
    return [l for b in d["blocks"] if b["type"] == 0 for l in b["lines"]]


def _raw(l: dict, pno: int) -> _Raw | None:
    spans = [s for s in l["spans"] if s["text"]]
    text = "".join(s["text"] for s in spans)
    if not text.strip():
        return None
    weight = Counter()
    for s in spans:
        weight[(s["font"], round(s["size"], 1), s["color"])] += len(s["text"].strip())
    font, size, color = weight.most_common(1)[0][0]
    visible = [s for s in spans if s["text"].strip()]
    bold = all(_BOLD.search(s["font"]) for s in visible)
    x0, y0, x1, y1 = l["bbox"]
    return _Raw(text, font, size, color, bold, x0, y0, x1, y1, pno)


_WORD_END = re.compile(r"([^\W\d_]+)-$")
_WORD_START = re.compile(r"^([^\W\d_]+)")
_COMPOUND = re.compile(r"[^\W\d_]+(?:-[^\W\d_]+)+")
# Pronouns attached with a hyphen ("Espera-se", "torná-lo"): a line break there keeps the hyphen.
_CLITICS = {"se", "lo", "la", "los", "las", "lhe", "lhes", "o", "a", "os", "as", "nos"}
# Prefixes always written with a hyphen ("não-binária", "pós-parto", "ex-cônjuge").
_HYPHEN_PREFIXES = {"não", "pós", "pré", "pró", "ex", "sem", "bem", "recém", "vice", "além", "aquém"}


class Hyphens:
    """Line-end hard hyphens, for documents typeset without soft hyphens ("indiví-" / "duos").

    Decided with the document's own vocabulary (words and hyphenated compounds written inside a
    line elsewhere): the hyphen stays when the document writes "não-binária" elsewhere, goes when
    it writes "nesse" elsewhere. It also stays after a prefix that always takes one ("não-",
    "pós-"). Otherwise it stays before a pronoun ("Espera-" / "se") or a capital after lowercase
    ("anti-" / "HIV"), and goes everywhere else.
    """

    def __init__(self, texts: list[str]):
        self.compounds = {m.group().casefold() for t in texts for m in _COMPOUND.finditer(t)}
        self.words = {w.casefold() for t in texts for w in re.findall(r"[^\W\d_]+", t)}
        self.joined: list[str] = []  # words rejoined without the hyphen, for the report

    def keep(self, a: str, b: str) -> bool:
        left, right = _WORD_END.search(a), _WORD_START.match(b)
        if not left or not right:
            return True
        l, r = left.group(1), right.group(1)
        if f"{l}-{r}".casefold() in self.compounds or l.casefold() in _HYPHEN_PREFIXES:
            return True
        if f"{l}{r}".casefold() not in self.words:
            if r.casefold() in _CLITICS or (r[0].isupper() and not l.isupper()):
                return True
        self.joined.append(l + r)
        return False


def _join(a: str, b: str, hyphens: Hyphens | None = None) -> str:
    a = a.rstrip(" \t\u00a0")
    b = b.lstrip()
    if a.endswith("\u00ad"):
        return a[:-1] + b
    if a.endswith("-") and len(a) > 1 and a[-2].isalpha() and hyphens is not None and not hyphens.keep(a, b):
        return a[:-1] + b
    if a.endswith(("-", "/")) and len(a) > 1 and a[-2].isalnum():
        return a + b
    return a + " " + b


def _same_baseline(lines: list[_Raw]) -> list[_Raw]:
    """Merge raw lines that sit on the same baseline, left to right."""
    rows: list[list[_Raw]] = []
    for r in sorted(lines, key=lambda r: (r.y0 + r.y1) / 2):
        mid = (r.y0 + r.y1) / 2
        row = rows[-1] if rows else None
        if row and abs(mid - (row[0].y0 + row[0].y1) / 2) < 3 and not any(_overlap_x(r, o) for o in row):
            row.append(r)
        else:
            rows.append([r])
    out: list[_Raw] = []
    for row in rows:
        row.sort(key=lambda r: r.x0)
        main = max(row, key=lambda r: len(r.text.strip()))
        out.append(replace(
            main,
            text=" ".join(r.text.strip() for r in row),
            bold=all(r.bold for r in row),
            x0=row[0].x0, y0=min(r.y0 for r in row), x1=row[-1].x1, y1=max(r.y1 for r in row),
        ))
    return out


def _overlap_x(a: _Raw, b: _Raw) -> bool:
    return a.x0 < b.x1 - 1 and b.x0 < a.x1 - 1


def _starts_item(r: _Raw) -> bool:
    return bool(_BULLET.match(r.text.lstrip()) or re.match(r"\s*(\d{1,2}|[a-z]|[ivx]{1,4})[.)][\s\t]", r.text))


def _continues(prev: _Raw, r: _Raw, item: _Raw | None = None) -> bool:
    """Whether raw line `r` goes on the paragraph whose last line is `prev`.

    `item`: the paragraph's first line when it is a list item. A line on the item's hanging indent
    goes on the item even in another weight ("ºº Transtornos … devidos ao uso de" / "outros
    estimulantes – F15.0" in bold).
    """
    if _starts_item(r):
        return False
    hanging = item is not None and r.x0 > item.x0 + 2
    if abs(prev.size - r.size) > 0.6 or prev.color != r.color or (prev.bold != r.bold and not hanging):
        return False
    gap = r.y0 - prev.y1
    return -0.6 * r.size <= gap <= 1.0 * r.size and r.y0 > prev.y0 + 0.5 * r.size


@dataclass
class _Para:
    first: _Raw
    text: str
    last: _Raw


def _paragraphs(lines: list[_Raw], hyphens: Hyphens | None, rules: ModuleType | None = None) -> list[_Para]:
    hook = getattr(rules, "paragraph_break", None)
    paras: list[_Para] = []
    for r in lines:
        joins = None
        if paras and hook is not None:
            brk = hook(paras[-1].last.as_line(), r.as_line())
            joins = None if brk is None else not brk
        if joins is None and paras:
            p = paras[-1]
            joins = _continues(p.last, r, p.first if _starts_item(p.first) else None)
        if joins:
            p = paras[-1]
            p.text = _join(p.text, r.text, hyphens)
            p.last = r
        else:
            paras.append(_Para(r, r.text, r))
    return paras


def _cell_text(page, rect, vertical: bool) -> str:
    lines = [l for l in _span_lines(page, clip=rect)]
    key = (lambda l: (round(l["bbox"][0]), -l["bbox"][3])) if vertical else (lambda l: (round(l["bbox"][3]), l["bbox"][0]))
    text = ""
    for l in sorted(lines, key=key):
        t = "".join(s["text"] for s in l["spans"])
        if t.strip():
            text = _join(text, t) if text else t
    return clean(text.replace("\u00ad", ""))


def _tables(page) -> list[tuple[pymupdf.Rect, list[list[str]]]]:
    out = []
    for t in page.find_tables().tables:
        bbox = pymupdf.Rect(t.bbox)
        dirs = Counter(tuple(round(v) for v in l["dir"]) for l in _span_lines(page, clip=bbox))
        vertical = bool(dirs) and dirs.most_common(1)[0][0] != (1, 0)
        grid = [[_cell_text(page, c, vertical) if c else "" for c in row.cells] for row in t.rows]
        if vertical:
            # Printed sideways (reading bottom to top): the table's columns are the page's rows,
            # last first.
            grid = [list(reversed(col)) for col in zip(*grid)]
        grid = [row for row in grid if any(row)]
        if grid:
            out.append((bbox, grid))
    return out


def _page_tables(page, pno: int, furniture) -> list[tuple[pymupdf.Rect, list[list[str]]]]:
    """Tables of a page, unless every line of it is dropped as furniture (finding tables is the
    slow part, and a dropped page's cells are dropped as plain lines just the same)."""
    if all(furniture(r.as_line()) for l in _span_lines(page) if (r := _raw(l, pno))):
        return []
    return _tables(page)


def _inside(r: _Raw, rect: pymupdf.Rect) -> bool:
    cx, cy = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2
    return rect.x0 - 1 <= cx <= rect.x1 + 1 and rect.y0 - 1 <= cy <= rect.y1 + 1


@dataclass
class _Page:
    columns: list[list]  # per reading region: _Para | Line (tables, images), in reading order
    dropped: list[Line]


def _read_page(page, pno: int, rules: ModuleType, hyphens: Hyphens | None) -> _Page:
    furniture = getattr(rules, "furniture", lambda line: None)
    regions = getattr(rules, "page_regions", lambda page: [page.rect])(page)
    tables = _page_tables(page, pno, furniture)
    # Images, without page backgrounds (a full-page picture behind the text, or an empty one).
    area = page.rect.width * page.rect.height
    images = [
        b for b in page.get_text("dict")["blocks"]
        if b["type"] == 1 and 0 < pymupdf.Rect(b["bbox"]).get_area() < 0.8 * area
    ]

    dropped: list[Line] = []
    columns: list[list] = []
    for region in regions:
        raws = []
        for l in _span_lines(page, clip=region):
            r = _raw(l, pno)
            if r is None or any(_inside(r, bbox) for bbox, _ in tables):
                continue
            reason = furniture(r.as_line())
            if reason:
                dropped.append(r.as_line(drop=reason))
            else:
                raws.append(r)
        positioned: list[tuple[float, object]] = [(p.first.y0, p) for p in _paragraphs(_same_baseline(raws), hyphens, rules)]
        for bbox, grid in tables:
            if region.contains(bbox.tl + (bbox.br - bbox.tl) / 2):
                ncols = max(len(r) for r in grid)
                line = Line(kind="box", rows=[[c for c in r if c] for r in grid]) if ncols == 1 else Line(kind="table", rows=grid)
                line.page, line.x, line.y = pno, bbox.x0, bbox.y0
                if reason := furniture(line):
                    line.drop = reason
                    dropped.append(line)
                else:
                    positioned.append((bbox.y0, line))
        for b in images:
            rect = pymupdf.Rect(b["bbox"])
            if region.contains(rect.tl + (rect.br - rect.tl) / 2):
                image = Line(kind="image", page=pno, x=rect.x0, y=rect.y0)
                if not furniture(image):  # an image on a dropped page: no words, just skip it
                    positioned.append((rect.y0, image))
        positioned.sort(key=lambda t: t[0])
        columns.append([i for _, i in positioned])
    return _Page(columns, dropped)


def _para_line(p: _Para) -> Line:
    text = p.text
    kind = "p"
    level = 0
    if m := _BULLET.match(text.lstrip()):
        level = _SUB_BULLETS.get(m.group()[:2].strip(), 0)
        text = text.lstrip()[m.end():]
        kind = "li"
    line = p.first.as_line()
    line.kind, line.text, line.level = kind, clean(text), level
    line.bold = p.first.bold and p.last.bold
    return line


def _hyphens(doc, rules: ModuleType) -> Hyphens | None:
    if not getattr(rules, "hard_hyphenation", False):
        return None
    return Hyphens([l for page in doc for b in page.get_text("blocks") for l in b[4].splitlines()])


def convert_pdf(path: Path, rules: ModuleType) -> list[Line]:
    doc = pymupdf.open(path)
    hyphens = _hyphens(doc, rules)
    pages = [_read_page(page, i + 1, rules, hyphens) for i, page in enumerate(doc)]

    # Rejoin paragraphs cut by a page or column break (images in between are skipped).
    columns = [col for pg in pages for col in pg.columns]
    for prev, cur in zip(columns, columns[1:]):
        a = next((i for i in reversed(prev) if not (isinstance(i, Line) and i.kind == "image")), None)
        j = next((k for k, i in enumerate(cur) if not (isinstance(i, Line) and i.kind == "image")), None)
        if j is None:
            continue
        b = cur[j]
        if (
            isinstance(a, _Para) and isinstance(b, _Para)
            and not _SENTENCE_END.search(a.text.rstrip())
            and (b.text.lstrip()[:1].islower() or _OPEN_END.search(a.text.rstrip()))
            and abs(a.last.size - b.first.size) <= 0.6 and a.last.color == b.first.color
            and a.last.bold == b.first.bold
        ):
            a.text = _join(a.text, b.text, hyphens)
            a.last = b.last
            cur.pop(j)

    # A dropped line ending in a soft hyphen goes on in the next line dropped for the same reason
    # (a hyphenated word in the references, maybe across a page break): join them, so the removal
    # holds the whole word, as the reference text does.
    last_by_reason: dict[str, Line] = {}
    for pg in pages:
        kept = []
        for line in pg.dropped:
            prev = last_by_reason.get(line.drop)
            if prev is not None and prev.text.rstrip(" \t\u00a0").endswith("\u00ad"):
                prev.text = _join(prev.text, line.text)
                continue
            last_by_reason[line.drop] = line
            kept.append(line)
        pg.dropped = kept

    result: list[Line] = []
    for pg in pages:
        for item in (i for col in pg.columns for i in col):
            if isinstance(item, _Para):
                line = _para_line(item)
                if line.text:
                    result.append(line)
            else:
                result.append(item)
        result.extend(pg.dropped)
    for line in result:
        if line.drop:
            line.text = clean(line.text.replace("\u00ad", ""))
    for i, line in enumerate(result):
        line.index = i
    # Image lines carry the text before them as context, like convert.py.
    for i, line in enumerate(result):
        if line.kind == "image":
            before = next((l.text for l in reversed(result[:i]) if l.kind in ("p", "li") and not l.drop), "")
            line.text = before[:80]
    return result


def source_text(path: Path, rules: ModuleType) -> str:
    """Every character of the text layer, page by page and line by line: the reference for Verify.

    Independent of the paragraph and list logic above (only line order and hyphen joining are
    shared), so a line the converter loses still shows up as missing. Tables are read cell by
    cell, in the order the converter emits them.
    """
    doc = pymupdf.open(path)
    hyphens = _hyphens(doc, rules)
    furniture = getattr(rules, "furniture", lambda line: None)
    body = ""  # one running text, so a word hyphenated across a page break is rejoined
    dropped: dict[str, str] = {}  # reason -> running text, joined like the converter's drops
    for i, page in enumerate(doc):
        regions = getattr(rules, "page_regions", lambda page: [page.rect])(page)
        tables = _page_tables(page, i + 1, furniture)
        for region in regions:
            raws = [r for l in _span_lines(page, clip=region) if (r := _raw(l, i + 1))]
            raws = [r for r in raws if not any(_inside(r, bbox) for bbox, _ in tables)]
            for r in raws:
                if reason := furniture(r.as_line()):
                    prev = dropped.get(reason, "")
                    dropped[reason] = _join(prev, r.text) if prev.rstrip(" \t\u00a0").endswith("\u00ad") else prev + "\n" + r.text
            raws = [r for r in raws if not furniture(r.as_line())]
            positioned = [(r.y0, r.text) for r in _same_baseline(raws)]
            for bbox, grid in tables:
                if region.contains(bbox.tl + (bbox.br - bbox.tl) / 2):
                    positioned.append((bbox.y0, "\n".join(c for row in grid for c in row)))
            positioned.sort(key=lambda t: t[0])
            for _, t in positioned:
                end = body.rstrip(" \t\u00a0")
                hyphenated = end.endswith("\u00ad") or (hyphens is not None and end.endswith("-"))
                body = _join(body, t, hyphens) if hyphenated else (body + "\n" + t)
    return body + "\n" + "\n".join(dropped.values())
