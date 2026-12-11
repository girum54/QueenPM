CREATE TYPE "public"."task_event_source" AS ENUM('github', 'web', 'ci');--> statement-breakpoint
ALTER TYPE "public"."column" ADD VALUE IF NOT EXISTS 'review' BEFORE 'staging';--> statement-breakpoint
CREATE TABLE "task_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"sprint_id" uuid,
	"task_id" uuid,
	"source" "task_event_source" NOT NULL,
	"before" text DEFAULT '' NOT NULL,
	"emphasis" text NOT NULL,
	"after" text DEFAULT '' NOT NULL,
	"detail" text,
	"is_problem" boolean DEFAULT false NOT NULL,
	"happened_at" timestamp NOT NULL,
	"external_key" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "task_events_external_key_unique" UNIQUE("external_key")
);
--> statement-breakpoint
CREATE TABLE "update_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"repo" text NOT NULL,
	"scanned_from" timestamp,
	"scanned_until" timestamp NOT NULL,
	"file_name" text,
	"summary" text,
	"task_changes" integer DEFAULT 0 NOT NULL,
	"events_added" integer DEFAULT 0 NOT NULL,
	"applied_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "deliverable_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "points" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "branch" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_number" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_title" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_url" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_target" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_summary" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_added" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "pr_removed" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "blocked_reason" text;--> statement-breakpoint
ALTER TABLE "task_events" ADD CONSTRAINT "task_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_events" ADD CONSTRAINT "task_events_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_events" ADD CONSTRAINT "task_events_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "update_runs" ADD CONSTRAINT "update_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "tasks" ADD CONSTRAINT "tasks_deliverable_id_sprint_deliverables_id_fk" FOREIGN KEY ("deliverable_id") REFERENCES "public"."sprint_deliverables"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_project_code_idx" ON "tasks" USING btree ("project_id","code");