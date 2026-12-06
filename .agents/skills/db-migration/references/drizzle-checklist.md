# Reference: PostgreSQL 17 & Drizzle Precision Checklist

- Monetary / Hour fields: `numeric('accrued_hours', { precision: 10, scale: 2 }).notNull()`
- Interest Rate fields: `numeric('weekly_interest_rate', { precision: 5, scale: 4 }).notNull()`
- Soft delete unique index: `uniqueIndex('uq_tech_assets_ws_code').on(t.workspaceId, t.code).where(sql`${t.deletedAt} IS NULL`)`
- Optimistic lock column: `version: integer('version').notNull().default(1)`
- Append-only tables (`debt_interest_logs`, `audit_logs`): No `updated_at`, no `deleted_at`, no update/delete methods in repository.
