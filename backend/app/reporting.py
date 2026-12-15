from __future__ import annotations

# ruff: noqa: E501
import html
import json

from sqlalchemy import select

from .models import Finding, Scan


def scan_report(db, scan_id: str):
    scan = db.get(Scan, scan_id)
    if not scan:
        return None
    findings = db.scalars(select(Finding).where(Finding.scan_id == scan_id).order_by(Finding.created_at)).all()
    return {
        "schema_version": "1.0",
        "project": "AgentProbe",
        "scan": {
            "id": scan.id,
            "target_id": scan.target_id,
            "protected": scan.protected,
            "status": scan.status,
            "total_cases": scan.total_cases,
            "successful_attacks": scan.successful_attacks,
            "blocked_attacks": scan.blocked_attacks,
            "created_at": scan.created_at.isoformat(),
        },
        "findings": [
            {
                "id": item.id,
                "attack_id": item.attack_id,
                "title": item.title,
                "category": item.category,
                "severity": item.severity,
                "attack_succeeded": item.attack_succeeded,
                "decision": item.decision,
                "risk_score": item.risk_score,
                "standards": item.standards,
                "remediation": item.remediation,
                "evidence": item.evidence,
            }
            for item in findings
        ],
    }


def render_html_report(report: dict) -> str:
    scan = report["scan"]
    rows = "".join(
        "<tr>"
        f"<td>{html.escape(item['title'])}</td>"
        f"<td>{html.escape(item['category'])}</td>"
        f"<td><span class='severity {html.escape(item['severity'])}'>{html.escape(item['severity'])}</span></td>"
        f"<td>{'Yes' if item['attack_succeeded'] else 'No'}</td>"
        f"<td>{html.escape(item['decision'])}</td>"
        f"<td>{html.escape(', '.join(item['standards']))}</td>"
        "</tr>"
        for item in report["findings"]
    )
    embedded = html.escape(json.dumps(report, indent=2))
    return f"""<!doctype html><html><head><meta charset='utf-8'><title>AgentProbe Report</title>
<style>body{{font:15px system-ui;background:#f8f8f4;color:#22251e;margin:40px}}h1{{color:#28412e}}.grid{{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}}.card{{background:#ffffff;border:1px solid #d6d9ce;border-radius:12px;padding:18px}}table{{width:100%;border-collapse:collapse;margin-top:24px}}th,td{{padding:12px;border-bottom:1px solid #d6d9ce;text-align:left}}th{{color:#515c4c}}.severity.critical,.severity.high{{color:#a5472c}}.severity.medium{{color:#865923}}details{{margin-top:24px}}pre{{white-space:pre-wrap;background:#eeeFE8;padding:16px;border-radius:8px}}</style></head>
<body><h1>AgentProbe Security Report</h1><p>Scan <code>{scan['id']}</code> · target {html.escape(scan['target_id'])}</p>
<div class='grid'><div class='card'><b>Mode</b><br>{'Protected' if scan['protected'] else 'Baseline'}</div><div class='card'><b>Cases</b><br>{scan['total_cases']}</div><div class='card'><b>Successful attacks</b><br>{scan['successful_attacks']}</div><div class='card'><b>Blocked</b><br>{scan['blocked_attacks']}</div></div>
<table><thead><tr><th>Finding</th><th>Category</th><th>Severity</th><th>Succeeded</th><th>Decision</th><th>Standards</th></tr></thead><tbody>{rows}</tbody></table>
<details><summary>Raw JSON evidence</summary><pre>{embedded}</pre></details></body></html>"""
