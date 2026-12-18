-- CreateEnum
CREATE TYPE "LessonOccurrenceType" AS ENUM ('SINGLE', 'RECURRING', 'MAKEUP');

-- CreateEnum
CREATE TYPE "LessonDeliveryMode" AS ENUM ('OFFLINE', 'ONLINE');

-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'POSTPONED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateEnum
CREATE TYPE "RescheduleRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OutboxEventStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');

-- CreateTable: outbox_events
CREATE TABLE "outbox_events" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable: tutor_holidays
CREATE TABLE "tutor_holidays" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "start_date" TEXT NOT NULL,
    "end_date" TEXT NOT NULL,
    "is_recurring_yearly" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tutor_holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable: lesson_series
CREATE TABLE "lesson_series" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "days_of_week" INTEGER[] NOT NULL,
    "start_time_local" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "series_start_date" TEXT NOT NULL,
    "series_end_date" TEXT NOT NULL,
    "delivery_mode" "LessonDeliveryMode" NOT NULL,
    "location_text" TEXT,
    "meeting_url" TEXT,
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "generated_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_holiday_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable: lessons
CREATE TABLE "lessons" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "series_id" TEXT,
    "occurrence_type" "LessonOccurrenceType" NOT NULL DEFAULT 'SINGLE',
    "makeup_for_lesson_id" TEXT,
    "title" TEXT NOT NULL,
    "scheduled_start_at" TIMESTAMP(3) NOT NULL,
    "scheduled_end_at" TIMESTAMP(3) NOT NULL,
    "actual_started_at" TIMESTAMP(3),
    "actual_ended_at" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "status" "LessonStatus" NOT NULL DEFAULT 'SCHEDULED',
    "status_reason" TEXT,
    "delivery_mode" "LessonDeliveryMode" NOT NULL,
    "location_text" TEXT,
    "meeting_url" TEXT,
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "planned_content" TEXT,
    "taught_summary" TEXT,
    "topics_to_review" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lesson_plan_id" TEXT,
    "attached_material_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "linked_assignment_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable: private_lesson_notes
CREATE TABLE "private_lesson_notes" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "content" TEXT,
    "follow_up" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "private_lesson_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: attendances
CREATE TABLE "attendances" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "late_minutes" INTEGER,
    "reason" TEXT,
    "absence_alert_queued_at" TIMESTAMP(3),
    "recorded_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable: attendance_histories
