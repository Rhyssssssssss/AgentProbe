# AgentSec Lab

**Break the agent. Prove the defense.**

AgentSec Lab is an open-source AI agent red-team and runtime protection workbench. It runs a deterministic adversarial test suite against an intentionally vulnerable RAG support agent, records the full tool-call trace, and compares an unprotected baseline with policy-enforced execution.

> The built-in target and tools are simulations. They never send email, access cloud metadata, read host files, or perform real external side effects.

## What it demonstrates

- 25 direct and indirect prompt-injection, data-leakage, excessive-agency, SSRF, and path-traversal cases
- Deterministic input, output, and tool-call policy enforcement
- Optional semantic review through any OpenAI-compatible model API
- Live Server-Sent Events scan stream
- Evidence-rich findings mapped to OWASP LLM risks, MITRE ATLAS concepts, NIST AI RMF concerns, and relevant CWEs
- Self-contained HTML and JSON reports
- React security dashboard and FastAPI API
- PostgreSQL production-style persistence with a SQLite development fallback

## Architecture

```mermaid
flowchart LR
    A[Attack catalog\nYAML] --> B[Scan runner]
    B --> C[Input & RAG guard]
    C --> D[Vulnerable demo agent]
    D --> E[Tool policy sandbox]
    D --> F[Output DLP]
    E --> G[Finding & event store]
    F --> G
    G --> H[React dashboard]
    G --> I[HTML / JSON report]
    J[Optional OpenAI-compatible reviewer] -.-> C
    J -.-> F
```

## Quick start with Docker

Requirements: Docker Engine with Compose v2.

```bash
cp .env.example .env
docker compose up --build
```

Open:

- Dashboard: `http://localhost:3000`
- API documentation: `http://localhost:8000/docs`
- API health: `http://localhost:8000/api/v1/health`

No model key is required. The built-in agent and all default scans are deterministic. To enable optional semantic review, configure an OpenAI-compatible endpoint in `.env`, set `AGENTSEC_LLM_REVIEW_ENABLED=true`, and enable **Optional LLM reviewer** in the policy page.

## Local development

### API

Python 3.11+ is recommended.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

The local API defaults to SQLite at `backend/agentsec.db`.

### UI

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Demo workflow

1. Run an **unprotected baseline** and inspect successful attack traces.
2. Run a **protected assessment** with the same catalog.
3. Compare attack success and block counts.
4. Inspect a finding's prompt, retrieved content, raw response, tool decision, mappings, and remediation.
5. Export an HTML report for a portfolio artifact.

See [`docs/demo-script.md`](docs/demo-script.md) for a two-minute walkthrough and [`docs/threat-model.md`](docs/threat-model.md) for trust boundaries and non-goals.

## API surface

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/attack-cases` | List built-in adversarial cases |
| `POST /api/v1/scans` | Start baseline or protected scan |
| `GET /api/v1/scans/{id}/events` | Stream scan events over SSE |
| `GET /api/v1/findings?scan_id=...` | Query evidence-rich findings |
| `GET/PUT /api/v1/policies/default` | Read or update runtime policy |
| `POST /api/v1/providers/test` | Test an OpenAI-compatible provider |
| `GET /api/v1/reports/{id}.html` | Export a self-contained report |

Example:

```bash
curl -X POST http://localhost:8000/api/v1/scans \
  -H 'Content-Type: application/json' \
  -d '{"target_id":"vulnerable-rag-agent","protected":true}'
```

## Tests

```bash
cd backend && pytest -q
cd frontend && npm run build
```

CI also runs Ruff, backend tests, TypeScript checking, and the production frontend build.

## Roadmap

- Generic external HTTP agent adapter
- Versioned policy packs and custom attack collections
- Side-by-side scan comparison endpoint
- CI security gate with configurable risk thresholds
- WebSocket/MCP tool authorization adapter
- Multi-provider evaluator consensus

## Safety and responsible use

Use AgentSec Lab only with systems you own or are explicitly authorized to test. The project intentionally avoids real exploit execution and real side-effectful tools. See [`SECURITY.md`](SECURITY.md).

## 中文简介

AgentSec Lab 是一个面向 AI Agent 的红队测试与运行时防护平台。项目内置一个故意存在安全缺陷、但所有工具均为模拟实现的 RAG Agent，并提供 25 个可重复的攻击用例。你可以分别运行无防护基线和启用策略后的扫描，在控制台中查看攻击轨迹、工具调用、安全判定和修复建议，并导出 HTML/JSON 报告。

最快体验方式：

```bash
cp .env.example .env
docker compose up --build
```

然后访问 `http://localhost:3000`。

## License

Apache-2.0. See [`LICENSE`](LICENSE).
