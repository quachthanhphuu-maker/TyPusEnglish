# Chat và thông báo

Dependency đề xuất: 02,07. Trạng thái: VERIFIED (`09-001..014`, `09-016..029` DONE; `09-015` PARTIAL — hỗ trợ chia sẻ link phòng gọi HTTPS an toàn, native WebRTC SFU giữ ngoài phạm vi serverless theo quyết định duyệt).

Đọc [quy tắc phát triển](../DEVELOPMENT_RULES.md) và PRD trước khi lập kế hoạch. Các mục dưới đây phản ánh trạng thái xác minh thực tế ngày 2026-12-07.

## Danh sách yêu cầu
- [x] 09-001 — Chat gia sư–học sinh — DONE
- [x] 09-002 — Chat gia sư–phụ huynh — DONE
- [x] 09-003 — Chat nhóm lớp — DONE
- [x] 09-004 — Chat nhóm ba role — DONE
- [x] 09-005 — Văn bản realtime — DONE (visibility-gated polling + PostgreSQL)
- [x] 09-006 — Hình và file — DONE (private storage + `attachments_owner_scope_check`)
- [x] 09-007 — Tin nhắn thoại — DONE (`MediaRecorder` + private audio stream)
- [x] 09-008 — Trả lời tin cụ thể — DONE
- [x] 09-009 — Sửa/thu hồi — DONE (thu hồi ẩn toàn bộ `body`, `attachment`, `callRoomUrl`)
- [x] 09-010 — Đã gửi/đã đọc — DONE
- [x] 09-011 — Online/đang nhập — DONE
- [x] 09-012 — Tìm lịch sử — DONE
- [x] 09-013 — Ghim tin — DONE
- [x] 09-014 — Tắt thông báo chat — DONE
- [ ] 09-015 — Gọi thoại/video — PARTIAL (hỗ trợ chia sẻ & mở link phòng gọi `https://` đã kiểm duyệt `CALL_LINK`; hạ tầng WebRTC SFU media server riêng được giữ `BLOCKED` theo quyết định duyệt)
- [x] 09-016 — Thông báo cả lớp — DONE
- [x] 09-017 — Thông báo cá nhân/phụ huynh — DONE
- [x] 09-018 — Ghim thông báo — DONE
- [x] 09-019 — Theo dõi đã đọc — DONE
- [x] 09-020 — Bài mới — DONE
- [x] 09-021 — Nhắc deadline — DONE
- [x] 09-022 — Học sinh nộp bài — DONE
- [x] 09-023 — Chấm/trả bài — DONE
- [x] 09-024 — Nhắc lịch — DONE
- [x] 09-025 — Đổi/hủy/học bù — DONE
- [x] 09-026 — Vắng mặt — DONE
- [x] 09-027 — Báo cáo mới — DONE
- [x] 09-028 — Lời mời lớp/liên kết — DONE
- [x] 09-029 — Kết quả yêu cầu nghỉ/đổi lịch — DONE

## Kết quả xác minh (2026-12-07)
- Migration `20261204150000_messaging_and_notifications` đã áp dụng lên PostgreSQL 16 (`127.0.0.1:5433`).
- `pnpm lint`, `pnpm typecheck` & `pnpm test` (`55/55` test files, `239/239` tests — gồm `messaging-and-notifications.test.ts`, `communications-ui.test.tsx`, `postgres-parents-tuition-comms.test.ts`): Passed 100%.
