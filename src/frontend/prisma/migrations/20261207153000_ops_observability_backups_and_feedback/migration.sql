-- Module 11: Production Readiness, Operations, Backups, Observability & User Feedback
-- Forward-only migration matching prisma/schema.prisma

-- 1. Create Enums
CREATE TYPE "DatabaseBackupKind" AS ENUM ('SCHEDULED', 'MANUAL_SNAPSHOT');
CREATE TYPE "AppErrorSource" AS ENUM ('FRONTEND', 'BACKEND', 'API_ROUTE', 'CRON');
CREATE TYPE "AppErrorSeverity" AS ENUM ('INFO', 'WARN', 'ERROR', 'CRITICAL');
CREATE TYPE "FeedbackCategory" AS ENUM (
  'BUG_REPORT',
  'FEATURE_REQUEST',
  'UX_FEEDBACK',
  'CONTENT_ISSUE'
);
CREATE TYPE "FeedbackStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED');

-- 2. DatabaseBackupRecord (11-001, 11-002)
CREATE TABLE "database_backup_records" (
  "id" TEXT NOT NULL,
  "backup_label" TEXT NOT NULL,
  "backup_kind" "DatabaseBackupKind" NOT NULL DEFAULT 'MANUAL_SNAPSHOT',
  "schema_migrations_count" INTEGER NOT NULL,
  "table_row_counts_snapshot" JSONB NOT NULL,
  "checksum_sha256" TEXT NOT NULL,
  "restore_verified" BOOLEAN NOT NULL DEFAULT false,
  "restore_verified_at" TIMESTAMP(3),
  "restore_verification_notes" TEXT,
  "triggered_by_user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "database_backup_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "database_backup_records_migrations_count_check" CHECK ("schema_migrations_count" >= 0),
  CONSTRAINT "database_backup_records_checksum_len_check" CHECK (char_length("checksum_sha256") >= 32)
);

CREATE INDEX "database_backup_records_created_at_idx" ON "database_backup_records"("created_at" DESC);
CREATE INDEX "database_backup_records_restore_verified_created_at_idx" ON "database_backup_records"("restore_verified", "created_at" DESC);

-- 3. AppErrorLog (11-003)
CREATE TABLE "app_error_logs" (
  "id" TEXT NOT NULL,
  "source" "AppErrorSource" NOT NULL DEFAULT 'BACKEND',
  "severity" "AppErrorSeverity" NOT NULL DEFAULT 'ERROR',
  "error_code" TEXT NOT NULL,
  "sanitized_message" TEXT NOT NULL,
  "route_path" TEXT,
  "actor_role" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "app_error_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "app_error_logs_error_code_non_empty_check" CHECK (char_length(trim("error_code")) > 0)
);

CREATE INDEX "app_error_logs_created_at_idx" ON "app_error_logs"("created_at" DESC);
CREATE INDEX "app_error_logs_source_severity_created_at_idx" ON "app_error_logs"("source", "severity", "created_at" DESC);

-- 4. ApiPerformanceSample (11-005)
CREATE TABLE "api_performance_samples" (
  "id" TEXT NOT NULL,
  "route_or_operation" TEXT NOT NULL,
  "duration_ms" INTEGER NOT NULL,
  "status_code" INTEGER NOT NULL,
  "is_error" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "api_performance_samples_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "api_performance_samples_duration_check" CHECK ("duration_ms" >= 0),
  CONSTRAINT "api_performance_samples_status_code_check" CHECK ("status_code" >= 100 AND "status_code" <= 599)
);

CREATE INDEX "api_performance_samples_route_or_operation_created_at_idx" ON "api_performance_samples"("route_or_operation", "created_at" DESC);
CREATE INDEX "api_performance_samples_created_at_idx" ON "api_performance_samples"("created_at" DESC);

-- 5. UserFeedbackReport (11-013)
CREATE TABLE "user_feedback_reports" (
  "id" TEXT NOT NULL,
  "reporter_user_id" TEXT NOT NULL,
  "reporter_name" TEXT NOT NULL,
  "reporter_role" TEXT NOT NULL,
  "category" "FeedbackCategory" NOT NULL DEFAULT 'BUG_REPORT',
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "page_path" TEXT,
  "status" "FeedbackStatus" NOT NULL DEFAULT 'OPEN',
  "resolution_note" TEXT,
  "resolved_by_user_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_feedback_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_feedback_reports_title_non_empty_check" CHECK (char_length(trim("title")) > 0)
);

CREATE INDEX "user_feedback_reports_reporter_user_id_created_at_idx" ON "user_feedback_reports"("reporter_user_id", "created_at" DESC);
CREATE INDEX "user_feedback_reports_status_created_at_idx" ON "user_feedback_reports"("status", "created_at" DESC);

-- === ROLLBACK / RECOVERY STRATEGY ===
-- This migration only adds standalone operational tables and enums with no destructive
-- mutations to existing domain tables. To roll back safely in a non-production or
-- emergency recovery window (after taking a pg_dump snapshot):
--   1. DROP TABLE IF EXISTS "user_feedback_reports";
--   2. DROP TABLE IF EXISTS "api_performance_samples";
--   3. DROP TABLE IF EXISTS "app_error_logs";
--   4. DROP TABLE IF EXISTS "database_backup_records";
--   5. DROP TYPE IF EXISTS "FeedbackStatus";
--   6. DROP TYPE IF EXISTS "FeedbackCategory";
--   7. DROP TYPE IF EXISTS "AppErrorSeverity";
--   8. DROP TYPE IF EXISTS "AppErrorSource";
--   9. DROP TYPE IF EXISTS "DatabaseBackupKind";
--   10. Record rollback via `prisma migrate resolve --rolled-back 20261207153000_ops_observability_backups_and_feedback`.
