-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM (
    'MCQ_SINGLE',
    'MCQ_MULTIPLE',
    'FILL_BLANK',
    'MATCHING',
    'ORDERING',
    'TRUE_FALSE',
    'WRITING',
    'LISTENING',
    'SPEAKING',
    'READING_COMPREHENSION',
    'FLASHCARD'
);

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AssignmentTargetScope" AS ENUM ('CLASS', 'INDIVIDUAL_STUDENTS');

-- CreateEnum
CREATE TYPE "LateSubmissionPolicy" AS ENUM ('ALLOW_LATE', 'REJECT_LATE');

-- CreateEnum
CREATE TYPE "SubmissionSource" AS ENUM ('STUDENT', 'TUTOR');

-- CreateEnum
CREATE TYPE "SubmissionTimingStatus" AS ENUM ('NOT_SUBMITTED', 'ON_TIME', 'LATE');

-- CreateEnum
CREATE TYPE "GradingStatus" AS ENUM (
    'UNGRADED',
    'AUTO_GRADED',
    'PARTIALLY_GRADED',
    'GRADED',
    'RETURNED_FOR_REVISION'
);

-- AlterTable: Extend attachments for AssignmentVersion and Submission ownership
ALTER TABLE "attachments"
    ADD COLUMN "assignment_version_id" TEXT,
    ADD COLUMN "submission_id" TEXT;

-- CreateTable: assessment_upload_stagings
CREATE TABLE "assessment_upload_stagings" (
    "id" TEXT NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "object_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "detected_mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" TEXT NOT NULL,
    "status" "AttachmentScanStatus" NOT NULL DEFAULT 'VERIFIED',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_upload_stagings_pkey" PRIMARY KEY ("id")
);

