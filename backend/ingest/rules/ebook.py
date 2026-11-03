"""Structure rules for Ebook.docx.

Heading styles in this file are meaningless (list items styled "Heading 1", real headings in
plain bold), so headings are recognized by their text only:

  chapters  fixed list below
  entries   per chapter: emoji-prefixed substances, the sexual practices, numbered adverse events…
  labels    fixed vocabulary per chapter ("Classe:", "Dicas de redução de danos:", "Sinais de alerta:"…)
"""

from __future__ import annotations

import re
import unicodedata

from ingest.convert import Line
from ingest.structure import Context, Drop, Heading, label_match, norm_text

# source text -> display title
CHAPTERS = {
    "Definição Chemsex": "Definição Chemsex",
    "Panorama dos riscos e das implicações para a saúde": "Panorama dos riscos e das implicações para a saúde",
    "Tipos de substâncias, efeitos farmacológicos e intoxicação": "Tipos de substâncias, efeitos farmacológicos e intoxicação",
    "Práticas sexuais": "Práticas sexuais",
    "Principais eventos adversos": "Principais eventos adversos",
    "4.5 Orientações gerais de redução de danos e reconhecimento de emergências.": "Orientações gerais de redução de danos e reconhecimento de emergências",
    "Redução de Danos no uso sexualizado de substâncias/chemsex": "Redução de Danos no uso sexualizado de substâncias/chemsex",
    "8.4 Estratégias de Redução de Danos e prevenção combinada de HIV e outras ISTs": "Estratégias de Redução de Danos e prevenção combinada de HIV e outras ISTs",
}

PANORAMA = "Panorama dos riscos e das implicações para a saúde"
SUBSTANCES = "Tipos de substâncias, efeitos farmacológicos e intoxicação"
PRACTICES = "Práticas sexuais"
ADVERSE = "Principais eventos adversos"
GENERAL_RD = "Orientações gerais de redução de danos e reconhecimento de emergências"
RD_USS = "Redução de Danos no uso sexualizado de substâncias/chemsex"
PREVENTION = "Estratégias de Redução de Danos e prevenção combinada de HIV e outras ISTs"

# Entries listed by the start of their text (some are long), per chapter.
ENTRY_PREFIXES = {
    PANORAMA: [
        "Riscos físicos agudos e crônicos",
        "-Riscos Sexuais",
        "-Riscos Mentais e Psicossociais",
        "Síntese",
    ],
    PRACTICES: [
        "Sexo vaginal sem preservativo",
        "Bareback (sexo anal sem preservativo)",
        "Footing (inserção do pé",
        "Cruising (prática sexual em locais públicos)",
        "Sexo em grupo ou com múltiplos parceiros",
        "Dupla penetração (simultânea vaginal ou anal)",
    ],
    GENERAL_RD: [
        "Orientações gerais de redução de danos",
        "Medicamentos e interações",
        "Quando buscar ajuda imediatamente",
    ],
    RD_USS: [
        "O que é Redução de Danos?",
        "Recomendações gerais de Redução de Danos para uso de substâncias em contextos sexualizados",
        "Estratégias gerais de Redução de Danos por tipo de risco",
    ],
    PREVENTION: [
        "Redução de Danos em saúde sexual: base conceitual",
        "Prevenção combinada: componentes e aplicação",
        "Estratégias específicas para o contexto do uso sexualizado",
        "Consentimento e proteção contra violência como Redução de Danos",
        "Recursos de apoio ao autocuidado",
    ],
}

SUBSTANCE_LABELS = [
    "Sinônimos",
    "Classe",
    "Forma de uso",
    "Formas de uso",
    "Aparência",
    "O que é",
    "O que são",
    "Efeitos esperados",
    "Duração dos efeitos",
    "Observação",
    "NOTA",
    "Concentrações de THC (Δ⁹-tetraidrocanabinol) na maconha nas diversas apresentações",
    "Sinais e sintomas de intoxicação",
    "Sinais e sintomas da intoxicação",
    "Sintomas de intoxicação grave",
    "Combinações de risco elevado",
    "Misturas perigosas",
    "Riscos principais",
    "ATENÇÃO",
    "Dicas de redução de danos",
    "Dicas para reduzir danos",
]

PRACTICE_LABELS = [
    "Possíveis riscos e situações de exposição",
    "Estratégias de redução de danos",
    "Condições do ambiente e higiene",
]

