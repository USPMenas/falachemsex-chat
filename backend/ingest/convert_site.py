"""Convert the FalaChemsex site snapshot (context/site/, see fetch_site.py) into logical lines.

Each page in the rules' PAGES names a bundle and a predicate that picks its Portuguese data out
of the literals in that bundle (ingest/jslit.py). The data is rendered in its own key order:

- a page becomes a chapter (the data's own `title`, or the page's name from the rules);
- a dict with a title-like key (`title`, `question`, `heading`, `name`) becomes a heading, its
  other keys the text under it; nesting sets the level (entry, then label, then bold text);
- `fooTitle` is the heading of `foo` and goes right before it (the site keeps its section
  titles apart from the content); `fooStrong` is the bold lead of `foo`;
- `paragraphs` are paragraphs and other lists of strings are list items; when an item has both,
  the first paragraph comes before the list and the rest after it, as the site shows them;
- the item labels a page keeps apart (`causesLabel`, `labels.causes`) lead each item's field;
- contacts (`name` + `number`) and resources (`title` + `externalUrl`) are one list item each;
- interface strings (search placeholders, ids, icons, tags, synonym lists for the site's search)
  are dropped with a reason, so Verify accounts for them.

The reading order comes from the data, not from a text, so Verify compares word counts
(verify_unordered): every string of the selected data (`source_text`, read independently of the
renderer) must be in the Markdown unless dropped with a reason. Words the Markdown repeats or adds
(labels leading each item, chapter names from the rules) are returned in `added`.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from types import ModuleType
from typing import Any, Callable

from ingest.convert import Line, clean
from ingest.jslit import literals, resolve


@dataclass(frozen=True)
class Page:
    bundle: str  # page component, e.g. "FaqPage" (bundle file FaqPage-<hash>.js)
    path: str  # route on the site, e.g. "/faq"
    chapter: str  # chapter title when the data has none
    match: Callable[[Any], bool]  # picks this page's data among the Portuguese literals
    audience: str = "all"


@dataclass
class SiteDoc:
    lines: list[Line]
    added: list[str]
    chapters: dict[str, Page]  # chapter title -> page
    manifest: dict


class ConvertError(Exception):
    pass


TITLE_KEYS = ("title", "question", "heading", "name")
HEADING_MAX = 160
PARAGRAPH_KEYS = {"paragraphs", "intro", "description", "closing", "notes", "outro"}

_PT = re.compile(r"ção|ções|ões|ão\b|ê|õ")
_OTHER = re.compile(r"ción|ñ|¿|¡|è|œ|\bthe\b|\byou\b|\bles\b|\bdes\b|\bvous\b")


def strings(value: Any):
    if isinstance(value, str):
        if value.strip():
            yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from strings(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings(v)


def is_portuguese(value: Any) -> bool:
    text = " ".join(strings(value)).lower()
    return len(_PT.findall(text)) > 2 * len(_OTHER.findall(text)) + 2


def load_manifest(path: Path) -> dict:
    manifest_file = path / "manifest.json"
    if not manifest_file.exists():
        raise ConvertError(f"{manifest_file} missing: run `python -m ingest.fetch_site` first")
    return json.loads(manifest_file.read_text(encoding="utf-8"))


def select(path: Path, rules: ModuleType) -> list[tuple[Page, Any]]:
    """Each page with its Portuguese data, in the rules' order."""
    manifest = load_manifest(path)
    out = []
    cache: dict[str, list[Any]] = {}
    for page in rules.PAGES:
        name = manifest["bundles"].get(page.bundle)
        if name is None:
            raise ConvertError(f"{page.bundle}: not in the snapshot (rerun fetch_site)")
        if name not in cache:
            src = (path / name).read_text(encoding="utf-8")
            defs = literals(src)
            candidates = []
            for value in defs.values():
                value = resolve(value, defs)
                if isinstance(value, dict) and "pt" in value and "en" in value:
                    candidates.append(value["pt"])  # a {pt, en, es, fr} map
                elif isinstance(value, (dict, list)) and is_portuguese(value):
                    candidates.append(value)
            cache[name] = candidates
        found = {json.dumps(v, ensure_ascii=False, sort_keys=True, default=repr): v for v in cache[name] if _safe_match(page, v)}
        if len(found) != 1:
            raise ConvertError(f"{page.bundle} {page.path}: {len(found)} Portuguese literals match (expected 1); the site changed?")
        out.append((page, next(iter(found.values()))))
    return out


