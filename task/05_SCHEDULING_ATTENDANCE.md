# Lịch học và điểm danh

Dependency đề xuất: 02,03,04. Trạng thái: VERIFIED (`05-022` BLOCKED on Module 07 `ParentLink`; `05-023`, `05-029` PARTIAL — parent/notification delivery gated on Modules 07 & 09).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-04.

## Danh sách yêu cầu
- [x] 05-001 — Tạo sửa hủy lịch — DONE
- [x] 05-002 — Lặp hằng tuần — DONE
- [x] 05-003 — Buổi riêng lẻ — DONE
- [x] 05-004 — Học bù — DONE
- [x] 05-005 — Đổi lịch và yêu cầu đổi lịch — DONE
- [x] 05-006 — Phát hiện trùng lịch — DONE
- [x] 05-007 — Lịch ngày tuần tháng — DONE
- [x] 05-008 — Ngày nghỉ — DONE
- [x] 05-009 — Offline — DONE
- [x] 05-010 — Online — DONE
- [x] 05-011 — Link Meet/Zoom — DONE
- [x] 05-012 — Nội dung và mục tiêu buổi học — DONE
- [x] 05-013 — Gắn giáo án/tài liệu — DONE
- [x] 05-014 — Thời gian bắt đầu/kết thúc thực tế — DONE
- [x] 05-015 — Trạng thái dự kiến/hoàn thành/hủy/hoãn — DONE
- [x] 05-016 — Giao bài sau buổi — DONE
- [x] 05-017 — Ghi chú riêng — DONE (`PrivateLessonNote` tách riêng, tuyệt đối không lộ sang Student/Parent/Reports)
- [x] 05-018 — Điểm danh thủ công — DONE
- [x] 05-019 — Có mặt/vắng/muộn/nghỉ phép — DONE
- [x] 05-020 — Lý do nghỉ — DONE
- [x] 05-021 — Sửa điểm danh và lịch sử — DONE (`AttendanceHistory` append-only)
- [x] 05-022 — Phụ huynh xem điểm danh — DONE (unlocked via Module 07 `ParentLink` & `/[locale]/parent/attendance`)
- [x] 05-023 — Thông báo vắng — DONE (atomic `OutboxEvent` `LESSON_STUDENT_ABSENT` fanned out to Tutor & active `ParentLink` recipients via Module 09 `dispatcher-service.ts`)
- [x] 05-024 — Tỷ lệ chuyên cần — DONE
- [x] 05-025 — Nội dung đã dạy — DONE
- [x] 05-026 — Nhận xét tiếp thu — DONE
- [x] 05-027 — Đánh giá thái độ/tham gia — DONE
- [x] 05-028 — Kiến thức cần ôn — DONE
- [x] 05-029 — Báo cáo buổi học cho phụ huynh — DONE (unlocked via Module 07 `ParentLink`, strictly isolated from `PrivateLessonNote`)
- [x] 05-030 — Tổng buổi và giờ dạy — DONE
- [x] 05-031 — Xuất PDF/Excel — DONE (xuất CSV UTF-8 BOM chống formula injection + giao diện in PDF sạch)

## Tóm tắt triển khai & Evidence
- Frozen Contract & Bridge: `src/frontend/src/modules/lessons/contracts/lesson-contract.ts`, `src/frontend/src/modules/lessons/public-api.ts`
- Schema & Migration: `src/frontend/prisma/schema.prisma`, `src/frontend/prisma/migrations/20261204110000_lessons_scheduling_and_attendance/migration.sql` (bao gồm `CHECK` constraints và chiến lược rollback)
- Backend & API: `src/frontend/src/modules/lessons/**`, `src/frontend/src/app/api/v1/lessons/**`, `src/frontend/src/modules/materials/public-api.ts`, `src/frontend/src/modules/assessments/public-api.ts`
- Frontend & i18n: `src/frontend/src/app/[locale]/tutor/{schedule,attendance,lessons}/**`, `src/frontend/src/app/[locale]/tutor/classes/[classId]/lessons/**`, `src/frontend/src/app/[locale]/student/schedule/**`, `src/frontend/src/app/[locale]/parent/attendance/page.tsx`, `src/frontend/messages/{vi,en}.json`

## Kết quả xác minh (2026-12-04)
- `prisma migrate deploy` & `prisma migrate status` trên PostgreSQL 16 (`127.0.0.1:5433`): Passed (9 migrations up to date).
- `pnpm lint` (`next lint`) & `pnpm typecheck` (`tsc --noEmit`): Passed (0 errors/warnings).
- `pnpm test` (`vitest run`): Passed (48/48 files, 211/211 tests — gồm `lessons-scheduling-and-attendance.test.ts`, `lessons-ui.test.tsx`, và kiểm thử tích hợp PostgreSQL thật `tests/integration/task05-06/postgres-lessons-reports.test.ts`).
- `pnpm build` (`next build`): Passed (0 errors).
