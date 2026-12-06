# Rule 04: Database Safety, Locking & Migrations

1. **PostgreSQL 17 & Drizzle Discipline:** Target PostgreSQL 17 (`localhost:5433`, `aegisops_dev` via `.env`). Use Drizzle ORM (`drizzle-kit` + `postgres.js`).
2. **Append-Only Migrations:** Never edit or delete an already-generated SQL migration file. Always create a new forward migration via `drizzle-kit generate`.
3. **Pessimistic & Optimistic Locking:**
   - Use `SELECT ... FOR UPDATE` on `tech_assets` inside a database transaction whenever:
     - Calculating weekly compounding interest and updating `current_debt_hours` / `FROZEN_FOR_REFACTOR`.
     - Approving a `tech_debt_entries` payoff and potentially unlocking `ACTIVE`.
     - Approving a `change_requests` (`APPROVED`) after checking `FROZEN_FOR_REFACTOR`.
     - Completing a `handover_checklists` (`COMPLETED`) to swap `primary_owner_id` and revoke old `access_grants`.
   - Include `version` checks (`WHERE id = :id AND version = :expectedVersion`) on mutable entities and throw `409 CONFLICT_OPTIMISTIC_LOCK` on 0 affected rows.
4. **Append-Only Audit & Interest Ledgers:** `debt_interest_logs` and `audit_logs` are strictly append-only. Never expose `UPDATE` or `DELETE` operations on these tables.
5. **Soft Delete & Partial Indexes:** Use `deleted_at` on `workspaces` and `tech_assets`. Enforce uniqueness on active records using partial indexes (`WHERE deleted_at IS NULL`).
6. **Idempotent Seeds:** All seed scripts must be safe to re-run (`ON CONFLICT DO NOTHING` / `DO UPDATE`) and read default passwords from `.env`.
