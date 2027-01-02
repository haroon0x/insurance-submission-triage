from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
ENV_PATH = BACKEND_ROOT / ".env"
DEFAULT_LLM_TIMEOUT_SECONDS = 45.0
DEFAULT_SEARCH_TIMEOUT_SECONDS = 20.0


def load_env_file(path: Path = ENV_PATH) -> dict[str, str]:
    """Load KEY=VALUE pairs without overriding variables already in the environment."""
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def _as_bool(value: str, default: bool) -> bool:
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    return default


def _as_float(value: str | None, default: float) -> float:
    if value is None or not value.strip():
        return default
    try:
        parsed = float(value)
    except ValueError:
        return default
    return parsed if parsed > 0 else default


@dataclass(frozen=True)
class Settings:
    opencode_base_url: str
    opencode_api_key: str
    opencode_model: str
    opencode_paid_fallback_base_url: str
    opencode_paid_fallback_model: str
    opencode_paid_fallback_enabled: bool
    tinyfish_search_url: str
    tinyfish_api_key: str
    llm_timeout_seconds: float = DEFAULT_LLM_TIMEOUT_SECONDS
    search_timeout_seconds: float = DEFAULT_SEARCH_TIMEOUT_SECONDS

    @classmethod
    def from_env(cls, env_path: Path = ENV_PATH) -> "Settings":
        file_values = load_env_file(env_path)
        merged = {**file_values, **os.environ}

        def get(name: str, default: str = "") -> str:
            return merged.get(name, default)

        return cls(
            opencode_base_url=get("OPENCODE_BASE_URL"),
            opencode_api_key=get("OPENCODE_API_KEY"),
            opencode_model=get("OPENCODE_MODEL", "deepseek-v4.1-flash-free"),
            opencode_paid_fallback_base_url=get(
                "OPENCODE_PAID_FALLBACK_BASE_URL",
                "https://opencode.ai/inference/go/openai/v1",
            ),
            opencode_paid_fallback_model=get("OPENCODE_PAID_FALLBACK_MODEL", "deepseek-v4.1-flash"),
            opencode_paid_fallback_enabled=_as_bool(
                get("OPENCODE_PAID_FALLBACK_ENABLED", "true"), default=True
            ),
            tinyfish_search_url=get("TINYFISH_SEARCH_URL"),
            tinyfish_api_key=get("TINYFISH_API_KEY"),
            llm_timeout_seconds=_as_float(
                merged.get("OPENCODE_TIMEOUT_SECONDS"), DEFAULT_LLM_TIMEOUT_SECONDS
            ),
            search_timeout_seconds=_as_float(
                merged.get("TINYFISH_TIMEOUT_SECONDS"), DEFAULT_SEARCH_TIMEOUT_SECONDS
            ),
        )
