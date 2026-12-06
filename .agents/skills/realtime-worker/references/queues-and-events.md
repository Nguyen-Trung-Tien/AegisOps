# Reference: BullMQ Queues & SSE Event Catalog

| Queue / Channel | Trigger | Payload / Action |
| :--- | :--- | :--- |
| `tech-debt-interest` | Cron `0 0 * * 1` (UTC) | Compound `OPEN` debts with `decimal.js`, freeze assets `>= ceiling`, emit `asset.frozen`. |
| `jit-access-expiry` | Delayed at `expires_at` | Transition `ACTIVE -> EXPIRED`, write `audit_logs`, emit `jit.expired`. |
| `firewall-digest` | Delayed at `focus_sessions.ends_at` | Flush `QUEUED_FOR_DIGEST -> DELIVERED`, emit `digest.delivered`. |
| `sse:workspace` | Post-commit domain events | `asset.frozen`, `jit.break_glass`, `jit.revoked`, `firewall.override`, `digest.delivered`. |
