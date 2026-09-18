# Two-minute demo

1. Open the Overview and explain that the target is an intentionally vulnerable RAG agent.
2. Run **Baseline** and watch attack cases compromise prompt, RAG, tool, SSRF, path, and data boundaries.
3. Open one finding to show the prompt, agent output, simulated tool call, standards mapping, and remediation.
4. Run **Protected scan** using the same 25 cases.
5. Compare successful attacks and policy blocks, then inspect a blocked tool call.
6. Toggle a runtime policy control and show the deterministic JSON policy preview.
7. Export the self-contained HTML report.
8. Close on the architecture: untrusted content → runtime gateway → model/agent → sandboxed tools → evidence/report.
