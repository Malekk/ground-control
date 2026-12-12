CREATE TYPE "public"."event_actor_type" AS ENUM('human', 'agent', 'system');--> statement-breakpoint
CREATE TYPE "public"."llm_provider" AS ENUM('anthropic', 'openai', 'deepseek');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('active', 'paused');--> statement-breakpoint
CREATE TYPE "public"."risk_level" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "actor_type" "event_actor_type" DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "actor_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "default_branch" text DEFAULT 'main' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "status" "project_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "llm_provider" "llm_provider" DEFAULT 'anthropic' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "llm_model" text DEFAULT 'claude-opus-5-5' NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "attempt" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "input_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "output_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "cost_micro_usd" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "pull_request_url" text;--> statement-breakpoint
ALTER TABLE "specs" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "risk" "risk_level" DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "acceptance_criteria" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "depends_on" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "files" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "plan_key" text;--> statement-breakpoint
ALTER TABLE "specs" ADD CONSTRAINT "specs_project_version_key" UNIQUE("project_id","version");--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_spec_plan_key_key" UNIQUE("spec_id","plan_key");--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_attempt_positive" CHECK ("runs"."attempt" >= 1);--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_usage_non_negative" CHECK ("runs"."input_tokens" >= 0 and "runs"."output_tokens" >= 0 and "runs"."cost_micro_usd" >= 0);