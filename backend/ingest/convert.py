"""Convert: walk a .docx in document order and emit logical lines.

Word styles are ignored on purpose (they are unreliable in these files); structure is assigned
later by per-document rules. What this step does keep:

- each paragraph split at soft line breaks (<w:br/>), since the Ebook often packs several
  "Label: value" lines, or a heading plus its first line, into one paragraph;
- whether a line is a list item (w:numPr) and its nesting level;
- whether the whole line is bold (a hint for the report, not used for structure);
- single-column tables as boxes ("Nota técnica", "BOX 5"), other tables as tables;
- images, recorded so the report can list them (they are dropped from the text);
- hyperlinks, rendered as Markdown links when the visible text is not the URL.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from docx import Document
from docx.oxml.ns import qn
from docx.styles.style import BaseStyle

LineKind = Literal["p", "li", "box", "table", "image"]

_W_P = qn("w:p")
_W_TBL = qn("w:tbl")
_W_R = qn("w:r")
_W_HYPERLINK = qn("w:hyperlink")
_W_T = qn("w:t")
_W_TAB = qn("w:tab")
_W_BR = qn("w:br")
_W_CR = qn("w:cr")
_W_NOBREAKHYPHEN = qn("w:noBreakHyphen")
_W_DRAWING = qn("w:drawing")
_W_PICT = qn("w:pict")
_W_RPR = qn("w:rPr")
_W_B = qn("w:b")
_W_RSTYLE = qn("w:rStyle")
_W_VAL = qn("w:val")
_W_TYPE = qn("w:type")
_W_NUMPR = qn("w:numPr")
_W_ILVL = qn("w:ilvl")
_W_TR = qn("w:tr")
_W_TC = qn("w:tc")
_R_ID = qn("r:id")
_O_HR = "{urn:schemas-microsoft-com:office:office}hr"

_SPACES = re.compile(r"[ \t   ]+")


@dataclass
class Line:
    kind: LineKind
    text: str = ""
    bold: bool = False
    level: int = 0  # list nesting level (ilvl)
    rows: list[list[str]] = field(default_factory=list)  # box: one cell per row; table: cells
    index: int = 0  # position in the document's line sequence (for the report)
    # PDF only (see convert_pdf): layout of the line's first raw line, for the rules.
    page: int = 0  # 1-based
    font: str = ""  # font of most of the characters
    size: float = 0.0
    color: int = 0
    x: float = 0.0
    y: float = 0.0
    drop: str | None = None  # set by Convert for page furniture: Structure removes the line
    heading: int = 0  # site only (see convert_site): the converter already knows the heading level


def clean(text: str) -> str:
    return _SPACES.sub(" ", text).strip()


def _is_true(el) -> bool:
    val = el.get(_W_VAL)
    return val is None or val.lower() not in ("0", "false", "off")


def _style_bold(style: BaseStyle | None) -> bool:
    while style is not None:
        if style.font.bold is not None:
            return bool(style.font.bold)
        style = style.base_style
    return False


class _Walker:
    def __init__(self, path: Path):
        self.doc = Document(str(path))
        self.rels = self.doc.part.rels
        styles = self.doc.styles
        self._char_style_bold = {
            s.style_id: _style_bold(s) for s in styles if s.type == 2  # WD_STYLE_TYPE.CHARACTER
        }
        self._para_style_bold = {s.style_id: _style_bold(s) for s in styles if s.type == 1}

    # Paragraph -> list of (text, bold) segments per soft-break line, plus image flag.
    def _paragraph_lines(self, p) -> tuple[list[tuple[str, bool]], int]:
        pstyle = p.find(qn("w:pPr") + "/" + qn("w:pStyle"))
        para_bold = self._para_style_bold.get(pstyle.get(_W_VAL), False) if pstyle is not None else False

        lines: list[list[tuple[str, bool]]] = [[]]
        images = 0

        def run_bold(r) -> bool:
            rpr = r.find(_W_RPR)
            if rpr is not None:
                b = rpr.find(_W_B)
                if b is not None:
                    return _is_true(b)
                rs = rpr.find(_W_RSTYLE)
                if rs is not None and self._char_style_bold.get(rs.get(_W_VAL)):
                    return True
            return para_bold

        def emit_run(r):
            nonlocal images
            bold = run_bold(r)
            for child in r:
                tag = child.tag
                if tag == _W_T:
                    lines[-1].append((child.text or "", bold))
                elif tag == _W_TAB:
                    lines[-1].append((" ", bold))
                elif tag in (_W_BR, _W_CR):
                    if child.get(_W_TYPE) in (None, "textWrapping"):
                        lines.append([])
                    else:
                        lines[-1].append((" ", bold))
                elif tag == _W_NOBREAKHYPHEN:
                    lines[-1].append(("-", bold))
                elif tag == _W_DRAWING:
                    images += 1
                elif tag == _W_PICT:
                    # Horizontal rules (o:hr) are separators, not images.
                    if not any(el.get(_O_HR) == "t" for el in child.iter()):
                        images += 1

        for child in p:
            if child.tag == _W_R:
                emit_run(child)
            elif child.tag == _W_HYPERLINK:
                runs = list(child.iter(_W_R))
                start_line, start_len = len(lines) - 1, len(lines[-1])
                for r in runs:
                    emit_run(r)
                rid = child.get(_R_ID)
                url = self.rels[rid].target_ref if rid in self.rels else None
                # Only a single-line link can be wrapped in Markdown.
                if url and len(lines) - 1 == start_line:
                    segs = lines[-1][start_len:]
                    text = "".join(s for s, _ in segs)
                    if text.strip() and clean(text) != clean(url):
                        bold = all(b for s, b in segs if s.strip())
                        del lines[-1][start_len:]
                        lead = text[: len(text) - len(text.lstrip())]
                        lines[-1].append((f"{lead}[{text.strip()}]({url})", bold))
            # Other children (w:pPr, bookmarks, proofErr…) carry no text.

        out = []
        for segs in lines:
            text = clean("".join(s for s, _ in segs))
            if not text:
                continue
            visible = [b for s, b in segs if s.strip()]
            out.append((text, bool(visible) and all(visible)))
        return out, images

    def _cell_lines(self, tc) -> list[str]:
        out = []
        for p in tc.iter(_W_P):
            out.extend(t for t, _ in self._paragraph_lines(p)[0])
        return out

    def walk(self) -> list[Line]:
        result: list[Line] = []
        for el in self.doc.element.body:
            if el.tag == _W_P:
                segs, images = self._paragraph_lines(el)
                numpr = el.find(qn("w:pPr") + "/" + _W_NUMPR)
                level = 0
                if numpr is not None:
                    ilvl = numpr.find(_W_ILVL)
                    level = int(ilvl.get(_W_VAL)) if ilvl is not None else 0
                for i, (text, bold) in enumerate(segs):
                    # Only the first line of a numbered paragraph carries the bullet.
                    kind: LineKind = "li" if numpr is not None and i == 0 else "p"
                    result.append(Line(kind=kind, text=text, bold=bold, level=level))
                for _ in range(images):
                    context = segs[0][0] if segs else ""
                    result.append(Line(kind="image", text=context))
            elif el.tag == _W_TBL:
                rows = []
                # No merged cells (gridSpan/vMerge) in these files; Verify would catch duplicated
                # or missing cell text if that changes.
                for tr in el.findall(_W_TR):
                    rows.append([self._cell_lines(tc) for tc in tr.findall(_W_TC)])
                ncols = max((len(r) for r in rows), default=0)
                if ncols == 1:
                    # A one-column table is a callout box: one block per row.
                    box_rows = [r[0] for r in rows if r and r[0]]
                    if box_rows:
                        result.append(Line(kind="box", rows=box_rows))
                elif ncols:
                    table = [[clean(" ".join(c)) for c in r] for r in rows]
                    result.append(Line(kind="table", rows=table))
        for i, line in enumerate(result):
            line.index = i
        return result


def convert(path: Path) -> list[Line]:
    return _Walker(path).walk()


def source_text(path: Path) -> str:
    """Every w:t in the document body, paragraph by paragraph: the reference text for Verify.

    Deliberately independent of the walker above, so a paragraph or cell the walker skips
    still shows up as missing.
    """
    doc = Document(str(path))
    paras = []
    for p in doc.element.body.iter(_W_P):
        parts = []
        for el in p.iter(_W_T, _W_TAB, _W_BR, _W_CR):
            parts.append(el.text or "" if el.tag == _W_T else " ")
        paras.append("".join(parts))
    return "\n".join(paras)