-- CreateTable: idempotency_records
CREATE TABLE "idempotency_records" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "result_ref" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable: exams
CREATE TABLE "exams" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
    "grade_level" TEXT NOT NULL DEFAULT 'ALL',
    "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ExamStatus" NOT NULL DEFAULT 'ACTIVE',
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable: exam_questions
CREATE TABLE "exam_questions" (
    "id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "question_type" "QuestionType" NOT NULL,
    "prompt" TEXT NOT NULL,
    "points" DECIMAL(8,2) NOT NULL,
    "explanation" TEXT,
    "rubric" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: question_options
CREATE TABLE "question_options" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "image_url" TEXT,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "question_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable: assignments
CREATE TABLE "assignments" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "source_exam_id" TEXT,
    "current_version_id" TEXT,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "target_scope" "AssignmentTargetScope" NOT NULL DEFAULT 'CLASS',
    "open_at" TIMESTAMP(3),
    "due_at" TIMESTAMP(3) NOT NULL,
    "scheduled_publish_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "late_policy" "LateSubmissionPolicy" NOT NULL DEFAULT 'ALLOW_LATE',
    "allow_resubmission" BOOLEAN NOT NULL DEFAULT false,
    "max_points_override" DECIMAL(8,2),
    "draft_questions" JSONB,
    "draft_attachment_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "draft_material_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "grades_published_at" TIMESTAMP(3),
    "publish_answer_key" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: assignment_versions
CREATE TABLE "assignment_versions" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "questions_snapshot" JSONB NOT NULL,
    "attached_material_snapshots" JSONB NOT NULL,
    "total_points" DECIMAL(8,2) NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignment_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: assignment_targets
CREATE TABLE "assignment_targets" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignment_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable: assignment_extensions
CREATE TABLE "assignment_extensions" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "extended_due_at" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "granted_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assignment_extensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: submissions
CREATE TABLE "submissions" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "version_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "is_latest" BOOLEAN NOT NULL DEFAULT true,
    "source" "SubmissionSource" NOT NULL,
    "entered_by_user_id" TEXT NOT NULL,
    "timing_status" "SubmissionTimingStatus" NOT NULL,
    "grading_status" "GradingStatus" NOT NULL DEFAULT 'UNGRADED',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submission_note" TEXT,
    "total_score" DECIMAL(8,2),
    "max_points" DECIMAL(8,2) NOT NULL,
    "overall_feedback" TEXT,
    "graded_at" TIMESTAMP(3),
    "graded_by_id" TEXT,
    "grade_published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: submission_answers
CREATE TABLE "submission_answers" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "answer_payload" JSONB NOT NULL,
    "is_correct" BOOLEAN,
    "auto_graded" BOOLEAN NOT NULL DEFAULT false,
    "awarded_score" DECIMAL(8,2),
    "max_points" DECIMAL(8,2) NOT NULL,
    "feedback" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "submission_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attachments_assignment_version_id_idx" ON "attachments"("assignment_version_id");
CREATE INDEX "attachments_submission_id_idx" ON "attachments"("submission_id");

CREATE UNIQUE INDEX "assessment_upload_stagings_object_key_key" ON "assessment_upload_stagings"("object_key");
CREATE INDEX "assessment_upload_stagings_uploaded_by_id_created_at_idx" ON "assessment_upload_stagings"("uploaded_by_id", "created_at" DESC);
CREATE INDEX "assessment_upload_stagings_expires_at_idx" ON "assessment_upload_stagings"("expires_at");

CREATE UNIQUE INDEX "idempotency_records_actor_user_id_operation_idempotency_key_key" ON "idempotency_records"("actor_user_id", "operation", "idempotency_key");
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");

CREATE INDEX "exams_owner_tutor_id_status_created_at_idx" ON "exams"("owner_tutor_id", "status", "created_at" DESC);
CREATE INDEX "exams_owner_tutor_id_subject_code_proficiency_level_idx" ON "exams"("owner_tutor_id", "subject_code", "proficiency_level");

CREATE UNIQUE INDEX "exam_questions_exam_id_position_key" ON "exam_questions"("exam_id", "position");
CREATE INDEX "exam_questions_exam_id_idx" ON "exam_questions"("exam_id");

CREATE UNIQUE INDEX "question_options_question_id_position_key" ON "question_options"("question_id", "position");

CREATE UNIQUE INDEX "assignments_current_version_id_key" ON "assignments"("current_version_id");
CREATE INDEX "assignments_owner_tutor_id_status_due_at_idx" ON "assignments"("owner_tutor_id", "status", "due_at" ASC);
CREATE INDEX "assignments_class_id_status_due_at_idx" ON "assignments"("class_id", "status", "due_at" ASC);
CREATE INDEX "assignments_status_scheduled_publish_at_idx" ON "assignments"("status", "scheduled_publish_at");

CREATE UNIQUE INDEX "assignment_versions_assignment_id_version_number_key" ON "assignment_versions"("assignment_id", "version_number");

CREATE UNIQUE INDEX "assignment_targets_assignment_id_student_profile_id_key" ON "assignment_targets"("assignment_id", "student_profile_id");
CREATE INDEX "assignment_targets_student_profile_id_idx" ON "assignment_targets"("student_profile_id");

CREATE UNIQUE INDEX "assignment_extensions_assignment_id_student_profile_id_key" ON "assignment_extensions"("assignment_id", "student_profile_id");
CREATE INDEX "assignment_extensions_student_profile_id_idx" ON "assignment_extensions"("student_profile_id");

CREATE UNIQUE INDEX "submissions_assignment_id_enrollment_id_attempt_number_key" ON "submissions"("assignment_id", "enrollment_id", "attempt_number");
CREATE INDEX "submissions_assignment_id_enrollment_id_is_latest_idx" ON "submissions"("assignment_id", "enrollment_id", "is_latest");
CREATE INDEX "submissions_student_profile_id_submitted_at_idx" ON "submissions"("student_profile_id", "submitted_at" DESC);

CREATE UNIQUE INDEX "submission_answers_submission_id_question_id_key" ON "submission_answers"("submission_id", "question_id");
CREATE INDEX "submission_answers_submission_id_idx" ON "submission_answers"("submission_id");

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_assignment_version_id_fkey" FOREIGN KEY ("assignment_version_id") REFERENCES "assignment_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "assessment_upload_stagings" ADD CONSTRAINT "assessment_upload_stagings_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exams" ADD CONSTRAINT "exams_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "question_options" ADD CONSTRAINT "question_options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "assignments" ADD CONSTRAINT "assignments_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_source_exam_id_fkey" FOREIGN KEY ("source_exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "assignment_versions" ADD CONSTRAINT "assignment_versions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "assignment_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "assignment_extensions" ADD CONSTRAINT "assignment_extensions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_extensions" ADD CONSTRAINT "assignment_extensions_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignment_extensions" ADD CONSTRAINT "assignment_extensions_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "submissions" ADD CONSTRAINT "submissions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "assignment_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_entered_by_user_id_fkey" FOREIGN KEY ("entered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_graded_by_id_fkey" FOREIGN KEY ("graded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "submission_answers" ADD CONSTRAINT "submission_answers_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Update single-owner attachment invariant per docs/DATABASE.md
ALTER TABLE "attachments" DROP CONSTRAINT "attachments_owner_scope_check";
ALTER TABLE "attachments"
    ADD CONSTRAINT "attachments_owner_scope_check"
    CHECK (num_nonnulls("material_id", "assignment_version_id", "submission_id") = 1);

-- Domain-level CHECK constraints
ALTER TABLE "assessment_upload_stagings"
    ADD CONSTRAINT "assessment_upload_stagings_size_bytes_check"
    CHECK ("size_bytes" > 0),
    ADD CONSTRAINT "assessment_upload_stagings_purpose_check"
    CHECK ("purpose" IN ('ASSIGNMENT', 'SUBMISSION', 'SPEAKING'));

ALTER TABLE "exam_questions"
    ADD CONSTRAINT "exam_questions_position_check"
    CHECK ("position" >= 0),
    ADD CONSTRAINT "exam_questions_points_check"
    CHECK ("points" >= 0);

ALTER TABLE "question_options"
    ADD CONSTRAINT "question_options_position_check"
    CHECK ("position" >= 0);

ALTER TABLE "assignments"
    ADD CONSTRAINT "assignments_max_points_override_check"
    CHECK ("max_points_override" IS NULL OR "max_points_override" >= 0),
    ADD CONSTRAINT "assignments_open_before_due_check"
    CHECK ("open_at" IS NULL OR "open_at" <= "due_at");

ALTER TABLE "assignment_versions"
    ADD CONSTRAINT "assignment_versions_version_number_check"
    CHECK ("version_number" >= 1),
    ADD CONSTRAINT "assignment_versions_total_points_check"
    CHECK ("total_points" >= 0);

ALTER TABLE "submissions"
    ADD CONSTRAINT "submissions_attempt_number_check"
    CHECK ("attempt_number" >= 1),
    ADD CONSTRAINT "submissions_timing_status_check"
    CHECK ("timing_status" IN ('ON_TIME', 'LATE')),
    ADD CONSTRAINT "submissions_max_points_check"
    CHECK ("max_points" >= 0),
    ADD CONSTRAINT "submissions_total_score_check"
    CHECK ("total_score" IS NULL OR ("total_score" >= 0 AND "total_score" <= "max_points"));

ALTER TABLE "submission_answers"
    ADD CONSTRAINT "submission_answers_max_points_check"
    CHECK ("max_points" >= 0),
    ADD CONSTRAINT "submission_answers_awarded_score_check"
    CHECK ("awarded_score" IS NULL OR ("awarded_score" >= 0 AND "awarded_score" <= "max_points"));

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Execute inside an explicit maintenance transaction AFTER exporting private-storage object keys
-- belonging to assignment versions, submissions, or staging uploads so objects can be reconciled:
--
-- Step 1: Export stored object keys for out-of-band storage cleanup:
--   SELECT "id", "object_key", "assignment_version_id", "submission_id"
--   FROM "attachments"
--   WHERE "assignment_version_id" IS NOT NULL OR "submission_id" IS NOT NULL;
--   SELECT "id", "object_key", "purpose" FROM "assessment_upload_stagings";
--
-- Step 2: Remove assessment-owned attachment rows and restore Wave 1 attachment CHECK constraint:
--   BEGIN;
--   DELETE FROM "attachments" WHERE "assignment_version_id" IS NOT NULL OR "submission_id" IS NOT NULL;
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_submission_id_fkey";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_assignment_version_id_fkey";
--   DROP INDEX IF EXISTS "attachments_submission_id_idx";
--   DROP INDEX IF EXISTS "attachments_assignment_version_id_idx";
--   ALTER TABLE "attachments" DROP COLUMN IF EXISTS "submission_id";
--   ALTER TABLE "attachments" DROP COLUMN IF EXISTS "assignment_version_id";
--   ALTER TABLE "attachments" ADD CONSTRAINT "attachments_owner_scope_check" CHECK (num_nonnulls("material_id") = 1);
--
-- Step 3: Drop Module 04 tables in dependency order and enum types:
--   ALTER TABLE "assignments" DROP CONSTRAINT IF EXISTS "assignments_current_version_id_fkey";
--   DROP TABLE IF EXISTS "submission_answers";
--   DROP TABLE IF EXISTS "submissions";
--   DROP TABLE IF EXISTS "assignment_extensions";
--   DROP TABLE IF EXISTS "assignment_targets";
--   DROP TABLE IF EXISTS "assignment_versions";
--   DROP TABLE IF EXISTS "assignments";
--   DROP TABLE IF EXISTS "question_options";
--   DROP TABLE IF EXISTS "exam_questions";
--   DROP TABLE IF EXISTS "exams";
--   DROP TABLE IF EXISTS "idempotency_records";
--   DROP TABLE IF EXISTS "assessment_upload_stagings";
--   DROP TYPE IF EXISTS "GradingStatus";
--   DROP TYPE IF EXISTS "SubmissionTimingStatus";
--   DROP TYPE IF EXISTS "SubmissionSource";
--   DROP TYPE IF EXISTS "LateSubmissionPolicy";
--   DROP TYPE IF EXISTS "AssignmentTargetScope";
--   DROP TYPE IF EXISTS "AssignmentStatus";
--   DROP TYPE IF EXISTS "QuestionType";
--   DROP TYPE IF EXISTS "ExamStatus";
--   COMMIT;
