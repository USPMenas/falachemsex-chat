"""LLMClient backed by the LiteLLM SDK (not its proxy).

Privacy: LiteLLM's callbacks, telemetry and message
logging are switched off, and the remote model-cost map is not fetched at import.
"""

from __future__ import annotations

import asyncio
import json
import os

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import litellm  # noqa: E402

from app.llm.client import LLMError, LLMResult, ModelSpec  # noqa: E402

litellm.telemetry = False
litellm.turn_off_message_logging = True
litellm.callbacks = []
litellm.success_callback = []
litellm.failure_callback = []
litellm.suppress_debug_info = True


class LiteLLMClient:
    def __init__(
        self,
        api_key: str | None = None,
        timeout_s: float = 60.0,
        num_retries: int = 2,
        keys: dict[str, str] | None = None,
    ):
        """`api_key` is the OpenAI key; `keys` maps other LiteLLM providers ("anthropic", "gemini",
        "groq") to theirs. A model whose provider has no key fails with LLMError instead of
        falling back to environment variables."""
        self._keys = dict(keys or {})
        if api_key:
            self._keys["openai"] = api_key
        self._api_key = self._keys.get("openai")
        self._timeout_s = timeout_s
        self._num_retries = num_retries

    @classmethod
    def from_settings(cls, settings, **kwargs) -> "LiteLLMClient":
        return cls(keys=settings.provider_keys(), **kwargs)

    def _provider(self, model: str) -> str:
        try:
            return litellm.get_llm_provider(model)[1]
        except Exception:  # noqa: BLE001 - unknown model id: let the call itself fail
            return "openai"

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

    async def complete_json(
        self, messages: list[dict], *, spec: ModelSpec, schema: dict, name: str, timeout_s: float
    ) -> LLMResult:
        kwargs: dict = {
            "model": spec.model,
            "messages": messages,
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": name, "schema": schema, "strict": True},
            },
            "timeout": timeout_s,
            # No retries inside a stage: the pipeline's deadline decides what happens next.
            "num_retries": 0,
        }
        if spec.reasoning_effort:
            kwargs["reasoning_effort"] = spec.reasoning_effort
        if spec.temperature is not None:
            kwargs["temperature"] = spec.temperature
        if spec.max_output_tokens:
            kwargs["max_completion_tokens"] = spec.max_output_tokens
        provider = self._provider(spec.model)
        if provider == "openai":
            # The provider must not keep the conversation (privacy policy). OpenAI-only parameter:
            # the Anthropic and Gemini APIs don't store requests by default on paid plans.
            kwargs["store"] = False
        key = self._keys.get(provider)
        if key:
            kwargs["api_key"] = key
        elif provider != "openai":
            raise LLMError(f"no API key for provider {provider!r} (set {provider.upper()}_API_KEY in .env)")
        try:
            # asyncio.timeout as well: the HTTP timeout alone doesn't bound connection setup.
            async with asyncio.timeout(timeout_s + 0.5):
                resp = await litellm.acompletion(**kwargs)
        except Exception as exc:  # noqa: BLE001
            # Only the exception type: provider messages can echo the prompt.
            raise LLMError(type(exc).__name__) from exc
        choice = resp.choices[0]
        text = choice.message.content or ""
        try:
            data = json.loads(text)
        except json.JSONDecodeError as exc:
            raise LLMError(f"invalid_json (finish_reason={choice.finish_reason})") from exc
        if not isinstance(data, dict):
            raise LLMError("json_not_object")
        usage = getattr(resp, "usage", None)
        return LLMResult(
            data=data,
            model=resp.model or spec.model,
            input_tokens=getattr(usage, "prompt_tokens", 0) or 0,
            output_tokens=getattr(usage, "completion_tokens", 0) or 0,
        )
