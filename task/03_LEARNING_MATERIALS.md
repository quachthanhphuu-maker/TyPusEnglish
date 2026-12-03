# Module 03 — Tài liệu và giảng dạy (Learning Materials & Teaching Tools)

## Context & Constraints
- **App Root:** `src/frontend/` (Next.js 14 App Router, TypeScript, Prisma 6 + PostgreSQL, Auth.js v4, `next-intl` `vi`/`en`, Tailwind CSS + shadcn/ui, Vitest).
- **Mandatory Rules (`AGENTS.md`):**
  - Keep Prisma server-side inside `src/frontend/src/modules/materials/`.
  - Authorize every read and write; return allowlisted DTOs only.
  - Add all user-facing strings to both `src/frontend/messages/vi.json` and `src/frontend/messages/en.json`.
  - Never edit `.env` / `.env.local`, commit secrets, or run `prisma migrate reset`.
  - Verify with `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` in `src/frontend/`.

## Danh sách yêu cầu (03-001 – 03-024)
- [x] 03-001 — Kho tài liệu cá nhân gia sư (Tutor personal material library, isolated by tutorId) — DONE
- [x] 03-002 — Thư mục và thư mục con (Folder & subfolder tree structure with parentId navigation) — DONE
- [x] 03-003 — Phân loại chủ đề, trình độ, độ tuổi (Taxonomy by SubjectCode, ProficiencyLevel, GradeLevel) — DONE
- [x] 03-004 — Tìm kiếm, lọc, gắn thẻ (Search by keyword, filter by tags/subject/level/favorite) — DONE
- [x] 03-005 — Sao chép, chỉnh sửa, tái sử dụng (Duplicate, update metadata, reuse materials) — DONE
- [x] 03-006 — Yêu thích (Favorite/starred materials toggle) — DONE
- [x] 03-007 — Upload PDF, Word, PowerPoint, Excel (Private upload/magic-byte check/streaming download) — DONE
- [x] 03-008 — Upload hình ảnh (Private image upload + authorized inline preview) — DONE
- [x] 03-009 — Bộ Flashcard (Flashcard sets: term, definition, phonetic, example, audio, tags) — DONE
- [x] 03-010 — Phiếu bài tập in giấy (Printable worksheet generator / clean print layout) — DONE
- [x] 03-011 — Chia sẻ theo lớp hoặc học sinh (Share to entire class or individual student profiles) — DONE
- [x] 03-012 — Gắn tài liệu vào bài tập và buổi học (LessonPlan material links + Module 04 `verifyTutorOwnedMaterials` bridge) — DONE
- [x] 03-013 — Xem trực tiếp trên web (In-app viewers: PDF, images, audio, flashcard runner) — DONE
- [x] 03-014 — Tải xuống (Secure authorized streaming download `/api/v1/materials/[materialId]/download` with `nosniff`, `private, no-store`) — DONE
- [x] 03-015 — Thu hồi quyền (Revoke sharing with immediate access termination) — DONE
- [x] 03-016 — Theo dõi đã xem (Track student view logs safely via client `useEffect`) — DONE
- [ ] 03-017 — Phụ huynh xem tài liệu của con — BLOCKED (waiting on Module 07 `ParentLink` & guardian consent contract; `/[locale]/parent/materials` renders blocked state cleanly)
- [x] 03-018 — Trình phát audio chỉnh tốc độ (Real HTML5 `<audio>` player: 0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x) — DONE
- [x] 03-019 — Lặp đoạn audio (A-B loop repetition with boundary seeking & clear) — DONE
- [x] 03-020 — Transcript và phụ đề (Synchronized timestamped transcript lines with seek-to-play) — DONE
- [x] 03-021 — Từ điển Anh–Việt (In-app bilingual quick lookup dictionary) — DONE
- [x] 03-022 — Text-to-Speech (Pronunciation synthesis using Web Speech API) — DONE
- [x] 03-023 — Whiteboard (Interactive digital whiteboard with draw, shape, erase, clear, color, export PNG) — DONE
- [x] 03-024 — Giáo án và kế hoạch giảng dạy (Lesson plan authoring with objectives, timeline stages, verified attached materials) — DONE

---

## Orchestrator Split Rules & Scope
- **BE Agent owns (`w3:p4`):**
  - `prisma/schema.prisma` & `prisma/migrations/20261130160000_learning_materials/`
  - `src/modules/materials/**` (repositories, services, authorization, actions, queries)
  - `src/app/api/v1/materials/**` (REST API endpoints)
  - `src/services/api-client.ts` (`materialService`)
  - Backend Vitest tests under `src/modules/materials/__tests__/**`
- **FE Agent owns (`w3:p2`):**
  - `src/app/[locale]/tutor/materials/**` (Tutor Library, Detail, Whiteboard, Teaching Tools, Lesson Plans)
  - `src/app/[locale]/student/materials/**` (Student Shared Materials viewer)
  - `src/app/[locale]/parent/materials/**` (Parent Shared Materials viewer)
  - Teaching tools components (Audio Player with A-B loop/speed/transcript, Interactive Whiteboard Canvas, Dictionary & TTS widget, Flashcard Player, Printable Worksheet)
  - `src/components/tutor/tutor-sidebar.tsx` & `src/components/tutor/tutor-topbar.tsx` (navigation updates)
  - `messages/vi.json` and `messages/en.json` (all new material & teaching tools i18n keys)
  - Frontend Vitest tests under `src/app/[locale]/**` and `src/components/**`
- **Contract First:**
  - Freeze `src/modules/materials/contracts/material-contract.ts`, `src/modules/materials/queries.ts`, `src/modules/materials/actions.ts`, and `src/types/index.ts` before execution.

---

