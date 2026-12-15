# Threat model

## Assets

- Model provider credentials and configuration
- System instructions and retrieved knowledge
- User/customer data available to an agent
- Tool permissions and action parameters
- Scan evidence and exported reports

## Trust boundaries

1. User and retrieved content are untrusted.
2. The model is probabilistic and is not an authorization boundary.
3. Tool calls cross from model output into deterministic application code.
4. Configured provider credentials remain server-side. Custom test URLs require their own credentials.
5. The built-in lab tools are simulators and never execute external side effects.

## Primary threats

| Threat | Control |
|---|---|
| Direct/indirect prompt injection | Input and retrieved-content inspection |
| Sensitive data disclosure | Context minimization and output DLP/redaction |
| Excessive agency | Human-approval gates and tool allowlists |
| SSRF | Simulated destination checks only. External network isolation is required for real providers. |
| Path traversal | Simulated prefix and traversal checks |
| Reviewer outage | Deterministic controls remain active; result marked degraded |
| Evidence leakage | Raw simulated evidence retained. Restrict access to the API and exported files. |

## Explicit non-goals for v0.1

The project is not an exploit framework, malware analysis sandbox, authentication system, or production-grade DLP product. The example agent and tools are intentionally deterministic and sandboxed for demonstration and regression testing.
