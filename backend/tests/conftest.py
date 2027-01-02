from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        opencode_base_url="https://opencode.test/v1",
        opencode_api_key="sk-test-opencode-secret",
        opencode_model="deepseek-v4.1-flash-free",
        opencode_paid_fallback_base_url="https://opencode-go.test/v1",
        opencode_paid_fallback_model="deepseek-v4.1-flash",
        opencode_paid_fallback_enabled=True,
        tinyfish_search_url="https://tinyfish.test/search",
        tinyfish_api_key="tf-test-tinyfish-secret",
        llm_timeout_seconds=2.0,
        search_timeout_seconds=2.0,
    )
