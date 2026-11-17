"""Structure rules for "AF5_Zero Discriminação_duplas.pdf" (Recomendações de terminologias para a
zero discriminação, EERP-USP / CRT-DST/Aids SP, 2026).

A glossary printed as two-page spreads: each PDF page holds book pages 2n-2 (left) and 2n-1
(right), read one half after the other. Each letter has a part with the terms used in Brazil and
one with the terms used in Portugal; only the Brazilian part is kept (team's call: the Portuguese
part is in European Portuguese and repeats terms with other definitions).

  chapters  "Apresentação", "Introdução" and every glossary term (SemiBold 14pt, "ABROFOBIA,
            ABROMISIA"): each term is one section, its definition and "Contexto:" its text

The parts are found by book page, from the guide's own index (pages 10–13). Dropped as page
furniture: page numbers, credits and catalog record, the index, the two pages about the
FalaZeroDiscriminação app, the letter dividers ("Aa"), the Portuguese parts and the references
and licence at the end.
"""

from __future__ import annotations

import re

from ingest.convert import Line
from ingest.structure import Context, Drop, Heading, norm_text

hard_hyphenation = True  # "indiví-" / "duos": no soft hyphens in this file

PAGE_NUMBER_COLOR = 0x2337
SPREAD_WIDTH = 1190

# Book pages (from the index): where each letter's Portugal part starts, and where the next
# letter starts. J has only a Portugal part, K only a Brazilian one.
PORTUGAL = [
    (32, 38), (46, 50), (66, 72), (84, 88), (98, 102), (112, 116), (132, 138), (156, 162),
    (170, 174), (176, 178), (192, 196), (210, 216), (224, 228), (236, 240), (260, 264),
    (270, 272), (280, 282), (296, 300), (314, 320), (326, 328), (332, 336), (340, 342),
]
# The Brazilian part of V (330–331) holds an earlier copy of the Portuguese part (332–333):
# same terms, European Portuguese ("união de facto", "económica").
V_COPY = range(330, 332)
CREDITS = range(0, 6)
INDEX = range(10, 14)
APP = range(18, 20)  # "Aplicativo digital FalaZeroDiscriminação": how to use the app
REFERENCES = 342  # references, then the licence, to the end


def book_page(line: Line) -> int:
    left = 2 * (line.page - 1)
    return left + 1 if line.x >= SPREAD_WIDTH / 2 else left


def page_regions(page):
    r = page.rect
    if r.width < SPREAD_WIDTH:
        return [r]
    mid = r.x0 + r.width / 2
    return [type(r)(r.x0, r.y0, mid, r.y1), type(r)(mid, r.y0, r.x1, r.y1)]


def furniture(line: Line) -> str | None:
    if line.color == PAGE_NUMBER_COLOR and line.y > 770:
        return "page number"
    if line.size > 100:
        return "letter divider"
    page = book_page(line)
    if page in CREDITS:
        return "cover, credits and catalog record"
    if page in INDEX:
        return "index"
    if page in APP:
        return "promotion of the FalaZeroDiscriminação app"
    if page >= REFERENCES:
        return "references and licence"
    if page in V_COPY:
        return "Brazilian part of V: a copy of the Portuguese part (layout error in the source)"
    if any(start <= page < end for start, end in PORTUGAL):
        return "terms used in Portugal (only the Brazilian part is kept)"
    return None


_MARK = re.compile(r"\s*\*$")


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    if line.kind != "p":
        return None
    text = norm_text(line.text)
    if line.size >= 30 and line.bold:
        return Heading(1, text)  # Apresentação, Introdução
    if 13.5 <= line.size <= 14.5 and line.bold and line.color == 0:
        # "*" marks a term "incorporated from another language" (the note follows the term).
        return Heading(1, _MARK.sub("", text))
    return None
