"""Shared model order for group judgments."""

import asyncio
import json
from pathlib import Path

from astrbot.api import logger

LEGACY_PROVIDER = "qqbot-decision-router/qqbot-decision"
PRIMARY = "decision_ai_provider_id"
FALLBACKS = "decision_ai_fallback_provider_ids"


def model_order(config, data_dir):
    """Read only model IDs from the old gateway until the first dashboard save."""
    primary = config.get(PRIMARY, "")
    backups = config.get(FALLBACKS, [])
    if primary == LEGACY_PROVIDER:
        path = Path(data_dir).parent / "astrbot_plugin_decision_router" / "routes.json"
        try:
            rows = json.loads(path.read_bytes())["rows"]
            names = [row["provider"] for row in rows if row["enabled"]]
            if names and all(isinstance(name, str) and name for name in names):
                primary, *previous = names
                backups = [*previous, *backups]
        except (OSError, KeyError, TypeError, ValueError):
            logger.warning("[读空气] 无法读取旧模型顺序，沿用原供应商")
    return primary, tuple(
        dict.fromkeys(name for name in backups if name and name != primary)
    )


async def request_decision(
    context,
    provider_id,
    timeout,
    *,
    fallback_ids,
    prompt,
    system_prompt,
    session_id,
    image_urls=None,
):
    """Use the existing GCP deadline for the entire judgment, including fallback."""
    async with asyncio.timeout(timeout):
        for name in (provider_id, *fallback_ids):
            try:
                provider = (
                    context.get_provider_by_id(name)
                    if name
                    else context.get_using_provider()
                )
                if not provider and not fallback_ids:
                    provider = context.get_using_provider()
                if not provider:
                    logger.warning(f"[读空气] 跳过不可用模型 {name}")
                    continue
                # Let the next selected model handle transport failures.
                options = {"request_max_retries": 1} if fallback_ids else {}
                response = await provider.text_chat(
                    prompt=prompt,
                    contexts=[],
                    image_urls=list(image_urls or []),
                    func_tool=None,
                    system_prompt=system_prompt,
                    session_id=session_id,
                    **options,
                )
                reply = response.completion_text
                if isinstance(reply, str) and reply.strip():
                    return reply
                reason = "空回复"
            except Exception as exc:
                if not fallback_ids:
                    raise
                reason = type(exc).__name__
            logger.warning(f"[读空气] 模型 {name or '默认'} 调用失败 ({reason})")
    raise RuntimeError("所有判断模型均不可用")
