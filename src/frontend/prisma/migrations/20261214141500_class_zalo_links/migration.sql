-- AlterTable: add optional class-level Zalo phone & group URL columns
ALTER TABLE "classes"
  ADD COLUMN IF NOT EXISTS "zalo_phone" TEXT,
  ADD COLUMN IF NOT EXISTS "zalo_group_url" TEXT;

-- === ROLLBACK / RECOVERY STRATEGY ===
-- Forward-only recovery if class-level Zalo links need to be rolled back:
-- ALTER TABLE "classes"
--   DROP COLUMN IF EXISTS "zalo_group_url",
--   DROP COLUMN IF EXISTS "zalo_phone";
