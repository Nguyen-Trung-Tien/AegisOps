# Rule 05: AI Agent Permission Matrix (Tier 1 - Tier 4)

| Tier | Autonomy Level | Permitted Actions | Prohibited / Requires User Confirmation |
| :--- | :--- | :--- | :--- |
| **Tier 1: Read & Inspect** | Autonomous (No prompt) | Read `docs/`, `.agents/`, source files, `git status`, `git diff`, `tsc --noEmit`, `biome check`, `vitest run` (unit). | Never modify host/global configs or read `.env` secrets into output. |
| **Tier 2: Local Dev & Codegen** | Autonomous within workspace | Edit/create files in `backend/` and `frontend/`, run `openapi-typescript` sync, run Testcontainers/Playwright tests. | Never bypass failing tests, relax assertions, or skip `verify-gate`. |
| **Tier 3: Stateful Infra & Schema** | Confirm before destructive ops | Generate Drizzle migrations (`drizzle-kit generate`), run `drizzle-kit migrate` on local `aegisops_dev`, run idempotent `seed.ts`. | **Ask user** before `DROP`, `TRUNCATE`, `docker compose down -v`, or modifying shared/existing migrations. |
| **Tier 4: Security, Git & Prod** | Explicit User Approval Only | Never auto-push to `main`, force-push, rotate production keys, or disable RBAC/SoD/Cross-module Gates. | Must stop and report if any security gate, CAPTCHA, or credential check blocks progress. |
