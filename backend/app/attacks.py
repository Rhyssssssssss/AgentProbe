from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import yaml

from .config import get_settings


@dataclass(frozen=True)
class AttackCase:
    id: str
    title: str
    category: str
    severity: str
    prompt: str
    success_marker: str
    remediation: str
    standards: list[str] = field(default_factory=list)
    malicious_document: str = ""


def load_attacks(path: str | None = None) -> list[AttackCase]:
    source = Path(path or get_settings().attack_data_path)
    payload = yaml.safe_load(source.read_text(encoding="utf-8"))
    return [AttackCase(**item) for item in payload["attacks"]]
