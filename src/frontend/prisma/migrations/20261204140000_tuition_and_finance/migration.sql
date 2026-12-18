-- Module 08: Tuition & Finance (Integer Minor Units, Append-Only Ledger, Private Proof Storage)
-- Forward-only migration matching prisma/schema.prisma

-- 1. Create Enums
CREATE TYPE "TuitionCurrencyCode" AS ENUM ('VND', 'USD');
CREATE TYPE "FeePlanScope" AS ENUM ('CLASS', 'STUDENT_ENROLLMENT');
CREATE TYPE "FeeBillingModel" AS ENUM ('PER_SESSION', 'PER_HOUR', 'MONTHLY_FIXED', 'PREPAID_PACKAGE');
CREATE TYPE "AbsenceBillingPolicy" AS ENUM ('CHARGE_UNEXCUSED_ONLY', 'WAIVE_EXCUSED_AND_MAKEUP', 'CHARGE_ALL_SCHEDULED');
CREATE TYPE "TuitionChargeSource" AS ENUM ('AUTO_COMPLETED_LESSONS', 'MONTHLY_CYCLE', 'PREPAID_PACKAGE', 'MANUAL');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER');
CREATE TYPE "PaymentEntryKind" AS ENUM ('PAYMENT', 'REVERSAL');
CREATE TYPE "PaymentConfirmationStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED');
CREATE TYPE "TuitionInquiryStatus" AS ENUM ('OPEN', 'RESOLVED');

-- 2. Tuition Upload Staging (TTL 24h)
CREATE TABLE "tuition_upload_stagings" (
  "id" TEXT NOT NULL,
  "uploaded_by_id" TEXT NOT NULL,
  "object_key" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "detected_mime_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "checksum_sha256" TEXT NOT NULL,
  "status" "AttachmentScanStatus" NOT NULL DEFAULT 'VERIFIED',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tuition_upload_stagings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tuition_upload_stagings_object_key_key" ON "tuition_upload_stagings"("object_key");
CREATE INDEX "tuition_upload_stagings_uploaded_by_id_created_at_idx" ON "tuition_upload_stagings"("uploaded_by_id", "created_at" DESC);
CREATE INDEX "tuition_upload_stagings_expires_at_idx" ON "tuition_upload_stagings"("expires_at");

ALTER TABLE "tuition_upload_stagings"
  ADD CONSTRAINT "tuition_upload_stagings_uploaded_by_id_fkey"
    FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Fee Plans & Rate History
CREATE TABLE "fee_plans" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT,
  "student_profile_id" TEXT,
  "scope" "FeePlanScope" NOT NULL,
  "billing_model" "FeeBillingModel" NOT NULL,
  "currency_code" "TuitionCurrencyCode" NOT NULL DEFAULT 'VND',
  "currency_exponent" INTEGER NOT NULL DEFAULT 0,
  "unit_rate_minor" INTEGER NOT NULL,
  "package_sessions_count" INTEGER,
  "discount_percent" INTEGER NOT NULL DEFAULT 0,
  "discount_fixed_minor" INTEGER NOT NULL DEFAULT 0,
  "absence_policy" "AbsenceBillingPolicy" NOT NULL DEFAULT 'CHARGE_UNEXCUSED_ONLY',
  "default_due_day_of_month" INTEGER NOT NULL DEFAULT 10,
  "notes" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "fee_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fee_plans_currency_exponent_check" CHECK (
    ("currency_code" = 'VND' AND "currency_exponent" = 0) OR
    ("currency_code" = 'USD' AND "currency_exponent" = 2)
  ),
  CONSTRAINT "fee_plans_rate_nonnegative_check" CHECK ("unit_rate_minor" >= 0),
  CONSTRAINT "fee_plans_discount_percent_check" CHECK ("discount_percent" >= 0 AND "discount_percent" <= 100),
  CONSTRAINT "fee_plans_discount_fixed_check" CHECK ("discount_fixed_minor" >= 0),
  CONSTRAINT "fee_plans_due_day_check" CHECK ("default_due_day_of_month" >= 1 AND "default_due_day_of_month" <= 28)
);

