import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  ExamPaperSchema,
  GenerateExamPaperInputSchema,
  distributeExamPoints,
  type ExamPaperDTO,
} from '../contracts/exam-paper-schema';

vi.mock('server-only', () => ({}));

const rateLimitCounts = new Map<string, number>();
vi.mock('@/lib/rate-limit', () => ({
  consumePersistentRateLimit: vi.fn(
    async (_db: unknown, identifier: string, _secret: string, limit: number) => {
      const current = rateLimitCounts.get(identifier) ?? 0;
      if (current >= limit) return false;
      rateLimitCounts.set(identifier, current + 1);
      return true;
    },
  ),
}));

interface MemEntitlement {
  userId: string;
  planTier: 'BASIC' | 'PRO';
  status: 'ACTIVE' | 'EXPIRED';
  monthlyTokenLimit: number;
  monthlyBudgetUsdCents: number;
  expiresAt: Date | null;
  updatedAt: Date;
}

interface MemDraft {
  id: string;
  ownerTutorId: string;
  kind: 'EXAM_QUESTIONS';
  title: string;
  subjectCode: 'ENGLISH' | 'MATH' | 'PHYSICS' | 'CHEMISTRY' | 'LITERATURE' | 'SCIENCE' | 'OTHER';
  proficiencyLevel: 'INTERMEDIATE';
  reviewStatus: 'DRAFT_PENDING_REVIEW' | 'APPROVED_COMMITTED' | 'DISCARDED';
  providerName: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
  piiScrubbedCount: number;
  payload: unknown;
  committedTargetType: string | null;
  committedTargetId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const state = {
  entitlements: new Map<string, MemEntitlement>(),
  drafts: new Map<string, MemDraft>(),
  exams: new Map<string, Record<string, unknown>>(),
  questions: [] as Array<Record<string, unknown>>,
  options: [] as Array<Record<string, unknown>>,
  seq: 1,
};

function nextId(prefix: string) {
  state.seq += 1;
  return `${prefix}_${state.seq}`;
}

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn(async () => [{ count: 1 }]),
    entitlement: {
      findUnique: vi.fn(async ({ where }: { where: { userId: string } }) =>
        state.entitlements.get(where.userId) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Partial<MemEntitlement> & { userId: string } }) => {
        const rec: MemEntitlement = {
          userId: data.userId,
          planTier: data.planTier ?? 'BASIC',
          status: data.status ?? 'ACTIVE',
          monthlyTokenLimit: data.monthlyTokenLimit ?? 500_000,
          monthlyBudgetUsdCents: data.monthlyBudgetUsdCents ?? 1500,
          expiresAt: data.expiresAt ?? null,
          updatedAt: new Date(),
        };
        state.entitlements.set(rec.userId, rec);
        return rec;
      }),
    },
    aiDraftRecord: {
      findMany: vi.fn(async ({ where }: { where: { ownerTutorId: string } }) =>
        Array.from(state.drafts.values()).filter((d) => d.ownerTutorId === where.ownerTutorId),
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        state.drafts.get(where.id) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date();
        const rec: MemDraft = {
          id: nextId('draft'),
          ownerTutorId: String(data.ownerTutorId),
          kind: 'EXAM_QUESTIONS',
          title: String(data.title),
          subjectCode: (data.subjectCode as MemDraft['subjectCode']) ?? 'MATH',
          proficiencyLevel: 'INTERMEDIATE',
          reviewStatus: 'DRAFT_PENDING_REVIEW',
          providerName: String(data.providerName),
          promptTokens: Number(data.promptTokens),
          completionTokens: Number(data.completionTokens),
          estimatedCostUsdCents: Number(data.estimatedCostUsdCents),
          piiScrubbedCount: Number(data.piiScrubbedCount ?? 0),
          payload: data.payload,
          committedTargetType: null,
          committedTargetId: null,
          reviewedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        state.drafts.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const cur = state.drafts.get(where.id);
        if (!cur) throw new Error('NOT_FOUND');
        const next: MemDraft = {
          ...cur,
          ...(data as Partial<MemDraft>),
          updatedAt: new Date(),
        };
        state.drafts.set(where.id, next);
        return next;
      }),
    },
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        exam: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            const id = nextId('exam');
            const rec = { id, ...data };
            state.exams.set(id, rec);
            return rec;
          }),
        },
        examQuestion: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            const id = nextId('q');
            const rec = { id, ...data };
            state.questions.push(rec);
            return rec;
          }),
        },
        questionOption: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            const id = nextId('opt');
            const rec = { id, ...data };
            state.options.push(rec);
            return rec;
          }),
        },
        aiDraftRecord: {
          update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
            const cur = state.drafts.get(where.id)!;
            const next = { ...cur, ...(data as Partial<MemDraft>) };
            state.drafts.set(where.id, next);
            return next;
          }),
        },
        auditEvent: {
          create: vi.fn(async () => ({ id: nextId('audit') })),
        },
      };
      return cb(tx);
    }),
  },
}));