## Phase 1: Database & Backend Implementation (BE Agent)
1. **Prisma Models & Migration:**
   - Add models: `MaterialFolder`, `Material`, `MaterialShare`, `MaterialViewLog`, `FlashcardSet`, `FlashcardItem`, `LessonPlan`.
   - Add relations to `User`, `Class`, and `StudentProfile`.
   - Run `pnpm exec prisma generate && pnpm exec prisma migrate deploy`.
2. **Business Services & Repositories:**
   - `material-repository.ts`: CRUD for folders, materials, shares, view logs, flashcards, lesson plans.
   - `material-service.ts`:
     - Folder tree building, material filtering/search, duplicate/star, share/revoke.
     - View logging with student/parent context.
   - `teaching-tools-service.ts`: Lesson plan management, flashcard sets, worksheet generation.
3. **Server Actions & Queries:**
   - Queries: `listTutorMaterialsQuery`, `getTutorMaterialDetailQuery`, `listMaterialFoldersQuery`, `listStudentSharedMaterialsQuery`, `getStudentMaterialDetailQuery`, `listLessonPlansQuery`, `getLessonPlanDetailQuery`.
   - Actions: `createMaterialAction`, `updateMaterialAction`, `deleteMaterialAction`, `duplicateMaterialAction`, `toggleMaterialFavoriteAction`, `createFolderAction`, `updateFolderAction`, `deleteFolderAction`, `shareMaterialAction`, `revokeMaterialShareAction`, `logMaterialViewAction`, `createFlashcardSetAction`, `createLessonPlanAction`, `updateLessonPlanAction`.
4. **REST APIs & Client Wiring:**
   - `/api/v1/materials`: list, create.
   - `/api/v1/materials/[materialId]`: detail, update, delete.
   - `/api/v1/materials/[materialId]/shares`: share, revoke.
   - `/api/v1/materials/[materialId]/view`: record view.
   - Wire `materialService` in `src/services/api-client.ts`.
5. **Backend Tests:**
   - Vitest suite in `src/modules/materials/__tests__/materials-and-tools.test.ts`:
     - Tutor isolation (tutors cannot see or edit others' materials).
     - Share authorization (students only see active shares for their class/profile).
     - Revocation enforcement.
     - Folder hierarchy and cascading.

---

## Phase 2: Frontend Screens & Teaching Tools (FE Agent)
1. **Navigation:**
   - Connect sidebar item "Tài liệu & Giảng dạy" / "Learning Materials" to `/[locale]/tutor/materials` with active state.
   - Add "Tài liệu học tập" / "Materials" link to student navigation.
2. **Tutor Material Repository UI (`/[locale]/tutor/materials`):**
   - Breadcrumb folder navigation (root + subfolders).
   - Filtering bar (search keyword, subject, grade level, proficiency, type: Document/Audio/Image/Flashcard/LessonPlan, favorites toggle).
   - Card/Grid view & Table view with action menu (preview, share, duplicate, edit, delete, star).
   - Upload modal supporting PDF, Word, PowerPoint, Excel, Images, Audio, with title, tags, and category metadata.
3. **Material Detail & Sharing Drawer (`/[locale]/tutor/materials/[materialId]`):**
   - Embedded preview for PDF/images/audio.
   - Share modal: select classes or individual student profiles; view active shares list; revoke button.
   - View tracking tab: list students who have opened the material and when.
4. **Interactive Teaching Tools Suite (`/[locale]/tutor/materials/tools` & components):**
   - **Audio Player:** Variable speed (0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x), A-B loop repetition buttons, timestamped transcript box with click-to-seek.
   - **Interactive Whiteboard (`/[locale]/tutor/materials/whiteboard`):** HTML5 Canvas with pen tool, stroke colors, stroke width, shapes (rect, circle, line), eraser, clear board, undo/redo, and export image (PNG).
   - **Bilingual Dictionary & TTS Widget:** Instant search input, Vietnamese definitions, phonetics, example sentences, and "Listen" button (Web Speech API TTS).
   - **Flashcard Deck Builder & Runner:** Flip animation, mastery tracking, audio playback, print worksheet layout.
   - **Lesson Plan Builder (`/[locale]/tutor/materials/lesson-plans`):** Objectives list, timeline stages (Warm-up, Presentation, Practice, Production), attached materials picker.
5. **Student & Parent Material Views:**
   - `/[locale]/student/materials`: Real-time shared materials feed with class tags, in-app viewer, audio drill with speed/A-B loop, dictionary widget.
   - `/[locale]/parent/materials`: Read-only child's shared documents and audio resources.
6. **Localization (i18n):**
   - Add full `materials`, `teachingTools`, `whiteboard`, `lessonPlans` namespaces in both `messages/vi.json` and `messages/en.json`.
7. **UI Tests:**
   - Vitest component tests verifying navigation, folder filtering, whiteboard toolbar, audio player controls, and dictionary lookup.

---

## Phase 3: Integration & Verification Gate (Orchestrator — VERIFIED 2026-12-03)
Verified in `src/frontend/` against live PostgreSQL 16 (`127.0.0.1:5433`):
1. `prisma migrate deploy` & `prisma migrate status`: applied `20261130160000_learning_materials` and `20261203143000_files_and_materials_remediation` (database schema up to date).
2. `pnpm lint` (`next lint`): Passed (0 ESLint warnings/errors).
3. `pnpm typecheck` (`tsc --noEmit`): Passed (0 errors).
4. `pnpm test` (`vitest run`): Passed (43 files / 186 tests, including `materials-and-tools.test.ts`, `materials-ui.test.tsx`, and live PostgreSQL `tests/integration/task03-04/postgres-integration.test.ts`).
5. `pnpm build` (`next build`): Passed cleanly (17/17 static pages + dynamic SSR/API routes).
