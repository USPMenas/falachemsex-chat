"""Ingestion of the site snapshot: the JS literal reader and the site converter, on a tiny bundle."""

import json
from types import SimpleNamespace

import pytest

from ingest.convert_site import ConvertError, Page, convert_site, source_text
from ingest.jslit import Ref, literals, resolve
from ingest.rules import site as site_rules
from ingest.structure import render_markdown, structure
from ingest.verify import verify_unordered

# ---------------------------------------------------------------- jslit


def test_literals_reads_data_and_skips_code():
    src = (
        'import{a as b}from"./x.js";const A={title:"Olá",n:1,ok:!0,no:!1,u:void 0,list:["a",\'b\'],ref:B},'
        'B=["x"],C=JSON.parse(\'[{"k":"v\\\\u00e9"}]\'),D=f(1),E={go(){return 1}},F="só texto";'
        "function g(){const A={x:1};return A}"
    )
    defs = literals(src)
    assert defs["A"]["title"] == "Olá"
    assert defs["A"]["ok"] is True and defs["A"]["no"] is False and defs["A"]["u"] is None
    assert defs["A"]["list"] == ["a", "b"]
    assert isinstance(defs["A"]["ref"], Ref)
    assert resolve(defs["A"], defs)["ref"] == ["x"]
    assert defs["C"] == [{"k": "vé"}]
    assert defs["F"] == "só texto"
    assert "D" not in defs and "E" not in defs  # a call, a method: not data
    assert defs["A"]["n"] == 1  # the first (module-scope) A wins


def test_literals_string_escapes():
    defs = literals(r'const A={t:"a\"b\nç\x41",u:`crase`};')
    assert defs["A"] == {"t": 'a"b\nçA', "u": "crase"}


# ---------------------------------------------------------------- convert_site

PT_FAQ = {
    "title": "Perguntas frequentes",
    "subtitle": "Respostas rápidas sobre prevenção e atenção à saúde",
    "searchPlaceholder": "Buscar…",
    "items": [
        {"id": "pep", "question": "O que é PEP?", "paragraphs": ["A PEP é a profilaxia pós-exposição, iniciada em até 72 horas."]},
        {
            "id": "sinais",
            "question": "Quais são os sinais de gravidade?",
            "paragraphs": ["Fique atento a:", "Ligue 192 se houver qualquer um deles."],
            "bullets": ["Convulsões.", "Dificuldade para respirar."],
        },
    ],
}
EN_FAQ = {"title": "FAQ", "items": [{"id": "pep", "question": "What is PEP?", "paragraphs": ["PEP is the treatment."]}]}
PT_SOS = {
    "causesLabel": "Possíveis causas:",
    "contactsTitle": "CONTATOS DE EMERGÊNCIA",
    "situations": [{"id": 1, "title": "Desmaio", "synonyms": ["apagou"], "causes": "Depressores da respiração e do coração."}],
    "contacts": [{"id": "samu", "name": "SAMU", "number": "192", "description": "Emergências médicas e atenção"}],
}


def _snapshot(tmp_path):
    faq = f"const q={json.dumps(PT_FAQ, ensure_ascii=False)},y={json.dumps(EN_FAQ)};export{{q as default}};"
    sos = "const z={pt:S,en:T},S=" + json.dumps(PT_SOS, ensure_ascii=False) + ',T={situations:[],contacts:[]};'
    (tmp_path / "FaqPage-abc.js").write_text(faq, encoding="utf-8")
    (tmp_path / "SosPage-def.js").write_text(sos, encoding="utf-8")
    manifest = {"base_url": "https://example.org", "fetched_at": "2026-11-30T00:00:00+00:00",
                "bundles": {"FaqPage": "FaqPage-abc.js", "SosPage": "SosPage-def.js"}}
    (tmp_path / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    return tmp_path


RULES = SimpleNamespace(
    BASE_URL="https://example.org",
    PAGES=[
        Page("FaqPage", "/faq", "FAQ", lambda d: "items" in d),
        Page("SosPage", "/sos", "Urgência e emergência", lambda d: "situations" in d, audience="health-professional"),
    ],
    DROP_KEYS=site_rules.DROP_KEYS,
    classify=site_rules.classify,
)


def test_convert_site_renders_pages_and_verifies(tmp_path):
    path = _snapshot(tmp_path)
    site = convert_site(path, RULES)
    structured = structure(site.lines, RULES, [])
    md = render_markdown(structured.root, {"id": "site"})

    assert "# Perguntas frequentes" in md and "## O que é PEP?" in md
    assert "What is PEP" not in md  # only the Portuguese data
    # first paragraph, then the list, then the other paragraphs
    assert md.index("Fique atento a:") < md.index("- Convulsões.") < md.index("Ligue 192")
    # a page without a title is a chapter named by the rules; fooTitle heads foo; labels lead fields
    assert "# Urgência e emergência" in md
    assert md.index("## Desmaio") < md.index("## CONTATOS DE EMERGÊNCIA") < md.index("- SAMU — 192: Emergências médicas")
    assert "**Possíveis causas:** Depressores" in md
    assert "apagou" not in md and "Buscar…" not in md
    assert set(site.chapters) == {"Perguntas frequentes", "Urgência e emergência"}

    result = verify_unordered(source_text(path, RULES), md, structured.removals, site.added)
    assert result.ok, (result.unexplained, result.overclaimed)

    # a word lost by the renderer is caught
    lost = verify_unordered(source_text(path, RULES), md.replace("Convulsões.", ""), structured.removals, site.added)
    assert not lost.ok and lost.unexplained[0].words == "convulsões"


def test_convert_site_fails_when_the_page_is_not_found(tmp_path):
    path = _snapshot(tmp_path)
    rules = SimpleNamespace(**{**RULES.__dict__, "PAGES": [Page("FaqPage", "/faq", "FAQ", lambda d: "nope" in d)]})
    with pytest.raises(ConvertError, match="0 Portuguese literals"):
        convert_site(path, rules)
