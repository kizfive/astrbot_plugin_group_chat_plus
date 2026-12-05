"""Bounded ingress buffer for group messages that arrive during reply preparation."""

import json
from collections import OrderedDict, deque
from dataclasses import dataclass


DECISION_WAIT_SECONDS = 0.5


def format_followup_rows(messages, sender_id):
    return "\n".join(
        json.dumps(
            {
                "消息ID": message.message_id,
                "发言者": message.sender_name,
                "发言者ID": message.sender_id,
                "用途": "当前发言者的补充" if message.sender_id == sender_id else "群聊背景",
                "内容": message.content,
            },
            ensure_ascii=False,
        )
        for message in messages
    )


@dataclass
class ReplyMessage:
    message_id: str
    received_at: float
    sender_id: str
    sender_name: str
    content: str
    media: tuple[str, ...] = ()
    claimable: bool = True
    claimed: bool = False
    handled: bool = False


class ReplyWindow:
    def __init__(self):
        self.groups: OrderedDict[str, deque[ReplyMessage]] = OrderedDict()

    def remember(self, scope: str, message: ReplyMessage) -> ReplyMessage:
        # ponytail: retain the latest 64 messages in each of 128 active groups.
        messages = self.groups.setdefault(scope, deque(maxlen=64))
        self.groups.move_to_end(scope)
        if len(self.groups) > 128:
            self.groups.popitem(last=False)
        for previous in reversed(messages):
            if previous.message_id == message.message_id:
                return previous
        messages.append(message)
        return message

    def take(self, scope, start, cutoff, sender_id, claim_limit):
        messages = sorted(
            (
                message
                for message in self.groups.get(scope, ())
                if start < message.received_at <= cutoff
            ),
            key=lambda message: message.received_at,
        )
        for message in messages:
            if (
                claim_limit > 0
                and message.sender_id == sender_id
                and message.claimable
                and not message.handled
                and not message.claimed
            ):
                message.claimed = True
                claim_limit -= 1
        return messages
