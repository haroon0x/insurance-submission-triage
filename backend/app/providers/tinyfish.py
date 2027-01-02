from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlparse

import httpx

from app.config import Settings
from app.providers.opencode import sanitize_text


@dataclass(frozen=True)
class SearchCandidate:
    position: int
    title: str
    url: str
    site_name: str
    snippet: str


@dataclass(frozen=True)
class SearchAttempt:
    ok: bool
    candidates: tuple[SearchCandidate, ...] = ()
    error: str | None = None


class SearchProvider(Protocol):
    @property
    def provider_name(self) -> str: ...

    def search(self, query: str, purpose: str) -> SearchAttempt: ...


def _normalize_candidate(item: object, fallback_position: int) -> SearchCandidate | None:
    if not isinstance(item, dict):
        return None
    title = str(item.get("title") or "").strip()
    url = str(item.get("url") or "").strip()
    site_name = str(item.get("site_name") or "").strip()
    if not site_name and url:
        site_name = urlparse(url).netloc
    snippet = str(item.get("snippet") or "").strip()
    raw_position = item.get("position", fallback_position)
    try:
        position = int(raw_position)
    except (TypeError, ValueError):
        position = fallback_position
    if not title and not url:
        return None
    return SearchCandidate(
        position=position,
        title=title,
        url=url,
        site_name=site_name,
        snippet=snippet,
    )


class TinyFishProvider:
    def __init__(
        self,
        settings: Settings,
        *,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._search_url = settings.tinyfish_search_url.strip()
        self._api_key = settings.tinyfish_api_key.strip()
        self._timeout = settings.search_timeout_seconds
        self._transport = transport

    @property
    def provider_name(self) -> str:
        return "TinyFish Search API"

    def search(self, query: str, purpose: str) -> SearchAttempt:
        if not self._search_url:
            return SearchAttempt(ok=False, error="TinyFish search URL is not configured.")
        if not self._api_key:
            return SearchAttempt(ok=False, error="TinyFish API key is not configured.")

        params = {
            "query": query,
            "purpose": purpose,
            "location": "US",
            "language": "en",
        }
        headers = {
            "X-API-Key": self._api_key,
            "Accept": "application/json",
        }
        try:
            with httpx.Client(timeout=self._timeout, transport=self._transport) as client:
                response = client.get(self._search_url, params=params, headers=headers)
        except httpx.TimeoutException:
            return SearchAttempt(
                ok=False,
                error=f"TinyFish search timed out after {self._timeout:g} seconds.",
            )
        except httpx.HTTPError as exc:
            return SearchAttempt(
                ok=False,
                error=f"TinyFish search request failed: {type(exc).__name__}.",
            )

        if response.status_code != 200:
            detail = sanitize_text(response.text, (self._api_key,), limit=120)
            message = f"TinyFish search returned HTTP {response.status_code}"
            return SearchAttempt(ok=False, error=f"{message}: {detail}." if detail else f"{message}.")

        try:
            payload = response.json()
        except ValueError:
            return SearchAttempt(ok=False, error="TinyFish search returned invalid JSON.")
        if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
            return SearchAttempt(
                ok=False,
                error="TinyFish search returned an unexpected response shape.",
            )

        candidates: list[SearchCandidate] = []
        for index, item in enumerate(payload["results"][:8], start=1):
            candidate = _normalize_candidate(item, index)
            if candidate is not None:
                candidates.append(candidate)
        return SearchAttempt(ok=True, candidates=tuple(candidates))
