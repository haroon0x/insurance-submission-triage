from __future__ import annotations

import json
from dataclasses import replace

import httpx
import pytest

from app.config import Settings
from app.providers.opencode import OpenCodeProvider, ProviderError
from app.providers.tinyfish import TinyFishProvider


def completion_body(content: str) -> dict:
    return {"choices": [{"message": {"role": "assistant", "content": content}}]}


def test_primary_429_triggers_exactly_one_paid_call(test_settings: Settings) -> None:
    calls: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        calls.append(
            {
                "model": payload["model"],
                "payload": payload,
                "url": str(request.url),
                "headers": dict(request.headers),
            }
        )
        assert request.headers["authorization"] == f"Bearer {test_settings.opencode_api_key}"
        if payload["model"] == test_settings.opencode_model:
            return httpx.Response(
                429,
                json={"error": {"type": "FreeUsageLimitError", "message": "Free usage limit reached."}},
            )
        return httpx.Response(200, json=completion_body('{"ok": true}'))

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    result = provider.complete([{"role": "user", "content": "hello"}])
    assert result.text == '{"ok": true}'
    assert result.model == test_settings.opencode_paid_fallback_model
    assert result.fallback_used is True
    assert [call["model"] for call in calls] == [
        test_settings.opencode_model,
        test_settings.opencode_paid_fallback_model,
    ]
    assert calls[0]["url"] == "https://opencode.test/v1/chat/completions"
    assert calls[1]["url"] == "https://opencode-go.test/v1/chat/completions"
    assert calls[0]["payload"]["messages"] == [{"role": "user", "content": "hello"}]
    assert calls[0]["payload"]["stream"] is False
    for call in calls:
        assert call["headers"]["user-agent"] == "tarnfield-triage-backend/0.1"
        assert call["headers"]["x-opencode-session"].startswith("tarnfield-triage-")
    assert calls[0]["headers"]["x-opencode-session"] == calls[1]["headers"]["x-opencode-session"]


def test_primary_429_and_paid_403_raises_sanitized_fallback_error(
    test_settings: Settings,
) -> None:
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        models.append(payload["model"])
        if payload["model"] == test_settings.opencode_model:
            return httpx.Response(
                429,
                json={"error": {"type": "FreeUsageLimitError", "message": "Free usage limit reached."}},
            )
        return httpx.Response(
            403,
            json={
                "error": {
                    "type": "PermissionDeniedError",
                    "message": "Model access disabled for this key.",
                }
            },
        )

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    with pytest.raises(ProviderError) as excinfo:
        provider.complete([{"role": "user", "content": "hello"}])
    error = excinfo.value
    assert error.code == "fallback_failed"
    assert error.status_code == 403
    assert "HTTP 429" in error.message
    assert "HTTP 403" in error.message
    assert "Model access disabled" in error.message
    assert test_settings.opencode_api_key not in error.message
    assert models == [
        test_settings.opencode_model,
        test_settings.opencode_paid_fallback_model,
    ]


def test_primary_429_with_fallback_disabled_does_not_call_paid(test_settings: Settings) -> None:
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        models.append(json.loads(request.content)["model"])
        return httpx.Response(429, json={"error": {"message": "Free usage limit reached."}})

    disabled = replace(test_settings, opencode_paid_fallback_enabled=False)
    provider = OpenCodeProvider(disabled, transport=httpx.MockTransport(handler))
    with pytest.raises(ProviderError) as excinfo:
        provider.complete([{"role": "user", "content": "hello"}])
    assert excinfo.value.code == "quota_limited"
    assert excinfo.value.status_code == 429
    assert models == [test_settings.opencode_model]


def test_primary_400_does_not_trigger_paid_fallback(test_settings: Settings) -> None:
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        models.append(json.loads(request.content)["model"])
        return httpx.Response(400, json={"error": {"message": "Bad request payload."}})

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    with pytest.raises(ProviderError) as excinfo:
        provider.complete([{"role": "user", "content": "hello"}])
    assert excinfo.value.code == "bad_request"
    assert excinfo.value.status_code == 400
    assert models == [test_settings.opencode_model]


