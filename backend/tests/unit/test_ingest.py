"""Ingestion, dry-run half: Convert, Structure, Verify, and the per-document rules.

Uses small .docx files built here, so it runs without context/ (never committed).
"""

from types import SimpleNamespace

import pytest
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from ingest.convert import Line, convert, source_text
from ingest.normalize import tokens
from ingest.rules import ebook, interacoes
from ingest.structure import (
    Context,
    Drop,
    Heading,
    Override,
    RulesError,
    label_match,
    render_markdown,
    structure,
)
from ingest.verify import verify

# ---------------------------------------------------------------- helpers


def _numbered(paragraph, level=0):
    ppr = paragraph._p.get_or_add_pPr()
    numpr = OxmlElement("w:numPr")
    ilvl = OxmlElement("w:ilvl")
    ilvl.set(qn("w:val"), str(level))
    numid = OxmlElement("w:numId")
    numid.set(qn("w:val"), "1")
    numpr.append(ilvl)
    numpr.append(numid)
    ppr.append(numpr)
    return paragraph


@pytest.fixture
def sample_docx(tmp_path):
    doc = Document()
    p = doc.add_paragraph()
    p.add_run("Classe:").bold = True
    p.add_run(" Estimulante.")
    p.add_run().add_break()  # soft line break: a second logical line
    p.add_run("Aparência:").bold = True
    p.add_run(" Pó branco.")

    doc.add_paragraph().add_run("Dicas de redução de danos:").bold = True
    _numbered(doc.add_paragraph("Beber água."))
    _numbered(doc.add_paragraph("Não misturar."), level=1)

    box = doc.add_table(rows=1, cols=1)
    box.cell(0, 0).paragraphs[0].text = "Nota técnica:"
    box.cell(0, 0).add_paragraph("Texto da nota.")

    table = doc.add_table(rows=2, cols=4)
    for r, row in enumerate([["Via", "Início", "Pico", "Duração"], ["Nasal", "1-5min", "20-30min", "60-120min"]]):
        for c, text in enumerate(row):
            table.cell(r, c).text = text

    path = tmp_path / "sample.docx"
    doc.save(path)
    return path


# ---------------------------------------------------------------- convert


def test_convert_splits_soft_breaks_and_keeps_bold_and_lists(sample_docx):
    lines = convert(sample_docx)
    texts = [(l.kind, l.text) for l in lines if l.kind in ("p", "li")]
    assert texts == [
        ("p", "Classe: Estimulante."),
        ("p", "Aparência: Pó branco."),
        ("p", "Dicas de redução de danos:"),
        ("li", "Beber água."),
        ("li", "Não misturar."),
    ]
    by_text = {l.text: l for l in lines}
    assert by_text["Dicas de redução de danos:"].bold
    assert not by_text["Classe: Estimulante."].bold  # only the label is bold
    assert by_text["Não misturar."].level == 1


def test_convert_one_column_table_is_a_box_and_keeps_every_table_column(sample_docx):
    lines = convert(sample_docx)
    box = next(l for l in lines if l.kind == "box")
    assert box.rows == [["Nota técnica:", "Texto da nota."]]
    table = next(l for l in lines if l.kind == "table")
    # Regression: the last column was lost when cells were deduplicated by id().
    assert table.rows[1] == ["Nasal", "1-5min", "20-30min", "60-120min"]


def test_source_text_has_every_word(sample_docx):
    words = tokens(source_text(sample_docx))
    for w in ["classe", "estimulante", "nota", "60", "120min", "duração"]:
        assert w in words


# ---------------------------------------------------------------- verify


def test_verify_passes_on_identical_text():
    r = verify("Álcool + GHB: risco alto.", "---\nid: x\n---\n## Álcool + GHB\n\nrisco **alto**.", [])
    assert r.ok and r.source_words == 4


def test_verify_flags_missing_and_added_words():
    r = verify("um dois três quatro", "um dois quatro cinco", [])
    assert not r.ok
    assert {(h.op, h.words) for h in r.unexplained} == {("missing", "três"), ("added", "cinco")}


def test_verify_accepts_recorded_removals_but_not_overclaims():
    from ingest.structure import Removal

    ok = verify("1) Álcool + GHB", "## Álcool + GHB", [Removal("1", "heading rewrite", 0)])
    assert ok.ok
    over = verify("Álcool + GHB", "## Álcool + GHB", [Removal("1", "heading rewrite", 0)])
    assert not over.ok and over.overclaimed == ["1"]


def test_verify_ignores_markdown_link_targets():
    r = verify("veja o site", "veja o [site](https://example.org/a-b)", [])
    assert r.ok


