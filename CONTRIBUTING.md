# Contributing

1. Add attack cases to `backend/data/attacks.yaml` with a unique ID and deterministic success marker.
2. Add or update regression tests for every policy behavior.
3. Keep built-in tool execution simulated and side-effect free.
4. Run `pytest -q` in `backend` and `npm run build` in `frontend` before opening a pull request.
5. Do not submit payloads targeting real organizations, services, or credentials.
