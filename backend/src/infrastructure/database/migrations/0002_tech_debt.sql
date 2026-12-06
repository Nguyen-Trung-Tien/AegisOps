CREATE TABLE "debt_interest_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"debt_entry_id" uuid NOT NULL,
	"week_index" integer NOT NULL,
	"previous_hours" numeric(10, 2) NOT NULL,
	"interest_added" numeric(10, 2) NOT NULL,
	"new_total_hours" numeric(10, 2) NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tech_debt_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text NOT NULL,
	"pr_url" text NOT NULL,
	"principal_hours" numeric(10, 2) NOT NULL,
	"weekly_interest_rate" numeric(5, 4) NOT NULL,
	"accrued_hours" numeric(10, 2) NOT NULL,
	"status" varchar(24) DEFAULT 'OPEN' NOT NULL,
	"created_by" uuid NOT NULL,
	"approved_payoff_by" uuid,
	"refactor_pr_url" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_debt_principal_positive" CHECK ("tech_debt_entries"."principal_hours" > 0),
	CONSTRAINT "chk_debt_rate_non_negative" CHECK ("tech_debt_entries"."weekly_interest_rate" >= 0),
	CONSTRAINT "chk_debt_status" CHECK ("tech_debt_entries"."status" IN ('OPEN','PAYING_OFF','PAID','WAIVED'))
);
--> statement-breakpoint
ALTER TABLE "debt_interest_logs" ADD CONSTRAINT "debt_interest_logs_debt_entry_id_tech_debt_entries_id_fk" FOREIGN KEY ("debt_entry_id") REFERENCES "public"."tech_debt_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_debt_entries" ADD CONSTRAINT "tech_debt_entries_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_debt_entries" ADD CONSTRAINT "tech_debt_entries_asset_id_tech_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_debt_entries" ADD CONSTRAINT "tech_debt_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tech_debt_entries" ADD CONSTRAINT "tech_debt_entries_approved_payoff_by_users_id_fk" FOREIGN KEY ("approved_payoff_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_debt_interest_week" ON "debt_interest_logs" USING btree ("debt_entry_id","week_index");--> statement-breakpoint
CREATE INDEX "idx_debt_entries_ws_asset_status" ON "tech_debt_entries" USING btree ("workspace_id","asset_id","status");--> statement-breakpoint
CREATE INDEX "idx_debt_entries_created_by" ON "tech_debt_entries" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_debt_entries_approved_by" ON "tech_debt_entries" USING btree ("approved_payoff_by");