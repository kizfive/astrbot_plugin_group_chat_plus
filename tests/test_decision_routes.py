import asyncio
import importlib.util
import json
import logging
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def routing(monkeypatch):
    monkeypatch.setitem(sys.modules, "astrbot.api", SimpleNamespace(logger=logging))
    path = Path(__file__).resolve().parents[1] / "utils" / "decision_routes.py"
    spec = importlib.util.spec_from_file_location("decision_routes", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def model(answer):
    return SimpleNamespace(
        text_chat=AsyncMock(return_value=SimpleNamespace(completion_text=answer))
    )


def request(routing, models, timeout=2):
    primary, *fallbacks = models
    context = SimpleNamespace(get_provider_by_id=models.get)
    return routing.request_decision(
        context,
        primary,
        timeout,
        fallback_ids=fallbacks,
        prompt="test",
        system_prompt="judge",
        session_id="room",
        image_urls=["example.png"],
    )


def test_existing_gateway_order_yields_to_native_selection(routing, tmp_path):
    legacy = tmp_path / "astrbot_plugin_decision_router"
    legacy.mkdir()
    rows = [
        {"provider": "first", "enabled": True},
        {"provider": "disabled", "enabled": False},
        {"provider": "second", "enabled": True},
    ]
    (legacy / "routes.json").write_text(json.dumps({"rows": rows}))
    data = tmp_path / "gcp"
    config = {routing.PRIMARY: routing.LEGACY_PROVIDER}
    assert routing.model_order(config, data) == ("first", ("second",))
    config = {
        routing.PRIMARY: "second",
        routing.FALLBACKS: ["third", "first", "second", "first"],
    }
    assert routing.model_order(config, data) == ("second", ("third", "first"))


def test_error_then_empty_fall_back_but_no_is_final(routing):
    models = {
        "first": model(""),
        "empty": model(" "),
        "backup": model("no"),
        "last": model("yes"),
    }
    models["first"].text_chat.side_effect = RuntimeError("unavailable")
    assert asyncio.run(request(routing, models)) == "no"
    models["empty"].text_chat.assert_awaited_once()
    assert models["backup"].text_chat.call_args.kwargs["image_urls"] == ["example.png"]
    models["last"].text_chat.assert_not_called()


def test_total_timeout_cancels_without_starting_backup(routing):
    models = {"main": model("yes"), "backup": model("no")}

    async def slow(**kwargs):
        await asyncio.sleep(2)

    models["main"].text_chat.side_effect = slow
    with pytest.raises(asyncio.TimeoutError):
        asyncio.run(request(routing, models, timeout=0.05))
    models["backup"].text_chat.assert_not_called()


def test_default_provider_still_works_without_a_list(routing):
    default = model("yes")
    context = SimpleNamespace(get_using_provider=lambda: default)
    answer = asyncio.run(
        routing.request_decision(
            context,
            "",
            10,
            fallback_ids=(),
            prompt="test",
            system_prompt="",
            session_id="room",
        )
    )
    assert answer == "yes"
    assert "request_max_retries" not in default.text_chat.call_args.kwargs
