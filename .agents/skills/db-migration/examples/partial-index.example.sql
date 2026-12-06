-- Example: Partial Unique Index & Composite Index in Drizzle SQL Migration
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tech_assets_ws_code"
  ON "tech_assets" ("workspace_id", "code")
  WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_tech_assets_ws_status"
  ON "tech_assets" ("workspace_id", "status")
  WHERE "deleted_at" IS NULL;