CREATE TABLE "attendance_histories" (
    "id" TEXT NOT NULL,
    "attendance_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "previous_status" "AttendanceStatus",
    "new_status" "AttendanceStatus" NOT NULL,
    "previous_reason" TEXT,
    "new_reason" TEXT,
    "changed_by_user_id" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable: parent_lesson_feedbacks
CREATE TABLE "parent_lesson_feedbacks" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "comprehension_rating" INTEGER,
    "comprehension_notes" TEXT,
    "participation_rating" INTEGER,
    "attitude_notes" TEXT,
    "individual_topics_to_review" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "parent_summary_note" TEXT,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parent_lesson_feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable: lesson_reschedule_requests
CREATE TABLE "lesson_reschedule_requests" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "requested_by_user_id" TEXT NOT NULL,
    "student_profile_id" TEXT,
    "proposed_start_at" TIMESTAMP(3) NOT NULL,
    "proposed_end_at" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RescheduleRequestStatus" NOT NULL DEFAULT 'PENDING',
    "tutor_response_note" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_reschedule_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_events_status_created_at_idx" ON "outbox_events"("status", "created_at");
CREATE INDEX "outbox_events_aggregate_type_aggregate_id_idx" ON "outbox_events"("aggregate_type", "aggregate_id");

CREATE INDEX "tutor_holidays_owner_tutor_id_start_date_end_date_idx" ON "tutor_holidays"("owner_tutor_id", "start_date", "end_date");

CREATE INDEX "lesson_series_owner_tutor_id_class_id_is_active_idx" ON "lesson_series"("owner_tutor_id", "class_id", "is_active");

CREATE INDEX "lessons_owner_tutor_id_scheduled_start_at_scheduled_end_at_idx" ON "lessons"("owner_tutor_id", "scheduled_start_at", "scheduled_end_at");
CREATE INDEX "lessons_class_id_scheduled_start_at_idx" ON "lessons"("class_id", "scheduled_start_at");
CREATE INDEX "lessons_series_id_idx" ON "lessons"("series_id");

CREATE UNIQUE INDEX "private_lesson_notes_lesson_id_key" ON "private_lesson_notes"("lesson_id");
CREATE INDEX "private_lesson_notes_owner_tutor_id_idx" ON "private_lesson_notes"("owner_tutor_id");

CREATE UNIQUE INDEX "attendances_lesson_id_enrollment_id_key" ON "attendances"("lesson_id", "enrollment_id");
CREATE INDEX "attendances_enrollment_id_status_idx" ON "attendances"("enrollment_id", "status");
CREATE INDEX "attendances_student_profile_id_status_idx" ON "attendances"("student_profile_id", "status");

CREATE INDEX "attendance_histories_attendance_id_changed_at_idx" ON "attendance_histories"("attendance_id", "changed_at" DESC);
CREATE INDEX "attendance_histories_lesson_id_changed_at_idx" ON "attendance_histories"("lesson_id", "changed_at" DESC);

CREATE UNIQUE INDEX "parent_lesson_feedbacks_lesson_id_enrollment_id_key" ON "parent_lesson_feedbacks"("lesson_id", "enrollment_id");
CREATE INDEX "parent_lesson_feedbacks_enrollment_id_is_published_idx" ON "parent_lesson_feedbacks"("enrollment_id", "is_published");

CREATE INDEX "lesson_reschedule_requests_owner_tutor_id_status_created_at_idx" ON "lesson_reschedule_requests"("owner_tutor_id", "status", "created_at" DESC);
CREATE INDEX "lesson_reschedule_requests_lesson_id_status_idx" ON "lesson_reschedule_requests"("lesson_id", "status");

-- AddForeignKey
ALTER TABLE "tutor_holidays" ADD CONSTRAINT "tutor_holidays_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lesson_series" ADD CONSTRAINT "lesson_series_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_series" ADD CONSTRAINT "lesson_series_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lessons" ADD CONSTRAINT "lessons_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "lesson_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_makeup_for_lesson_id_fkey" FOREIGN KEY ("makeup_for_lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "private_lesson_notes" ADD CONSTRAINT "private_lesson_notes_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "private_lesson_notes" ADD CONSTRAINT "private_lesson_notes_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attendances" ADD CONSTRAINT "attendances_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendance_histories" ADD CONSTRAINT "attendance_histories_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_histories" ADD CONSTRAINT "attendance_histories_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_histories" ADD CONSTRAINT "attendance_histories_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_histories" ADD CONSTRAINT "attendance_histories_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "parent_lesson_feedbacks" ADD CONSTRAINT "parent_lesson_feedbacks_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "parent_lesson_feedbacks" ADD CONSTRAINT "parent_lesson_feedbacks_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "parent_lesson_feedbacks" ADD CONSTRAINT "parent_lesson_feedbacks_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "lesson_reschedule_requests" ADD CONSTRAINT "lesson_reschedule_requests_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_reschedule_requests" ADD CONSTRAINT "lesson_reschedule_requests_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_reschedule_requests" ADD CONSTRAINT "lesson_reschedule_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_reschedule_requests" ADD CONSTRAINT "lesson_reschedule_requests_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lesson_reschedule_requests" ADD CONSTRAINT "lesson_reschedule_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain-level CHECK constraints
ALTER TABLE "outbox_events"
    ADD CONSTRAINT "outbox_events_attempts_check"
    CHECK ("attempts" >= 0);

ALTER TABLE "tutor_holidays"
    ADD CONSTRAINT "tutor_holidays_date_range_check"
    CHECK ("end_date" >= "start_date");

ALTER TABLE "lesson_series"
    ADD CONSTRAINT "lesson_series_duration_check"
    CHECK ("duration_minutes" >= 15 AND "duration_minutes" <= 480),
    ADD CONSTRAINT "lesson_series_date_range_check"
    CHECK ("series_end_date" >= "series_start_date"),
    ADD CONSTRAINT "lesson_series_counts_check"
    CHECK ("generated_count" >= 0 AND "skipped_holiday_count" >= 0);

ALTER TABLE "lessons"
    ADD CONSTRAINT "lessons_scheduled_window_check"
    CHECK ("scheduled_end_at" > "scheduled_start_at"),
    ADD CONSTRAINT "lessons_actual_window_check"
    CHECK ("actual_ended_at" IS NULL OR ("actual_started_at" IS NOT NULL AND "actual_ended_at" >= "actual_started_at"));

ALTER TABLE "attendances"
    ADD CONSTRAINT "attendances_late_minutes_check"
    CHECK ("late_minutes" IS NULL OR "late_minutes" >= 0);

ALTER TABLE "parent_lesson_feedbacks"
    ADD CONSTRAINT "parent_lesson_feedbacks_comprehension_rating_check"
    CHECK ("comprehension_rating" IS NULL OR ("comprehension_rating" >= 1 AND "comprehension_rating" <= 5)),
    ADD CONSTRAINT "parent_lesson_feedbacks_participation_rating_check"
    CHECK ("participation_rating" IS NULL OR ("participation_rating" >= 1 AND "participation_rating" <= 5));

ALTER TABLE "lesson_reschedule_requests"
    ADD CONSTRAINT "lesson_reschedule_requests_proposed_window_check"
    CHECK ("proposed_end_at" > "proposed_start_at");

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Execute inside an explicit maintenance transaction after draining or backing up pending outbox_events:
--
-- Step 1: Backup unresolved outbox events and attendance histories if needed:
--   SELECT * FROM "outbox_events" WHERE "status" != 'PROCESSED';
--
-- Step 2: Drop Module 05 tables in reverse foreign-key dependency order:
--   BEGIN;
--   DROP TABLE IF EXISTS "lesson_reschedule_requests";
--   DROP TABLE IF EXISTS "parent_lesson_feedbacks";
--   DROP TABLE IF EXISTS "attendance_histories";
--   DROP TABLE IF EXISTS "attendances";
--   DROP TABLE IF EXISTS "private_lesson_notes";
--   DROP TABLE IF EXISTS "lessons";
--   DROP TABLE IF EXISTS "lesson_series";
--   DROP TABLE IF EXISTS "tutor_holidays";
--   DROP TABLE IF EXISTS "outbox_events";
--
-- Step 3: Drop Module 05 enum types:
--   DROP TYPE IF EXISTS "OutboxEventStatus";
--   DROP TYPE IF EXISTS "RescheduleRequestStatus";
--   DROP TYPE IF EXISTS "AttendanceStatus";
--   DROP TYPE IF EXISTS "LessonStatus";
--   DROP TYPE IF EXISTS "LessonDeliveryMode";
--   DROP TYPE IF EXISTS "LessonOccurrenceType";
--   COMMIT;
