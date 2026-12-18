-- Module 09: Messaging, Announcements, Event Notifications & Recipient Preferences
-- Forward-only migration matching prisma/schema.prisma

-- 1. Create Enums
CREATE TYPE "ChatThreadType" AS ENUM (
  'DIRECT_TUTOR_STUDENT',
  'DIRECT_TUTOR_PARENT',
  'CLASS_GROUP',
  'TRIAD_GROUP'
);

CREATE TYPE "ChatMessageType" AS ENUM (
  'TEXT',
  'IMAGE',
  'FILE',
  'VOICE_NOTE',
  'CALL_LINK'
);

CREATE TYPE "AnnouncementScope" AS ENUM (
  'CLASS',
  'INDIVIDUAL_STUDENTS',
  'CLASS_PARENTS',
  'INDIVIDUAL_PARENTS'
);

CREATE TYPE "NotificationCategory" AS ENUM (
  'NEW_ASSIGNMENT',
  'ASSIGNMENT_DEADLINE',
  'STUDENT_SUBMITTED',
  'GRADE_PUBLISHED',
  'LESSON_REMINDER',
  'LESSON_RESCHEDULED_OR_CANCELLED',
  'STUDENT_ABSENT',
  'NEW_REPORT',
  'INVITATION_OR_LINK',
  'LEAVE_OR_RESCHEDULE_RESULT',
  'TUITION_NEW_CHARGE',
  'TUITION_DUE_REMINDER',
  'ANNOUNCEMENT'
);

