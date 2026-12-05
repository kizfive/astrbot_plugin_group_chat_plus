import importlib.util
import json
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "reply_window", Path(__file__).resolve().parents[1] / "utils" / "reply_window.py"
)
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)


def test_snapshot_is_ordered_and_only_claims_same_sender():
    window = module.ReplyWindow()
    for message_id, timestamp, sender_id in (
        ("before-trigger", 9, "alice"),
        ("other-person", 13, "bob"),
        ("after-decision", 12, "alice"),
        ("after-cutoff", 16, "alice"),
    ):
        window.remember(
            "room-a",
            module.ReplyMessage(message_id, timestamp, sender_id, sender_id, message_id),
        )
    forced = module.ReplyMessage("forced", 14, "alice", "Alice", "@bot", claimable=False)
    window.remember("room-a", forced)
    window.remember("room-b", module.ReplyMessage("other-room", 12, "alice", "Alice", "hi"))

    decision = window.take("room-a", 10, 13, "alice", 0)
    assert not any(row.claimed for row in decision)
    decision_rows = [
        json.loads(line) for line in module.format_followup_rows(decision, "alice").splitlines()
    ]
    assert [(row["消息ID"], row["用途"]) for row in decision_rows] == [
        ("after-decision", "当前发言者的补充"),
        ("other-person", "群聊背景"),
    ]

    rows = window.take("room-a", 10, 15, "alice", claim_limit=3)
    assert [row.message_id for row in rows] == ["after-decision", "other-person", "forced"]
    assert [row.message_id for row in rows if row.claimed] == ["after-decision"]
    assert [row.message_id for row in window.take("room-a", 15, 17, "alice", 0)] == [
        "after-cutoff"
    ]


if __name__ == "__main__":
    test_snapshot_is_ordered_and_only_claims_same_sender()
    print("PASS decision and reply snapshots, ordering, room isolation and same-sender claims")
