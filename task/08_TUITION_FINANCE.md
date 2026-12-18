# Học phí và tài chính

Dependency đề xuất: 05,07. Trạng thái: VERIFIED (`08-001..08-040` DONE theo quyết định duyệt của task owner; tuyệt đối cô lập khỏi `Reports`).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-07.

## Danh sách yêu cầu
- [x] 08-001 — Học phí từng học sinh — DONE
- [x] 08-002 — Học phí từng lớp — DONE
- [x] 08-003 — Theo buổi — DONE
- [x] 08-004 — Theo giờ — DONE
- [x] 08-005 — Cố định tháng — DONE
- [x] 08-006 — Gói trả trước — DONE
- [x] 08-007 — Giảm học phí — DONE
- [x] 08-008 — Lịch sử mức phí — DONE
- [x] 08-009 — Quy tắc nghỉ/học bù — DONE
- [x] 08-010 — Tự tính từ buổi hoàn thành — DONE
- [x] 08-011 — Khoản thu thủ công — DONE
- [x] 08-012 — Bảng phí tháng — DONE
- [x] 08-013 — Ngày đến hạn — DONE
- [x] 08-014 — Ghi nhận thanh toán thủ công — DONE
- [x] 08-015 — Thanh toán một phần — DONE
- [x] 08-016 — Trạng thái chưa đóng/một phần/đã đóng/quá hạn — DONE
- [x] 08-017 — Công nợ — DONE
- [x] 08-018 — Lịch sử thanh toán — DONE (append-only `TuitionPayment`)
- [x] 08-019 — Điều chỉnh và lịch sử — DONE (`TuitionChargeAdjustment` + linked `REVERSAL`)
- [x] 08-020 — Phiếu thu PDF — DONE
- [x] 08-021 — Tiền mặt — DONE
- [x] 08-022 — Chuyển khoản — DONE
- [x] 08-023 — Tài khoản ngân hàng gia sư — DONE
- [x] 08-024 — VietQR số tiền/nội dung — DONE
- [x] 08-025 — Ảnh minh chứng — DONE (private storage + `attachments_owner_scope_check`)
- [x] 08-026 — Gia sư xác nhận — DONE
- [x] 08-027 — Phụ huynh xem phí từng con — DONE
- [x] 08-028 — Chi tiết cách tính — DONE
- [x] 08-029 — Lịch sử và công nợ — DONE
- [x] 08-030 — Thông báo khoản mới — DONE (qua `OutboxEvent` `TUITION_CHARGE_CREATED` -> Module 09)
- [x] 08-031 — Nhắc đến hạn/quá hạn — DONE (qua Module 09 `dispatcher-service.ts`)
- [x] 08-032 — Xem/tải phiếu thu — DONE
- [x] 08-033 — Yêu cầu kiểm tra khoản phí — DONE (`TuitionInquiry`)
- [x] 08-034 — Thu nhập tuần/tháng/năm — DONE
- [x] 08-035 — Thu nhập theo lớp/học sinh — DONE
- [x] 08-036 — Đã thu/chưa thu — DONE
- [x] 08-037 — Biểu đồ tăng trưởng — DONE
- [x] 08-038 — Giờ dạy và thu nhập mỗi giờ — DONE
- [x] 08-039 — Dự kiến thu nhập — DONE
- [x] 08-040 — Xuất PDF/Excel — DONE (CSV UTF-8 BOM chống formula injection + in PDF)

## Kết quả xác minh (2026-12-07)
- Migration `20261204140000_tuition_and_finance` đã áp dụng lên PostgreSQL 16 (`127.0.0.1:5433`).
- `pnpm lint`, `pnpm typecheck` & `pnpm test` (`55/55` test files, `239/239` tests — gồm `tuition-and-finance.test.ts`, `tuition-ui.test.tsx`, `postgres-parents-tuition-comms.test.ts`): Passed 100%.
