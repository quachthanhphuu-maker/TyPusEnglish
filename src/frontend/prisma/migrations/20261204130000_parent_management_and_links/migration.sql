-- Module 07: Parent Management, Invitations, Links, Leave Requests & Pedagogical Notes
-- Forward-only migration matching prisma/schema.prisma

-- 1. Create Enums
CREATE TYPE "ParentLinkStatus" AS ENUM ('ACTIVE', 'REVOKED');
CREATE TYPE "ParentInvitationMode" AS ENUM ('DIRECT_INVITE', 'LINK_CODE');
CREATE TYPE "ParentLinkRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "ParentLeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "ParentPedagogicalNoteCategory" AS ENUM ('GOAL_DISCUSSION', 'TEACHING_FEEDBACK');

-- 2. Extend ReportRecipient for Parent read acknowledgment (07-023)
ALTER TABLE "report_recipients"
  ADD COLUMN "acknowledged_at" TIMESTAMP(3),
  ADD COLUMN "acknowledgment_comment" TEXT;

-- 3. Create ParentInvitation
CREATE TABLE "parent_invitations" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "student_profile_id" TEXT NOT NULL,
  "mode" "ParentInvitationMode" NOT NULL,
  "token_hash" TEXT NOT NULL,
  "code_hint" TEXT,
  "recipient_email" TEXT,
  "relationship_label" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "redeemed_at" TIMESTAMP(3),
  "redeemed_by_user_id" TEXT,
  "created_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "parent_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "parent_invitations_expires_check" CHECK ("expires_at" > "created_at")
);

CREATE UNIQUE INDEX "parent_invitations_token_hash_key" ON "parent_invitations"("token_hash");
CREATE INDEX "parent_invitations_owner_tutor_id_class_id_created_at_idx" ON "parent_invitations"("owner_tutor_id", "class_id", "created_at" DESC);
CREATE INDEX "parent_invitations_enrollment_id_mode_revoked_at_idx" ON "parent_invitations"("enrollment_id", "mode", "revoked_at");

