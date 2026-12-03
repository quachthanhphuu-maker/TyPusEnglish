-- AlterTable
ALTER TABLE "sessions" ADD COLUMN "user_agent_label" TEXT;

-- AlterTable
ALTER TABLE "user_preferences"
    ADD COLUMN "theme" TEXT NOT NULL DEFAULT 'dark',
    ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    ADD COLUMN "date_format" TEXT NOT NULL DEFAULT 'DD/MM/YYYY';

-- CreateTable
CREATE TABLE "tutor_profiles" (
    "user_id" TEXT NOT NULL,
    "headline" TEXT,
    "bio" TEXT,
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "years_of_experience" INTEGER,
    "public_contact_note" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tutor_profiles_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "tutor_profiles" ADD CONSTRAINT "tutor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain-level CHECK constraints
ALTER TABLE "user_preferences"
    ADD CONSTRAINT "user_preferences_theme_check"
    CHECK ("theme" IN ('light', 'dark', 'system')),
    ADD CONSTRAINT "user_preferences_date_format_check"
    CHECK ("date_format" IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'));

ALTER TABLE "tutor_profiles"
    ADD CONSTRAINT "tutor_profiles_years_of_experience_check"
    CHECK ("years_of_experience" IS NULL OR ("years_of_experience" >= 0 AND "years_of_experience" <= 80));
