-- CreateEnum
CREATE TYPE "AttachmentScanStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "attachments" (
    "id" TEXT NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "material_id" TEXT,
    "object_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "detected_mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" TEXT NOT NULL,
    "status" "AttachmentScanStatus" NOT NULL DEFAULT 'VERIFIED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attachments_material_id_key" ON "attachments"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_object_key_key" ON "attachments"("object_key");

-- CreateIndex
CREATE INDEX "attachments_uploaded_by_id_created_at_idx" ON "attachments"("uploaded_by_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain-level CHECK constraints
-- 1. Uploaded file size must be strictly positive.
-- 2. Single-owner attachment invariant per docs/DATABASE.md (expanded with assignment_version_id and submission_id in Wave 2).
ALTER TABLE "attachments"
    ADD CONSTRAINT "attachments_size_bytes_check"
    CHECK ("size_bytes" > 0),
    ADD CONSTRAINT "attachments_owner_scope_check"
    CHECK (num_nonnulls("material_id") = 1);

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Execute inside an explicit maintenance transaction AFTER exporting "object_key" values
-- so orphaned private storage objects can be removed out-of-band if needed:
--
-- Step 1: Export stored object keys for private storage reconciliation:
--   SELECT "id", "object_key", "material_id" FROM "attachments";
--
-- Step 2: Drop domain CHECK constraints and foreign keys on "attachments":
--   BEGIN;
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_owner_scope_check";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_size_bytes_check";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_material_id_fkey";
--   ALTER TABLE "attachments" DROP CONSTRAINT IF EXISTS "attachments_uploaded_by_id_fkey";
--
-- Step 3: Drop indexes, table, and enum type:
--   DROP INDEX IF EXISTS "attachments_uploaded_by_id_created_at_idx";
--   DROP INDEX IF EXISTS "attachments_object_key_key";
--   DROP INDEX IF EXISTS "attachments_material_id_key";
--   DROP TABLE IF EXISTS "attachments";
--   DROP TYPE IF EXISTS "AttachmentScanStatus";
--   COMMIT;
