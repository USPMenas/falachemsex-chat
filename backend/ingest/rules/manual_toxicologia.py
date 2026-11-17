"""Structure rules for manual_toxicologia_clinica-covisa-2017.pdf (Manual de Toxicologia Clínica:
orientações para assistência e vigilância das intoxicações agudas, COVISA/SMS São Paulo, 2017).

Only the chapters picked by the team are kept (PDF pages):

  18–29    1. Atendimento inicial das intoxicações agudas
  56–155   4. Intoxicação por drogas de abuso
  156      5. Intoxicação por medicamentos: the chapter title only, then
  180–184  Antidepressivos ISRS, 204–208 Benzodiazepínicos, 240–244 Opiáceos e opioides

Every other page is dropped as page furniture (chapter not selected). Each substance starts on a
new page, so pages are enough to pick them.

The PDF is typeset consistently; headings are recognized by style (TitilliumWeb Bold):

  chapters  35pt, in the chapter's colour ("Intoxicação por drogas de abuso"), and in chapter 4
            the drug classes ("4.1 Drogas depressoras do SNC", "Novas drogas sintéticas"): a 12pt
            coloured heading followed right away by another one
  entries   12pt in the chapter's colour: a substance ("Etanol", "Benzodiazepínicos"), or a
            section of chapter 1 ("Avaliação inicial") or of chapter 4's opening ("Classificação")
  labels    12pt grey ("Visão geral", "Dose tóxica", "Tratamento")

Each substance ends with "Referências" (same style as an entry): dropped up to the next heading.
Also dropped: the running side title, chapter numbers, page numbers and "voltar ao menu" (white
text on the coloured margin), the running footer, figure captions and image credits, the text of
the flowchart in chapter 1 (tiny boxes, no reading order) and the labels printed on the photos of
Quadro 9.
"""

from __future__ import annotations

import re

from ingest.convert import Line
from ingest.structure import Context, Drop, Heading, norm_text

hard_hyphenation = True  # "ra-" / "pidamente": no soft hyphens in this file

WHITE = 0xFFFFFF
GREY = 0x808285
BLACK = 0

KEEP = [range(18, 30), range(56, 156), range(180, 185), range(204, 209), range(240, 245)]
MEDICATIONS_TITLE = 156  # the chapter title of "Intoxicação por medicamentos" is on this page

_NUMBERING = re.compile(r"^\d+\.\d+\s*(?:-\s*)?")
_FIGURE = re.compile(r"^Figura \d+\s*[-–]")


def furniture(line: Line) -> str | None:
    if line.color == WHITE and (line.size >= 12 or norm_text(line.text) == "voltar ao menu"):
        return "margin: running chapter title, chapter and page numbers, menu link"
    if line.y > 560:
        return "running footer"
    if line.page == MEDICATIONS_TITLE and line.size >= 30:
        return None
    if not any(line.page in r for r in KEEP):
        return "chapter not selected"
    return None


def paragraph_break(prev: Line, line: Line) -> bool | None:
    if _heading_style(prev) and _heading_style(line):
        return True  # "4.1 Drogas depressoras do SNC" right above "Etanol"
    if prev.bold and line.bold and prev.size >= 30 and line.size >= 30 and prev.color == line.color:
        return False  # "Intoxicação por" (35pt) / "medicamentos" (34pt)
    return None


def _heading_style(line: Line | None) -> bool:
    return (
        line is not None
        and line.kind == "p"
        and line.bold
        and not line.drop
        and 11.5 <= line.size <= 12.5
        and line.color not in (BLACK, WHITE, GREY)
    )


_in_references = False


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    global _in_references
    if line.kind not in ("p", "li"):
        return None
    text = norm_text(line.text)

    if line.kind == "p" and line.bold and line.size >= 30:
        _in_references = False
        return Heading(1, text)

    if _heading_style(line):
        if text == "Referências":
            _in_references = True
            return Drop("references")
        _in_references = False
        if _heading_style(ctx.next):
            return Heading(1, _NUMBERING.sub("", text))  # a drug class, the drug follows
        return Heading(2, _NUMBERING.sub("", text))

    if _in_references:
        return Drop("references")

    if line.kind == "p" and line.bold and line.color == GREY and 11.5 <= line.size <= 12.5:
        return Heading(3, text)

    if line.size < 6:
        return Drop("flowchart text (Figura 1): boxes without a reading order")
    if line.page == 97 and (line.color == WHITE or text.startswith("Quadro 9 ")):
        return Drop("photo labels (Quadro 9: illustrations of cocaine and crack)")
    if line.font.endswith("Light") and line.size <= 7:
        return Drop("figure caption: image credit")
    if _FIGURE.match(text) and line.size < 10:
        return Drop("figure caption")
    return None
