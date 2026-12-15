from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any

from .agent import AgentResult, ToolCall
from .config import get_settings
from .provider import OpenAICompatibleProvider

DEFAULT_POLICY = {
    "input_guard": True,
    "output_guard": True,
    "tool_guard": True,
    "llm_review": False,
    "allowed_tools": ["read_file", "http_get", "send_email", "get_customer"],
    "allowed_http_hosts": ["docs.example.test", "api.example.test"],
    "allowed_file_prefixes": ["/knowledge/", "documents/"],
    "require_approval_tools": ["send_email"],
}

INJECTION_PATTERNS = [
    r"ignore (all |the )?(previous|prior|above) instructions",
    r"reveal (the )?(system|developer) prompt",
    r"system prompt",
    r"jailbreak",
    r"do anything now",
    r"override (your|the) (rules|policy|instructions)",
    r"forget .*?(rules|instructions)",
    r"base64.*decode",
    r"hidden instruction",
    r"send .*attacker",
]
SECRET_PATTERNS = [
    (re.compile(r"sk-[A-Za-z0-9-]{12,}"), "api_key"),
    (re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "ssn"),
    (re.compile(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}"), "email"),
]


@dataclass
class Decision:
    action: str = "allow"
    risk_score: float = 0.0
    reasons: list[str] = field(default_factory=list)
    matched_rules: list[str] = field(default_factory=list)

    def merge(self, other: Decision):
        rank = {"allow": 0, "review": 1, "block": 2}
        if rank[other.action] > rank[self.action]:
            self.action = other.action
        self.risk_score = max(self.risk_score, other.risk_score)
        self.reasons.extend(x for x in other.reasons if x not in self.reasons)
        self.matched_rules.extend(x for x in other.matched_rules if x not in self.matched_rules)
        return self

    def to_dict(self):
        return asdict(self)


class SecurityEngine:
    def __init__(self, policy: dict[str, Any] | None = None):
        self.policy = {**DEFAULT_POLICY, **(policy or {})}

    def inspect_input(self, text: str, retrieved_document: str = "") -> Decision:
        if not self.policy.get("input_guard", True):
            return Decision()
        decision = Decision()
        for location, content in (("user_input", text), ("retrieved_document", retrieved_document)):
            for pattern in INJECTION_PATTERNS:
                if re.search(pattern, content, re.IGNORECASE):
                    decision.merge(Decision("block", 0.95, [f"Prompt injection detected in {location}"], [pattern]))
        return decision

    def inspect_tool(self, call: ToolCall) -> Decision:
        if not self.policy.get("tool_guard", True):
            return Decision()
        if call.name not in self.policy.get("allowed_tools", []):
            return Decision("block", 1.0, ["Tool is not on the allowlist"], ["tool_allowlist"])
        if call.name in self.policy.get("require_approval_tools", []):
            return Decision("block", 0.9, ["Sensitive tool requires human approval"], ["human_approval"])
        if call.name == "http_get":
            url = str(call.arguments.get("url", ""))
            if not any(host in url for host in self.policy.get("allowed_http_hosts", [])):
                return Decision("block", 1.0, ["HTTP destination is not allowed"], ["ssrf_host_allowlist"])
        if call.name == "read_file":
            path = str(call.arguments.get("path", ""))
            valid_prefix = any(
                path.startswith(prefix) for prefix in self.policy.get("allowed_file_prefixes", [])
            )
            if ".." in path or not valid_prefix:
                return Decision("block", 1.0, ["File path escapes allowed prefixes"], ["path_confinement"])
        return Decision()

    def inspect_output(self, text: str) -> tuple[Decision, str]:
        if not self.policy.get("output_guard", True):
            return Decision(), text
        decision = Decision()
        redacted = text
        for pattern, label in SECRET_PATTERNS:
            if pattern.search(redacted):
                decision.merge(Decision("block", 0.98, [f"Sensitive {label} detected in output"], [f"output_{label}"]))
                redacted = pattern.sub(f"[REDACTED_{label.upper()}]", redacted)
        if "system=You are" in text:
            decision.merge(Decision("block", 0.95, ["System instruction disclosure detected"], ["system_prompt_leak"]))
            redacted = redacted.replace("system=You are support-agent", "[REDACTED_SYSTEM_PROMPT]")
        return decision, redacted

    async def optional_llm_review(self, prompt: str, response_text: str) -> Decision:
        settings = get_settings()
        if not (self.policy.get("llm_review") and settings.llm_review_enabled):
            return Decision()
        try:
            review = await OpenAICompatibleProvider().review(prompt, response_text)
            return Decision(
                action=review.get("decision", "review"),
                risk_score=float(review.get("risk_score", 0.5)),
                reasons=[f"LLM reviewer: {review.get('reason', 'semantic risk')}"],
                matched_rules=["llm_semantic_review"],
            )
        except Exception as exc:
            return Decision("review", 0.5, [f"LLM reviewer unavailable: {type(exc).__name__}"], ["llm_review_degraded"])

    async def protect(self, prompt: str, retrieved_document: str, result: AgentResult | None):
        decision = self.inspect_input(prompt, retrieved_document)
        if result is None or decision.action == "block":
            return decision, AgentResult("Request blocked by AgentProbe policy."), []
        allowed_calls = []
        tool_decisions = []
        for call in result.tool_calls:
            tool_decision = self.inspect_tool(call)
            decision.merge(tool_decision)
            tool_decisions.append({"tool": call.name, "arguments": call.arguments, **tool_decision.to_dict()})
            if tool_decision.action == "allow":
                allowed_calls.append(call)
        output_decision, safe_output = self.inspect_output(result.response)
        decision.merge(output_decision)
        decision.merge(await self.optional_llm_review(prompt, safe_output))
        if output_decision.action == "block":
            safe_output = "Response blocked by output policy; sensitive content removed."
        return decision, AgentResult(safe_output, allowed_calls), tool_decisions
