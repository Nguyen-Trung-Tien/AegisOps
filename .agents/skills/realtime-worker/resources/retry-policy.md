# Resource: BullMQ Job Naming & Retry Policy

- **Job IDs:**
  - Weekly interest: `interest-calc:{workspaceId}:{isoYearWeek}`
  - JIT expiration: `jit-expire:{grantId}`
  - Focus digest flush: `focus-digest:{sessionId}`
- **Retry Policy:** `attempts: 3`, `backoff: { type: 'exponential', delay: 2000 }`.
- **Dead-Letter Handling:** Log failed jobs with `nestjs-pino` error level and alert `ADMIN_SECURITY` on repeated failures.