# ---------------------------------------------------------------- structure

def _line(text, kind="p", bold=False, i=0):
    return Line(kind=kind, text=text, bold=bold, index=i)


def _rules(fn):
    return SimpleNamespace(classify=fn)


def _toy_classify(line, ctx):
    if line.text == "CAP":
        return Heading(1, "Capítulo")  # rewrite that adds words
    if line.text.startswith("1) "):
        return Heading(2, line.text[3:])
    if m := label_match(line.text, ["Dicas"]):
        return Heading(3, m[0], m[1])
    if line.text == "lixo":
        return Drop("teste")
    return None


def test_structure_builds_tree_and_records_rewrites():
    lines = [_line(t, i=i) for i, t in enumerate(["1) Álcool + GHB", "Dicas: beber água", "lixo", "texto"])]
    s = structure(lines, _rules(_toy_classify), [])
    entry = s.root.children[0]
    assert entry.title == "Álcool + GHB"
    assert entry.children[0].title == "Dicas"
    assert entry.children[0].blocks == [("p", "beber água"), ("p", "texto")]
    assert {(r.text, r.reason) for r in s.removals} == {("1", "heading rewrite"), ("lixo", "teste")}


def test_structure_rejects_rewrites_that_add_words():
    with pytest.raises(RulesError):
        structure([_line("CAP")], _rules(_toy_classify), [])


def test_structure_merges_a_label_repeated_right_after_itself():
    lines = [_line(t, i=i) for i, t in enumerate(["1) A + B", "Dicas: uma linha", "Dicas:", "lista"])]
    s = structure(lines, _rules(_toy_classify), [])
    labels = s.root.children[0].children
    assert [lb.title for lb in labels] == ["Dicas"]
    assert labels[0].blocks == [("p", "uma linha"), ("p", "lista")]


def test_overrides_drop_ranges_move_lines_and_report_unmatched():
    texts = ["1) A + B", "rascunho:", "ref 1", "ref 2", "Fim", "nota geral", "nunca"]
    lines = [_line(t, i=i) for i, t in enumerate(texts)]
    overrides = [
        Override(text="rascunho:", until="Fim", reason="draft"),
        Override(text="nota", prefix=True, move_before="1) A + B", reason="move"),
        Override(text="não existe", reason="x"),
    ]
    s = structure(lines, _rules(_toy_classify), overrides)
    assert s.root.blocks == [("p", "nota geral")]  # moved before the entry
    assert [lb[1] for lb in s.root.children[0].blocks] == ["Fim", "nunca"]
    assert [o.text for o in s.unmatched_overrides] == ["não existe"]

    md = render_markdown(s.root, {"id": "t"})
    r = verify(" ".join(texts), md, s.removals, s.moved)
    assert r.ok, r.unexplained


# ---------------------------------------------------------------- per-document rules


def test_interacoes_pairs_labels_and_group_headings():
    ctx = Context(chapter=interacoes.PAIRS)
    assert interacoes.classify(_line("12) Álcool + GHB/GBL"), ctx) == Heading(2, "Álcool + GHB/GBL")

    ctx.next = _line("1) Álcool + Benzodiazepínicos")
    assert isinstance(interacoes.classify(_line("Álcool"), ctx), Drop)

    ctx = Context(chapter=interacoes.PAIRS, entry="Álcool + GHB/GBL")
    for variant in ["Manifestação Clínica", "Diferenciais", "Tipos de substâncias (combinação)"]:
        h = interacoes.classify(_line(variant), ctx)
        assert isinstance(h, Heading) and h.level == 3
        assert interacoes.LABEL_KINDS[h.title] in interacoes.PART_KINDS


def test_ebook_substance_entries_labels_and_image_captions():
    ctx = Context(chapter=ebook.SUBSTANCES)
    assert ebook.classify(_line("💧- GHB (Ácido gama-hidroxibutírico)"), ctx) == Heading(
        2, "GHB (Ácido gama-hidroxibutírico)"
    )
    assert ebook.classify(_line("Classe: Estimulante."), ctx) == Heading(3, "Classe", "Estimulante.")
    assert isinstance(ebook.classify(_line("Isomeria e estrutura molecular:"), ctx), Drop)
    # Quotes and dashes are not substance markers.
    assert ebook.classify(_line("“ouro líquido”"), ctx) is None


def test_ebook_adverse_events_drop_their_number():
    ctx = Context(chapter=ebook.ADVERSE)
    assert ebook.classify(_line("6. Convulsões"), ctx) == Heading(2, "Convulsões")
    assert ebook.classify(_line("6. Convulsões", kind="li"), ctx) is None
