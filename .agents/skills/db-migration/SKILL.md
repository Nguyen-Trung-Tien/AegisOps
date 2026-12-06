---
name: db-migration
description: Author Drizzle ORM PostgreSQL 17 schemas, append-only migrations, partial indexes, and idempotent seeds for AegisOps.
---

# Skill: Database Migration & Schema Safety

## When to Use
Use this skill when creating or modifying Drizzle schema files, generating SQL migrations, or updating idempotent seed scripts for PostgreSQL 17 (`localhost:5433`, `aegisops_dev`).

## Mandatory Procedure
1. **Match `docs/04-DATABASE-ERD.md`:** Verify exact column names, `numeric(10,2)` / `numeric(5,4)` precision, `timestamptz`, `version` integer, and `deleted_at` soft-delete columns.
2. **Append-Only Migrations:** Run `npx drizzle-kit generate` to create a new forward migration. Never edit previously applied `.sql` files.
3. **Verify Indexes:** Ensure FK indexes, composite `(workspace_id, status)` indexes, and partial unique indexes (`WHERE deleted_at IS NULL`) are included.
4. **Idempotent Seeds:** Use `onConflictDoNothing()` / `onConflictDoUpdate()` and read `SEED_DEFAULT_PASSWORD` from `.env` (never hardcode passwords).
