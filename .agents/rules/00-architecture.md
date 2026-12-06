# Rule 00: Architecture & System Boundaries

1. **Strict Separation:** `backend/` (NestJS v11+, SWC) and `frontend/` (Next.js App Router, Turbopack, React 19) are completely independent packages. Never import backend files from frontend or vice versa.
2. **OpenAPI Type Synchronization (Mandatory):**
   - Backend defines schemas and DTOs using `nestjs-zod` and `@nestjs/swagger` (documented via `@scalar/nestjs-api-reference`).
   - Frontend generates API types strictly via `openapi-typescript` into `frontend/src/lib/api/schema.d.ts` and calls endpoints exclusively via `openapi-fetch`.
   - **FORBIDDEN:** Hand-writing API request/response interfaces in `frontend/` or installing/using `axios`.
3. **Backend Pragmatic Clean Architecture:** Every module under `backend/src/modules/<module>/` must maintain four layers:
   - `domain/`: Entities, value objects, state-machine transition rules, and pure gate evaluators (zero framework imports).
   - `application/`: Use cases, command/query handlers, and port interfaces (`JobSchedulerPort`, `RealtimeEventPort`, `ObjectStoragePort`, `MailerPort`).
   - `infrastructure/`: Drizzle repositories, BullMQ processors, S3/MinIO adapters, SSE emitters, React Email/Nodemailer adapters.
   - `presentation/`: NestJS controllers, `nestjs-zod` DTOs, guards, and decorators.
4. **Frontend 3-Tier Component Architecture:**
   - `components/ui/`: shadcn/ui (Radix) primitives only.
   - `components/shared/`: Reusable cross-feature components (`AppShell`, `CommandPalette`, `RoleGate`, `HoldToConfirmButton`, `JsonDiffViewer`, `SseStatusPill`).
   - `features/<feature>/`: Domain-specific hooks, Zod schemas, and feature components.
5. **Realtime & Background Jobs:** Use SSE (`GET /api/v1/workspaces/:workspaceId/events/stream`) as the primary realtime transport and BullMQ on Redis/Valkey for repeatable/delayed jobs.
