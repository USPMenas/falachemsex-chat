"""Model prices for cost estimates in the evals (USD per 1M tokens: input, output).

Standard (paid, non-batch) rates. Cached-input discounts are ignored, so the estimates are an
upper bound. Embeddings (one short question per request with text-embedding-3-large) cost well
under $0.00001 and are left out.

Sources, checked 2026-11-30:
- OpenAI: developers.openai.com/api/docs/pricing (gpt-6.x, gpt-5.4-mini checked there 2026-11-03;
  the other gpt-5.x rates from third-party price lists that agree with each other).
- Anthropic: third-party price lists that agree on the Haiku/Sonnet 5.5 rates; confirm on
  claude.com/pricing. Haiku 5.5 costs more above 100K input tokens ($0.50 / $2.50); our prompts
  are far below that.
- Google: third-party price lists; confirm on ai.google.dev/gemini-api/docs/pricing.
  gemini-3.8-flash is $0.75 / $3.75 until 2026-12-31 (introductory); the table has the rate that
  applies after it, which is what production would pay.

Models used only through a free tier (e.g. Groq) have no entry: the eval reports them as
"no price", and their production price would be different anyway.
"""

from __future__ import annotations

PRICES: dict[str, tuple[float, float]] = {
    # OpenAI
    "gpt-6-astra": (10.0, 50.0),
    "gpt-6.1-sol": (2.0, 10.0),
    "gpt-6.1-terra": (1.0, 5.0),
    "gpt-6-luna": (0.10, 0.50),
    "gpt-5.4-mini": (0.75, 4.50),
    "gpt-5.4-nano": (0.20, 1.25),
    "gpt-5-mini": (0.25, 2.00),
    "gpt-5-nano": (0.05, 0.40),
    # Anthropic
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
    # Google
    "gemini-3.8-flash": (1.50, 7.50),
    "gemini-3.5-flash-lite": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
}

# LiteLLM provider prefixes ("openai/gpt-6.1-terra", "groq/openai/gpt-oss-120b").
_PREFIXES = ("openai/", "anthropic/", "gemini/", "groq/", "models/")


def price(model: str) -> tuple[float, float] | None:
    """Prices for a model id as the provider returns it ("gpt-5.4-mini-2026-03-17",
    "openai/gpt-6.1-terra", "anthropic/claude-haiku-5-5"): the longest known name it starts with."""
    name = model
    while name.startswith(_PREFIXES):
        name = name.split("/", 1)[1]
    match = max((k for k in PRICES if name.startswith(k)), key=len, default=None)
    return PRICES[match] if match else None


def cost_usd(usage: list[dict]) -> tuple[float, list[str]]:
    """Total cost of a trace's model calls, and the models with no known price."""
    total, unknown = 0.0, []
    for u in usage:
        p = price(u["model"])
        if p is None:
            unknown.append(u["model"])
            continue
        tin, tout = u["tokens"]
        total += (tin * p[0] + tout * p[1]) / 1_000_000
    return total, unknown
