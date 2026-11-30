"""Rules for the FalaChemsex site (falachemsexusp.web.app), read from a snapshot of its page
bundles (python -m ingest.fetch_site; ingest/convert_site.py renders the data).

Pages kept, each one a chapter with a link to the page:
  /faq                   Perguntas frequentes
  /urgencia-emergencia   Preciso de ajuda (questions and answers) and the urgent situations,
                         contacts and where to get care
  /reducao-riscos        Redução de danos (recommendations, strategies by risk, kits, prevention,
                         contacts, recovery position)
  /profissionais         the quick guides (recovery position, harm reduction, combined
                         prevention, clinical management, urgent situations with notes for
                         professionals) and the list of reference materials: health-professional
                         profile only

Left out (team's call, 2026-11-30): the substance pages (/substancias: 77% the same text as the
Ebook), and the professional tabs that repeat "Interações entre substâncias" word for word (the
interaction pairs, harm reduction principles, clinical management, health education). Repeating
the same text in two documents would fill the top hits with copies.

Converter output already carries the headings (Line.heading), so classify only passes them on.
"""

from __future__ import annotations

from ingest.convert import Line
from ingest.convert_site import Page
from ingest.structure import Context, Drop, Heading

BASE_URL = "https://falachemsexusp.web.app"


def _items_with(key):
    return lambda d: isinstance(d, dict) and isinstance(d.get("items"), list) and key in d["items"][0]


PAGES = [
    Page("FaqPage", "/faq", "Perguntas frequentes", _items_with("question")),
    Page("EmergencyPage", "/urgencia-emergencia", "Preciso de ajuda", _items_with("question")),
    Page("EmergencyPage", "/urgencia-emergencia", "Urgência e emergência", lambda d: "situations" in d and "contacts" in d),
    Page("HarmReductionPage", "/reducao-riscos", "Redução de danos", lambda d: "generalRecommendations" in d),
    Page(
        "ProfessionalResourcesPage", "/profissionais", "Profissionais: guias rápidos",
        lambda d: "abordagem-rd" in d, audience="health-professional",
    ),
    Page(
        "ProfessionalResourcesPage", "/profissionais", "Profissionais: materiais de referência",
        lambda d: "resources" in d and "categories" in d, audience="health-professional",
    ),
]

# Interface strings and metadata: dropped with this reason.
DROP_KEYS = {
    "id": "identifier",
    "icon": "icon",
    "searchPlaceholder": "search box placeholder",
    "emptyState": "empty search message",
    "synonyms": "keywords for the site's search box",
    "tags": "tags for the site's filter",
    "categories": "filter categories",
    "category": "filter category",
    "type": "file type",
    "downloadUrl": "download link (unused)",
}

# The heading of a key that doesn't follow the `fooTitle` -> `foo` pattern: heading key -> the
# first key under it.
HEADING_OF = {
    "preventionSectionTitle": "preventionIntro",
    "howToTitle": "howToSteps",
}

# Lists the site shows under a heading kept outside the data (in the interface translations).
INSERTED_HEADINGS = {
    "emergencyContacts": "Contatos de emergência",
}

# Item key -> the key of its label in the page's `labels` (professional urgent situations).
LABEL_ALIASES = {
    "actions": "immediateAction",
    "professionalNote": "forProfessionals",
}


def classify(line: Line, ctx: Context) -> Heading | Drop | None:
    if line.heading:
        return Heading(line.heading, line.text)
    return None


def report_checks(root) -> list[str]:
    out = []
    for chapter in root.children:
        out.append(f"- {chapter.title}: {len(chapter.children)} entries")
    return out
