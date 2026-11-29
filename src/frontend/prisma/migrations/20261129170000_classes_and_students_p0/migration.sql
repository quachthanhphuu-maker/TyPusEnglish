-- CreateEnum
CREATE TYPE "ClassType" AS ENUM ('ONE_TO_ONE', 'SMALL_GROUP');

-- CreateEnum
CREATE TYPE "ClassStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SubjectCode" AS ENUM ('ENGLISH', 'MATH', 'PHYSICS', 'CHEMISTRY', 'LITERATURE', 'SCIENCE', 'OTHER');

-- CreateEnum
CREATE TYPE "ProficiencyLevel" AS ENUM ('UNSPECIFIED', 'FOUNDATION', 'BEGINNER', 'ELEMENTARY', 'PRE_INTERMEDIATE', 'INTERMEDIATE', 'UPPER_INTERMEDIATE', 'ADVANCED', 'EXAM_PREP');

-- CreateEnum
CREATE TYPE "StudentProfileStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "ClassInvitationMode" AS ENUM ('DIRECT_INVITE', 'CLASS_CODE');

-- CreateEnum
CREATE TYPE "JoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "classes" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_en" TEXT,
    "subject" "SubjectCode" NOT NULL,
    "custom_subject_label" TEXT,
    "grade_level" TEXT NOT NULL,
    "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
    "proficiency_tag" TEXT,
    "class_type" "ClassType" NOT NULL,
    "max_students" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "description" TEXT,
    "status" "ClassStatus" NOT NULL DEFAULT 'ACTIVE',
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "user_id" TEXT,
    "full_name" TEXT NOT NULL,
    "display_name" TEXT,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "grade_level" TEXT,
    "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
    "proficiency_tag" TEXT,
    "learning_goals" TEXT,
    "tutor_notes" TEXT,
    "status" "StudentProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "linked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rejoined_at" TIMESTAMP(3),
    "removed_at" TIMESTAMP(3),
    "removed_by_id" TEXT,
    "removal_reason" TEXT,
    "retention_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_invitations" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "mode" "ClassInvitationMode" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "code_hint" TEXT,
    "target_profile_id" TEXT,
    "recipient_email" TEXT,
    "max_uses" INTEGER NOT NULL DEFAULT 1,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "redeemed_at" TIMESTAMP(3),
    "redeemed_by_user_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_join_requests" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "invitation_id" TEXT NOT NULL,
    "student_user_id" TEXT NOT NULL,
    "student_note" TEXT,
    "status" "JoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "resolved_profile_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_join_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "classes_owner_tutor_id_status_created_at_idx" ON "classes"("owner_tutor_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "classes_owner_tutor_id_class_type_status_idx" ON "classes"("owner_tutor_id", "class_type", "status");

-- CreateIndex
CREATE INDEX "classes_owner_tutor_id_proficiency_level_grade_level_idx" ON "classes"("owner_tutor_id", "proficiency_level", "grade_level");

-- CreateIndex
CREATE UNIQUE INDEX "classes_id_owner_tutor_id_key" ON "classes"("id", "owner_tutor_id");

-- CreateIndex
CREATE INDEX "student_profiles_user_id_idx" ON "student_profiles"("user_id");

-- CreateIndex
CREATE INDEX "student_profiles_owner_tutor_id_status_full_name_idx" ON "student_profiles"("owner_tutor_id", "status", "full_name");

-- CreateIndex
CREATE INDEX "student_profiles_owner_tutor_id_proficiency_level_grade_lev_idx" ON "student_profiles"("owner_tutor_id", "proficiency_level", "grade_level");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_id_owner_tutor_id_key" ON "student_profiles"("id", "owner_tutor_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_owner_tutor_id_user_id_key" ON "student_profiles"("owner_tutor_id", "user_id");

-- CreateIndex
CREATE INDEX "enrollments_class_id_status_idx" ON "enrollments"("class_id", "status");

-- CreateIndex
CREATE INDEX "enrollments_student_profile_id_status_idx" ON "enrollments"("student_profile_id", "status");

-- CreateIndex
CREATE INDEX "enrollments_retention_expires_at_idx" ON "enrollments"("retention_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_class_id_student_profile_id_key" ON "enrollments"("class_id", "student_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_id_owner_tutor_id_key" ON "enrollments"("id", "owner_tutor_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_invitations_token_hash_key" ON "class_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "class_invitations_class_id_mode_revoked_at_expires_at_idx" ON "class_invitations"("class_id", "mode", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "class_invitations_target_profile_id_revoked_at_idx" ON "class_invitations"("target_profile_id", "revoked_at");

-- CreateIndex
CREATE INDEX "class_invitations_recipient_email_idx" ON "class_invitations"("recipient_email");

-- CreateIndex
CREATE INDEX "class_join_requests_class_id_status_created_at_idx" ON "class_join_requests"("class_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "class_join_requests_student_user_id_status_idx" ON "class_join_requests"("student_user_id", "status");

-- CreateIndex
CREATE INDEX "audit_events_module_target_type_target_id_created_at_idx" ON "audit_events"("module", "target_type", "target_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_actor_user_id_created_at_idx" ON "audit_events"("actor_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_profile_id_owner_tutor_id_fkey" FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_invitations" ADD CONSTRAINT "class_invitations_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_invitations" ADD CONSTRAINT "class_invitations_target_profile_id_fkey" FOREIGN KEY ("target_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_invitations" ADD CONSTRAINT "class_invitations_redeemed_by_user_id_fkey" FOREIGN KEY ("redeemed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_invitations" ADD CONSTRAINT "class_invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_join_requests" ADD CONSTRAINT "class_join_requests_class_id_owner_tutor_id_fkey" FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_join_requests" ADD CONSTRAINT "class_join_requests_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "class_invitations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_join_requests" ADD CONSTRAINT "class_join_requests_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_join_requests" ADD CONSTRAINT "class_join_requests_resolved_profile_id_fkey" FOREIGN KEY ("resolved_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_join_requests" ADD CONSTRAINT "class_join_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain-level invariants and partial unique indexes beyond Prisma schema syntax
ALTER TABLE "classes"
    ADD CONSTRAINT "classes_capacity_by_type_check"
    CHECK (
        ("class_type" = 'ONE_TO_ONE' AND "max_students" = 1) OR
        ("class_type" = 'SMALL_GROUP' AND "max_students" >= 2 AND "max_students" <= 50)
    );

ALTER TABLE "enrollments"
    ADD CONSTRAINT "enrollments_lifecycle_state_check"
    CHECK (
        ("status" = 'ACTIVE' AND "removed_at" IS NULL) OR
        ("status" = 'REMOVED' AND "removed_at" IS NOT NULL AND "retention_expires_at" IS NOT NULL)
    );

ALTER TABLE "class_invitations"
    ADD CONSTRAINT "class_invitations_mode_invariants_check"
    CHECK (
        "used_count" >= 0 AND
        "used_count" <= "max_uses" AND
        (
            ("mode" = 'DIRECT_INVITE' AND "recipient_email" IS NOT NULL AND "max_uses" = 1) OR
            ("mode" = 'CLASS_CODE' AND "recipient_email" IS NULL AND "target_profile_id" IS NULL AND "max_uses" >= 1)
        )
    );

ALTER TABLE "class_invitations"
    ADD CONSTRAINT "class_invitations_target_profile_owner_tutor_fkey"
    FOREIGN KEY ("target_profile_id", "owner_tutor_id")
    REFERENCES "student_profiles"("id", "owner_tutor_id")
    MATCH SIMPLE ON DELETE SET NULL ("target_profile_id") ON UPDATE CASCADE;

ALTER TABLE "class_join_requests"
    ADD CONSTRAINT "class_join_requests_resolved_profile_owner_tutor_fkey"
    FOREIGN KEY ("resolved_profile_id", "owner_tutor_id")
    REFERENCES "student_profiles"("id", "owner_tutor_id")
    MATCH SIMPLE ON DELETE SET NULL ("resolved_profile_id") ON UPDATE CASCADE;

CREATE UNIQUE INDEX "class_invitations_one_active_code_per_class_key"
    ON "class_invitations"("class_id")
    WHERE "mode" = 'CLASS_CODE' AND "revoked_at" IS NULL;

CREATE UNIQUE INDEX "class_join_requests_one_pending_per_user_class_key"
    ON "class_join_requests"("class_id", "student_user_id")
    WHERE "status" = 'PENDING';
