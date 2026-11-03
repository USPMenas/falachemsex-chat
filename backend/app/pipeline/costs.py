"""Model prices for cost estimates in the evals (USD per 1M tokens: input, output).

From developers.openai.com/api/docs/models, checked 2026-11-03. Cached-input discounts are
ignored, so the estimates are an upper bound. Embeddings (one short question per request with
text-embedding-3-large) cost well under $0.00001 and are left out.
"""

from __future__ import annotations

PRICES: dict[str, tuple[float, float]] = {
    "gpt-6-astra": (10.0, 50.0),
    "gpt-6.1-sol": (2.0, 10.0),
    "gpt-6.1-terra": (1.0, 5.0),
    "gpt-6-luna": (0.10, 0.50),
    "gpt-5.4-mini": (0.75, 4.50),
}


def price(model: str) -> tuple[float, float] | None:
    """Prices for a model id as the provider returns it ("gpt-5.4-mini-2026-03-17",
    "openai/gpt-6.1-terra"): the longest known name it starts with."""
    name = model.removeprefix("openai/")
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
