"""Generate a public, offline demo exclusively from the bundled simulator."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]


def export(destination: Path):
    # Set these before importing the app. Never read a user's scans or call a provider.
    with TemporaryDirectory() as tmp:
        os.environ.update(
            AGENTSEC_DATABASE_URL=f"sqlite:///{tmp}/demo.db",
            AGENTSEC_ATTACK_DATA_PATH=str(ROOT / "backend/data/attacks.yaml"),
            AGENTSEC_LLM_REVIEW_ENABLED="false",
            AGENTSEC_PROVIDER_API_KEY="",
            AGENTSEC_API_PREFIX="/api/v1",
        )
        from app.main import app

        with TestClient(app, base_url="http://testserver/api/v1/") as client:
            def read(path):
                return client.get(path).raise_for_status()

            snapshot = {"policy": read("policies/default").json(), "findings": {}, "events": {}}
            ids = []
            reports = {}
            for protected in (False, True):
                response = client.post("scans", json={"protected": protected}).raise_for_status()
                key = response.json()["id"]
                ids.append(key)
                scan = read(f"scans/{key}").json()
                if scan["status"] != "completed" or not scan["completed_cases"]:
                    raise RuntimeError("Expected a completed simulator run")
                snapshot["findings"][key] = read(f"findings?scan_id={key}").json()
                stream = read(f"scans/{key}/events").text
                snapshot["events"][key] = [
                    json.loads(line[6:]) for line in stream.splitlines() if line.startswith("data: ")
                ]
                for ext in ("pdf", "json", "html"):
                    reports[f"agentprobe-{key}.{ext}"] = read(f"reports/{key}.{ext}").content

            snapshot["scans"] = read("scans").json()
            snapshot["stats"] = read("stats").json()
            snapshot["benchmark"] = read(f"benchmark?baseline_id={ids[0]}&protected_id={ids[1]}").json()
            if len(snapshot["scans"]) != 2 or not snapshot["benchmark"]["overall"]["count"]:
                raise RuntimeError("Expected exactly one matched pair")
            destination.mkdir(parents=True, exist_ok=True)
            for old in destination.glob("agentprobe-*.*"):
                if old.name not in reports and old.suffix in {".html", ".json", ".pdf"}:
                    old.unlink()
            for name, content in reports.items():
                (destination / name).write_bytes(content)
            (destination / "snapshot.json").write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
            print(snapshot["stats"])


if __name__ == "__main__":
    export(ROOT / "frontend/demo")
