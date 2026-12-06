CREATE TABLE "asset_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_asset_id" uuid NOT NULL,
	"target_asset_id" uuid NOT NULL,
	"dependency_type" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_asset_dependencies_no_self" CHECK ("asset_dependencies"."source_asset_id" <> "asset_dependencies"."target_asset_id"),
	CONSTRAINT "chk_asset_dependencies_type" CHECK ("asset_dependencies"."dependency_type" IN ('HARD','SOFT'))
);
--> statement-breakpoint
CREATE TABLE "handover_checklists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"from_user_id" uuid NOT NULL,
	"to_user_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'INITIATED' NOT NULL,
	"receiver_confirmed" boolean DEFAULT false NOT NULL,
	"signed_off_by" uuid,
	"completed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_handover_checklists_diff_users" CHECK ("handover_checklists"."from_user_id" <> "handover_checklists"."to_user_id"),
	CONSTRAINT "chk_handover_checklists_status" CHECK ("handover_checklists"."status" IN ('INITIATED','DRY_RUN_PENDING','DRY_RUN_SUBMITTED','SIGNED_OFF','COMPLETED','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE "handover_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"checklist_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"dry_run_evidence_url" text,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tech_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(160) NOT NULL,
	"type" varchar(32) NOT NULL,
	"criticality" varchar(16) NOT NULL,
	"status" varchar(32) DEFAULT 'ACTIVE' NOT NULL,
	"debt_ceiling_hours" numeric(10, 2) NOT NULL,
	"current_debt_hours" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"primary_owner_id" uuid NOT NULL,
	"backup_owner_id" uuid,
	"last_backup_verified_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_tech_assets_type" CHECK ("tech_assets"."type" IN ('SERVICE','REPO','DATABASE','CLOUD_ACCOUNT','SECRET_GROUP')),
	CONSTRAINT "chk_tech_assets_criticality" CHECK ("tech_assets"."criticality" IN ('CRITICAL','HIGH','MEDIUM','LOW')),
	CONSTRAINT "chk_tech_assets_status" CHECK ("tech_assets"."status" IN ('ACTIVE','FROZEN_FOR_REFACTOR','DECOMMISSIONED')),
	CONSTRAINT "chk_tech_assets_debt_ceiling" CHECK ("tech_assets"."debt_ceiling_hours" > 0)
);
--> statement-breakpoint
ALTER TABLE "asset_dependencies" ADD CONSTRAINT "asset_dependencies_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_dependencies" ADD CONSTRAINT "asset_dependencies_source_asset_id_tech_assets_id_fk" FOREIGN KEY ("source_asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_dependencies" ADD CONSTRAINT "asset_dependencies_target_asset_id_tech_assets_id_fk" FOREIGN KEY ("target_asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_checklists" ADD CONSTRAINT "handover_checklists_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_checklists" ADD CONSTRAINT "handover_checklists_asset_id_tech_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_checklists" ADD CONSTRAINT "handover_checklists_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_checklists" ADD CONSTRAINT "handover_checklists_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_checklists" ADD CONSTRAINT "handover_checklists_signed_off_by_users_id_fk" FOREIGN KEY ("signed_off_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handover_items" ADD CONSTRAINT "handover_items_checklist_id_handover_checklists_id_fk" FOREIGN KEY ("checklist_id") REFERENCES "public"."handover_checklists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_assets" ADD CONSTRAINT "tech_assets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_assets" ADD CONSTRAINT "tech_assets_primary_owner_id_users_id_fk" FOREIGN KEY ("primary_owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_assets" ADD CONSTRAINT "tech_assets_backup_owner_id_users_id_fk" FOREIGN KEY ("backup_owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_asset_dependencies_pair" ON "asset_dependencies" USING btree ("workspace_id","source_asset_id","target_asset_id");--> statement-breakpoint
CREATE INDEX "idx_asset_dependencies_ws_id" ON "asset_dependencies" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_asset_dependencies_source_id" ON "asset_dependencies" USING btree ("source_asset_id");--> statement-breakpoint
CREATE INDEX "idx_asset_dependencies_target_id" ON "asset_dependencies" USING btree ("target_asset_id");--> statement-breakpoint
CREATE INDEX "idx_handover_checklists_ws_status" ON "handover_checklists" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "idx_handover_checklists_asset_id" ON "handover_checklists" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "idx_handover_checklists_from_user_id" ON "handover_checklists" USING btree ("from_user_id");--> statement-breakpoint
CREATE INDEX "idx_handover_checklists_to_user_id" ON "handover_checklists" USING btree ("to_user_id");--> statement-breakpoint
CREATE INDEX "idx_handover_items_checklist_id" ON "handover_items" USING btree ("checklist_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tech_assets_ws_code" ON "tech_assets" USING btree ("workspace_id","code") WHERE "tech_assets"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_tech_assets_ws_status" ON "tech_assets" USING btree ("workspace_id","status") WHERE "tech_assets"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_tech_assets_primary_owner_id" ON "tech_assets" USING btree ("primary_owner_id");--> statement-breakpoint
CREATE INDEX "idx_tech_assets_backup_owner_id" ON "tech_assets" USING btree ("backup_owner_id");