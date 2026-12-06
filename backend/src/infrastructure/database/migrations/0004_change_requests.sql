CREATE TABLE "change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"type" varchar(24) NOT NULL,
	"is_refactor_only" boolean DEFAULT false NOT NULL,
	"title" varchar(200) NOT NULL,
	"pr_url" text NOT NULL,
	"rollback_plan" text NOT NULL,
	"post_deploy_test_plan" text NOT NULL,
	"scheduled_start" timestamp with time zone NOT NULL,
	"scheduled_end" timestamp with time zone NOT NULL,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_by" uuid,
	"pir_report_url" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_cr_type" CHECK ("change_requests"."type" IN ('STANDARD','NORMAL','EMERGENCY')),
	CONSTRAINT "chk_cr_status" CHECK ("change_requests"."status" IN ('DRAFT','PENDING_APPROVAL','APPROVED','IN_PROGRESS','DEPLOYED','ROLLED_BACK','CLOSED','REJECTED')),
	CONSTRAINT "chk_cr_schedule_range" CHECK ("change_requests"."scheduled_end" > "change_requests"."scheduled_start")
);
--> statement-breakpoint
CREATE TABLE "freeze_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_freeze_window_range" CHECK ("freeze_windows"."end_at" > "freeze_windows"."start_at")
);
--> statement-breakpoint
ALTER TABLE "change_requests" ADD CONSTRAINT "change_requests_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_requests" ADD CONSTRAINT "change_requests_asset_id_tech_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_requests" ADD CONSTRAINT "change_requests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_requests" ADD CONSTRAINT "change_requests_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_windows" ADD CONSTRAINT "freeze_windows_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_windows" ADD CONSTRAINT "freeze_windows_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_cr_ws_code" ON "change_requests" USING btree ("workspace_id","code");--> statement-breakpoint
CREATE INDEX "idx_cr_ws_status_sched" ON "change_requests" USING btree ("workspace_id","status","scheduled_start","scheduled_end");--> statement-breakpoint
CREATE INDEX "idx_cr_asset_id" ON "change_requests" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "idx_cr_created_by" ON "change_requests" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_freeze_windows_ws_active" ON "freeze_windows" USING btree ("workspace_id","is_active","start_at","end_at");