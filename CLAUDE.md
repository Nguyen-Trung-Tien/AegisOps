# CLAUDE.md — Claude Code Instructions for AegisOps

This repository uses the unified AI Agent Governance system defined in `AGENTS.md` and `.agents/`.

## Mandatory Reading Order
1. Read `AGENTS.md` for architecture invariants and document links.
2. Read `.agents/rules/00-architecture.md` through `05-permission-matrix.md`.
3. Load the relevant skill from `.agents/skills/<skill-name>/SKILL.md` before implementing backend modules, Drizzle migrations, OpenAPI sync, frontend features, BullMQ/SSE workers, or tests.

## Key Constraints
- **Backend (`backend/`):** NestJS v11+ (SWC), TypeScript Strict (`noUncheckedIndexedAccess`), Clean Architecture (`domain`, `application`, `infrastructure`, `presentation`), Drizzle ORM on PostgreSQL 17 (`localhost:5433`, `aegisops_dev` via `.env`), `decimal.js`, BullMQ on Redis/Valkey, SSE.
- **Frontend (`frontend/`):** Next.js App Router (Turbopack), React 19, Tailwind CSS v4, shadcn/ui, `lucide-react` (zero emojis), `motion` (respect `prefers-reduced-motion`), TanStack Query v5 + `openapi-fetch` (no `useEffect` fetch, no Axios), `nuqs`, `next-intl` (`vi` default / `en`), Biome.
- **Verification:** Always run `.agents/workflows/verify-gate.md` before reporting work complete.
