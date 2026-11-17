"""Structure rules for manualchemsex2023.pdf (Manual Chemsex, CRT DST/Aids SP, 2023).

The PDF is typeset consistently, so headings are recognized by their style:

  chapters  SemiBold 15pt, dark red ("5. Drogas ilícitas mais usadas no Chemsex")
  entries   SemiBold 12pt, dark red ("I - GHB/GBL", "3.b. Cuidados…", "8c. Anafilaxia…") and the
            annex titles ("Anexo 1" + "Barreiras no acesso à redução de danos")
  labels    the short centred Medium 10pt lines ("O efeito", "Quais são os riscos"…), SemiBold
            dark headings inside entries ("i. Possibilidade de infecção pelo HIV", "O que Causa")
            and the Bold 10pt labels of Annex 1 ("Serviços:")

Numbering ("5.", "3.b.", "IV.", "8c.") is dropped from titles. Dropped as page furniture: the
running footer, the front matter (cover, credits, catalog record, contents: pages 1–8), the
bibliography and "Para saber mais" (pages 96–105, references and links only) and Annexes 2 and 3
(pages 107–108: the emoji table and the interaction table are images, no text to extract).
"""

from __future__ import annotations

import re

from ingest.convert import Line
from ingest.structure import Context, Drop, Heading, norm_text

RED = 0x6C232B
DARK = 0x231F20

FRONT_MATTER = range(1, 9)
REFERENCES = range(96, 106)
IMAGE_ANNEXES = range(107, 109)

_NUMBERING = re.compile(r"^(\d+\.[a-z]\.|\d+[a-z]\.|[IVX]+\s*[-–.]|[ivx]+[a-z]?\.|\d+\.)\s+")
_ANNEX = re.compile(r"Anexo \d+")

# Styled like a label, but part of a list item.
NOT_HEADINGS = {"Indetectável = Intransmissível ou “I = I”"}


def furniture(line: Line) -> str | None:
    if line.y > 610:
        return "running footer (title and page number)"
    if line.page in FRONT_MATTER:
        return "front matter: cover, credits, catalog record, table of contents"
    if line.page in REFERENCES:
        return "bibliography and further-reading links"
    if line.page in IMAGE_ANNEXES:
        return "Annexes 2 and 3: the tables are images (no text layer)"
    return None


def _title(text: str) -> str:
    return _NUMBERING.sub("", text).rstrip(":").strip()


def _weight(line: Line) -> str:
    return line.font.split("-")[-1].removesuffix("Italic").removesuffix("Itali")


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    if line.kind != "p":
        return None
    text = norm_text(line.text)
    weight = _weight(line)

    if line.size >= 14.5 and line.color == RED:
        return Heading(1, _title(text))

    if line.size >= 11.5 and line.color == RED and line.bold:
        return Heading(2, _title(text))

    if _ANNEX.fullmatch(text):
        return Drop("annex number (the annex title follows)")

    if text in NOT_HEADINGS:
        return None
    if ctx.chapter and ctx.chapter.startswith("Apresentação"):
        return None  # the signatures at the end are bold, not headings
    label = 3 if ctx.entry else 2
    short = len(text) <= 110
    if line.color == DARK and line.bold and short and weight in ("SemiBold", "Bold"):
        return Heading(label, _title(text))
    if weight == "Medium" and short and line.x >= 55 and not text.endswith(":") and line.size <= 12:
        return Heading(label, _title(text))
    return None