ADVERSE_LABELS = [
    "Substâncias frequentemente envolvidas",
    "Mecanismo",
    "Mecanismo fisiopatológico",
    "Mecanismos fisiopatológicos",
    "Mecanismo de vulnerabilidade",
    "Manifestações clínicas",
    "Nota conceitual",
    "Fatores de risco no contexto do USS/chemsex",
    "Sinais de alerta",
    "Sinais de alerta - Tríade clássica",
    "Ação imediata",
    "Complicações possíveis",
    "Implicação clínica",
    "Importante",
]

PREVENTION_LABELS = ["Estratégias de proteção"]

# The molecular-structure images are dropped, so their caption goes too.
IMAGE_CAPTION = "Isomeria e estrutura molecular"

_ADVERSE_ENTRY = re.compile(r"(\d{1,2})\.\s+(?P<title>\S.{2,90})")
_LETTERED = re.compile(r"[a-i]\)\s+(?P<title>\S.{2,160}?):?")


def _starts_with_symbol(text: str) -> bool:
    return bool(text) and unicodedata.category(text[0]) in ("So", "Sk", "Cn")


def _substance_title(text: str) -> str:
    # "💧- GHB (Ácido gama-hidroxibutírico) / GBL (…)" -> "GHB (Ácido …) / GBL (…)"
    i = next(i for i, c in enumerate(text) if c.isalnum())
    return text[i:].strip()


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    text = norm_text(line.text)

    if text in CHAPTERS:
        return Heading(1, CHAPTERS[text])

    chapter = ctx.chapter

    for prefix in ENTRY_PREFIXES.get(chapter, []):
        if text.startswith(prefix) and len(text) <= 200:
            return Heading(2, text.lstrip("-").rstrip(":").strip())

    if chapter == SUBSTANCES:
        if _starts_with_symbol(text) and len(text) <= 120:
            return Heading(2, _substance_title(text))
        if text.rstrip(":").strip() == IMAGE_CAPTION:
            return Drop("caption of a dropped molecular-structure image")
        if m := label_match(text, SUBSTANCE_LABELS):
            return Heading(3, m[0], m[1])

    elif chapter == PRACTICES:
        if m := label_match(text, PRACTICE_LABELS):
            return Heading(3, m[0], m[1])

    elif chapter == ADVERSE:
        if line.kind == "p" and (m := _ADVERSE_ENTRY.fullmatch(text)):
            return Heading(2, m.group("title"))
        if m := label_match(text, ADVERSE_LABELS):
            return Heading(3, m[0], m[1])

    elif chapter == RD_USS:
        if ctx.entry and ctx.entry.startswith("Estratégias gerais") and (m := _LETTERED.fullmatch(text)):
            return Heading(3, m.group("title"))

    elif chapter == PREVENTION:
        if line.kind == "p" and (m := _LETTERED.fullmatch(text)) and text.endswith(":"):
            return Heading(3, m.group("title"))
        if m := label_match(text, PREVENTION_LABELS):
            return Heading(3, m[0], m[1])

    return None


# Short labels that open every substance entry, chunked together as "Identificação".
IDENTIFICATION = {"Sinônimos", "Classe", "Forma de uso", "Formas de uso", "Aparência", "O que é", "O que são"}


def group_name(chapter: str, headings: list[str]) -> str | None:
    """A merged group that opens with identification labels is "Identificação", followed by any
    other labels it took in ("Identificação · Efeitos esperados")."""
    if chapter == SUBSTANCES and headings and headings[0] in IDENTIFICATION:
        others = [h for h in headings if h not in IDENTIFICATION]
        return " · ".join(["Identificação", *others])
    return None


def substance_checks(sections, dictionary) -> list[str]:
    """Each substance entry must name exactly one substance."""
    out = []
    for s in sections:
        if len(s.path) == 3 and s.path[1] == SUBSTANCES:
            found = dictionary.find(s.path[-1])
            if len(found) != 1:
                out.append(f"- {s.path[-1]} → {found or 'nothing'}")
    return out


def section_slug(chapter: str, title: str) -> str | None:
    """Substance entries are named by their dictionary id ("ebook/pde5i", "ebook/opioides"),
    the same ids used in `chunks.substances` and in the interaction pairs."""
    if chapter != SUBSTANCES:
        return None
    from app.pipeline.retrieval.substances import default_dictionary

    found = default_dictionary().find(title)
    return found[0] if len(found) == 1 else None
