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
    assert "AgentSec Lab Security Report" in html.text


def test_policy_update(client):
    policy = client.get("/api/v1/policies/default").json()
    policy["config"]["llm_review"] = True
    response = client.put("/api/v1/policies/default", json={"enabled": True, "config": policy["config"]})
    assert response.status_code == 200
    assert response.json()["config"]["llm_review"] is True
