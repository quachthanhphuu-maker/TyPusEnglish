# Bài tập và chấm bài

Dependency đề xuất: 02,03. Trạng thái: VERIFIED (04-029 BLOCKED on Module 07 `ParentLink`).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-03.

## Danh sách yêu cầu
- [x] 04-001 — Tạo, sửa, sao chép, lưu trữ bài tập — DONE
- [x] 04-002 — Giao cá nhân hoặc lớp — DONE
- [x] 04-003 — Thời gian mở bài và deadline — DONE
- [x] 04-004 — Nộp muộn — DONE
- [x] 04-005 — Gia hạn cá nhân — DONE
- [x] 04-006 — Lên lịch giao bài — DONE
- [x] 04-007 — Ngân hàng bài tập — DONE
- [x] 04-008 — Trắc nghiệm một/nhiều đáp án — DONE
- [x] 04-009 — Điền từ — DONE
- [x] 04-010 — Nối từ với nghĩa/hình — DONE
- [x] 04-011 — Sắp xếp câu — DONE
- [x] 04-012 — Đúng sai — DONE
- [x] 04-013 — Viết và tự luận — DONE
- [x] 04-014 — Nghe audio/video — DONE
- [x] 04-015 — Nói và ghi âm — DONE
- [x] 04-016 — Đọc hiểu — DONE
- [x] 04-017 — Flashcard — DONE
- [x] 04-018 — Đính kèm PDF, Word, hình — DONE
- [x] 04-019 — Nộp file/hình/PDF — DONE
- [x] 04-020 — Sửa hoặc nộp lại — DONE
- [x] 04-021 — Lịch sử lần nộp — DONE
- [x] 04-022 — Tự chấm câu có đáp án — DONE
- [x] 04-023 — Chấm thủ công — DONE
- [x] 04-024 — Điểm từng câu — DONE
- [x] 04-025 — Nhận xét từng câu/toàn bài — DONE
- [x] 04-026 — Trả bài yêu cầu sửa — DONE
- [x] 04-027 — Công bố điểm và đáp án — DONE
- [x] 04-028 — Học sinh xem điểm/lời giải — DONE
- [x] 04-029 — Phụ huynh xem kết quả công bố — DONE (unlocked via Module 07 `ParentLink` & verified in `parents-ui.test.tsx` + `parent-management-and-links.test.ts`)
- [x] 04-030 — Thống kê trạng thái bài — DONE
- [x] 04-031 — Làm bài trực tuyến — DONE
- [x] 04-032 — Gia sư nhập kết quả thay học sinh chưa có tài khoản — DONE

## Tóm tắt triển khai & Evidence
- Frozen Contract: `src/frontend/src/modules/assessments/contracts/assessment-contract.ts`
- Schema & Migration: `src/frontend/prisma/schema.prisma`, `src/frontend/prisma/migrations/20261203153000_assessments_and_grading/migration.sql` (including rollback strategy & `attachments_owner_scope_check`)
- Backend & Security: `src/frontend/src/modules/assessments/**` (11 `QuestionType`s, `AssignmentVersion` immutable freeze, deterministic MATCHING/ORDERING shuffle, strict pre-publish DTO redaction gate, atomic `IdempotencyRecord` submission, private disk/S3 attachments via `IPrivateStorageProvider`, CSRF origin guard on all mutation Route Handlers under `src/frontend/src/app/api/v1/assessments/**`)
- Frontend UI & Tests: `src/frontend/src/app/[locale]/tutor/assessments/**`, `src/frontend/src/app/[locale]/tutor/assignments/**`, `src/frontend/src/app/[locale]/tutor/classes/[classId]/assignments/**`, `src/frontend/src/app/[locale]/student/assignments/**`, `src/frontend/src/modules/dashboards/components/student-assignments-view.tsx`, `src/frontend/messages/{vi,en}.json`

## Kết quả xác minh (2026-12-03)
- `prisma migrate deploy` & `prisma migrate status` on live PostgreSQL 16 (`127.0.0.1:5433`): Passed (all 7 migrations applied, up to date).
- `pnpm lint` (`next lint`): Passed (0 ESLint warnings/errors).
- `pnpm typecheck` (`tsc --noEmit`): Passed (0 errors).
- `pnpm test` (`vitest run`): Passed (43/43 files, 186/186 tests, including `assessments-and-grading.test.ts`, `assessments-ui.test.tsx`, and live PostgreSQL `tests/integration/task03-04/postgres-integration.test.ts`).
- `pnpm build` (`next build`): Passed (0 errors).
- Independent Integration & Security Review: Passed (CSRF origin guard on all write routes, strict pre-publish redaction, private storage outside `public/`, module boundary imports via `@/modules/materials/public-api`).
