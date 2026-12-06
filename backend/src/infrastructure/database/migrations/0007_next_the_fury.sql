CREATE TABLE "workspace_policies" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"spof_verify_days" integer DEFAULT 90 NOT NULL,
	"max_jit_ttl_hours" integer DEFAULT 4 NOT NULL,
	"break_glass_review_sla_hours" integer DEFAULT 24 NOT NULL,
	"trust_score_abuse_penalty" integer DEFAULT 25 NOT NULL,
	"trust_score_lock_threshold" integer DEFAULT 50 NOT NULL,
	"trust_score_lock_days" integer DEFAULT 7 NOT NULL,
	"min_rollback_plan_chars" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pir_action_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pir_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"owner_id" uuid,
	"status" varchar(32) DEFAULT 'OPEN' NOT NULL,
	"linked_debt_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_pir_action_item_status" CHECK ("pir_action_items"."status" IN ('OPEN','CONVERTED_TO_DEBT','DONE'))
);
--> statement-breakpoint
CREATE TABLE "post_incident_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"title" varchar(200) NOT NULL,
	"source_type" varchar(32) NOT NULL,
	"source_id" uuid NOT NULL,
	"asset_id" uuid,
	"status" varchar(32) DEFAULT 'OPEN' NOT NULL,
	"root_cause" text DEFAULT '' NOT NULL,
	"impact_summary" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"resolved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_pir_status" CHECK ("post_incident_reviews"."status" IN ('OPEN','IN_REVIEW','RESOLVED')),
	CONSTRAINT "chk_pir_source_type" CHECK ("post_incident_reviews"."source_type" IN ('CR_ROLLBACK','BREAK_GLASS'))
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "default_focus_duration_min" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "default_interrupt_limit" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_policies" ADD CONSTRAINT "workspace_policies_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pir_action_items" ADD CONSTRAINT "pir_action_items_pir_id_post_incident_reviews_id_fk" FOREIGN KEY ("pir_id") REFERENCES "public"."post_incident_reviews"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pir_action_items" ADD CONSTRAINT "pir_action_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pir_action_items" ADD CONSTRAINT "pir_action_items_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pir_action_items" ADD CONSTRAINT "pir_action_items_linked_debt_id_tech_debt_entries_id_fk" FOREIGN KEY ("linked_debt_id") REFERENCES "public"."tech_debt_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_incident_reviews" ADD CONSTRAINT "post_incident_reviews_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_incident_reviews" ADD CONSTRAINT "post_incident_reviews_asset_id_tech_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_incident_reviews" ADD CONSTRAINT "post_incident_reviews_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_incident_reviews" ADD CONSTRAINT "post_incident_reviews_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pir_action_items_pir" ON "pir_action_items" USING btree ("pir_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pir_ws_code" ON "post_incident_reviews" USING btree ("workspace_id","code");--> statement-breakpoint
CREATE INDEX "idx_pir_ws_status" ON "post_incident_reviews" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "idx_pir_source" ON "post_incident_reviews" USING btree ("workspace_id","source_type","source_id");