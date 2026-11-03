"""Structure rules for "INTERAÇÕES ENTRE SUBSTÂNCIAS .docx".

  chapters  fixed list below
  entries   intro sections (fixed list), and the 136 pairs: "12) Álcool + GHB/GBL"
  labels    the 7-part template of each pair (with the spelling variants found in the file),
            numbered steps in the clinical-management intro

The one-word group lines before each run of pairs ("Álcool", "Benzodiazepínicos"…) are dropped:
every pair title already names both substances.
"""

from __future__ import annotations

import re

from ingest.convert import Line
from ingest.structure import Context, Drop, Heading, label_match, norm_text

CHAPTERS = {
    "Redução de Danos": "Redução de Danos",
    "Manejo clínico de situações agudas e emergenciais": "Manejo clínico de situações agudas e emergenciais",
    "INTERAÇÕES ENTRE SUBSTÂNCIAS E POLICONSUMO": "Interações entre substâncias e policonsumo",
    "EDUCAÇÃO EM SAÚDE": "Educação em saúde",
}

RD = "Redução de Danos"
MANEJO = "Manejo clínico de situações agudas e emergenciais"
PAIRS = "Interações entre substâncias e policonsumo"
EDUCATION = "Educação em saúde"

ENTRIES = {
    RD: [
        "Princípios gerais do atendimento para Redução de Danos:",
        "Avaliação clínica e de risco: o que profissionais precisam mapear",
    ],
    MANEJO: ["Avaliação Inicial e Prioridades do Atendimento"],
    EDUCATION: ["REDES:", "Aplicativos:"],
}

# Label text variant -> part kind. The chunker keeps `kind` in `parts` so clinical parts can be
# dropped for the `user` profile.
LABEL_KINDS = {
    "Tipos de substâncias (combinação)": "tipos",
    "Tipos de substâncias": "tipos",
    "Tipos": "tipos",
    "Características e fisiopatologia das substâncias": "fisiopatologia",
    "Características e fisiopatologia": "fisiopatologia",
    "Fisiopatologia": "fisiopatologia",
    "Efeitos": "efeitos",
    "Efeitos esperados": "efeitos",
    "Possíveis sinais e sintomas e manifestações clínicas": "manifestacoes_clinicas",
    "Manifestações clínicas": "manifestacoes_clinicas",
    "Manifestação Clínica": "manifestacoes_clinicas",
    "Diagnósticos diferenciais": "diagnosticos_diferenciais",
    "Diferenciais": "diagnosticos_diferenciais",
    "Manejo clínico agudo": "manejo_clinico",
    "Manejo clínico": "manejo_clinico",
    "Manejo Clínico": "manejo_clinico",
    "Resumo técnico para profissionais": "resumo_tecnico",
}
PART_KINDS = list(dict.fromkeys(LABEL_KINDS.values()))

_PAIR = re.compile(r"(\d{1,3})\s*\)\s*(?P<title>[^+]+\+.+)")
_STEP = re.compile(r"(\d)\.\s+(?P<title>\S.{2,90})")


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    text = norm_text(line.text)

    if text in CHAPTERS and (text != RD or ctx.chapter is None):
        return Heading(1, CHAPTERS[text])

    chapter = ctx.chapter

    if text in ENTRIES.get(chapter, []):
        title = text.rstrip(":").strip()
        return Heading(2, title.capitalize() if title.isupper() else title)

    if chapter == MANEJO and ctx.entry and line.kind == "p" and (m := _STEP.fullmatch(text)):
        return Heading(3, m.group("title"))

    if chapter == PAIRS:
        if m := _PAIR.fullmatch(text):
            return Heading(2, m.group("title").strip())
        nxt = ctx.next
        if nxt is not None and _PAIR.fullmatch(norm_text(nxt.text)) and len(text) <= 40 and "+" not in text:
            return Drop("group heading before a run of pairs (pair titles name both substances)")
        if ctx.entry and (m := label_match(text, list(LABEL_KINDS))):
            return Heading(3, m[0], m[1])

    return None


EXPECTED_PAIRS = 136


def report_checks(root) -> list[str]:
    pairs_chapter = next((c for c in root.children if c.title == PAIRS), None)
    if pairs_chapter is None:
        return ["- ❌ Chapter not found: " + PAIRS]
    pairs = pairs_chapter.children
    out = [f"- Pairs found: **{len(pairs)}** (expected {EXPECTED_PAIRS}){'' if len(pairs) == EXPECTED_PAIRS else ' ❌'}"]
    for pair in pairs:
        kinds = [LABEL_KINDS.get(lb.title) for lb in pair.children]
        missing = [k for k in PART_KINDS if k not in kinds]
        dupes = sorted({k for k in kinds if kinds.count(k) > 1})
        if missing or dupes:
            msg = []
            if missing:
                msg.append("missing " + ", ".join(missing))
            if dupes:
                msg.append("repeated " + ", ".join(dupes))
            out.append(f"- {pair.title}: {'; '.join(msg)}")
    if len(out) == 1:
        out.append("- Every pair has all 7 template parts, once each.")
    return out


def chunk_mode(chapter: str) -> str:
    # One chunk per pair, its 7 parts kept apart in `parts`.
    return "whole" if chapter == PAIRS else "labels"


def part_kind(heading: str | None) -> str:
    if heading is None:
        return "intro"
    if heading in LABEL_KINDS:
        return LABEL_KINDS[heading]
    from ingest.chunk import slugify

    return slugify(heading, 40)


# Parts the `user` profile never receives: defined where retrieval filters them.
from app.pipeline.retrieval.context import CLINICAL_PARTS  # noqa: E402,F401


def substance_checks(sections, dictionary) -> list[str]:
    """Each pair must name exactly two substances."""
    out = []
    for s in sections:
        if len(s.path) == 3 and s.path[1] == PAIRS:
            found = dictionary.find(s.path[-1])
            if len(found) != 2:
                out.append(f"- {s.path[-1]} → {found or 'nothing'}")
    return out


def section_slug(chapter: str, title: str) -> str | None:
    """Pairs are named by their two substance ids, alphabetically: "interacoes/alcool-ghb",
    whatever the title's wording ("GHB/GBL", "Cogumelos (psilocibina)") or order."""
    if chapter != PAIRS:
        return None
    from app.pipeline.retrieval.substances import default_dictionary

    found = default_dictionary().find(title)
    return "-".join(sorted(found)) if len(found) == 2 else None
