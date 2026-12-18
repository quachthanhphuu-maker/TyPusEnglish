# Vận hành và chất lượng

Dependency đề xuất: 01–10. Trạng thái: DONE (13/13 — verified 2026-12-07 on live PostgreSQL 16).

## Danh sách yêu cầu
- [x] 11-001 — Sao lưu database định kỳ — DONE
- [x] 11-002 — Kiểm thử khôi phục — DONE
- [x] 11-003 — Ghi lỗi frontend/backend — DONE
- [x] 11-004 — Giám sát trạng thái — DONE
- [x] 11-005 — Giám sát hiệu năng API/database — DONE
- [x] 11-006 — Theo dõi chi phí AI và lưu trữ — DONE
- [x] 11-007 — Unit/Integration/E2E — DONE
- [x] 11-008 — CI/CD build lint test — DONE
- [x] 11-009 — Development/Staging/Production — DONE
- [x] 11-010 — Migration và rollback — DONE
- [x] 11-011 — Kiểm tra bảo mật dependency — DONE
- [x] 11-012 — Hướng dẫn từng role — DONE
- [x] 11-013 — Gửi phản hồi và báo lỗi — DONE

## Evidence & Kiến trúc triển khai
- **Schema & Migration**: `src/frontend/prisma/schema.prisma` (`DatabaseBackupRecord`, `AppErrorLog`, `ApiPerformanceSample`, `UserFeedbackReport`) & `src/frontend/prisma/migrations/20261207153000_ops_observability_backups_and_feedback/migration.sql` (kèm `-- === ROLLBACK / RECOVERY STRATEGY ===`).
- **Domain Module**: `src/frontend/src/modules/ops/` (`contracts/ops-contract.ts`, `lib/log-sanitizer.ts`, `lib/env-validator.ts`, `services/ops-service.ts`, `queries.ts`, `actions.ts`).
- **API Routes**: `src/frontend/src/app/api/v1/ops/**` (`health`, `observatory`, `errors`, `backups`, `backups/[backupId]/verify`, `feedback`, `feedback/[feedbackId]/resolve`).
- **Frontend**: `src/frontend/src/app/[locale]/tutor/operations/**` (Operations & System Quality Dashboard), `src/frontend/src/app/[locale]/help/**` (Role-Based Help Center & Bug Report Hub), `src/frontend/src/app/[locale]/error.tsx` & `src/frontend/src/app/global-error.tsx`.
- **DevOps, Scripts, CI & Runbook**: `scripts/db-backup.ps1`, `scripts/db-restore-verify.ps1`, `.github/workflows/ci.yml`, `docs/OPERATIONS_AND_ROLLBACK.md`.

## Kết quả xác minh (2026-12-07)
- `prisma migrate deploy` & `prisma migrate status` (PostgreSQL 16): **PASSED** (`14/14` migrations up to date).
- Unit, UI & Live PostgreSQL E2E tests: `ops-readiness.test.ts` (7/7), `ops-ui.test.tsx` (3/3), `tests/integration/task10-11/postgres-ai-ops-e2e.test.ts` (3/3): **PASSED**.
- Audit bảo mật/boundary/i18n: `0` route export/CSRF issues across 19 AI+Ops routes, `0` cross-module boundary violations, `2443/2443` VI/EN keys parity.
- Full verification gate: `pnpm lint` (0 lỗi), `pnpm typecheck` (0 lỗi), `pnpm test` (**60/60 files, 261/261 tests**), `pnpm build` (**66/66 static pages**, exit 0): **PASSED**.
