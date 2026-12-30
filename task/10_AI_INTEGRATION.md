# AI hỗ trợ học tập

Dependency đề xuất: 03,04,06. Trạng thái: DONE (41/41 — verified 2026-12-07 on live PostgreSQL 16).

## Danh sách yêu cầu
- [x] 10-001 — Tạo bài theo chủ đề/trình độ — DONE
- [x] 10-002 — Tạo bài từ PDF/Word/hình — DONE
- [x] 10-003 — Tạo bài từ đoạn văn — DONE
- [x] 10-004 — Trắc nghiệm — DONE
- [x] 10-005 — Điền/nối/sắp xếp — DONE
- [x] 10-006 — Đọc hiểu — DONE
- [x] 10-007 — Nội dung nghe/audio — DONE
- [x] 10-008 — Bài nói/viết — DONE
- [x] 10-009 — Đáp án/lời giải — DONE
- [x] 10-010 — Điều chỉnh độ khó — DONE
- [x] 10-011 — Nhiều phiên bản — DONE
- [x] 10-012 — Flashcard tự động — DONE
- [x] 10-013 — Phiếu bài in — DONE
- [x] 10-014 — Giáo án theo chủ đề/thời lượng — DONE
- [x] 10-015 — Kế hoạch tuần/tháng — DONE
- [x] 10-016 — Hoạt động theo tuổi — DONE
- [x] 10-017 — Hội thoại/câu chuyện — DONE
- [x] 10-018 — Đơn giản hóa nội dung — DONE
- [x] 10-019 — Bài dựa trên lỗi sai — DONE
- [x] 10-020 — Gợi ý điểm viết — DONE
- [x] 10-021 — Lỗi chính tả/ngữ pháp — DONE
- [x] 10-022 — Giải thích và sửa lỗi — DONE
- [x] 10-023 — Gợi ý nhận xét — DONE
- [x] 10-024 — Nhận xét tổng hợp — DONE
- [x] 10-025 — AI English Tutor — DONE
- [x] 10-026 — Giải thích từ vựng/ngữ pháp — DONE
- [x] 10-027 — Gợi ý từng bước — DONE
- [x] 10-028 — Bài cá nhân hóa — DONE
- [x] 10-029 — Từ cần ôn — DONE
- [x] 10-030 — Gia sư kiểm soát quyền AI — DONE
- [x] 10-031 — Tóm tắt tuần/tháng — DONE
- [x] 10-032 — Phân tích mạnh/yếu — DONE
- [x] 10-033 — Mục tiêu tiếp theo — DONE
- [x] 10-034 — Soạn báo cáo phụ huynh — DONE
- [x] 10-035 — Cảnh báo giảm tiến độ — DONE
- [x] 10-036 — Gia sư duyệt nội dung trước giao — DONE
- [x] 10-037 — Gia sư duyệt điểm trước công bố — DONE
- [x] 10-038 — Lịch sử nội dung AI — DONE
- [x] 10-039 — Giới hạn chi phí — DONE
- [x] 10-040 — Bảo vệ dữ liệu cá nhân — DONE
- [x] 10-041 — Giới hạn đáp án trực tiếp khi đang làm bài — DONE

## Evidence & Kiến trúc triển khai
- **Schema & Migration**: `src/frontend/prisma/schema.prisma` (`Entitlement`, `AiDraftRecord`, `ClassAiPolicy`, `StudentAiTutorTurn`) & `src/frontend/prisma/migrations/20261207143000_ai_integration_and_entitlements/migration.sql` (kèm `CHECK` constraints và `-- === ROLLBACK / RECOVERY STRATEGY ===`).
- **Domain Module**: `src/frontend/src/modules/ai/` (`contracts/ai-contract.ts`, `lib/pii-scrubber.ts`, `server/ai-provider.ts` hỗ trợ Gemini live REST + deterministic fallback, `services/ai-authoring-service.ts`, `services/student-tutor-service.ts`, `queries.ts`, `actions.ts`, `public-api.ts`).
- **API Routes**: `src/frontend/src/app/api/v1/ai/**` (12 routes, tất cả mutation route đều ép `assertSameOriginMutation` và `Cache-Control: private, no-store`).
- **Frontend**: `src/frontend/src/app/[locale]/tutor/ai/**` (AI Studio, Entitlement & Cost Cap Banner, Exam/Teaching Tools/Writing Grader/Progress Insight, Mandatory Human Review Queue, Class AI Policies), `src/frontend/src/app/[locale]/student/ai-tutor/**` (Student AI English Tutor với Socratic Anti-Cheat banner & Mini-Quiz runner), và song ngữ đầy đủ VI/EN trong `messages/vi.json`, `messages/en.json`.

## Kết quả xác minh (2026-12-18)
- `prisma migrate status` (PostgreSQL 16): **PASSED** (`15/15` migrations up to date — zero schema changes added for Exam Paper Generator & A4 Print).
- Structured AI Exam Paper Generator, Interactive Review Workbench (KaTeX, drag-and-drop, single-question regeneration, explicit deterministic fallback, 3/15m & 30/15m rate limits), and Printable Vietnamese A4 Exam Paper (`/[locale]/tutor/exams/[id]/print` with reproducible 101/102 shuffling & strict Answer Key hiding): **DONE & VERIFIED**.
- Unit, UI & Live PostgreSQL E2E tests: `exam-paper-generator.test.ts` (3/3), `exam-print.test.tsx` (3/3), `ai-integration-and-guardrails.test.ts` (6/6), `ai-ui.test.tsx` (3/3), `postgres-ai-ops-e2e.test.ts` (3/3): **PASSED**.
- Full verification gate: `pnpm lint` (0 lỗi), `pnpm typecheck` (0 lỗi), `pnpm test` (**62/62 files, 272/272 tests**), `pnpm build` (exit 0): **PASSED**.