ALTER TABLE "parent_invitations"
  ADD CONSTRAINT "parent_invitations_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_invitations_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_invitations_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_invitations_student_profile_id_owner_tutor_id_fkey"
    FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_invitations_redeemed_by_user_id_fkey"
    FOREIGN KEY ("redeemed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_invitations_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Create ParentLink
CREATE TABLE "parent_links" (
  "id" TEXT NOT NULL,
  "parent_user_id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "student_profile_id" TEXT NOT NULL,
  "relationship_label" TEXT,
  "status" "ParentLinkStatus" NOT NULL DEFAULT 'ACTIVE',
  "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  "revoked_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "parent_links_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "parent_links_parent_user_id_enrollment_id_key" ON "parent_links"("parent_user_id", "enrollment_id");
CREATE INDEX "parent_links_parent_user_id_status_idx" ON "parent_links"("parent_user_id", "status");
CREATE INDEX "parent_links_owner_tutor_id_class_id_status_idx" ON "parent_links"("owner_tutor_id", "class_id", "status");
CREATE INDEX "parent_links_enrollment_id_status_idx" ON "parent_links"("enrollment_id", "status");

ALTER TABLE "parent_links"
  ADD CONSTRAINT "parent_links_parent_user_id_fkey"
    FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_links_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_links_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_links_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_links_student_profile_id_owner_tutor_id_fkey"
    FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_links_revoked_by_id_fkey"
    FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 5. Create ParentLinkRequest
CREATE TABLE "parent_link_requests" (
  "id" TEXT NOT NULL,
  "invitation_id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "student_profile_id" TEXT NOT NULL,
  "parent_user_id" TEXT NOT NULL,
  "relationship_label" TEXT,
  "message" TEXT,
  "status" "ParentLinkRequestStatus" NOT NULL DEFAULT 'PENDING',
  "response_note" TEXT,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "parent_link_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "parent_link_requests_invitation_id_parent_user_id_key" ON "parent_link_requests"("invitation_id", "parent_user_id");
CREATE INDEX "parent_link_requests_owner_tutor_id_status_created_at_idx" ON "parent_link_requests"("owner_tutor_id", "status", "created_at" DESC);
CREATE INDEX "parent_link_requests_parent_user_id_status_idx" ON "parent_link_requests"("parent_user_id", "status");

ALTER TABLE "parent_link_requests"
  ADD CONSTRAINT "parent_link_requests_invitation_id_fkey"
    FOREIGN KEY ("invitation_id") REFERENCES "parent_invitations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_student_profile_id_owner_tutor_id_fkey"
    FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_parent_user_id_fkey"
    FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_link_requests_resolved_by_id_fkey"
    FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 6. Create ParentLeaveRequest
CREATE TABLE "parent_leave_requests" (
  "id" TEXT NOT NULL,
  "parent_link_id" TEXT NOT NULL,
  "parent_user_id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "lesson_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "request_makeup" BOOLEAN NOT NULL DEFAULT false,
  "preferred_makeup_time_note" TEXT,
  "status" "ParentLeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
  "tutor_response_note" TEXT,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "parent_leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "parent_leave_requests_owner_tutor_id_status_created_at_idx" ON "parent_leave_requests"("owner_tutor_id", "status", "created_at" DESC);
CREATE INDEX "parent_leave_requests_parent_link_id_created_at_idx" ON "parent_leave_requests"("parent_link_id", "created_at" DESC);

ALTER TABLE "parent_leave_requests"
  ADD CONSTRAINT "parent_leave_requests_parent_link_id_fkey"
    FOREIGN KEY ("parent_link_id") REFERENCES "parent_links"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_parent_user_id_fkey"
    FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_lesson_id_fkey"
    FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_leave_requests_resolved_by_id_fkey"
    FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 7. Create ParentPedagogicalNote
CREATE TABLE "parent_pedagogical_notes" (
  "id" TEXT NOT NULL,
  "parent_link_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "author_user_id" TEXT NOT NULL,
  "author_role" TEXT NOT NULL,
  "category" "ParentPedagogicalNoteCategory" NOT NULL,
  "goal_id" TEXT,
  "lesson_id" TEXT,
  "content" TEXT NOT NULL,
  "tutor_reply" TEXT,
  "replied_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "parent_pedagogical_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "parent_pedagogical_notes_author_role_check" CHECK ("author_role" IN ('PARENT', 'TUTOR'))
);

CREATE INDEX "parent_pedagogical_notes_owner_tutor_id_class_id_created_at_idx" ON "parent_pedagogical_notes"("owner_tutor_id", "class_id", "created_at" DESC);
CREATE INDEX "parent_pedagogical_notes_parent_link_id_created_at_idx" ON "parent_pedagogical_notes"("parent_link_id", "created_at" DESC);

ALTER TABLE "parent_pedagogical_notes"
  ADD CONSTRAINT "parent_pedagogical_notes_parent_link_id_fkey"
    FOREIGN KEY ("parent_link_id") REFERENCES "parent_links"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_pedagogical_notes_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_pedagogical_notes_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_pedagogical_notes_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_pedagogical_notes_author_user_id_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "parent_pedagogical_notes_lesson_id_fkey"
    FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Forward-only migration policy; in an emergency pre-production rollback where
-- Module 07 tables must be reverted without data preservation:
--   DROP TABLE IF EXISTS "parent_pedagogical_notes";
--   DROP TABLE IF EXISTS "parent_leave_requests";
--   DROP TABLE IF EXISTS "parent_link_requests";
--   DROP TABLE IF EXISTS "parent_links";
--   DROP TABLE IF EXISTS "parent_invitations";
--   ALTER TABLE "report_recipients" DROP COLUMN IF EXISTS "acknowledgment_comment", DROP COLUMN IF EXISTS "acknowledged_at";
--   DROP TYPE IF EXISTS "ParentPedagogicalNoteCategory";
--   DROP TYPE IF EXISTS "ParentLeaveRequestStatus";
--   DROP TYPE IF EXISTS "ParentLinkRequestStatus";
--   DROP TYPE IF EXISTS "ParentInvitationMode";
--   DROP TYPE IF EXISTS "ParentLinkStatus";
