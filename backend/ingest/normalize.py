"""Word normalization shared by Structure (to account for rewrites) and Verify."""

import re
import unicodedata

# Letters and digits only: punctuation, emoji, list markers and Markdown syntax are not words.
# `_` is excluded so "_____" separators don't count. A run of ordinal indicators alone ("ºº") is
# a list marker in some PDFs, not a word ("1º" still is one).
_WORD = re.compile(r"[^\W_]+")
# Markdown link targets are added by Convert, not text from the document.
_LINK_TARGET = re.compile(r"\]\([^)\s]*\)")


def tokens(text: str) -> list[str]:
    text = unicodedata.normalize("NFC", text)
    text = _LINK_TARGET.sub("]", text)
    return [w.casefold() for w in _WORD.findall(text) if w.strip("ºª")]
