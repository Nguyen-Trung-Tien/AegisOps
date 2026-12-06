---
name: realtime-worker
description: Implement BullMQ repeatable/delayed jobs, @nestjs/event-emitter, and SSE streams for AegisOps.
---

# Skill: Realtime & Background Workers (BullMQ + SSE)

## When to Use
Use this skill when building the Monday 00:00 UTC compounding interest job, exact-second JIT Access revocation, Deep Work Digest batching, or SSE live event streams.

## Mandatory Procedure
1. **Idempotent Job Keys:**
   - Weekly Interest Cron (`0 0 * * 1` UTC): Use deterministic `jobId` per `(workspaceId, isoWeek)` and unique `(debt_entry_id, week_index)` in `debt_interest_logs`.
   - JIT Delayed Revoke: Schedule with exact `delay = expiresAt.getTime() - Date.now()` and cancel the job if CR is `DEPLOYED`/`ROLLED_BACK` or manually revoked early.
2. **Post-Commit Event Emission:** Emit `@nestjs/event-emitter` events only **after** the Drizzle DB transaction commits, then stream to clients over SSE (`/api/v1/workspaces/:workspaceId/events/stream`).
3. **Structured Worker Logging:** Propagate `requestId` / `jobId` via `nestjs-pino`.
