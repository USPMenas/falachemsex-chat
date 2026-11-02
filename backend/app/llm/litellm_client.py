"""LLMClient backed by the LiteLLM SDK (not its proxy).

Privacy: LiteLLM's callbacks, telemetry and message
logging are switched off, and the remote model-cost map is not fetched at import.
"""

from __future__ import annotations

import os

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import litellm  # noqa: E402

from app.llm.client import LLMError  # noqa: E402

litellm.telemetry = False
litellm.turn_off_message_logging = True
litellm.callbacks = []
litellm.success_callback = []
litellm.failure_callback = []
litellm.suppress_debug_info = True


class LiteLLMClient:
    def __init__(self, api_key: str | None = None, timeout_s: float = 60.0, num_retries: int = 2):
        self._api_key = api_key
        self._timeout_s = timeout_s
        self._num_retries = num_retries

    async def embed(self, texts: list[str], *, model: str, dimensions: int | None = None) -> list[list[float]]:
        kwargs = {"model": model, "input": texts, "timeout": self._timeout_s, "num_retries": self._num_retries}
        if dimensions:
            kwargs["dimensions"] = dimensions
        if self._api_key:
            kwargs["api_key"] = self._api_key
        try:
            resp = await litellm.aembedding(**kwargs)
        except Exception as exc:  # noqa: BLE001 - provider errors come in many types
            raise LLMError(f"{type(exc).__name__}: {exc}") from exc
        data = sorted(resp.data, key=lambda d: d["index"])
        if len(data) != len(texts):
            raise LLMError(f"expected {len(texts)} embeddings, got {len(data)}")
        return [list(d["embedding"]) for d in data]
