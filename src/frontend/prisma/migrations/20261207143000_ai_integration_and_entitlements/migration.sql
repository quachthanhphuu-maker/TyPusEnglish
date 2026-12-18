-- Module 10: AI Integration, Pro Entitlements, Human Review Drafts & Student Guardrails
-- Forward-only migration matching prisma/schema.prisma

-- 1. Create Enums
CREATE TYPE "PlanTier" AS ENUM ('BASIC', 'PRO');
CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'EXPIRED');
CREATE TYPE "AiDraftKind" AS ENUM (
  'EXAM_QUESTIONS',
  'FLASHCARD_DECK',
  'PRINTABLE_WORKSHEET',
  'LESSON_PLAN',
  'PERIODIC_TEACHING_PLAN',
  'DIALOGUE_OR_STORY',
  'SIMPLIFIED_CONTENT',
  'WRITING_EVALUATION',
  'PROGRESS_REPORT_INSIGHT'
);
CREATE TYPE "AiReviewStatus" AS ENUM (
  'DRAFT_PENDING_REVIEW',
  'APPROVED_COMMITTED',
  'DISCARDED'
);
CREATE TYPE "AiStudentAssistMode" AS ENUM (
  'EXPLAIN_VOCAB_GRAMMAR',
  'STEP_BY_STEP_HINT',
  'PERSONALIZED_PRACTICE',
  'CONVERSATION_PRACTICE'
);

-- 2. Entitlements
CREATE TABLE "entitlements" (
  "user_id" TEXT NOT NULL,
  "plan_tier" "PlanTier" NOT NULL DEFAULT 'BASIC',
  "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
  "monthly_token_limit" INTEGER NOT NULL DEFAULT 500000,
  "monthly_budget_usd_cents" INTEGER NOT NULL DEFAULT 1500,
  "expires_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "entitlements_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "entitlements_limits_check" CHECK ("monthly_token_limit" > 0 AND "monthly_budget_usd_cents" >= 0)
);

ALTER TABLE "entitlements"
  ADD CONSTRAINT "entitlements_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. AiDraftRecord
CREATE TABLE "ai_draft_records" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "kind" "AiDraftKind" NOT NULL,
  "title" TEXT NOT NULL,
  "subject_code" "SubjectCode" NOT NULL DEFAULT 'ENGLISH',
  "proficiency_level" "ProficiencyLevel" NOT NULL DEFAULT 'UNSPECIFIED',
  "review_status" "AiReviewStatus" NOT NULL DEFAULT 'DRAFT_PENDING_REVIEW',
  "provider_name" TEXT NOT NULL,
  "prompt_tokens" INTEGER NOT NULL,
  "completion_tokens" INTEGER NOT NULL,
  "estimated_cost_usd_cents" INTEGER NOT NULL,
  "pii_scrubbed_count" INTEGER NOT NULL DEFAULT 0,
  "payload" JSONB NOT NULL,
  "committed_target_type" TEXT,
  "committed_target_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ai_draft_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_draft_records_tokens_cost_check" CHECK (
    "prompt_tokens" >= 0 AND "completion_tokens" >= 0 AND "estimated_cost_usd_cents" >= 0 AND "pii_scrubbed_count" >= 0
  )
);

CREATE INDEX "ai_draft_records_owner_tutor_id_created_at_idx" ON "ai_draft_records"("owner_tutor_id", "created_at" DESC);
CREATE INDEX "ai_draft_records_owner_tutor_id_kind_review_status_idx" ON "ai_draft_records"("owner_tutor_id", "kind", "review_status");

ALTER TABLE "ai_draft_records"
  ADD CONSTRAINT "ai_draft_records_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. ClassAiPolicy
CREATE TABLE "class_ai_policies" (
  "id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "student_ai_enabled" BOOLEAN NOT NULL DEFAULT false,
  "allow_grammar_vocab_explain" BOOLEAN NOT NULL DEFAULT true,
  "allow_step_by_step_hints" BOOLEAN NOT NULL DEFAULT true,
  "allow_personalized_drills" BOOLEAN NOT NULL DEFAULT true,
  "block_direct_answers_on_open_assignments" BOOLEAN NOT NULL DEFAULT true,
  "daily_student_query_limit" INTEGER NOT NULL DEFAULT 20,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "class_ai_policies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_ai_policies_daily_limit_check" CHECK ("daily_student_query_limit" >= 1 AND "daily_student_query_limit" <= 500)
);

CREATE UNIQUE INDEX "class_ai_policies_class_id_key" ON "class_ai_policies"("class_id");
CREATE UNIQUE INDEX "class_ai_policies_class_id_owner_tutor_id_key" ON "class_ai_policies"("class_id", "owner_tutor_id");
CREATE INDEX "class_ai_policies_owner_tutor_id_idx" ON "class_ai_policies"("owner_tutor_id");

ALTER TABLE "class_ai_policies"
  ADD CONSTRAINT "class_ai_policies_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "class_ai_policies_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. StudentAiTutorTurn
CREATE TABLE "student_ai_tutor_turns" (
  "id" TEXT NOT NULL,
  "student_user_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "mode" "AiStudentAssistMode" NOT NULL,
  "student_prompt" TEXT NOT NULL,
  "tutor_response" TEXT NOT NULL,
  "guardrail_applied" TEXT NOT NULL,
  "vocabulary_to_review" JSONB NOT NULL,
  "personalized_mini_quiz" JSONB NOT NULL,
  "prompt_tokens" INTEGER NOT NULL,
  "completion_tokens" INTEGER NOT NULL,
  "estimated_cost_usd_cents" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "student_ai_tutor_turns_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "student_ai_tutor_turns_student_user_id_class_id_created_at_idx"
  ON "student_ai_tutor_turns"("student_user_id", "class_id", "created_at" DESC);
CREATE INDEX "student_ai_tutor_turns_class_id_created_at_idx"
  ON "student_ai_tutor_turns"("class_id", "created_at" DESC);

ALTER TABLE "student_ai_tutor_turns"
  ADD CONSTRAINT "student_ai_tutor_turns_student_user_id_fkey"
    FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "student_ai_tutor_turns_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Forward-only migration policy; in an emergency pre-production rollback where
-- Module 10 tables must be reverted without data preservation:
--   DROP TABLE IF EXISTS "student_ai_tutor_turns";
--   DROP TABLE IF EXISTS "class_ai_policies";
--   DROP TABLE IF EXISTS "ai_draft_records";
--   DROP TABLE IF EXISTS "entitlements";
--   DROP TYPE IF EXISTS "AiStudentAssistMode";
--   DROP TYPE IF EXISTS "AiReviewStatus";
--   DROP TYPE IF EXISTS "AiDraftKind";
--   DROP TYPE IF EXISTS "EntitlementStatus";
--   DROP TYPE IF EXISTS "PlanTier";
