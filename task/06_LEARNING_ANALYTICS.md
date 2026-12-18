# Tiến độ và báo cáo

Dependency đề xuất: 04,05. Trạng thái: VERIFIED (`06-023` PARTIAL — chia sẻ cho Học sinh có tài khoản đã hoàn tất; chia sẻ sang Phụ huynh chờ Module 07 `ParentLink`).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-04.

## Danh sách yêu cầu
- [x] 06-001 — Tổng quan học sinh/lớp — DONE
- [x] 06-002 — Bài đã giao/chờ chấm — DONE
- [x] 06-003 — Kết quả từng học sinh — DONE
- [x] 06-004 — Kết quả từng lớp — DONE
- [x] 06-005 — Biểu đồ điểm theo thời gian — DONE
- [x] 06-006 — Tỷ lệ hoàn thành bài — DONE (phân biệt `null` chưa nộp/chưa chấm với điểm `0`)
- [x] 06-007 — Tỷ lệ chuyên cần — DONE (qua read-only bridge `@/modules/lessons/public-api`)
- [x] 06-008 — Phát hiện thường xuyên bỏ bài/nghỉ — DONE
- [x] 06-009 — Lịch sử học cá nhân — DONE
- [x] 06-010 — Lịch sử điểm và nhận xét — DONE
- [x] 06-011 — Tiến bộ tuần/tháng/năm — DONE
- [x] 06-012 — Mục tiêu cá nhân — DONE
- [x] 06-013 — Theo dõi mục tiêu — DONE
- [x] 06-014 — Số từ vựng đã học — DONE
- [x] 06-015 — Kết quả nghe nói đọc viết từ bài tập — DONE
- [x] 06-016 — Learning Streak — DONE
- [x] 06-017 — Báo cáo tuần — DONE
- [x] 06-018 — Báo cáo tháng — DONE
- [x] 06-019 — Tổng kết khóa — DONE
- [x] 06-020 — Tổng hợp điểm/bài/điểm danh — DONE (tuyệt đối không chạm `Tuition` hoặc `PrivateLessonNote`)
- [x] 06-021 — Gia sư chỉnh sửa trước công bố — DONE
- [x] 06-022 — Đề xuất mục tiêu tiếp theo — DONE
- [x] 06-023 — Chia sẻ báo cáo — DONE (atomic immutable `ReportVersion` + `ReportRecipient` cho cả Học sinh và Phụ huynh có `ParentLink` hoạt động + `acknowledgeParentReport`)
- [x] 06-024 — Lịch sử báo cáo — DONE (phiên bản bất biến `v1..vN`)
- [x] 06-025 — Xuất PDF/Excel — DONE (xuất CSV UTF-8 BOM chống formula injection + giao diện in PDF sạch)

## Tóm tắt triển khai & Evidence
- Frozen Contract: `src/frontend/src/modules/reports/contracts/report-contract.ts`
- Schema & Migration: `src/frontend/prisma/schema.prisma`, `src/frontend/prisma/migrations/20261204120000_reports_analytics_goals_and_streaks/migration.sql` (kèm `CHECK` constraints và chiến lược rollback)
- Backend & API: `src/frontend/src/modules/reports/**`, `src/frontend/src/app/api/v1/reports/**`
- Frontend & i18n: `src/frontend/src/app/[locale]/tutor/{analytics,reports}/**`, `src/frontend/src/app/[locale]/tutor/classes/[classId]/reports/**`, `src/frontend/src/app/[locale]/student/{progress,results}/**`, `src/frontend/src/app/[locale]/parent/reports/page.tsx`, `src/frontend/messages/{vi,en}.json`

## Kết quả xác minh (2026-12-04)
- `prisma migrate deploy` & `prisma migrate status` trên PostgreSQL 16 (`127.0.0.1:5433`): Passed (9 migrations up to date).
- `pnpm lint` (`next lint`) & `pnpm typecheck` (`tsc --noEmit`): Passed (0 errors/warnings).
- `pnpm test` (`vitest run`): Passed (48/48 files, 211/211 tests — gồm `reports-and-analytics.test.ts`, `reports-ui.test.tsx`, và kiểm thử tích hợp PostgreSQL thật `tests/integration/task05-06/postgres-lessons-reports.test.ts`).
- `pnpm build` (`next build`): Passed (0 errors).
