from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Protocol
from uuid import uuid4

import httpx

from app.config import Settings

ChatMessage = dict[str, str]
USER_AGENT = "tarnfield-triage-backend/0.1"

FALLBACK_ELIGIBLE_CODES = frozenset(
    {
        "quota_limited",
        "model_access_denied",
        "model_not_found",
        "provider_unavailable",
        "timeout",
    }
)


class ProviderError(Exception):
    def __init__(self, code: str, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class Completion:
    text: str
    model: str
    fallback_used: bool = False


class LLMProvider(Protocol):
    def complete(
        self, messages: list[ChatMessage], *, allow_fallback: bool = True
    ) -> Completion: ...


def sanitize_text(text: str, secrets: tuple[str, ...] = (), limit: int = 280) -> str:
    cleaned = text
    for secret in secrets:
        if secret:
            cleaned = cleaned.replace(secret, "[redacted]")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > limit:
        cleaned = cleaned[: limit - 3].rstrip() + "..."
    return cleaned


def _status_code_to_error(status_code: int) -> str:
    if status_code == 429:
        return "quota_limited"
    if status_code == 403:
        return "model_access_denied"
    if status_code == 404:
        return "model_not_found"
    if status_code == 401:
        return "unauthorized"
    if status_code == 400:
        return "bad_request"
    if status_code >= 500:
        return "provider_unavailable"
    return "provider_error"


def _error_detail(response: httpx.Response, secrets: tuple[str, ...]) -> str:
    try:
        payload = response.json()
    except ValueError:
        return sanitize_text(response.text, secrets)
    if isinstance(payload, dict):
        error = payload.get("error")
        pieces: list[str] = []
        if isinstance(error, dict):
            for key in ("type", "code", "message"):
                value = error.get(key)
                if value not in (None, ""):
                    pieces.append(str(value))
        elif isinstance(error, str) and error.strip():
            pieces.append(error)
        elif payload.get("message") not in (None, ""):
            pieces.append(str(payload["message"]))
        if pieces:
            deduped = list(dict.fromkeys(piece.strip() for piece in pieces if piece.strip()))
            return sanitize_text(": ".join(deduped), secrets)
    return sanitize_text(response.text, secrets)


class OpenCodeProvider:
    def __init__(
        self,
        settings: Settings,
        *,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._base_url = settings.opencode_base_url.strip()
        self._fallback_base_url = settings.opencode_paid_fallback_base_url.strip()
        self._api_key = settings.opencode_api_key.strip()
        self._primary_model = settings.opencode_model.strip()
        self._fallback_model = settings.opencode_paid_fallback_model.strip()
        self._session_id = f"tarnfield-triage-{uuid4().hex}"
        self._fallback_enabled = settings.opencode_paid_fallback_enabled
        self._timeout = settings.llm_timeout_seconds
        self._transport = transport

    @property
    def primary_model(self) -> str:
        return self._primary_model

    @property
    def fallback_model(self) -> str:
        return self._fallback_model

    @property
    def fallback_enabled(self) -> bool:
        return self._fallback_enabled

    def complete(
        self, messages: list[ChatMessage], *, allow_fallback: bool = True
    ) -> Completion:
        try:
            text = self._request(self._base_url, self._primary_model, messages)
        except ProviderError as primary_error:
            if not (
                allow_fallback
                and self._fallback_enabled
                and self._fallback_model
                and self._fallback_model != self._primary_model
                and primary_error.code in FALLBACK_ELIGIBLE_CODES
            ):
                raise
            try:
                text = self._request(self._fallback_base_url, self._fallback_model, messages)
            except ProviderError as fallback_error:
                message = sanitize_text(
                    f"Primary call failed. {primary_error.message} "
                    f"Fallback call failed. {fallback_error.message}",
                    (self._api_key,),
                    limit=560,
                )
                raise ProviderError(
                    code="fallback_failed",
                    status_code=fallback_error.status_code or primary_error.status_code,
                    message=message,
                ) from None
            return Completion(text=text, model=self._fallback_model, fallback_used=True)
        return Completion(text=text, model=self._primary_model, fallback_used=False)

    def _request(self, base_url: str, model: str, messages: list[ChatMessage]) -> str:
        if not base_url:
            raise ProviderError(
                code="configuration_error",
                message="OpenCode base URL is not configured.",
            )
        if not self._api_key:
            raise ProviderError(
                code="configuration_error",
                message="OPENCODE_API_KEY is not configured.",
            )
        if not model:
            raise ProviderError(
                code="configuration_error",
                message="No OpenCode model is configured.",
            )

        url = f"{base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": model,
            "messages": messages,
            "temperature": 0,
            "stream": False,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
            "x-opencode-session": self._session_id,
        }
        try:
            with httpx.Client(timeout=self._timeout, transport=self._transport) as client:
                response = client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException:
            raise ProviderError(
                code="timeout",
                status_code=None,
                message=f"OpenCode model {model} timed out after {self._timeout:g} seconds.",
            ) from None
        except httpx.HTTPError as exc:
            raise ProviderError(
                code="provider_unavailable",
                status_code=None,
                message=f"OpenCode model {model} request failed: {type(exc).__name__}.",
            ) from None

        if response.status_code < 200 or response.status_code >= 300:
            detail = _error_detail(response, (self._api_key,))
            message = f"OpenCode model {model} returned HTTP {response.status_code}"
            message = f"{message}: {detail}." if detail else f"{message}."
            raise ProviderError(
                code=_status_code_to_error(response.status_code),
                status_code=response.status_code,
                message=message,
            )

        try:
            data = response.json()
            content = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError):
            raise ProviderError(
                code="invalid_response",
                status_code=response.status_code,
                message=f"OpenCode model {model} returned an unexpected response shape.",
            ) from None
        if not isinstance(content, str) or not content.strip():
            raise ProviderError(
                code="invalid_response",
                status_code=response.status_code,
                message=f"OpenCode model {model} returned an empty completion.",
            )
        return content
