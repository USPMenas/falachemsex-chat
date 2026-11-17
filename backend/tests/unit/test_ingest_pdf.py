"""Convert for PDFs (convert_pdf), on small PDFs built here, so it runs without context/."""

from types import SimpleNamespace

import pymupdf

from ingest.convert_pdf import convert_pdf, source_text
from ingest.structure import Drop, Heading, render_markdown, structure
from ingest.verify import verify

LINE = 16  # baseline to baseline, as in the manuals
PARA = 32


def _pdf(tmp_path, pages):
    """pages: list of [(y, text, size, bold)]; x is fixed.

    Bold uses Helvetica-Bold; regular text the bundled Droid Sans Fallback, which (unlike the
    base-14 fonts) keeps "•" and the soft hyphen in the text layer.
    """
    doc = pymupdf.open()
    font = pymupdf.Font("cjk").buffer
    for lines in pages:
        page = doc.new_page(width=450, height=650)
        page.insert_font(fontname="body", fontbuffer=font)
        for y, text, size, bold in lines:
            page.insert_text((43, y), text, fontsize=size, fontname="hebo" if bold else "body")
    path = tmp_path / "t.pdf"
    doc.save(path)
    return path


def _rules(**kw):
    def classify(line, ctx):
        if line.size >= 14:
            return Heading(1, line.text)
        return None

    return SimpleNamespace(classify=classify, **kw)


def _run(path, rules):
    lines = convert_pdf(path, rules)
    s = structure(lines, rules, [])
    md = render_markdown(s.root, {"id": "t"})
    return lines, md, verify(source_text(path, rules), md, s.removals, s.moved)


def test_paragraphs_lists_and_hyphenation(tmp_path):
    path = _pdf(tmp_path, [[
        (50, "Capítulo", 15, True),
        (90, "Uma frase que con\u00ad", 10, False),  # soft hyphen at line end
        (90 + LINE, "tinua na linha seguinte.", 10, False),
        (90 + PARA + LINE, "Outro parágrafo.", 10, False),
        (90 + 2 * PARA + LINE, "• primeiro item", 10, False),
        (90 + 2 * PARA + 2 * LINE, "• segundo item que", 10, False),
        (90 + 2 * PARA + 3 * LINE, "continua aqui", 10, False),
        (630, "RODAPÉ 1", 9, False),
    ]])
    lines, md, result = _run(path, _rules(furniture=lambda l: "footer" if l.y > 600 else None))
    assert "# Capítulo" in md
    assert "Uma frase que continua na linha seguinte." in md
    assert "\n\nOutro parágrafo." in md
    assert "- primeiro item\n- segundo item que continua aqui" in md
    assert "RODAPÉ" not in md
    assert [l.drop for l in lines if l.drop] == ["footer"]
    assert result.ok, result


def test_paragraph_across_page_break(tmp_path):
    path = _pdf(tmp_path, [
        [(50, "Capítulo", 15, True), (90, "Começa nesta página e", 10, False)],
        [(60, "termina na outra.", 10, False), (60 + PARA, "Novo parágrafo.", 10, False)],
    ])
    _, md, result = _run(path, _rules())
    assert "Começa nesta página e termina na outra.\n\nNovo parágrafo." in md
    assert result.ok


def test_verify_catches_a_lost_line(tmp_path):
    path = _pdf(tmp_path, [[(50, "Capítulo", 15, True), (90, "Texto que some.", 10, False)]])

    def classify(line, ctx):
        return Heading(1, line.text) if line.size >= 14 else None

    rules = SimpleNamespace(classify=classify)
    lines = [l for l in convert_pdf(path, rules) if "some" not in l.text]  # a converter bug
    s = structure(lines, rules, [])
    md = render_markdown(s.root, {"id": "t"})
    assert not verify(source_text(path, rules), md, s.removals, s.moved).ok


def test_drop_rule_is_accounted_for(tmp_path):
    path = _pdf(tmp_path, [[(50, "Capítulo", 15, True), (90, "Nota interna.", 10, False)]])

    def classify(line, ctx):
        if line.size >= 14:
            return Heading(1, line.text)
        return Drop("draft note") if line.text == "Nota interna." else None

    _, md, result = _run(path, SimpleNamespace(classify=classify))
    assert "Nota interna" not in md
    assert result.ok


def test_hard_hyphens_use_the_documents_vocabulary():
    from ingest.convert_pdf import Hyphens, _join

    h = Hyphens(["Nesse caso a pessoa não-binária", "sem outras ocorrências"])
    assert _join("indiví-", "duos", h) == "indivíduos"  # plain word break
    assert _join("Nes-", "se contexto", h) == "Nesse contexto"  # "nesse" is a word of the document
    assert _join("Espera-", "se que", h) == "Espera-se que"  # pronoun
    assert _join("pessoas não-", "binárias", h) == "pessoas não-binárias"  # compound used elsewhere
    assert _join("anti-", "HIV", h) == "anti-HIV"
    assert _join("indiví-", "duos") == "indiví-duos"  # without hard_hyphenation the hyphen stays


def _pdf_at(tmp_path, lines):
    """lines: [(x, y, text, size, bold)] on one page."""
    doc = pymupdf.open()
    page = doc.new_page(width=450, height=650)
    page.insert_font(fontname="body", fontbuffer=pymupdf.Font("cjk").buffer)
    for x, y, text, size, bold in lines:
        page.insert_text((x, y), text, fontsize=size, fontname="hebo" if bold else "body")
    path = tmp_path / "t.pdf"
    doc.save(path)
    return path


def test_nested_items_and_a_bold_hanging_line(tmp_path):
    path = _pdf_at(tmp_path, [
        (43, 50, "Capítulo", 15, True),
        (60, 90, "• Absorção rápida", 10, False),
        (80, 90 + LINE, "ºº pelo trato digestivo", 10, False),
        (80, 90 + 2 * LINE, "ºº Transtornos devidos ao uso de", 10, False),
        (92, 90 + 3 * LINE, "estimulantes F15.0;", 10, True),  # bold, on the item's hanging indent
        (100, 90 + 4 * LINE, "□ □ Via principal", 10, False),
    ])
    lines, md, result = _run(path, _rules())
    assert "- Absorção rápida\n  - pelo trato digestivo\n  - Transtornos devidos ao uso de estimulantes F15.0;\n    - Via principal" in md
    assert result.ok, result


def test_paragraph_break_hook(tmp_path):
    path = _pdf_at(tmp_path, [
        (43, 50, "Grupo de drogas", 15, True),
        (43, 50 + 16, "Etanol", 15, True),
        (43, 120, "Texto.", 10, False),
    ])

    def classify(line, ctx):
        return Heading(1 if line.text.startswith("Grupo") else 2, line.text) if line.size >= 14 else None

    _, md, _ = _run(path, SimpleNamespace(classify=classify))
    assert "# Grupo de drogas Etanol" in md  # the layout alone joins them
    rules = SimpleNamespace(classify=classify, paragraph_break=lambda prev, line: line.size >= 14 or None)
    _, md, result = _run(path, rules)
    assert "# Grupo de drogas\n\n## Etanol\n\nTexto." in md
    assert result.ok
