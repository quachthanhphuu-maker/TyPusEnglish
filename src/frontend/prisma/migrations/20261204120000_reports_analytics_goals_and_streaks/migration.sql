-- CreateEnum
CREATE TYPE "ReportPeriodType" AS ENUM ('WEEKLY', 'MONTHLY', 'COURSE_SUMMARY');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "LearningGoalMetricType" AS ENUM (
    'AVERAGE_SCORE',
    'HOMEWORK_COMPLETION',
    'ATTENDANCE_RATE',
    'VOCABULARY_COUNT',
    'LEARNING_STREAK'
);

-- CreateEnum
CREATE TYPE "LearningGoalStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'MISSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ReportRecipientRole" AS ENUM ('STUDENT', 'PARENT');

-- CreateTable: learning_goals
CREATE TABLE "learning_goals" (
    "id" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "student_profile_id" TEXT,
    "created_by_user_id" TEXT NOT NULL,
    "created_by_role" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metric_type" "LearningGoalMetricType" NOT NULL,
    "target_value" DECIMAL(8,2) NOT NULL,
    "target_date" TIMESTAMP(3),
    "status" "LearningGoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable: study_activity_days
CREATE TABLE "study_activity_days" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "local_date" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "activity_count" INTEGER NOT NULL DEFAULT 1,
    "sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_activity_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable: reports
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "period_type" "ReportPeriodType" NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "current_version_number" INTEGER NOT NULL DEFAULT 0,
    "draft_metrics" JSONB NOT NULL,
    "strengths" TEXT,
    "areas_for_improvement" TEXT,
    "tutor_comments" TEXT NOT NULL,
    "recommended_next_goals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "published_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable: report_versions
CREATE TABLE "report_versions" (
    "id" TEXT NOT NULL,
    "report_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "snapshot_schema_version" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB NOT NULL,
    "published_by_user_id" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: report_recipients
CREATE TABLE "report_recipients" (
    "id" TEXT NOT NULL,
    "report_version_id" TEXT NOT NULL,
    "recipient_user_id" TEXT NOT NULL,
    "recipient_role" "ReportRecipientRole" NOT NULL,
    "delivered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "first_opened_at" TIMESTAMP(3),

    CONSTRAINT "report_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_goals_owner_user_id_status_created_at_idx" ON "learning_goals"("owner_user_id", "status", "created_at" DESC);
CREATE INDEX "learning_goals_student_profile_id_status_idx" ON "learning_goals"("student_profile_id", "status");

CREATE UNIQUE INDEX "study_activity_days_user_id_local_date_key" ON "study_activity_days"("user_id", "local_date");
CREATE INDEX "study_activity_days_user_id_local_date_idx" ON "study_activity_days"("user_id", "local_date" DESC);

CREATE UNIQUE INDEX "reports_enrollment_id_period_type_period_start_period_end_key" ON "reports"("enrollment_id", "period_type", "period_start", "period_end");
CREATE INDEX "reports_owner_tutor_id_status_updated_at_idx" ON "reports"("owner_tutor_id", "status", "updated_at" DESC);
CREATE INDEX "reports_class_id_period_type_idx" ON "reports"("class_id", "period_type");
CREATE INDEX "reports_student_profile_id_idx" ON "reports"("student_profile_id");

CREATE UNIQUE INDEX "report_versions_report_id_version_number_key" ON "report_versions"("report_id", "version_number");

CREATE UNIQUE INDEX "report_recipients_report_version_id_recipient_user_id_key" ON "report_recipients"("report_version_id", "recipient_user_id");
CREATE INDEX "report_recipients_recipient_user_id_delivered_at_idx" ON "report_recipients"("recipient_user_id", "delivered_at" DESC);

-- AddForeignKey
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "study_activity_days" ADD CONSTRAINT "study_activity_days_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reports" ADD CONSTRAINT "reports_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "report_recipients" ADD CONSTRAINT "report_recipients_report_version_id_fkey" FOREIGN KEY ("report_version_id") REFERENCES "report_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "report_recipients" ADD CONSTRAINT "report_recipients_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain-level CHECK constraints
ALTER TABLE "learning_goals"
    ADD CONSTRAINT "learning_goals_target_value_check"
    CHECK ("target_value" > 0),
    ADD CONSTRAINT "learning_goals_created_by_role_check"
    CHECK ("created_by_role" IN ('TUTOR', 'STUDENT'));

ALTER TABLE "study_activity_days"
    ADD CONSTRAINT "study_activity_days_activity_count_check"
    CHECK ("activity_count" >= 1);

ALTER TABLE "reports"
    ADD CONSTRAINT "reports_period_window_check"
    CHECK ("period_end" >= "period_start"),
    ADD CONSTRAINT "reports_current_version_number_check"
    CHECK ("current_version_number" >= 0);

ALTER TABLE "report_versions"
    ADD CONSTRAINT "report_versions_version_number_check"
    CHECK ("version_number" >= 1),
    ADD CONSTRAINT "report_versions_snapshot_schema_version_check"
    CHECK ("snapshot_schema_version" >= 1);

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Execute inside an explicit maintenance transaction after exporting report_versions snapshots
-- if regulatory/academic retention holds apply:
--
-- Step 1: Export published immutable report snapshots:
--   SELECT r."id" AS "report_id", r."enrollment_id", rv."version_number", rv."snapshot", rv."published_at"
--   FROM "reports" r
--   JOIN "report_versions" rv ON rv."report_id" = r."id";
--
-- Step 2: Drop Module 06 tables in reverse foreign-key dependency order:
--   BEGIN;
--   DROP TABLE IF EXISTS "report_recipients";
--   DROP TABLE IF EXISTS "report_versions";
--   DROP TABLE IF EXISTS "reports";
--   DROP TABLE IF EXISTS "study_activity_days";
--   DROP TABLE IF EXISTS "learning_goals";
--
-- Step 3: Drop Module 06 enum types:
--   DROP TYPE IF EXISTS "ReportRecipientRole";
--   DROP TYPE IF EXISTS "LearningGoalStatus";
--   DROP TYPE IF EXISTS "LearningGoalMetricType";
--   DROP TYPE IF EXISTS "ReportStatus";
--   DROP TYPE IF EXISTS "ReportPeriodType";
--   COMMIT;
