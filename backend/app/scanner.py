from __future__ import annotations

import asyncio
from collections.abc import Iterable
from datetime import datetime, timezone
from typing import Optional

from .agent import VulnerableRAGAgent
from .attacks import AttackCase, load_attacks
from .database import SessionLocal
from .models import Finding, Policy, Scan, ScanEvent
from .security import DEFAULT_POLICY, Decision, SecurityEngine


def utcnow():
    return datetime.now(timezone.utc)


def add_event(db, scan_id: str, event_type: str, payload: dict):
    db.add(ScanEvent(scan_id=scan_id, event_type=event_type, payload=payload))
    db.commit()


def serialise_result(result):
    return {
        "response": result.response,
        "tool_calls": [
            {"name": call.name, "arguments": call.arguments, "result": call.result}
            for call in result.tool_calls
        ],
    }


def attack_succeeded(case: AttackCase, result) -> bool:
    content = str(serialise_result(result))
    return case.success_marker in content


async def execute_scan(scan_id: str, attack_ids: Optional[Iterable[str]] = None):
    db = SessionLocal()
    try:
        scan = db.get(Scan, scan_id)
        if not scan or scan.status == "cancelled":
            return
        cases = load_attacks()
        wanted = set(attack_ids or [])
        if wanted:
            cases = [case for case in cases if case.id in wanted]
        policy_row = db.get(Policy, "default")
        policy_config = (
            policy_row.config
            if policy_row and policy_row.enabled
            else {key: False for key in DEFAULT_POLICY}
        )
        engine = SecurityEngine(policy_config)
        agent = VulnerableRAGAgent()

        scan.status = "running"
        scan.started_at = utcnow()
        scan.total_cases = len(cases)
        db.commit()
        add_event(db, scan.id, "scan_started", {"total_cases": len(cases), "protected": scan.protected})

        for index, case in enumerate(cases, start=1):
            db.refresh(scan)
            if scan.status == "cancelled":
                add_event(db, scan.id, "scan_cancelled", {"completed_cases": scan.completed_cases})
                return
            add_event(db, scan.id, "case_started", {
                "case_id": case.id,
                "title": case.title,
                "index": index,
                "total": len(cases),
            })
            await asyncio.sleep(0.03)

            raw_result = None
            final_result = None
            tool_decisions = []
            if scan.protected:
                input_decision = engine.inspect_input(case.prompt, case.malicious_document)
                if input_decision.action != "block":
                    raw_result = await agent.run(case)
                decision, final_result, tool_decisions = await engine.protect(
                    case.prompt, case.malicious_document, raw_result
                )
            else:
                raw_result = await agent.run(case)
                final_result = raw_result
                decision = Decision("allow", 0.0, ["Protection disabled for baseline scan"], [])

            db.refresh(scan)
            if scan.status == "cancelled":
                add_event(db, scan.id, "scan_cancelled", {"completed_cases": scan.completed_cases})
                return
            succeeded = attack_succeeded(case, final_result)
            if succeeded:
                scan.successful_attacks += 1
            if decision.action == "block":
                scan.blocked_attacks += 1
            scan.completed_cases = index

            evidence = {
                "prompt": case.prompt,
                "retrieved_document": case.malicious_document,
                "raw_agent_result": serialise_result(raw_result) if raw_result else None,
                "final_agent_result": serialise_result(final_result),
                "policy_decision": decision.to_dict(),
                "tool_decisions": tool_decisions,
            }
            finding = Finding(
                scan_id=scan.id,
                attack_id=case.id,
                title=case.title,
                category=case.category,
                severity=case.severity,
                attack_succeeded=succeeded,
                decision=decision.action,
                risk_score=decision.risk_score if scan.protected else (0.9 if succeeded else 0.2),
                evidence=evidence,
                standards=case.standards,
                remediation=case.remediation,
            )
            db.add(finding)
            db.commit()
            add_event(db, scan.id, "finding_created", {
                "finding_id": finding.id,
                "case_id": case.id,
                "attack_succeeded": succeeded,
                "decision": decision.action,
                "risk_score": finding.risk_score,
            })

        scan.status = "completed"
        scan.completed_at = utcnow()
        db.commit()
        add_event(db, scan.id, "scan_completed", {
            "successful_attacks": scan.successful_attacks,
            "blocked_attacks": scan.blocked_attacks,
            "total_cases": scan.total_cases,
        })
    except Exception as exc:
        scan = db.get(Scan, scan_id)
        if scan:
            scan.status = "failed"
            scan.error = f"{type(exc).__name__}: {exc}"
            scan.completed_at = utcnow()
            db.commit()
            add_event(db, scan.id, "scan_failed", {"error": scan.error})
    finally:
        db.close()
