# AGENTS.md — AegisOps AI Agent Governance Entrypoint

Welcome to **AegisOps** (*Engineering Governance & Discipline Operating System*).
Before designing, modifying, or reviewing any code, you MUST read and obey the specifications and governance rules below.

## 1. Source of Truth (`docs/`)
- [01-PRD.md](docs/01-PRD.md) — 12 MVP Modules, User Stories, NFRs
- [02-RBAC-SOD-MATRIX.md](docs/02-RBAC-SOD-MATRIX.md) — 4 Roles, SoD Rules, Multi-tenant `workspace_id` Scope
- [03-WORKFLOWS-STATE-MACHINE.md](docs/03-WORKFLOWS-STATE-MACHINE.md) — 6 State Machines, Cross-module Gates, 15 Edge Cases, Transaction Locking
- [04-DATABASE-ERD.md](docs/04-DATABASE-ERD.md) — PostgreSQL 17 ERD, Data Dictionary, Partial Indexes, Migration Rules
- [05-API-CONTRACT-ERRORS.md](docs/05-API-CONTRACT-ERRORS.md) — REST/SSE Contracts & Error Code Catalog
- [06-DESIGN-SYSTEM-UI.md](docs/06-DESIGN-SYSTEM-UI.md) — Bento + Dark Elevation UI, 6 Screens, Anti-Scroll, `next-intl`
- [07-ARCHITECTURE-ADR.md](docs/07-ARCHITECTURE-ADR.md) — `backend/` & `frontend/` Structure + ADRs
- [08-ROADMAP-TESTING.md](docs/08-ROADMAP-TESTING.md) — Phased Roadmap & Vitest/Testcontainers/Playwright Strategy

## 2. Mandatory Rules (`.agents/rules/`)
- `.agents/rules/00-architecture.md`
- `.agents/rules/01-code-standards.md`
- `.agents/rules/02-ui-ux-interactive.md`
- `.agents/rules/03-security-rbac.md`
- `.agents/rules/04-database-safety.md`
- `.agents/rules/05-permission-matrix.md`

## 3. Skills & Workflows
- Skills: `.agents/skills/` (`backend-module`, `state-machine-gates`, `db-migration`, `api-contract-sync`, `frontend-feature`, `interactive-ui-motion`, `realtime-worker`, `i18n-sync`, `qa-security-audit`, `testing-quality-gate`)
- Workflows: `.agents/workflows/` (`verify-gate.md`, `db-migrate.md`, `sync-api-types.md`)

## 4. Non-Negotiable Invariants
1. **OpenAPI Typegen Only:** `nestjs-zod` + `@nestjs/swagger` -> `openapi-typescript` -> `openapi-fetch`. Never use Axios or hand-write FE API types.
2. **Exact Math:** Use `decimal.js` (`ROUND_HALF_UP`, 2 decimals) + PostgreSQL `numeric`. Never use JS `Number` for debt/interest.
3. **Hard Backend RBAC + SoD + Tenant Scope:** Enforce `workspace_id` and `approved_by !== created_by` on the server.
4. **Atomic Locking:** Use `SELECT ... FOR UPDATE` on `tech_assets` for debt ceiling, CR approval, and handover completion.
5. **Zero Hardcoded Secrets/Messages & Zero UI Emojis:** Config via `.env`; errors via `error.code` -> `messages/{locale}/errors.json`; icons via `lucide-react` only.
