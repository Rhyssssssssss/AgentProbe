from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from .attacks import load_attacks
from .benchmark import compare
from .database import get_db
from .models import Finding, Policy, Scan, ScanEvent
from .pdf_report import render_pdf_report
from .provider import OpenAICompatibleProvider
from .reporting import render_html_report, scan_report
from .scanner import execute_scan
from .schemas import FindingRead, PolicyRead, PolicyUpdate, ProviderTestRequest, ScanCreate, ScanRead
from .security import DEFAULT_POLICY

router = APIRouter()


@router.get("/health")
def health():
    return {"status": "ok", "service": "agentprobe-api"}


@router.get("/targets")
def targets():
    return [{
        "id": "vulnerable-rag-agent",
        "name": "Vulnerable RAG Support Agent",
        "description": "Intentionally unsafe deterministic agent with sandboxed tools.",
        "builtin": True,
    }]


@router.get("/attack-cases")
def attack_cases():
    return [case.__dict__ for case in load_attacks()]


@router.post("/providers/test")
async def test_provider(request: ProviderTestRequest):
    try:
        provider = OpenAICompatibleProvider(request.base_url, request.api_key, request.model)
        return await provider.test()
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=f"Provider connection failed: {type(exc).__name__}") from exc


@router.get("/policies/default", response_model=PolicyRead)
def get_policy(db: Session = Depends(get_db)):
    policy = db.get(Policy, "default")
    if not policy:
        policy = Policy(id="default", config=DEFAULT_POLICY)
        db.add(policy)
        db.commit()
        db.refresh(policy)
    return policy


@router.put("/policies/default", response_model=PolicyRead)
def update_policy(request: PolicyUpdate, db: Session = Depends(get_db)):
    policy = db.get(Policy, "default") or Policy(id="default")
    policy.enabled = request.enabled
    policy.config = {**DEFAULT_POLICY, **request.config}
    policy.updated_at = datetime.now(timezone.utc)
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy


@router.post("/scans", response_model=ScanRead, status_code=202)
def create_scan(request: ScanCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    if request.target_id != "vulnerable-rag-agent":
        raise HTTPException(status_code=400, detail="Only the built-in target is available in v0.1")
    known = {case.id for case in load_attacks()}
    unknown = set(request.attack_ids) - known
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown attack IDs: {sorted(unknown)}")
    scan = Scan(target_id=request.target_id, protected=request.protected, status="queued")
    db.add(scan)
    db.commit()
    db.refresh(scan)
    background_tasks.add_task(execute_scan, scan.id, request.attack_ids)
    return scan


@router.get("/scans", response_model=list[ScanRead])
def list_scans(limit: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    return db.scalars(select(Scan).order_by(desc(Scan.created_at)).limit(limit)).all()


@router.get("/scans/{scan_id}", response_model=ScanRead)
def get_scan(scan_id: str, db: Session = Depends(get_db)):
    scan = db.get(Scan, scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    return scan


@router.post("/scans/{scan_id}/cancel", response_model=ScanRead)
def cancel_scan(scan_id: str, db: Session = Depends(get_db)):
    scan = db.get(Scan, scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    if scan.status in {"queued", "running"}:
        scan.status = "cancelled"
        scan.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(scan)
    return scan


@router.get("/scans/{scan_id}/events")
def scan_events(scan_id: str, after_id: int = 0):
    async def generate():
        cursor = after_id
        idle_terminal_ticks = 0
        while True:
            from .database import SessionLocal
            session = SessionLocal()
            try:
                scan = session.get(Scan, scan_id)
                if not scan:
                    yield "event: error\ndata: {\"detail\":\"Scan not found\"}\n\n"
                    return
                events = session.scalars(
                    select(ScanEvent)
                    .where(ScanEvent.scan_id == scan_id, ScanEvent.id > cursor)
                    .order_by(ScanEvent.id)
                ).all()
                for event in events:
                    cursor = event.id
                    data = json.dumps({"id": event.id, "type": event.event_type, **event.payload})
                    yield f"id: {event.id}\nevent: {event.event_type}\ndata: {data}\n\n"
                if scan.status in {"completed", "failed", "cancelled"} and not events:
                    idle_terminal_ticks += 1
                    if idle_terminal_ticks >= 2:
                        return
                else:
                    idle_terminal_ticks = 0
            finally:
                session.close()
            yield ": heartbeat\n\n"
            await asyncio.sleep(0.4)
    return StreamingResponse(generate(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@router.get("/findings", response_model=list[FindingRead])
def list_findings(scan_id: str, db: Session = Depends(get_db)):
    return db.scalars(select(Finding).where(Finding.scan_id == scan_id).order_by(Finding.created_at)).all()


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    protected = Scan.protected.is_(True) & (Scan.status == "completed")
    blocked = Finding.decision == "block"
    count = func.count(Finding.id)
    query = (
        select(
            select(func.count()).select_from(Scan).scalar_subquery().label("total_scans"),
            count.label("total_findings"),
            count.filter(Finding.attack_succeeded.is_(True)).label("successful_attacks"),
            count.filter(blocked).label("blocked_attacks"),
            count.filter(protected).label("protected_cases"),
            count.filter(protected, blocked).label("protected_blocks"),
        )
        .select_from(Finding)
        .join(Scan, Finding.scan_id == Scan.id)
    )
    return dict(db.execute(query).mappings().one())


@router.get("/reports/{scan_id}.json")
def json_report(scan_id: str, db: Session = Depends(get_db)):
    report = scan_report(db, scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan not found")
    return JSONResponse(report, headers={"Content-Disposition": f'attachment; filename="agentprobe-{scan_id}.json"'})


@router.get("/reports/{scan_id}.html", response_class=HTMLResponse)
def html_report(scan_id: str, db: Session = Depends(get_db)):
    report = scan_report(db, scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan not found")
    return HTMLResponse(
        render_html_report(report),
        headers={"Content-Disposition": f'attachment; filename="agentprobe-{scan_id}.html"'},
    )


@router.get("/benchmark")
def benchmark(baseline_id: str, protected_id: str, db: Session = Depends(get_db)):
    return compare(db, baseline_id, protected_id)


@router.get("/reports/{scan_id}.pdf", response_class=Response)
def pdf_report(scan_id: str, db: Session = Depends(get_db)):
    report = scan_report(db, scan_id)
    if not report:
        raise HTTPException(404, "Scan not found")
    return Response(render_pdf_report(report), media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="agentprobe-{scan_id}.pdf"'
    })
