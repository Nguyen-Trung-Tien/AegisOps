CREATE TABLE "focus_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(24) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"daily_interrupt_quota" integer DEFAULT 2 NOT NULL,
	"used_interrupts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_focus_sessions_status" CHECK ("focus_sessions"."status" IN ('IN_FLOW','AVAILABLE')),
	CONSTRAINT "chk_focus_sessions_quota" CHECK ("focus_sessions"."daily_interrupt_quota" >= 0 AND "focus_sessions"."used_interrupts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "interrupt_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"target_user_id" uuid NOT NULL,
	"priority" varchar(16) NOT NULL,
	"title" varchar(200) NOT NULL,
	"context_url" text,
	"is_override" boolean DEFAULT false NOT NULL,
	"status" varchar(24) NOT NULL,
	"abuse_flagged" boolean DEFAULT false NOT NULL,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_interrupt_requests_priority" CHECK ("interrupt_requests"."priority" IN ('LOW','MEDIUM','HIGH','CRITICAL')),
	CONSTRAINT "chk_interrupt_requests_status" CHECK ("interrupt_requests"."status" IN ('QUEUED_FOR_DIGEST','DELIVERED','ACKNOWLEDGED','RESOLVED')),
	CONSTRAINT "chk_interrupt_requests_sender_target" CHECK ("interrupt_requests"."sender_id" <> "interrupt_requests"."target_user_id")
);
--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interrupt_requests" ADD CONSTRAINT "interrupt_requests_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interrupt_requests" ADD CONSTRAINT "interrupt_requests_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interrupt_requests" ADD CONSTRAINT "interrupt_requests_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_focus_sessions_ws_user_status" ON "focus_sessions" USING btree ("workspace_id","user_id","status");--> statement-breakpoint
CREATE INDEX "idx_interrupts_target_status" ON "interrupt_requests" USING btree ("workspace_id","target_user_id","status");--> statement-breakpoint
CREATE INDEX "idx_interrupts_sender_created" ON "interrupt_requests" USING btree ("workspace_id","sender_id","created_at");