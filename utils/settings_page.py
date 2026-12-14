"""AstrBot dashboard view for Group Chat Plus."""

import asyncio
import hashlib
import json
import math
from pathlib import Path

from .decision_routes import FALLBACKS, LEGACY_PROVIDER, PRIMARY, model_order

PLUGIN = "astrbot_plugin_group_chat_plus"
READ_ONLY = {"desktop_detected_env", "web_panel_reset_password"}


def validate_value(key, value, field):
    kind = field["type"]
    valid = False
    if kind == "bool":
        valid = type(value) is bool
    elif kind == "int":
        valid = type(value) is int
    elif kind == "float":
        valid = type(value) in (float, int) and math.isfinite(value)
    elif kind in ("string", "text"):
        valid = isinstance(value, str)
    elif kind == "list":
        valid = isinstance(value, list) and all(isinstance(item, str) for item in value)
    if not valid or (field.get("options") and value not in field["options"]):
        raise ValueError(f"{field['description']} 的值无效")
    if (
        key in {"initial_probability", "after_reply_probability"}
        and not 0 <= value <= 1
    ):
        raise ValueError("读空气概率应在 0% 到 100% 之间")
    if "JSON格式" in field["description"] and value.strip():
        try:
            json.loads(value)
        except ValueError as exc:
            raise ValueError(f"{field['description']} 需要有效的 JSON") from exc


class SettingsPage:
    def __init__(self, context, config, data_dir):
        self.context = context
        self.path = Path(config.config_path)
        self.data_dir = data_dir
        self.schema = {
            key: field
            for key, field in config.schema.items()
            if not key.startswith("_") and key not in READ_ONLY
        }
        self.lock = asyncio.Lock()

    def register(self):
        self.context.register_web_api(
            f"/{PLUGIN}/settings", self.manage, ["GET", "POST"], "群聊管理"
        )

    def read(self):
        # Also detect edits made in GCP's standalone Web panel.
        raw = self.path.read_bytes()
        config = json.loads(raw.decode("utf-8-sig"))
        primary, fallbacks = model_order(config, self.data_dir)
        config[PRIMARY] = primary
        config[FALLBACKS] = list(fallbacks)
        revision = hashlib.sha256(
            raw + json.dumps([primary, fallbacks]).encode()
        ).hexdigest()
        return config, revision

    def providers(self):
        return [
            provider.provider_config["id"]
            for provider in self.context.get_all_providers()
            if provider.provider_config.get("enable", True)
            and provider.provider_config.get("id") not in (None, "", LEGACY_PROVIDER)
        ]

    def payload(self):
        config, revision = self.read()
        return {
            "revision": revision,
            "providers": self.providers(),
            "schema": self.schema,
            "values": {
                key: config.get(key, field["default"])
                for key, field in self.schema.items()
            },
        }

    async def save(self, body, service):
        if not isinstance(body, dict) or not isinstance(body.get("changes"), dict):
            raise TypeError("请提交修改内容")
        changes = body["changes"]
        if not changes:
            raise ValueError("没有待保存的修改")
        async with self.lock:
            config, revision = self.read()
            if body.get("revision") != revision:
                raise ValueError("配置已在其他页面更新，请重新载入后再修改")
            for key, value in changes.items():
                if key not in self.schema:
                    raise ValueError("包含不可编辑的设置")
                validate_value(key, value, self.schema[key])
            config.update(changes)
            if PRIMARY in changes or FALLBACKS in changes:
                names = [config[PRIMARY], *config[FALLBACKS]]
                if len(names) != len(set(names)) or "" in names[1:]:
                    raise ValueError("请移除重复或空白的备用模型")
                if set(names) - {"", *self.providers()}:
                    raise ValueError("列表中有不可用的模型，请重新选择")
            # Use the same validation, persistence and plugin reload as AstrBot Settings.
            await service.save_plugin_configs(config, PLUGIN)

    async def manage(self):
        from astrbot.api.web import error_response, json_response, request
        from astrbot.core.workspace import API_KEY_USERNAME_PREFIX

        if not request.username or request.username.startswith(API_KEY_USERNAME_PREFIX):
            return error_response("请使用 AstrBot 管理面板账号", status_code=403)
        try:
            if request.method == "POST":
                from astrbot.dashboard.api.plugins import get_config_file_service

                await self.save(
                    await request.json(), get_config_file_service(request._request)
                )
                return json_response({"saved": True})
            return json_response(self.payload(), headers={"Cache-Control": "no-store"})
        except (TypeError, ValueError, OverflowError) as exc:
            return error_response(str(exc))
        except OSError:
            return error_response("无法读写 GCP 配置，请检查配置文件")