const tutorA: UserDTO = {
  id: 'tutor_exam_a',
  name: 'Tutor Exam A',
  email: 'tutor.a@synthetic.local',
  username: 'tutor_exam_a',
  authMethods: ['password'],
  roles: ['tutor'],
  activeWorkspace: 'tutor',
  onboardingStatus: 'COMPLETE',
};

const tutorB: UserDTO = {
  ...tutorA,
  id: 'tutor_exam_b',
  email: 'tutor.b@synthetic.local',
  username: 'tutor_exam_b',
};

const studentActor: UserDTO = {
  ...tutorA,
  id: 'student_exam_1',
  roles: ['student'],
  activeWorkspace: 'student',
};

const originalGeminiKey = process.env.GEMINI_API_KEY;

beforeEach(() => {
  state.entitlements.clear();
  state.drafts.clear();
  state.exams.clear();
  state.questions = [];
  state.options = [];
  rateLimitCounts.clear();
  delete process.env.GEMINI_API_KEY;
});

afterEach(() => {
  if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalGeminiKey;
  vi.restoreAllMocks();
});

describe('Tutor AI Exam Paper Generator, Regeneration & Question Bank Commit', () => {
  it('validates ExamPaperSchema, difficulty sum=100, question counts, and exact score consistency', () => {
    const badDist = GenerateExamPaperInputSchema.safeParse({
      title: 'Kiểm tra Toán 9',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 9',
      topic: 'Phương trình bậc hai',
      mcqCount: 4,
      essayCount: 1,
      difficultyDistribution: { easy: 50, medium: 30, hard: 10 },
      totalScore: 10,
      language: 'vi',
    });
    expect(badDist.success).toBe(false);

    const pts = distributeExamPoints(6, 2, 10);
    const sum = [...pts.mcqPoints, ...pts.essayPoints].reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - 10)).toBeLessThanOrEqual(0.01);

    const mismatchedPaper = ExamPaperSchema.safeParse({
      header: {
        title: 'Test',
        subjectCode: 'MATH',
        gradeLevel: '9',
        topic: 'Algebra',
        durationMinutes: 45,
        totalScore: 10,
        language: 'vi',
      },
      sections: [
        { id: 'sec_mcq', title: 'PHẦN I', questionType: 'MCQ_SINGLE' },
      ],
      questions: [
        {
          id: 'q1',
          sectionId: 'sec_mcq',
          questionType: 'MCQ_SINGLE',
          prompt: 'Solve $x + 2 = 5$',
          options: [
            { id: 'o1', text: '3', isCorrect: true },
            { id: 'o2', text: '2', isCorrect: false },
          ],
          difficulty: 'EASY',
          points: 4, // mismatches totalScore=10
        },
      ],
    });
    expect(mismatchedPaper.success).toBe(false);
  });

  it('enforces Tutor RBAC, Pro entitlement, 3/15m rate limit, PII scrub, and explicit deterministic fallback', async () => {
    const { generateStructuredExamPaperDraft } = await import('../services/ai-authoring-service');

    // Student is forbidden
    await expect(
      generateStructuredExamPaperDraft(studentActor, {
        title: 'Đề Toán 9',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 9',
        topic: 'Phương trình bậc hai',
        durationMinutes: 45,
        mcqCount: 4,
        essayCount: 1,
        difficultyDistribution: { easy: 40, medium: 40, hard: 20 },
        totalScore: 10,
        language: 'vi',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // BASIC tutor is blocked by Pro gate
    await expect(
      generateStructuredExamPaperDraft(tutorA, {
        title: 'Đề Toán 9',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 9',
        topic: 'Phương trình bậc hai',
        durationMinutes: 45,
        mcqCount: 4,
        essayCount: 1,
        difficultyDistribution: { easy: 40, medium: 40, hard: 20 },
        totalScore: 10,
        language: 'vi',
      }),
    ).rejects.toMatchObject({ code: 'PRO_ENTITLEMENT_REQUIRED' });

    // Upgrade to PRO
    state.entitlements.set(tutorA.id, {
      userId: tutorA.id,
      planTier: 'PRO',
      status: 'ACTIVE',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: 1500,
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });

    const draft1 = await generateStructuredExamPaperDraft(tutorA, {
      title: 'Kiểm tra giữa kỳ Toán 9',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 9',
      topic: 'Phương trình bậc hai và hệ thức Vi-ét',
      sourceText: 'Liên hệ student@test.com để nhận tài liệu ôn tập.',
      durationMinutes: 45,
      mcqCount: 6,
      essayCount: 2,
      difficultyDistribution: { easy: 50, medium: 30, hard: 20 },
      totalScore: 10,
      language: 'vi',
    });

    expect(draft1.piiScrubbedCount).toBeGreaterThanOrEqual(1);
    expect(draft1.payload.kind).toBe('EXAM_QUESTIONS');
    const paper = draft1.payload.kind === 'EXAM_QUESTIONS' ? draft1.payload.examPaper! : null;
    expect(paper).toBeTruthy();
    expect(paper!.questions).toHaveLength(8);
    expect(paper!.generationMeta?.isFallback).toBe(true);
    expect(paper!.generationMeta?.fallbackReason).toBe('MISSING_API_KEY');
    const sumPoints = paper!.questions.reduce((acc, q) => acc + q.points, 0);
    expect(Math.abs(sumPoints - 10)).toBeLessThanOrEqual(0.05);

    // 2nd & 3rd calls succeed; 4th call hits 3/15m rate limit!
    await generateStructuredExamPaperDraft(tutorA, {
      title: 'Đề 2',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Grade 10',
      topic: 'Present Perfect',
      durationMinutes: 30,
      mcqCount: 3,
      essayCount: 1,
      difficultyDistribution: { easy: 50, medium: 50, hard: 0 },
      totalScore: 10,
      language: 'en',
    });
    await generateStructuredExamPaperDraft(tutorA, {
      title: 'Đề 3',
      subjectCode: 'PHYSICS',
      gradeLevel: 'Lớp 10',
      topic: 'Định luật Newton',
      durationMinutes: 45,
      mcqCount: 4,
      essayCount: 0,
      difficultyDistribution: { easy: 50, medium: 25, hard: 25 },
      totalScore: 10,
      language: 'vi',
    });
    await expect(
      generateStructuredExamPaperDraft(tutorA, {
        title: 'Đề 4 - Quá giới hạn',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 9',
        topic: 'Hình học',
        durationMinutes: 45,
        mcqCount: 4,
        essayCount: 0,
        difficultyDistribution: { easy: 50, medium: 50, hard: 0 },
        totalScore: 10,
        language: 'vi',
      }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('regenerates a single question independently, allows Basic/expired-Pro draft edits, and commits safely to Question Bank without leaking answers in metadata', async () => {
    const {
      commitReviewedAiDraft,
      generateStructuredExamPaperDraft,
      regenerateSingleExamQuestion,
      updateAiExamDraft,
    } = await import('../services/ai-authoring-service');

    state.entitlements.set(tutorA.id, {
      userId: tutorA.id,
      planTier: 'PRO',
      status: 'ACTIVE',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: 1500,
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });

    const draft = await generateStructuredExamPaperDraft(tutorA, {
      title: 'Đề kiểm tra Tiếng Anh 10',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      topic: 'Conditional Sentences',
      durationMinutes: 45,
      mcqCount: 3,
      essayCount: 1,
      difficultyDistribution: { easy: 50, medium: 25, hard: 25 },
      totalScore: 10,
      language: 'vi',
    });

    const originalPaper =
      draft.payload.kind === 'EXAM_QUESTIONS' ? draft.payload.examPaper! : null;
    expect(originalPaper).toBeTruthy();
    const q0Before = originalPaper!.questions[0]!;
    const q1Before = originalPaper!.questions[1]!;

    // Cross-tutor regeneration is forbidden
    await expect(
      regenerateSingleExamQuestion(tutorB, draft.id, { questionId: q0Before.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Regenerate ONLY q0
    const afterRegen = await regenerateSingleExamQuestion(tutorA, draft.id, {
      questionId: q0Before.id,
      customHint: 'Focus on Type 2 conditional',
    });
    const regenPaper =
      afterRegen.payload.kind === 'EXAM_QUESTIONS' ? afterRegen.payload.examPaper! : null;
    expect(regenPaper!.questions[0]!.id).toBe(q0Before.id);
    expect(regenPaper!.questions[0]!.questionType).toBe(q0Before.questionType);
    expect(regenPaper!.questions[0]!.points).toBe(q0Before.points);
    expect(regenPaper!.questions[0]!.difficulty).toBe(q0Before.difficulty);
    expect(regenPaper!.questions[0]!.sectionId).toBe(q0Before.sectionId);
    expect(regenPaper!.questions[0]!.prompt).not.toBe(q0Before.prompt);
    // Sibling question q1 is untouched!
    expect(regenPaper!.questions[1]).toEqual(q1Before);

    // Expire Pro -> PRD §5: manual draft edit & commit MUST still succeed!
    state.entitlements.set(tutorA.id, {
      userId: tutorA.id,
      planTier: 'BASIC',
      status: 'EXPIRED',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: 1500,
      expiresAt: new Date(Date.now() - 1000),
      updatedAt: new Date(),
    });

    const editedPaper: ExamPaperDTO = {
      ...regenPaper!,
      header: { ...regenPaper!.header, title: 'Đề kiểm tra Tiếng Anh 10 (Đã duyệt)' },
    };
    const savedDraft = await updateAiExamDraft(tutorA, draft.id, {
      examPaper: editedPaper,
    });
    expect(savedDraft.title).toBe('Đề kiểm tra Tiếng Anh 10 (Đã duyệt)');

    // Commit to Question Bank
    const committed = await commitReviewedAiDraft(tutorA, draft.id, {});
    expect(committed.reviewStatus).toBe('APPROVED_COMMITTED');
    expect(committed.committedTargetType).toBe('EXAM');
    expect(committed.committedTargetId).toBeTruthy();

    // Verify Essay sampleAnswer is in `rubric` and NOT in `metadata`!
    const essayRow = state.questions.find((q) => q.questionType === 'WRITING');
    expect(essayRow).toBeTruthy();
    expect(essayRow!.rubric).toBeTruthy();
    const essayMeta = essayRow!.metadata as Record<string, unknown>;
    expect(essayMeta.sampleAnswer).toBeUndefined();
    expect(essayMeta.sectionTitle).toBeTruthy();
    expect(essayMeta.difficulty).toBeTruthy();
  });

  it('supports AI Vision multimodal syllabus image generation (inlineData) and preserves fallback status on failure', async () => {
    const { generateStructuredExamPaperDraft } = await import(
      '../services/ai-authoring-service'
    );

    state.entitlements.set(tutorA.id, {
      userId: tutorA.id,
      planTier: 'PRO',
      status: 'ACTIVE',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: 1500,
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });

    // Rejects base64 without valid mimeType or data URL prefix
    await expect(
      generateStructuredExamPaperDraft(tutorA, {
        title: 'Đề từ ảnh đề cương',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 9',
        topic: 'Hệ phương trình bậc nhất hai ẩn',
        sourceImageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        sourceImageMimeType: null,
        durationMinutes: 45,
        mcqCount: 2,
        essayCount: 1,
        difficultyDistribution: { easy: 50, medium: 50, hard: 0 },
        totalScore: 10,
        language: 'vi',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    // Live Gemini Vision call: inspect fetch payload for inlineData & VISION SYLLABUS MODE
    process.env.GEMINI_API_KEY = 'test_gemini_vision_key';
    const samplePngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const mockLivePaper: ExamPaperDTO = {
      header: {
        title: 'Đề kiểm tra Hệ phương trình (Từ đề cương ảnh)',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 9',
        topic: 'Hệ phương trình bậc nhất hai ẩn',
        durationMinutes: 45,
        totalScore: 10,
        language: 'vi',
      },
      sections: [
        { id: 'sec_mcq', title: 'PHẦN I. TRẮC NGHIỆM (4 điểm)', questionType: 'MCQ_SINGLE' },
        { id: 'sec_essay', title: 'PHẦN II. TỰ LUẬN (6 điểm)', questionType: 'WRITING' },
      ],
      questions: [
        {
          id: 'q1',
          sectionId: 'sec_mcq',
          questionType: 'MCQ_SINGLE',
          prompt: 'Nghiệm của hệ phương trình $x + y = 5$ và $x - y = 1$ là:',
          options: [
            { id: 'q1_a', text: '$(3; 2)$', isCorrect: true },
            { id: 'q1_b', text: '$(2; 3)$', isCorrect: false },
            { id: 'q1_c', text: '$(4; 1)$', isCorrect: false },
            { id: 'q1_d', text: '$(1; 4)$', isCorrect: false },
          ],
          difficulty: 'EASY',
          points: 2,
          explanation: 'Cộng vế theo vế ta được $2x = 6 \\Rightarrow x = 3, y = 2$.',
        },
        {
          id: 'q2',
          sectionId: 'sec_mcq',
          questionType: 'MCQ_SINGLE',
          prompt: 'Hệ phương trình $2x + y = 7$ và $x - y = 2$ có nghiệm $(x; y)$ thỏa $x \\cdot y$ bằng:',
          options: [
            { id: 'q2_a', text: '$3$', isCorrect: true },
            { id: 'q2_b', text: '$4$', isCorrect: false },
            { id: 'q2_c', text: '$-3$', isCorrect: false },
            { id: 'q2_d', text: '$6$', isCorrect: false },
          ],
          difficulty: 'MEDIUM',
          points: 2,
        },
        {
          id: 'q3',
          sectionId: 'sec_essay',
          questionType: 'WRITING',
          prompt: 'Giải bài toán bằng cách lập hệ phương trình: Hai vòi nước cùng chảy vào một bể không có nước thì sau $4$ giờ đầy bể...',
          options: [],
          difficulty: 'MEDIUM',
          points: 6,
          sampleAnswer: 'Gọi thời gian vòi 1 và vòi 2 chảy riêng đầy bể lần lượt là $x, y$ (giờ)...',
        },
      ],
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: JSON.stringify(mockLivePaper) }],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 640,
              candidatesTokenCount: 520,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response('Upstream Vision Overload', { status: 503 }),
      );

    const liveDraft = await generateStructuredExamPaperDraft(tutorA, {
      title: 'Đề kiểm tra Hệ phương trình (Từ đề cương ảnh)',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 9',
      topic: 'Hệ phương trình bậc nhất hai ẩn',
      sourceImageBase64: `data:image/png;base64,${samplePngBase64}`,
      sourceImageMimeType: 'image/png',
      durationMinutes: 45,
      mcqCount: 2,
      essayCount: 1,
      difficultyDistribution: { easy: 50, medium: 50, hard: 0 },
      totalScore: 10,
      language: 'vi',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, requestInit] = fetchSpy.mock.calls[0]!;
    const sentBody = JSON.parse(String(requestInit?.body)) as {
      systemInstruction: { parts: Array<{ text: string }> };
      contents: Array<{
        parts: Array<
          | { text?: string }
          | { inlineData?: { mimeType: string; data: string } }
        >;
      }>;
    };
    expect(sentBody.systemInstruction.parts[0]?.text).toContain(
      'VISION SYLLABUS MODE',
    );
    const parts = sentBody.contents[0]!.parts;
    expect(parts).toHaveLength(2);
    expect(parts[1]).toEqual({
      inlineData: {
        mimeType: 'image/png',
        data: samplePngBase64,
      },
    });
    expect(liveDraft.providerName).toBe('gemini-live');
    const liveExam =
      liveDraft.payload.kind === 'EXAM_QUESTIONS'
        ? liveDraft.payload.examPaper!
        : null;
    expect(liveExam?.generationMeta?.isFallback).toBe(false);
    expect(liveExam?.generationMeta?.providerName).toBe('gemini-live');

    // When Gemini returns 503, preserves explicit fallback status (API_ERROR)
    const fallbackDraft = await generateStructuredExamPaperDraft(tutorA, {
      title: 'Đề kiểm tra từ ảnh (Fallback)',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 9',
      topic: 'Hệ phương trình bậc nhất hai ẩn',
      sourceImageBase64: samplePngBase64,
      sourceImageMimeType: 'image/jpeg',
      durationMinutes: 45,
      mcqCount: 2,
      essayCount: 1,
      difficultyDistribution: { easy: 50, medium: 50, hard: 0 },
      totalScore: 10,
      language: 'vi',
    });
    const fbExam =
      fallbackDraft.payload.kind === 'EXAM_QUESTIONS'
        ? fallbackDraft.payload.examPaper!
        : null;
    expect(fbExam?.generationMeta?.isFallback).toBe(true);
    expect(fbExam?.generationMeta?.fallbackReason).toBe('API_ERROR');
  });
});
