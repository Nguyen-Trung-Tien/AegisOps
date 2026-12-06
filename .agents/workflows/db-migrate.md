# Workflow: Safe Database Migration (`/db-migrate`)

Follow this sequence whenever modifying Drizzle schemas for PostgreSQL 17 (`localhost:5433`, `aegisops_dev`):

1. **Verify Spec Alignment:** Check `docs/04-DATABASE-ERD.md` for exact table/column names, `numeric(10,2)` / `numeric(5,4)` types, `version` columns, and partial indexes (`WHERE deleted_at IS NULL`).
2. **Update Drizzle Schema:** Edit `backend/src/infrastructure/database/schema/*.ts`.
3. **Generate Forward Migration:**
   - Run `cd backend; npx drizzle-kit generate`.
   - Inspect the generated `.sql` file: verify `SELECT ...` constraints, FK indexes, and no accidental `DROP TABLE` or `DROP COLUMN` without explicit approval.
4. **Apply Migration Locally:**
   - Ensure local Docker services are running (`docker compose up -d postgres`).
   - Run `cd backend; npx drizzle-kit migrate`.
5. **Run Idempotent Seed & Tests:**
   - Run `cd backend; npm run db:seed` (reads `SEED_DEFAULT_PASSWORD` from `.env`).
   - Run integration tests against Testcontainers (`cd backend; npm run test:int`).
