# GitHub Copilot Instructions — AegisOps

You are assisting on **AegisOps** (Engineering Governance & Discipline Operating System). Always follow `AGENTS.md`, `docs/`, and `.agents/rules/`.

## Core Rules
- **Backend (`backend/`):** NestJS v11+ (SWC), TypeScript Strict (`noUncheckedIndexedAccess`), Clean Architecture (`domain`, `application`, `infrastructure`, `presentation`), Drizzle ORM + PostgreSQL 17 (`localhost:5433`, `aegisops_dev`), `decimal.js`, BullMQ (Valkey/Redis), SSE, `nestjs-pino`, `@nestjs/terminus`.
- **Frontend (`frontend/`):** Next.js App Router (Turbopack), React 19, Tailwind CSS v4, shadcn/ui, `lucide-react` (no emojis), `motion`, TanStack Query v5, `openapi-fetch` (no Axios, no hand-written API types), `nuqs`, `next-intl` (`vi` default / `en`), Biome.
- **Security & Gates:** Enforce `workspace_id` tenant scoping, RBAC + SoD (`SOD_SELF_APPROVAL_FORBIDDEN`), Cross-module Gates (`CR_MISSING_ROLLBACK_PLAN`, `CR_BLOCKED_ASSET_FROZEN`, `CR_IN_FREEZE_WINDOW`, `JIT_BREAK_GLASS_REVIEW_OVERDUE`, `FIREWALL_TRUST_SCORE_LOW`), and `SELECT ... FOR UPDATE` locking.
- **Configuration & Errors:** Never hardcode secrets or error strings. Use `.env` and `error.code` -> `messages/{locale}/errors.json`.
