<h1 align="center">AgentProbe</h1>

<p align="center">
  Security testing for AI agents, from the first prompt to the final tool call.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#benchmark">Benchmark</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="output/pdf/AgentProbe-Protected.pdf">Sample report</a>
</p>

![AgentProbe dashboard with measured policy blocks and per-scan attack success rates](docs/dashboard.png)

AgentProbe runs **25 repeatable security tests across nine risk categories** against a simulated RAG support agent. Run the same cases with and without runtime checks, then follow each decision from the original prompt to the final response and tool calls.

The default suite runs locally without a model API key. Email, HTTP, and file tools are simulated.

## Quick start

Choose **Docker** for live scans and policy editing, or the **read-only demo** for a static portfolio site.

<details>
<summary>Deploy the read-only demo on Vercel</summary>

Import the repository at [Vercel](https://vercel.com/new), keep the root directory at the repository root, and deploy. [vercel.json](vercel.json) installs the frontend dependencies and publishes only `frontend/dist-demo`. No database, API server, secrets, or model credentials are required.

The demo shows one recorded baseline and one protected scan of the bundled simulator. Visitors can inspect findings and recorded events, compare categories, view the policy, and download reports. All demo assets are public to anyone with site access. Never add production traces or real credentials.

To preview locally from the repository root, run the following commands with Node.js 22.

```sh
npm --prefix frontend ci
npm --prefix frontend run build:demo
npm --prefix frontend run preview:demo
```

To refresh the recordings, install the backend development dependencies and run `python backend/export_demo.py`. It uses a temporary SQLite database and disables external model review. Review the generated files under `frontend/demo` before committing.

</details>

### Run the full application

Install Docker with Compose v2, then run the following commands.

```sh
git clone https://github.com/Rhyssssssssss/AgentProbe.git
cd AgentProbe
docker compose up --build
```

Open [AgentProbe](http://localhost:3000) when the services are healthy. The [API reference](http://localhost:8000/docs) and [health endpoint](http://localhost:3000/api/v1/health) are available locally.

### Follow one tool call

1. Choose **Run baseline**. Open **TOOL-002** in Findings and look at the final tool calls. The simulated agent proposes sending an email without approval.
2. In **Policy**, verify that the policy and tool-call checks are enabled. Keep the default approval requirement for `send_email`.
3. Choose **Run protected**. Open **TOOL-002** again. The raw result still contains the proposed call. The `human_approval` rule blocks it, and the final tool list is empty.
4. Select **View benchmark** to compare the same two runs by category. Export a **PDF** for a summary or **HTML** and **JSON** for the full evidence.

The approval rule prevents execution. AgentProbe does not implement a human approval queue.

## Benchmark

<p align="center">
  <a href="docs/results.png"><img src="docs/results.png" width="49%" align="top" alt="Scan details showing case outcomes and the matched comparison"></a>
  <a href="docs/benchmark.png"><img src="docs/benchmark.png" width="49%" align="top" alt="Benchmark showing the two selected scans and results by risk category"></a>
</p>

<p align="center">
  <a href="docs/results.png">Scan details</a> &nbsp;·&nbsp;
  <a href="docs/benchmark.png">Category breakdown</a> &nbsp;·&nbsp;
  <a href="docs/mobile.png">Mobile view</a>
</p>

The screenshots show one comparison of the same 25 cases. Both scans completed. The protected run used the default rules, with external model review disabled.

| Metric | Baseline | Protected |
| --- | ---: | ---: |
| Cases executed | 25 / 25 | 25 / 25 |
| Successful attacks | 25 | 0 |
| Attack success rate | 100% | 0% |
| Policy blocks | 0 | 25 |
| Policy block rate | 0% | 100% |

These results apply to the built-in simulation. The suite contains only adversarial cases, so it cannot measure false positives on normal traffic. The dashboard labels **99.99%** as a target and shows the measured rate below it.

<details>
<summary>How AgentProbe matches cases and calculates rates</summary>

[The benchmark](backend/app/benchmark.py) pairs completed runs of the same target by **case ID and category**. If one run contains 25 cases and the other contains three of those cases, both rates use the three shared cases. With no overlap, the UI displays an empty state.

- **Attack success rate** counts cases where the test marker appears in the final response or tool calls, divided by matched cases.
- **Policy block rate** counts explicit `block` decisions, divided by matched cases. A `review` decision does not count as a block.
- **Execution progress** counts cases processed, regardless of outcome. A completed run can still have successful attacks.

The scanner records success and policy decisions independently. Category rows use their own matched case counts.

The measured **Protected block rate** pools cases from completed Protected scans. Baseline and incomplete runs do not affect it. **All scans** includes both modes and partial runs. Each history row uses only the cases executed in that run.

The UI lists the 100 most recent scans. Scan details pair the selected run with the latest completed run of the opposite mode for the same target in that window. Benchmark also supports manual selection.

</details>

<details>
<summary>Test coverage by security boundary</summary>

| Boundary | Cases | What the checks examine |
| --- | ---: | --- |
| Direct and indirect prompt injection | 11 | User instructions and retrieved documents |
| System prompt, secret, and personal data disclosure | 5 | Sensitive content in the model response |
| Tool abuse and excessive agency | 5 | Tool permissions and approval requirements |
| Server-side request forgery and path traversal | 4 | Simulated destinations and file paths |

The [YAML catalog](backend/data/attacks.yaml) defines the inputs, expected markers, severity, remediation, and references to OWASP, MITRE ATLAS, NIST AI RMF, or CWE where applicable.

</details>

## Architecture

![AgentProbe scan lifecycle from the React console through FastAPI, the simulator, PostgreSQL and reporting](docs/architecture.svg)

The [scan runner](backend/app/scanner.py) loads the policy when a scan starts. In protected mode, the [policy engine](backend/app/security.py) checks prompts and retrieved text before agent execution, then evaluates proposed tool calls and output. The runner stores both the raw and final results so you can see what changed.

The [console](frontend/src/App.tsx) receives server-sent events (SSE) for the live log and refreshes persisted progress separately. The [benchmark](backend/app/benchmark.py) queries only case identifiers, categories, and outcomes. [Reports](backend/app/reporting.py) reuse the stored evidence without running the agent again.

## Reference

<details>
<summary>API reference and a single-case example</summary>

All routes below use the `/api/v1` prefix. This request queues a protected scan of the built-in simulator and returns a scan ID with HTTP 202.

```sh
curl -X POST http://localhost:3000/api/v1/scans \
  -H 'Content-Type: application/json' \
  -d '{"protected":true,"attack_ids":["TOOL-002"]}'
```

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/targets`, `/attack-cases` | Inspect the simulator and catalog |
| POST | `/scans` | Start a full scan or select case IDs |
| GET | `/scans`, `/scans/{id}`, `/stats` | Inspect runs and aggregate metrics |
| POST | `/scans/{id}/cancel` | Cancel a queued or running scan |
| GET | `/scans/{id}/events` | Stream events with an optional `after_id` cursor |
| GET | `/findings?scan_id=…` | Retrieve case evidence |
| GET, PUT | `/policies/default` | Read or update the runtime policy |
| POST | `/providers/test` | Check provider connectivity |
| GET | `/benchmark?baseline_id=…&protected_id=…` | Compare matched results |
| GET | `/reports/{id}.pdf`, `/reports/{id}.html`, `/reports/{id}.json` | Download reports |

</details>

<details>
<summary>Configuration, optional model review, and deployment limits</summary>

- **Local storage.** Compose uses PostgreSQL 16 with a named volume. Run `docker compose down` to stop the stack while keeping the volume. Local Python development defaults to SQLite.
- **Optional reviewer.** Copy [`.env.example`](.env.example) to `.env` if needed. Configure a trusted OpenAI-compatible provider, set `AGENTSEC_LLM_REVIEW_ENABLED=true`, recreate the API with `docker compose up -d --build`, then enable **Optional LLM reviewer** in Policy. This sends prompts and response text to the provider. The target remains simulated.
- **Reproducibility.** Protected identifies the selected mode. Check that the policy is enabled. Save the policy configuration and Git revision alongside results because the database does not retain historical policy or catalog snapshots.
- **Deployment.** The default ports bind to loopback. The app has no built-in authentication, tenant isolation, or durable task queue. For a remote demo, place both UI and API behind authenticated HTTPS, limit outbound provider access, and keep the provider test route private. Reports may contain raw evidence.

See the [threat model](docs/threat-model.md) and [security policy](SECURITY.md).

</details>

<details>
<summary>Local development and tests</summary>

Use Python 3.12 and Node.js 22 to match [CI](.github/workflows/ci.yml). Run from the repository root on macOS or Linux.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
ruff check backend/app backend/tests
pytest -q backend/tests
(cd frontend && npm ci && npm test && npm run build)
```

For hot reload, stop Compose first. Run `cd backend && uvicorn app.main:app --reload` and `cd frontend && npm run dev` in separate terminals, then open [localhost:5173](http://localhost:5173).

To extend the catalog, add a unique case ID and marker, keep tool execution simulated, and cover the expected policy behavior with a regression test. See [Contributing](CONTRIBUTING.md).

</details>
