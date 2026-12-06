CREATE TABLE "access_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"cr_id" uuid,
	"grant_type" varchar(24) NOT NULL,
	"scope" varchar(24) NOT NULL,
	"status" varchar(24) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"break_glass_reason" text,
	"post_hoc_review_due_at" timestamp with time zone,
	"post_hoc_reviewed_by" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_grants_type" CHECK ("access_grants"."grant_type" IN ('CR_BOUND','BREAK_GLASS')),
	CONSTRAINT "chk_grants_scope" CHECK ("access_grants"."scope" IN ('READ_ONLY','DEPLOY','DB_WRITE','ADMIN')),
	CONSTRAINT "chk_grants_status" CHECK ("access_grants"."status" IN ('SCHEDULED','ACTIVE','REVOKED','EXPIRED')),
	CONSTRAINT "chk_grants_window" CHECK ("access_grants"."expires_at" > "access_grants"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_asset_id_tech_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."tech_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_cr_id_change_requests_id_fk" FOREIGN KEY ("cr_id") REFERENCES "public"."change_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_post_hoc_reviewed_by_users_id_fk" FOREIGN KEY ("post_hoc_reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_grants_ws_user_status" ON "access_grants" USING btree ("workspace_id","user_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "idx_grants_cr_id" ON "access_grants" USING btree ("cr_id");--> statement-breakpoint
CREATE INDEX "idx_grants_asset_id" ON "access_grants" USING btree ("asset_id");