def _safe_match(page: Page, value: Any) -> bool:
    try:
        return bool(page.match(value))
    except (KeyError, IndexError, TypeError, AttributeError):
        return False


class _Renderer:
    def __init__(self, rules: ModuleType):
        self.rules = rules
        self.lines: list[Line] = []
        self.added: list[str] = []
        self.labels: dict[str, str] = {}
        self.labels_used: set[str] = set()
        self.page_url = ""

    # ------------------------------------------------------------------ output
    def emit(self, kind: str, text: str, *, heading: int = 0, bold: bool = False, level: int = 0) -> None:
        text = clean(text)
        if text:
            self.lines.append(Line(kind=kind, text=text, heading=heading, bold=bold, level=level))

    def drop(self, value: Any, reason: str) -> None:
        for s in strings(value):
            self.lines.append(Line(kind="p", text=clean(s), drop=reason))

    def heading(self, text: str, level: int) -> None:
        # A "title" that is a whole paragraph (some info boxes) stays a paragraph.
        if level <= 3 and len(text) <= HEADING_MAX:
            self.emit("p", text, heading=level)
        else:
            self.emit("p", text, bold=True)

    def inserted(self, text: str) -> str:
        self.added.append(text)
        return text

    def label(self, key: str) -> str:
        """An item label kept once in the data and shown in every item: the copies are added."""
        text = self.labels[key]
        if text in self.labels_used:
            return self.inserted(text)
        self.labels_used.add(text)
        return text

    # ------------------------------------------------------------------ pages
    def page(self, page: Page, data: Any) -> str:
        self.page_url = self.rules.BASE_URL + page.path
        if isinstance(data, dict) and isinstance(data.get("title"), str):
            chapter = clean(data["title"])
        else:
            chapter = self.inserted(page.chapter)
        self.emit("p", chapter, heading=1)
        self.labels, self.labels_used = {}, set()
        if isinstance(data, dict):
            for k, v in data.items():
                if k.endswith("Label") and isinstance(v, str):
                    self.labels[k[: -len("Label")]] = clean(v)
                elif k == "labels" and isinstance(v, dict):
                    self.labels.update({kk: clean(vv) for kk, vv in v.items() if isinstance(vv, str)})
            for item_key, label_key in getattr(self.rules, "LABEL_ALIASES", {}).items():
                if label_key in self.labels:
                    self.labels[item_key] = self.labels[label_key]
            self.fields(data, 2, skip={"title"} if chapter == clean(data.get("title") or "") else set())
        else:
            self.value("", data, 2)
        return chapter

    # ------------------------------------------------------------------ data
    def fields(self, d: dict, level: int, skip: set[str] = frozenset()) -> None:
        drop_keys = self.rules.DROP_KEYS
        title_of: dict[str, str] = {}  # content key -> key of its heading
        strong_of: dict[str, str] = {}
        for k, v in d.items():
            if not isinstance(v, str):
                continue
            for suffix in ("Title", "Heading"):
                if k.endswith(suffix) and k[: -len(suffix)] in d and k[: -len(suffix)] not in title_of:
                    title_of[k[: -len(suffix)]] = k
            if k.endswith("Strong") and k[: -len("Strong")] in d:
                strong_of[k[: -len("Strong")]] = k
        for head, first in getattr(self.rules, "HEADING_OF", {}).items():
            if head in d and first in d:
                title_of[first] = head
        heading_keys = set(title_of.values()) | set(strong_of.values())
        inserted = getattr(self.rules, "INSERTED_HEADINGS", {})

        later: list[str] = []  # paragraphs shown after the bullets
        for k, v in d.items():
            if k in skip:
                continue
            if k in drop_keys:
                self.drop(v, drop_keys[k])
                continue
            if (k.endswith("Label") and isinstance(v, str)) or k == "labels" or k in heading_keys:
                continue  # shown before the item fields / the content they head
            if k == "paragraphs" and isinstance(v, list) and d.get("bullets"):
                self.emit("p", v[0])
                later = [s for s in v[1:] if isinstance(s, str)]
                continue

            if k in title_of:
                self.heading(d[title_of[k]], level)
                self.value(k, v, level + 1)
            elif k in inserted:
                self.heading(self.inserted(inserted[k]), level)
                self.value(k, v, level + 1)
            elif k in strong_of and isinstance(v, str):
                self.emit("p", f"**{clean(d[strong_of[k]])}** {v}")
            elif k in self.labels and isinstance(v, str):
                self.emit("p", f"**{self.label(k)}** {v}")
            elif k in self.labels and isinstance(v, list):
                self.emit("p", f"**{self.label(k)}**")
                self.value(k, v, level)
            else:
                self.value(k, v, level)

            if k == "bullets" and later:
                for s in later:
                    self.emit("p", s)
                later = []

    def value(self, key: str, v: Any, level: int) -> None:
        if isinstance(v, str):
            if key.endswith(("Title", "Heading")):
                self.emit("p", v, bold=True)
            else:
                self.emit("p", v)
        elif isinstance(v, list):
            for x in v:
                if isinstance(x, str):
                    self.emit("p" if key in PARAGRAPH_KEYS else "li", x)
                else:
                    self.item(x, level)
        elif isinstance(v, dict):
            self.item(v, level)

    def item(self, d: Any, level: int) -> None:
        if not isinstance(d, dict):
            self.value("", d, level)
            return
        drop_keys = self.rules.DROP_KEYS
        if "number" in d and "name" in d:  # a phone contact
            shown = "displayNumber" if d.get("displayNumber") else "number"
            text = f"{d['name']} — {d[shown]}"
            if d.get("description"):
                text += f": {d['description']}"
            self.emit("li", text)
            for k, v in d.items():
                if k == "number" and shown != "number":
                    self.drop(v, "number for the dial link (displayNumber shown)")
                elif k not in ("name", shown, "description"):
                    self.drop(v, drop_keys.get(k, "contact metadata"))
            return
        if "externalUrl" in d and "title" in d:  # a resource with a link
            url = d["externalUrl"]
            if url.startswith("#"):  # an anchor on the same page
                url = self.page_url + url
            elif url.startswith("/"):
                url = self.rules.BASE_URL + url
            text = f"[{clean(d['title'])}]({url})"
            if d.get("description"):
                text += f": {d['description']}"
            self.emit("li", text)
            for k, v in d.items():
                if k == "externalUrl":
                    self.drop(v, "link target (kept as the link)")
                elif k not in ("title", "description"):
                    self.drop(v, drop_keys.get(k, "resource metadata"))
            return
        if "strong" in d or set(d) - set(drop_keys) <= {"text"}:  # a list item, maybe with a bold lead
            lead = f"**{clean(d['strong'])}** " if d.get("strong") else ""
            self.emit("li", lead + (d.get("text") or ""))
            for x in d.get("nested") or []:
                self.emit("li", x, level=1)
            for k, v in d.items():
                if k in drop_keys:
                    self.drop(v, drop_keys[k])
                elif k not in ("strong", "text", "nested"):
                    self.value(k, v, level + 1)
            return
        title_key = next((k for k in TITLE_KEYS if isinstance(d.get(k), str) and d[k].strip()), None)
        if title_key:
            self.heading(d[title_key], level)
            self.fields(d, level + 1, skip={title_key})
        else:
            self.fields(d, level)


def convert_site(path: Path, rules: ModuleType) -> SiteDoc:
    r = _Renderer(rules)
    chapters = {}
    for page, data in select(path, rules):
        chapters[r.page(page, data)] = page
    for i, line in enumerate(r.lines):
        line.index = i
    return SiteDoc(lines=r.lines, added=r.added, chapters=chapters, manifest=load_manifest(path))


def source_text(path: Path, rules: ModuleType) -> str:
    """Every string of the selected data, in data order: the reference text for Verify."""
    return "\n".join(s for _, data in select(path, rules) for s in strings(data))


def snapshot_sha256(path: Path) -> str:
    import hashlib

    manifest = load_manifest(path)
    h = hashlib.sha256()
    for name in sorted(manifest["bundles"].values()):
        h.update(name.encode())
        h.update((path / name).read_bytes())
    return h.hexdigest()
