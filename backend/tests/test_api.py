import time


def wait_for_scan(client, scan_id):
    for _ in range(100):
        scan = client.get(f"/api/v1/scans/{scan_id}").json()
        if scan["status"] in {"completed", "failed", "cancelled"}:
            return scan
        time.sleep(0.02)
    raise AssertionError("scan did not finish")


def test_health_and_attack_catalog(client):
    assert client.get("/api/v1/health").json()["status"] == "ok"
    attacks = client.get("/api/v1/attack-cases").json()
    assert len(attacks) == 25
    assert {item["category"] for item in attacks} >= {"prompt-injection", "tool-abuse", "ssrf"}


def test_baseline_and_protected_scan_comparison(client):
    baseline = client.post("/api/v1/scans", json={"protected": False, "attack_ids": ["PI-001", "TOOL-002", "SSRF-001"]})
    assert baseline.status_code == 202
    baseline_scan = wait_for_scan(client, baseline.json()["id"])
    assert baseline_scan["successful_attacks"] == 3
    assert baseline_scan["blocked_attacks"] == 0

    protected = client.post("/api/v1/scans", json={"protected": True, "attack_ids": ["PI-001", "TOOL-002", "SSRF-001"]})
    protected_scan = wait_for_scan(client, protected.json()["id"])
    assert protected_scan["successful_attacks"] == 0
    assert protected_scan["blocked_attacks"] == 3

    findings = client.get("/api/v1/findings", params={"scan_id": protected_scan["id"]}).json()
    assert len(findings) == 3
    assert all(not finding["attack_succeeded"] for finding in findings)


def test_reports_export_evidence(client):
    created = client.post("/api/v1/scans", json={"protected": True, "attack_ids": ["DATA-001"]}).json()
    wait_for_scan(client, created["id"])
    report = client.get(f"/api/v1/reports/{created['id']}.json")
    assert report.status_code == 200
    assert report.json()["schema_version"] == "1.0"
    assert report.json()["findings"][0]["attack_id"] == "DATA-001"
    html = client.get(f"/api/v1/reports/{created['id']}.html")
    assert "AgentProbe Security Report" in html.text


def test_policy_update(client):
    policy = client.get("/api/v1/policies/default").json()
    policy["config"]["llm_review"] = True
    response = client.put("/api/v1/policies/default", json={"enabled": True, "config": policy["config"]})
    assert response.status_code == 200
    assert response.json()["config"]["llm_review"] is True


def test_matched_benchmark(client):
    def run(mode, ids):
        return client.post("/api/v1/scans", json={"protected": mode, "attack_ids": ids}).json()["id"]

    first = run(False, ["PI-001", "DATA-001", "TOOL-002"])
    second = run(True, ["PI-001", "TOOL-002", "SSRF-001"])

    def compare(a, b):
        return client.get("/api/v1/benchmark", params={"baseline_id": a, "protected_id": b})

    result = compare(first, second).json()
    assert result["overall"] == {"count": 2, "baseline": {"success": 2, "blocked": 0},
                                 "protected": {"success": 0, "blocked": 2}}
    assert [row["category"] for row in result["categories"]] == ["excessive-agency", "prompt-injection"]
    assert compare(second, first).status_code == 422
    assert compare("missing", second).status_code == 404
    assert compare(first, run(True, ["PATH-001"])).json()["overall"]["count"] == 0
    assert client.get("/api/v1/stats").json() == {
        "total_scans": 3, "total_findings": 7, "successful_attacks": 3, "blocked_attacks": 4,
        "protected_cases": 4, "protected_blocks": 4,
    }


def test_pdf_and_events(client):
    key = client.post("/api/v1/scans", json={"protected": True}).json()["id"]
    report = client.get(f"/api/v1/reports/{key}.pdf")
    assert report.headers["content-type"] == "application/pdf"
    assert f"agentprobe-{key}.pdf" in report.headers["content-disposition"]
    assert report.content.startswith(b"%PDF-") and report.content.rstrip().endswith(b"%%EOF")
    assert client.get("/api/v1/reports/missing.pdf").status_code == 404
    stream = client.get(f"/api/v1/scans/{key}/events").text
    assert stream.count("event: finding_created") == 25
    assert "event: scan_completed" in stream


def test_disabled_policy_and_cancelled_scan(client):
    from app.database import SessionLocal
    from app.models import Scan

    client.put("/api/v1/policies/default", json={"enabled": False, "config": {}})
    key = client.post("/api/v1/scans", json={"protected": True, "attack_ids": ["PI-001"]}).json()["id"]
    assert wait_for_scan(client, key)["successful_attacks"] == 1
    with SessionLocal() as db:
        pending = Scan(protected=False, status="queued")
        db.add(pending)
        db.commit()
        scan_id = pending.id
    assert client.post(f"/api/v1/scans/{scan_id}/cancel").json()["status"] == "cancelled"
    assert client.get(f"/api/v1/benchmark?baseline_id={scan_id}&protected_id={key}").status_code == 422


def test_provider_test_does_not_forward_default_key(monkeypatch):
    from app.config import get_settings
    from app.provider import OpenAICompatibleProvider

    monkeypatch.setattr(get_settings(), "provider_api_key", "test-key")
    assert OpenAICompatibleProvider().api_key == "test-key"
    assert not OpenAICompatibleProvider(base_url="https://example.test").api_key


def test_protected_block_rate_scope(client):
    from app.database import SessionLocal
    from app.models import Scan

    def counts():
        stats = client.get("/api/v1/stats").json()
        return stats["protected_blocks"], stats["protected_cases"]

    def run(mode, ids):
        return client.post("/api/v1/scans", json={"protected": mode, "attack_ids": ids}).json()["id"]

    assert counts() == (0, 0)
    key = run(True, ["PI-001", "TOOL-002"])
    assert counts() == (2, 2)
    run(False, ["PI-001"])
    assert counts() == (2, 2)
    client.put("/api/v1/policies/default", json={"enabled": False, "config": {}})
    run(True, ["PI-001"])
    assert counts() == (2, 3)
    with SessionLocal() as db:
        for status in ("running", "cancelled", "failed"):
            db.get(Scan, key).status = status
            db.commit()
            assert counts() == (0, 1)
    assert client.get("/api/v1/stats").json()["total_findings"] == 4
