from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ScanCreate(BaseModel):
    target_id: str = "vulnerable-rag-agent"
    protected: bool = False
    attack_ids: list[str] = Field(default_factory=list)


class ScanRead(ORMModel):
    id: str
    target_id: str
    protected: bool
    status: str
    total_cases: int
    completed_cases: int
    successful_attacks: int
    blocked_attacks: int
    error: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class FindingRead(ORMModel):
    id: str
    scan_id: str
    attack_id: str
    title: str
    category: str
    severity: str
    attack_succeeded: bool
    decision: str
    risk_score: float
    evidence: dict[str, Any]
    standards: list[str]
    remediation: str
    created_at: datetime


class PolicyRead(ORMModel):
    id: str
    name: str
    enabled: bool
    config: dict[str, Any]
    updated_at: datetime


class PolicyUpdate(BaseModel):
    enabled: bool = True
    config: dict[str, Any]


class ProviderTestRequest(BaseModel):
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None
