# Quản lý phụ huynh

Dependency đề xuất: 02,04,05,06. Trạng thái: VERIFIED (`07-001..07-030` DONE; riêng quy trình pháp lý `GuardianConsent` trẻ vị thành niên giữ tách biệt theo `docs/DATABASE.md`).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-07.

## Danh sách yêu cầu
- [x] 07-001 — Một phụ huynh nhiều con — DONE
- [x] 07-002 — Một học sinh nhiều phụ huynh — DONE
- [x] 07-003 — Liên kết mã/link — DONE
- [x] 07-004 — Gia sư mời phụ huynh — DONE
- [x] 07-005 — Phụ huynh yêu cầu liên kết — DONE
- [x] 07-006 — Xác nhận/thu hồi — DONE (thu hồi chặn ngay request tiếp theo)
- [x] 07-007 — Liên kết hồ sơ chưa có tài khoản — DONE
- [x] 07-008 — Chuyển hồ sơ con — DONE
- [x] 07-009 — Xem lớp và gia sư — DONE
- [x] 07-010 — Xem lịch/học bù — DONE
- [x] 07-011 — Xem điểm danh — DONE
- [x] 07-012 — Xem bài/deadline — DONE
- [x] 07-013 — Xem trạng thái bài — DONE
- [x] 07-014 — Xem điểm/nhận xét công bố — DONE
- [x] 07-015 — Xem tiến độ — DONE
- [x] 07-016 — Xem tài liệu chia sẻ — DONE
- [x] 07-017 — Xem mục tiêu — DONE
- [x] 07-018 — Xem/tải báo cáo — DONE
- [x] 07-019 — Xin nghỉ — DONE
- [x] 07-020 — Yêu cầu đổi lịch/học bù — DONE
- [x] 07-021 — Trao đổi mục tiêu — DONE
- [x] 07-022 — Phản hồi giảng dạy — DONE
- [x] 07-023 — Xác nhận đọc báo cáo — DONE
- [x] 07-024 — Nhắc lịch — DONE (qua Module 09 `dispatcher-service.ts`)
- [x] 07-025 — Thông báo đổi lịch — DONE
- [x] 07-026 — Nhắc deadline — DONE
- [x] 07-027 — Thông báo điểm — DONE
- [x] 07-028 — Thông báo vắng — DONE
- [x] 07-029 — Thông báo báo cáo mới — DONE
- [x] 07-030 — Tùy chỉnh thông báo — DONE (`NotificationPreference`)

## Kết quả xác minh (2026-12-07)
- Migration `20261204130000_parent_management_and_links` đã áp dụng lên PostgreSQL 16 (`127.0.0.1:5433`).
- `pnpm lint`, `pnpm typecheck` & `pnpm test` (`55/55` test files, `239/239` tests — gồm `parent-management-and-links.test.ts`, `parents-ui.test.tsx`, `postgres-parents-tuition-comms.test.ts`): Passed 100%.
