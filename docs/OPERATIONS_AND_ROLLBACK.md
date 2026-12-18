# TyPusEnglish — Operations, Multi-Environment & Rollback Runbook

This runbook documents production readiness procedures for TyPusEnglish (`11-001`, `11-002`, `11-009`, `11-010`).

---

## 1. Multi-Environment Profiles (`11-009`)

TyPusEnglish separates runtime configuration into four explicit profiles resolved via `APP_ENV` / `VERCEL_ENV` / `NODE_ENV`:

| Profile | Purpose | Required Env Vars | Optional Capabilities |
| :--- | :--- | :--- | :--- |
| `development` | Local developer workstation | `DATABASE_URL`, `NEXTAUTH_SECRET` (or `AUTH_SECRET`) | Local private storage (`PRIVATE_STORAGE_DIR`), Mock/Gemini AI, Gmail/SMTP, OAuth |
| `test` | Automated CI & Vitest runs | `DATABASE_URL`, `NEXTAUTH_SECRET` | Isolated mocks and test doubles |
| `staging` | Pre-production verification | `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | S3-compatible private bucket, Gemini API key, Email delivery |
| `production` | Live tutor/student/parent traffic | `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | S3-compatible private bucket (`S3_*`), `GEMINI_API_KEY`, Gmail/SMTP, OAuth |

### Environment Security Rules
- **Never** commit `.env`, `.env.local`, or secret keys to Git.
- `validateEnvironmentProfile()` checks **presence only** (boolean) and never exposes raw secret values in API responses or logs.
- Private file storage (`PRIVATE_STORAGE_DIR` or S3 bucket) must **never** resolve inside `public/`.

---

## 2. Automated Database Backup & Restore Verification (`11-001`, `11-002`)

### Scheduled Logical Backups
Run `scripts/db-backup.ps1` via Windows Task Scheduler, cron, or managed PostgreSQL snapshot automation:

```powershell
# Export DATABASE_URL from your secrets manager first
.\scripts\db-backup.ps1 -OutputDir "D:\Backups\TyPusEnglish" -Label "nightly" -RetentionDays 14
```

What it guarantees:
- Non-destructive `pg_dump --format=custom --no-owner --no-privileges`.
- Refuses to write backups inside any `public/` directory.
- Generates a `.sha256` sidecar checksum alongside every `.dump` file.
- Prunes expired local archives older than `-RetentionDays`.

### Restore Integrity Verification
Verify every backup archive before relying on it for disaster recovery:

```powershell
# 1. Non-destructive checksum + pg_restore archive TOC verification
.\scripts\db-restore-verify.ps1 -BackupFile "D:\Backups\TyPusEnglish\typus_nightly_20261207_020000Z.dump"

# 2. Full isolated restore drill into an ephemeral scratch database (NEVER live DATABASE_URL)
.\scripts\db-restore-verify.ps1 `
  -BackupFile "D:\Backups\TyPusEnglish\typus_nightly_20261207_020000Z.dump" `
  -VerifyTargetDatabaseUrl "postgresql://postgres:postgres@localhost:5432/typus_restore_drill"
```

In-app operational snapshots can also be triggered and verified by tutors from `/{locale}/tutor/operations` (`POST /api/v1/ops/backups` and `POST /api/v1/ops/backups/:backupId/verify`), recording SHA-256 table row count snapshots in `database_backup_records`.

---

## 3. Health Monitoring, Error Scrubbing & Cost Observatory (`11-003` .. `11-006`)

- **Public Readiness Probe**: `GET /api/v1/ops/health` returns `200` (`HEALTHY`/`DEGRADED`) or `503` (`DOWN`) with DB latency, applied migration count, private storage outside-`public/` status, and `OutboxEvent` backlog — with zero secrets.
- **Tutor Operations Observatory**: `GET /api/v1/ops/observatory` (tutor-only) aggregates API `p95`/`avg`/`max` latency samples, AI token & USD cent usage (`getAiSystemCostTelemetryBridge`), verified attachment storage usage/quotas, sanitized error logs, backup ledger, migration rollback audit, and dependency security posture.
- **Error Log Sanitization**: All frontend/backend errors pass through `sanitizeErrorLogMessage()` to strip Bearer tokens, JWTs, cookies, passwords, emails, phone numbers, API keys, and `DATABASE_URL` strings before persisting to `app_error_logs`.

---

## 4. Database Migration & Rollback Strategy (`11-010`)

### Forward Deployment Checklist
1. Take a verified backup (`scripts/db-backup.ps1` + `scripts/db-restore-verify.ps1`).
2. Validate schema and CI checks:
   ```powershell
   cd src/frontend
   pnpm exec prisma validate
   pnpm lint
   pnpm typecheck
   pnpm test
   ```
3. Apply migrations in staging first, then production:
   ```powershell
   pnpm exec prisma migrate deploy
   ```
4. Verify `GET /api/v1/ops/health` returns `overallStatus: "HEALTHY"` and expected `appliedMigrationsCount`.

### Rollback Procedure
- **Never** run `prisma migrate reset` on staging or production.
- Every new migration under `src/frontend/prisma/migrations/*/migration.sql` documents a `-- === ROLLBACK / RECOVERY STRATEGY ===` block at the bottom.
- Preferred recovery order:
  1. **App-level rollback**: Re-deploy the previous application image if the migration is additive (expand-and-contract pattern).
  2. **Targeted SQL rollback**: Execute the documented rollback SQL from the migration file during a maintenance window, then mark it rolled back with:
     ```powershell
     pnpm exec prisma migrate resolve --rolled-back <migration_name>
     ```
  3. **Point-in-time / snapshot restore**: If data was mutated destructively, restore the pre-deploy verified `.dump` backup into a clean target database and cut over `DATABASE_URL`.
