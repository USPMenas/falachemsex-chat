"""The answer language, chosen by the person in the interface (never detected from the text).

The knowledge base, the prompts and the classifier's search query stay in Portuguese; only what
the person reads changes: the generated answer (the prompt makes the language mandatory and the
judge checks it), the fixed replies and the alerts. The urgency rules run in every language
whatever the choice, since people don't always write in the language they picked.
"""

from typing import Literal, get_args

Language = Literal["pt-BR", "en", "es"]
LANGUAGES: tuple[str, ...] = get_args(Language)
DEFAULT_LANGUAGE: Language = "pt-BR"

# How the prompts (written in Portuguese) name each language.
PROMPT_NAMES: dict[str, str] = {
    "pt-BR": "português do Brasil",
    "en": "inglês (English)",
    "es": "espanhol (español)",
}