-- 2. Chat Upload Stagings (TTL 24h)
CREATE TABLE "chat_upload_stagings" (
  "id" TEXT NOT NULL,
  "uploaded_by_id" TEXT NOT NULL,
  "purpose" TEXT NOT NULL DEFAULT 'CHAT',
  "object_key" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "detected_mime_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "checksum_sha256" TEXT NOT NULL,
  "status" "AttachmentScanStatus" NOT NULL DEFAULT 'VERIFIED',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "chat_upload_stagings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "chat_upload_stagings_object_key_key" ON "chat_upload_stagings"("object_key");
CREATE INDEX "chat_upload_stagings_uploaded_by_id_created_at_idx" ON "chat_upload_stagings"("uploaded_by_id", "created_at" DESC);
CREATE INDEX "chat_upload_stagings_expires_at_idx" ON "chat_upload_stagings"("expires_at");

ALTER TABLE "chat_upload_stagings"
  ADD CONSTRAINT "chat_upload_stagings_uploaded_by_id_fkey"
    FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Chat Threads, Participants & Messages
CREATE TABLE "chat_threads" (
  "id" TEXT NOT NULL,
  "thread_type" "ChatThreadType" NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT,
  "enrollment_id" TEXT,
  "parent_link_id" TEXT,
  "title" TEXT NOT NULL,
  "last_message_at" TIMESTAMP(3),
  "last_message_preview" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "chat_threads_owner_tutor_id_updated_at_idx" ON "chat_threads"("owner_tutor_id", "updated_at" DESC);
CREATE INDEX "chat_threads_class_id_thread_type_idx" ON "chat_threads"("class_id", "thread_type");
CREATE INDEX "chat_threads_enrollment_id_thread_type_idx" ON "chat_threads"("enrollment_id", "thread_type");

ALTER TABLE "chat_threads"
  ADD CONSTRAINT "chat_threads_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_threads_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_threads_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_threads_parent_link_id_fkey"
    FOREIGN KEY ("parent_link_id") REFERENCES "parent_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "chat_participants" (
  "id" TEXT NOT NULL,
  "thread_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "is_muted" BOOLEAN NOT NULL DEFAULT false,
  "last_read_at" TIMESTAMP(3),
  "last_seen_at" TIMESTAMP(3),
  "typing_until" TIMESTAMP(3),
  "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "chat_participants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_participants_role_check" CHECK ("role" IN ('TUTOR', 'STUDENT', 'PARENT'))
);

CREATE UNIQUE INDEX "chat_participants_thread_id_user_id_key" ON "chat_participants"("thread_id", "user_id");
CREATE INDEX "chat_participants_user_id_joined_at_idx" ON "chat_participants"("user_id", "joined_at" DESC);

ALTER TABLE "chat_participants"
  ADD CONSTRAINT "chat_participants_thread_id_fkey"
    FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_participants_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "chat_messages" (
  "id" TEXT NOT NULL,
  "thread_id" TEXT NOT NULL,
  "sender_user_id" TEXT NOT NULL,
  "sender_role" TEXT NOT NULL,
  "message_type" "ChatMessageType" NOT NULL DEFAULT 'TEXT',
  "body" TEXT,
  "duration_seconds" INTEGER,
  "call_room_url" TEXT,
  "reply_to_message_id" TEXT,
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "is_revoked" BOOLEAN NOT NULL DEFAULT false,
  "edited_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_messages_sender_role_check" CHECK ("sender_role" IN ('TUTOR', 'STUDENT', 'PARENT')),
  CONSTRAINT "chat_messages_duration_positive_check" CHECK ("duration_seconds" IS NULL OR "duration_seconds" > 0)
);

CREATE INDEX "chat_messages_thread_id_created_at_idx" ON "chat_messages"("thread_id", "created_at" ASC);
CREATE INDEX "chat_messages_thread_id_is_pinned_idx" ON "chat_messages"("thread_id", "is_pinned");

ALTER TABLE "chat_messages"
  ADD CONSTRAINT "chat_messages_thread_id_fkey"
    FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_messages_sender_user_id_fkey"
    FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "chat_messages_reply_to_message_id_fkey"
    FOREIGN KEY ("reply_to_message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Extend Attachment single-owner invariant for ChatMessage
ALTER TABLE "attachments"
  ADD COLUMN "chat_message_id" TEXT;

CREATE UNIQUE INDEX "attachments_chat_message_id_key" ON "attachments"("chat_message_id");

ALTER TABLE "attachments"
  DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check",
  ADD CONSTRAINT "attachments_owner_scope_check"
    CHECK (num_nonnulls("material_id", "assignment_version_id", "submission_id", "tuition_payment_id", "chat_message_id") = 1),
  ADD CONSTRAINT "attachments_chat_message_id_fkey"
    FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Announcements & Read Receipts
CREATE TABLE "announcements" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "scope" "AnnouncementScope" NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "announcements_owner_tutor_id_class_id_is_pinned_created_at_idx"
  ON "announcements"("owner_tutor_id", "class_id", "is_pinned", "created_at" DESC);

ALTER TABLE "announcements"
  ADD CONSTRAINT "announcements_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "announcements_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "announcement_recipients" (
  "id" TEXT NOT NULL,
  "announcement_id" TEXT NOT NULL,
  "recipient_user_id" TEXT NOT NULL,
  "recipient_role" TEXT NOT NULL,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "announcement_recipients_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "announcement_recipients_role_check" CHECK ("recipient_role" IN ('STUDENT', 'PARENT'))
);

CREATE UNIQUE INDEX "announcement_recipients_announcement_id_recipient_user_id_key"
  ON "announcement_recipients"("announcement_id", "recipient_user_id");
CREATE INDEX "announcement_recipients_recipient_user_id_read_at_idx"
  ON "announcement_recipients"("recipient_user_id", "read_at");

ALTER TABLE "announcement_recipients"
  ADD CONSTRAINT "announcement_recipients_announcement_id_fkey"
    FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "announcement_recipients_recipient_user_id_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Notifications & Preferences (deduplicated per recipient + dedupeKey)
CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "recipient_user_id" TEXT NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "dedupe_key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "action_href" TEXT,
  "class_id" TEXT,
  "student_profile_id" TEXT,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notifications_recipient_user_id_dedupe_key_key"
  ON "notifications"("recipient_user_id", "dedupe_key");
CREATE INDEX "notifications_recipient_user_id_is_read_created_at_idx"
  ON "notifications"("recipient_user_id", "is_read", "created_at" DESC);

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_recipient_user_id_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "notifications_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "notifications_student_profile_id_fkey"
    FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "notification_preferences" (
  "user_id" TEXT NOT NULL,
  "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
  "email_digest_enabled" BOOLEAN NOT NULL DEFAULT false,
  "muted_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "quiet_hours_start" TEXT,
  "quiet_hours_end" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "notification_preferences"
  ADD CONSTRAINT "notification_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Forward-only migration policy; in an emergency pre-production rollback where
-- Module 09 tables must be reverted without data preservation:
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_chat_message_id_fkey";
--   DROP INDEX IF EXISTS "attachments_chat_message_id_key";
--   ALTER TABLE "attachments" DROP COLUMN IF EXISTS "chat_message_id";
--   ALTER TABLE "attachments" ADD CONSTRAINT "attachments_owner_scope_check"
--     CHECK (num_nonnulls("material_id", "assignment_version_id", "submission_id", "tuition_payment_id") = 1);
--   DROP TABLE IF EXISTS "notification_preferences";
--   DROP TABLE IF EXISTS "notifications";
--   DROP TABLE IF EXISTS "announcement_recipients";
--   DROP TABLE IF EXISTS "announcements";
--   DROP TABLE IF EXISTS "chat_messages";
--   DROP TABLE IF EXISTS "chat_participants";
--   DROP TABLE IF EXISTS "chat_threads";
--   DROP TABLE IF EXISTS "chat_upload_stagings";
--   DROP TYPE IF EXISTS "NotificationCategory";
--   DROP TYPE IF EXISTS "AnnouncementScope";
--   DROP TYPE IF EXISTS "ChatMessageType";
--   DROP TYPE IF EXISTS "ChatThreadType";