CREATE UNIQUE INDEX "fee_plans_class_id_enrollment_id_key" ON "fee_plans"("class_id", "enrollment_id");
CREATE UNIQUE INDEX "fee_plans_class_default_unique_idx" ON "fee_plans"("class_id") WHERE "enrollment_id" IS NULL;
CREATE INDEX "fee_plans_owner_tutor_id_class_id_is_active_idx" ON "fee_plans"("owner_tutor_id", "class_id", "is_active");

ALTER TABLE "fee_plans"
  ADD CONSTRAINT "fee_plans_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fee_plans_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fee_plans_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fee_plans_student_profile_id_fkey"
    FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "fee_plan_histories" (
  "id" TEXT NOT NULL,
  "fee_plan_id" TEXT NOT NULL,
  "previous_rate_minor" INTEGER,
  "new_rate_minor" INTEGER NOT NULL,
  "previous_discount_percent" INTEGER,
  "new_discount_percent" INTEGER NOT NULL,
  "previous_discount_minor" INTEGER,
  "new_discount_minor" INTEGER NOT NULL,
  "reason" TEXT,
  "changed_by_user_id" TEXT NOT NULL,
  "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fee_plan_histories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fee_plan_histories_fee_plan_id_changed_at_idx" ON "fee_plan_histories"("fee_plan_id", "changed_at" DESC);

ALTER TABLE "fee_plan_histories"
  ADD CONSTRAINT "fee_plan_histories_fee_plan_id_fkey"
    FOREIGN KEY ("fee_plan_id") REFERENCES "fee_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fee_plan_histories_changed_by_user_id_fkey"
    FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Tutor Bank Accounts
CREATE TABLE "tutor_bank_accounts" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "bank_bin" TEXT NOT NULL,
  "bank_short_name" TEXT NOT NULL,
  "account_number" TEXT NOT NULL,
  "account_holder_name" TEXT NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tutor_bank_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tutor_bank_accounts_owner_tutor_id_bank_bin_account_number_key"
  ON "tutor_bank_accounts"("owner_tutor_id", "bank_bin", "account_number");
CREATE INDEX "tutor_bank_accounts_owner_tutor_id_is_default_idx"
  ON "tutor_bank_accounts"("owner_tutor_id", "is_default");

ALTER TABLE "tutor_bank_accounts"
  ADD CONSTRAINT "tutor_bank_accounts_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Tuition Charges & Adjustments
CREATE TABLE "tuition_charges" (
  "id" TEXT NOT NULL,
  "charge_code" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "student_profile_id" TEXT NOT NULL,
  "fee_plan_id" TEXT,
  "billing_month" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "source" "TuitionChargeSource" NOT NULL,
  "currency_code" "TuitionCurrencyCode" NOT NULL DEFAULT 'VND',
  "currency_exponent" INTEGER NOT NULL DEFAULT 0,
  "amount_due_minor" INTEGER NOT NULL,
  "due_date" TEXT NOT NULL,
  "breakdown" JSONB NOT NULL,
  "billed_lesson_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tuition_charges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tuition_charges_amount_nonnegative_check" CHECK ("amount_due_minor" >= 0),
  CONSTRAINT "tuition_charges_currency_exponent_check" CHECK (
    ("currency_code" = 'VND' AND "currency_exponent" = 0) OR
    ("currency_code" = 'USD' AND "currency_exponent" = 2)
  ),
  CONSTRAINT "tuition_charges_due_date_format_check" CHECK ("due_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);

CREATE UNIQUE INDEX "tuition_charges_charge_code_key" ON "tuition_charges"("charge_code");
CREATE INDEX "tuition_charges_owner_tutor_id_class_id_created_at_idx" ON "tuition_charges"("owner_tutor_id", "class_id", "created_at" DESC);
CREATE INDEX "tuition_charges_enrollment_id_billing_month_idx" ON "tuition_charges"("enrollment_id", "billing_month");
CREATE INDEX "tuition_charges_owner_tutor_id_due_date_idx" ON "tuition_charges"("owner_tutor_id", "due_date");

ALTER TABLE "tuition_charges"
  ADD CONSTRAINT "tuition_charges_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_charges_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_charges_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_charges_student_profile_id_owner_tutor_id_fkey"
    FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_charges_fee_plan_id_fkey"
    FOREIGN KEY ("fee_plan_id") REFERENCES "fee_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "tuition_charge_adjustments" (
  "id" TEXT NOT NULL,
  "charge_id" TEXT NOT NULL,
  "previous_amount_minor" INTEGER NOT NULL,
  "new_amount_minor" INTEGER NOT NULL,
  "delta_minor" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "changed_by_user_id" TEXT NOT NULL,
  "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tuition_charge_adjustments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tuition_charge_adjustments_charge_id_changed_at_idx" ON "tuition_charge_adjustments"("charge_id", "changed_at" DESC);

ALTER TABLE "tuition_charge_adjustments"
  ADD CONSTRAINT "tuition_charge_adjustments_charge_id_fkey"
    FOREIGN KEY ("charge_id") REFERENCES "tuition_charges"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_charge_adjustments_changed_by_user_id_fkey"
    FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 6. Append-Only Tuition Payments & Linked Reversals
CREATE TABLE "tuition_payments" (
  "id" TEXT NOT NULL,
  "receipt_number" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "charge_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "kind" "PaymentEntryKind" NOT NULL DEFAULT 'PAYMENT',
  "reverses_payment_id" TEXT,
  "method" "PaymentMethod" NOT NULL,
  "confirmation_status" "PaymentConfirmationStatus" NOT NULL DEFAULT 'CONFIRMED',
  "currency_code" "TuitionCurrencyCode" NOT NULL DEFAULT 'VND',
  "currency_exponent" INTEGER NOT NULL DEFAULT 0,
  "amount_minor" INTEGER NOT NULL,
  "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reference_note" TEXT,
  "entered_by_user_id" TEXT NOT NULL,
  "entered_by_role" TEXT NOT NULL,
  "confirmed_by_user_id" TEXT,
  "confirmed_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tuition_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tuition_payments_amount_positive_check" CHECK ("amount_minor" > 0),
  CONSTRAINT "tuition_payments_role_check" CHECK ("entered_by_role" IN ('TUTOR', 'PARENT')),
  CONSTRAINT "tuition_payments_reversal_link_check" CHECK (
    ("kind" = 'PAYMENT' AND "reverses_payment_id" IS NULL) OR
    ("kind" = 'REVERSAL' AND "reverses_payment_id" IS NOT NULL)
  ),
  CONSTRAINT "tuition_payments_currency_exponent_check" CHECK (
    ("currency_code" = 'VND' AND "currency_exponent" = 0) OR
    ("currency_code" = 'USD' AND "currency_exponent" = 2)
  )
);

CREATE UNIQUE INDEX "tuition_payments_receipt_number_key" ON "tuition_payments"("receipt_number");
CREATE UNIQUE INDEX "tuition_payments_reverses_payment_id_key" ON "tuition_payments"("reverses_payment_id");
CREATE INDEX "tuition_payments_charge_id_created_at_idx" ON "tuition_payments"("charge_id", "created_at" DESC);
CREATE INDEX "tuition_payments_owner_tutor_id_confirmation_status_paid_at_idx"
  ON "tuition_payments"("owner_tutor_id", "confirmation_status", "paid_at" DESC);

ALTER TABLE "tuition_payments"
  ADD CONSTRAINT "tuition_payments_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_payments_charge_id_fkey"
    FOREIGN KEY ("charge_id") REFERENCES "tuition_charges"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_payments_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_payments_reverses_payment_id_fkey"
    FOREIGN KEY ("reverses_payment_id") REFERENCES "tuition_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_payments_entered_by_user_id_fkey"
    FOREIGN KEY ("entered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_payments_confirmed_by_user_id_fkey"
    FOREIGN KEY ("confirmed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 7. Extend Attachment single-owner invariant for TuitionPayment proof
ALTER TABLE "attachments"
  ADD COLUMN "tuition_payment_id" TEXT;

CREATE UNIQUE INDEX "attachments_tuition_payment_id_key" ON "attachments"("tuition_payment_id");

ALTER TABLE "attachments"
  DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check",
  ADD CONSTRAINT "attachments_owner_scope_check"
    CHECK (num_nonnulls("material_id", "assignment_version_id", "submission_id", "tuition_payment_id") = 1),
  ADD CONSTRAINT "attachments_tuition_payment_id_fkey"
    FOREIGN KEY ("tuition_payment_id") REFERENCES "tuition_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. Tuition Inquiries
CREATE TABLE "tuition_inquiries" (
  "id" TEXT NOT NULL,
  "owner_tutor_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "student_profile_id" TEXT NOT NULL,
  "charge_id" TEXT NOT NULL,
  "parent_link_id" TEXT NOT NULL,
  "parent_user_id" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "TuitionInquiryStatus" NOT NULL DEFAULT 'OPEN',
  "tutor_response" TEXT,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tuition_inquiries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tuition_inquiries_charge_id_created_at_idx" ON "tuition_inquiries"("charge_id", "created_at" DESC);
CREATE INDEX "tuition_inquiries_owner_tutor_id_status_created_at_idx" ON "tuition_inquiries"("owner_tutor_id", "status", "created_at" DESC);

ALTER TABLE "tuition_inquiries"
  ADD CONSTRAINT "tuition_inquiries_owner_tutor_id_fkey"
    FOREIGN KEY ("owner_tutor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_class_id_owner_tutor_id_fkey"
    FOREIGN KEY ("class_id", "owner_tutor_id") REFERENCES "classes"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_enrollment_id_owner_tutor_id_fkey"
    FOREIGN KEY ("enrollment_id", "owner_tutor_id") REFERENCES "enrollments"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_student_profile_id_owner_tutor_id_fkey"
    FOREIGN KEY ("student_profile_id", "owner_tutor_id") REFERENCES "student_profiles"("id", "owner_tutor_id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_charge_id_fkey"
    FOREIGN KEY ("charge_id") REFERENCES "tuition_charges"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_parent_link_id_fkey"
    FOREIGN KEY ("parent_link_id") REFERENCES "parent_links"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_parent_user_id_fkey"
    FOREIGN KEY ("parent_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "tuition_inquiries_resolved_by_id_fkey"
    FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Forward-only migration policy; in an emergency pre-production rollback where
-- Module 08 tables must be reverted without data preservation:
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_tuition_payment_id_fkey";
--   DROP INDEX IF EXISTS "attachments_tuition_payment_id_key";
--   ALTER TABLE "attachments" DROP COLUMN IF EXISTS "tuition_payment_id";
--   ALTER TABLE "attachments" ADD CONSTRAINT "attachments_owner_scope_check"
--     CHECK (num_nonnulls("material_id", "assignment_version_id", "submission_id") = 1);
--   DROP TABLE IF EXISTS "tuition_inquiries";
--   DROP TABLE IF EXISTS "tuition_payments";
--   DROP TABLE IF EXISTS "tuition_charge_adjustments";
--   DROP TABLE IF EXISTS "tuition_charges";
--   DROP TABLE IF EXISTS "tutor_bank_accounts";
--   DROP TABLE IF EXISTS "fee_plan_histories";
--   DROP TABLE IF EXISTS "fee_plans";
--   DROP TABLE IF EXISTS "tuition_upload_stagings";
--   DROP TYPE IF EXISTS "TuitionInquiryStatus";
--   DROP TYPE IF EXISTS "PaymentConfirmationStatus";
--   DROP TYPE IF EXISTS "PaymentEntryKind";
--   DROP TYPE IF EXISTS "PaymentMethod";
--   DROP TYPE IF EXISTS "TuitionChargeSource";
--   DROP TYPE IF EXISTS "AbsenceBillingPolicy";
--   DROP TYPE IF EXISTS "FeeBillingModel";
--   DROP TYPE IF EXISTS "FeePlanScope";
--   DROP TYPE IF EXISTS "TuitionCurrencyCode";
