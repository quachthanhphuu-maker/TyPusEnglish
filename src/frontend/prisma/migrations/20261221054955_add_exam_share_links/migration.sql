-- DropForeignKey
ALTER TABLE "class_invitations" DROP CONSTRAINT "class_invitations_target_profile_owner_tutor_fkey";

-- DropForeignKey
ALTER TABLE "class_join_requests" DROP CONSTRAINT "class_join_requests_resolved_profile_owner_tutor_fkey";

-- CreateTable
CREATE TABLE "exam_share_links" (
    "id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "owner_tutor_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "exam_code" TEXT NOT NULL DEFAULT 'ORIGINAL',
    "duration_minutes" INTEGER NOT NULL DEFAULT 45,
    "show_score_immediately" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_share_attempts" (
    "id" TEXT NOT NULL,
    "share_link_id" TEXT NOT NULL,
    "student_name" TEXT NOT NULL,
    "student_note" TEXT,
    "answers_json" JSONB NOT NULL,
    "auto_score" DECIMAL(8,2) NOT NULL,
    "max_points" DECIMAL(8,2) NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_hash" TEXT,

    CONSTRAINT "exam_share_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_share_links_token_key" ON "exam_share_links"("token");

-- CreateIndex
CREATE INDEX "exam_share_links_exam_id_created_at_idx" ON "exam_share_links"("exam_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "exam_share_links_owner_tutor_id_created_at_idx" ON "exam_share_links"("owner_tutor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "exam_share_attempts_share_link_id_submitted_at_idx" ON "exam_share_attempts"("share_link_id", "submitted_at" DESC);

-- AddForeignKey
ALTER TABLE "exam_share_links" ADD CONSTRAINT "exam_share_links_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_share_links" ADD CONSTRAINT "exam_share_links_owner_tutor_id_fkey" FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_share_attempts" ADD CONSTRAINT "exam_share_attempts_share_link_id_fkey" FOREIGN KEY ("share_link_id") REFERENCES "exam_share_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;
