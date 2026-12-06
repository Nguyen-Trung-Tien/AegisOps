ALTER TABLE "audit_logs" ADD COLUMN "ip_address" text;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_ws_time" ON "audit_logs" USING btree ("workspace_id","created_at" DESC NULLS LAST);