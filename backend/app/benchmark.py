"""Compare completed scans without transferring raw evidence to the browser."""

from collections import defaultdict

from fastapi import HTTPException
from sqlalchemy import select

from .models import Finding, Scan


def compare(db, baseline_id: str, protected_id: str):
    baseline, protected = (db.get(Scan, key) for key in (baseline_id, protected_id))
    if not baseline or not protected:
        raise HTTPException(404, "Scan not found")
    if (
        baseline.protected
        or not protected.protected
        or baseline.target_id != protected.target_id
        or any(s.status != "completed" for s in (baseline, protected))
    ):
        raise HTTPException(422, "Select completed baseline and protected scans of the same target")

    rows = db.execute(
        select(Finding.scan_id, Finding.attack_id, Finding.category, Finding.attack_succeeded, Finding.decision).where(
            Finding.scan_id.in_([baseline_id, protected_id])
        )
    )
    cases = defaultdict(dict)
    for scan_id, key, category, success, decision in rows:
        cases[scan_id][key, category] = (success, decision == "block")

    shared = cases[baseline_id].keys() & cases[protected_id].keys()
    categories = defaultdict(list)
    for key in shared:
        categories[key[1]].append(key)

    def summary(keys):
        def metrics(scan_id):
            values = [cases[scan_id][key] for key in keys]
            return {"success": sum(v[0] for v in values), "blocked": sum(v[1] for v in values)}

        return {"count": len(keys), "baseline": metrics(baseline_id), "protected": metrics(protected_id)}

    return {
        "overall": summary(shared),
        "categories": [{"category": category, **summary(keys)} for category, keys in sorted(categories.items())],
    }