def test_allow_fallback_false_never_calls_paid(test_settings: Settings) -> None:
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        models.append(json.loads(request.content)["model"])
        return httpx.Response(429, json={"error": {"message": "Free usage limit reached."}})

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    with pytest.raises(ProviderError) as excinfo:
        provider.complete([{"role": "user", "content": "hello"}], allow_fallback=False)
    assert excinfo.value.code == "quota_limited"
    assert models == [test_settings.opencode_model]


def test_primary_5xx_and_timeout_are_fallback_eligible(test_settings: Settings) -> None:
    for failure in ("503", "timeout"):
        models: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            payload = json.loads(request.content)
            models.append(payload["model"])
            if payload["model"] == test_settings.opencode_model:
                if failure == "timeout":
                    raise httpx.ReadTimeout("timed out", request=request)
                return httpx.Response(503, json={"error": {"message": "Service unavailable."}})
            return httpx.Response(200, json=completion_body("paid result"))

        provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
        result = provider.complete([{"role": "user", "content": "hello"}])
        assert result.text == "paid result"
        assert result.fallback_used is True
        assert models == [
            test_settings.opencode_model,
            test_settings.opencode_paid_fallback_model,
        ]


def test_unexpected_primary_response_shape_does_not_trigger_paid(test_settings: Settings) -> None:
    models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        models.append(json.loads(request.content)["model"])
        return httpx.Response(200, json={"unexpected": "shape"})

    provider = OpenCodeProvider(test_settings, transport=httpx.MockTransport(handler))
    with pytest.raises(ProviderError) as excinfo:
        provider.complete([{"role": "user", "content": "hello"}])
    assert excinfo.value.code == "invalid_response"
    assert models == [test_settings.opencode_model]


def test_tinyfish_normalizes_results_and_sends_expected_request(
    test_settings: Settings,
) -> None:
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["params"] = dict(request.url.params)
        captured["key"] = request.headers.get("X-API-Key")
        results = [
            {
                "position": index,
                "title": f"Result {index}",
                "url": f"https://example.com/{index}",
                "site_name": "example.com",
                "snippet": f"Snippet {index}",
            }
            for index in range(1, 12)
        ]
        return httpx.Response(200, json={"results": results, "total_results": 11})

    provider = TinyFishProvider(test_settings, transport=httpx.MockTransport(handler))
    attempt = provider.search("Sable Palm Marine Supply", "verify the business")
    assert attempt.ok is True
    assert attempt.error is None
    assert provider.provider_name == "TinyFish Search API"
    assert captured["params"] == {
        "query": "Sable Palm Marine Supply",
        "purpose": "verify the business",
        "location": "US",
        "language": "en",
    }
    assert captured["key"] == test_settings.tinyfish_api_key
    assert len(attempt.candidates) == 8
    first = attempt.candidates[0]
    assert first.position == 1
    assert first.title == "Result 1"
    assert first.url == "https://example.com/1"
    assert first.site_name == "example.com"
    assert first.snippet == "Snippet 1"


def test_tinyfish_non_200_and_timeout_are_unavailability_not_crash(
    test_settings: Settings,
) -> None:
    def error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text=f"upstream failure {test_settings.tinyfish_api_key}")

    provider = TinyFishProvider(test_settings, transport=httpx.MockTransport(error_handler))
    attempt = provider.search("query", "purpose")
    assert attempt.ok is False
    assert attempt.candidates == ()
    assert "HTTP 500" in (attempt.error or "")
    assert test_settings.tinyfish_api_key not in (attempt.error or "")

    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    timeout_provider = TinyFishProvider(
        test_settings, transport=httpx.MockTransport(timeout_handler)
    )
    timed_out = timeout_provider.search("query", "purpose")
    assert timed_out.ok is False
    assert timed_out.candidates == ()
    assert "timed out" in (timed_out.error or "")


def test_tinyfish_invalid_json_is_unavailable(test_settings: Settings) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="not json")

    provider = TinyFishProvider(test_settings, transport=httpx.MockTransport(handler))
    attempt = provider.search("query", "purpose")
    assert attempt.ok is False
    assert attempt.error == "TinyFish search returned invalid JSON."
