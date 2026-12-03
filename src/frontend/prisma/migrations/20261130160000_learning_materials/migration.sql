-- CreateEnum
CREATE TYPE "MaterialType" AS ENUM ('DOCUMENT', 'IMAGE', 'AUDIO', 'FLASHCARD_SET', 'LESSON_PLAN', 'WORKSHEET');

-- CreateEnum
CREATE TYPE "MaterialShareTargetType" AS ENUM ('CLASS', 'STUDENT');

-- CreateTable
CREATE TABLE "material_folders" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" TEXT,
    "color" TEXT,
    "order_index" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "material_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "folder_id" TEXT,
    "title" TEXT NOT NULL,
    "title_en" TEXT,
    "description" TEXT,
    "material_type" "MaterialType" NOT NULL,
    "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
    "grade_level" TEXT NOT NULL DEFAULT 'ALL',
    "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "file_url" TEXT,
    "file_name" TEXT,
    "file_size" INTEGER,
    "mime_type" TEXT,
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_shares" (
    "id" TEXT NOT NULL,
    "material_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "target_type" "MaterialShareTargetType" NOT NULL,
    "target_class_id" TEXT,
    "target_student_profile_id" TEXT,
    "shared_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,

    CONSTRAINT "material_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_view_logs" (
    "id" TEXT NOT NULL,
    "material_id" TEXT NOT NULL,
    "viewer_user_id" TEXT NOT NULL,
    "student_profile_id" TEXT,
    "viewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "view_duration_seconds" INTEGER,

    CONSTRAINT "material_view_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flashcard_sets" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "material_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
    "grade_level" TEXT NOT NULL DEFAULT 'ALL',
    "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flashcard_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flashcard_items" (
    "id" TEXT NOT NULL,
    "set_id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "definition" TEXT NOT NULL,
    "phonetic" TEXT,
    "example" TEXT,
    "audio_url" TEXT,
    "image_url" TEXT,
    "order_index" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flashcard_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_plans" (
    "id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "class_id" TEXT,
    "title" TEXT NOT NULL,
    "topic" TEXT,
    "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
    "grade_level" TEXT NOT NULL DEFAULT 'ALL',
    "duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "timeline_stages" JSONB,
    "attached_material_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "flashcard_sets_material_id_key" ON "flashcard_sets"("material_id");

-- CreateIndex
CREATE INDEX "material_folders_owner_tutor_id_parent_id_idx" ON "material_folders"("owner_tutor_id", "parent_id");

-- CreateIndex
CREATE INDEX "materials_owner_tutor_id_folder_id_created_at_idx" ON "materials"("owner_tutor_id", "folder_id", "created_at" DESC);
CREATE INDEX "materials_owner_tutor_id_material_type_idx" ON "materials"("owner_tutor_id", "material_type");
CREATE INDEX "materials_owner_tutor_id_is_favorite_idx" ON "materials"("owner_tutor_id", "is_favorite");
CREATE INDEX "materials_owner_tutor_id_subject_code_proficiency_level_idx" ON "materials"("owner_tutor_id", "subject_code", "proficiency_level");

-- CreateIndex
CREATE INDEX "material_shares_material_id_revoked_at_idx" ON "material_shares"("material_id", "revoked_at");
CREATE INDEX "material_shares_target_class_id_revoked_at_idx" ON "material_shares"("target_class_id", "revoked_at");
CREATE INDEX "material_shares_target_student_profile_id_revoked_at_idx" ON "material_shares"("target_student_profile_id", "revoked_at");
CREATE INDEX "material_shares_owner_tutor_id_shared_at_idx" ON "material_shares"("owner_tutor_id", "shared_at" DESC);

-- CreateIndex
CREATE INDEX "material_view_logs_material_id_viewed_at_idx" ON "material_view_logs"("material_id", "viewed_at" DESC);
CREATE INDEX "material_view_logs_viewer_user_id_viewed_at_idx" ON "material_view_logs"("viewer_user_id", "viewed_at" DESC);

-- CreateIndex
CREATE INDEX "flashcard_sets_owner_tutor_id_created_at_idx" ON "flashcard_sets"("owner_tutor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "flashcard_items_set_id_order_index_idx" ON "flashcard_items"("set_id", "order_index");

-- CreateIndex
CREATE INDEX "lesson_plans_owner_tutor_id_created_at_idx" ON "lesson_plans"("owner_tutor_id", "created_at" DESC);
CREATE INDEX "lesson_plans_class_id_idx" ON "lesson_plans"("class_id");

-- AddForeignKey
ALTER TABLE "material_folders" ADD CONSTRAINT "material_folders_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_folders" ADD CONSTRAINT "material_folders_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "material_folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "materials" ADD CONSTRAINT "materials_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "material_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_shares" ADD CONSTRAINT "material_shares_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_shares" ADD CONSTRAINT "material_shares_target_class_id_fkey" FOREIGN KEY ("target_class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_shares" ADD CONSTRAINT "material_shares_target_student_profile_id_fkey" FOREIGN KEY ("target_student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_shares" ADD CONSTRAINT "material_shares_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_view_logs" ADD CONSTRAINT "material_view_logs_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_view_logs" ADD CONSTRAINT "material_view_logs_viewer_user_id_fkey" FOREIGN KEY ("viewer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "material_view_logs" ADD CONSTRAINT "material_view_logs_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flashcard_sets" ADD CONSTRAINT "flashcard_sets_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "flashcard_sets" ADD CONSTRAINT "flashcard_sets_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flashcard_items" ADD CONSTRAINT "flashcard_items_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "flashcard_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_plans" ADD CONSTRAINT "lesson_plans_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_plans" ADD CONSTRAINT "lesson_plans_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain-level CHECK constraints
ALTER TABLE "material_shares"
    ADD CONSTRAINT "material_shares_target_check"
    CHECK (
        ("target_type" = 'CLASS' AND "target_class_id" IS NOT NULL AND "target_student_profile_id" IS NULL) OR
        ("target_type" = 'STUDENT' AND "target_student_profile_id" IS NOT NULL AND "target_class_id" IS NULL)
    );
