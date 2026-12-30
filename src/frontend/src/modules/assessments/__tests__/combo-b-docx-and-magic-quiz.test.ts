import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

let currentAuthStatus: AuthStatus = { status: 'unauthenticated' };

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async () => currentAuthStatus),
}));

interface MemOption {
  id: string;
  questionId: string;
  position: number;
  text: string;
  isCorrect: boolean;
  explanation: string | null;
}

interface MemQuestion {
  id: string;
  examId: string;
  position: number;
  questionType: string;
  prompt: string;
  latexExpression: string | null;
  points: number;
  rubric: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemExam {
  id: string;
  ownerTutorId: string;
  title: string;
  description: string | null;
  subjectCode: string;
  gradeLevel: string;
  proficiencyLevel: string;
  tags: string[];
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemShareLink {
  id: string;
  examId: string;
  ownerTutorId: string;
  token: string;
  examCode: string;
  durationMinutes: number;
  showScoreImmediately: boolean;
  isActive: boolean;
  expiresAt: Date | null;
  createdAt: Date;
}

interface MemShareAttempt {
  id: string;
  shareLinkId: string;
  studentName: string;
  studentNote: string | null;
  answersJson: unknown;
  autoScore: unknown;
  maxPoints: unknown;
  submittedAt: Date;
  ipHash: string | null;
}

const mem = {
  seq: 100,
  exams: new Map<string, MemExam>(),
  questions: new Map<string, MemQuestion>(),
  options: new Map<string, MemOption>(),
  shareLinks: new Map<string, MemShareLink>(),
  shareAttempts: new Map<string, MemShareAttempt>(),
};

function nextId(prefix: string) {
  mem.seq += 1;
  return `${prefix}_${mem.seq}`;
}

function hydrateExamWithQuestions(exam: MemExam) {
  const questions = Array.from(mem.questions.values())
    .filter((q) => q.examId === exam.id)
    .sort((a, b) => a.position - b.position)
    .map((q) => ({
      ...q,
      options: Array.from(mem.options.values())
        .filter((o) => o.questionId === q.id)
        .sort((a, b) => a.position - b.position),
    }));
  return { ...exam, questions };
}

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    exam: {
      findFirst: vi.fn(async ({ where, include }: any) => {
        const exam = mem.exams.get(where?.id) ?? null;
        if (!exam) return null;
        if (where?.ownerTutorId && exam.ownerTutorId !== where.ownerTutorId) {
          return null;
        }
        if (include?.questions) {
          return hydrateExamWithQuestions(exam);
        }
        return exam;
      }),
      findUnique: vi.fn(async ({ where, include, select }: any) => {
        const exam = mem.exams.get(where.id) ?? null;
        if (!exam) return null;
        if (include?.questions) {
          return hydrateExamWithQuestions(exam);
        }
        if (select) {
          const picked: Record<string, unknown> = {};
          const raw = exam as unknown as Record<string, unknown>;
          for (const key of Object.keys(select)) {
            if (select[key]) {
              picked[key] = raw[key];
            }
          }
          return picked;
        }
        return exam;
      }),
    },
    examShareLink: {
      create: vi.fn(async ({ data }: any) => {
        const id = nextId('share');
        const created: MemShareLink = {
          id,
          examId: data.examId,
          ownerTutorId: data.ownerTutorId,
          token: data.token,
          examCode: data.examCode ?? 'ORIGINAL',
          durationMinutes: data.durationMinutes ?? 45,
          showScoreImmediately: data.showScoreImmediately ?? true,
          isActive: data.isActive ?? true,
          expiresAt: data.expiresAt ?? null,
          createdAt: new Date(),
        };
        mem.shareLinks.set(id, created);
        const exam = mem.exams.get(created.examId)!;
        return {
          ...created,
          exam: { id: exam.id, title: exam.title },
          attempts: [],
        };
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return Array.from(mem.shareLinks.values())
          .filter((l) => (where?.examId ? l.examId === where.examId : true))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((l) => {
            const exam = mem.exams.get(l.examId)!;
            const attempts = Array.from(mem.shareAttempts.values())
              .filter((att) => att.shareLinkId === l.id)
              .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
            return {
              ...l,
              exam: { id: exam.id, title: exam.title },
              attempts,
            };
          });
      }),
      findUnique: vi.fn(async ({ where, include, select }: any) => {
        let link: MemShareLink | null = null;
        if (where.id) {
          link = mem.shareLinks.get(where.id) ?? null;
        } else if (where.token) {
          link =
            Array.from(mem.shareLinks.values()).find(
              (l) => l.token === where.token,
            ) ?? null;
        }
        if (!link) return null;
        if (include?.exam) {
          const exam = mem.exams.get(link.examId)!;
          return {
            ...link,
            exam: hydrateExamWithQuestions(exam),
          };
        }
        if (select) {
          const picked: Record<string, unknown> = {};
          const raw = link as unknown as Record<string, unknown>;
          for (const key of Object.keys(select)) {
            if (select[key]) {
              picked[key] = raw[key];
            }
          }
          return picked;
        }
        return link;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = mem.shareLinks.get(where.id);
        if (!cur) throw new Error('NOT_FOUND');
        const next: MemShareLink = { ...cur, ...data };
        mem.shareLinks.set(where.id, next);
        return next;
      }),
    },
    examShareAttempt: {
      create: vi.fn(async ({ data }: any) => {
        const id = nextId('attempt');
        const rec: MemShareAttempt = {
          id,
          shareLinkId: data.shareLinkId,
          studentName: data.studentName,
          studentNote: data.studentNote ?? null,
          answersJson: data.answersJson,
          autoScore: data.autoScore,
          maxPoints: data.maxPoints,
          submittedAt: new Date(),
          ipHash: data.ipHash ?? null,
        };
        mem.shareAttempts.set(id, rec);
        return rec;
      }),
    },
  },
}));

const tutorA: UserDTO = {
  id: 'tutor_combo_b_a',
  name: 'Gia sư Minh Anh',
  email: 'tutor.a@synthetic.local',
  username: 'tutor_combo_b_a',
  authMethods: ['password'],
  roles: ['tutor'],
  activeWorkspace: 'tutor',
  onboardingStatus: 'COMPLETE',
};

const tutorB: UserDTO = {
  ...tutorA,
  id: 'tutor_combo_b_b',
  name: 'Gia sư Hoàng B',
  email: 'tutor.b@synthetic.local',
  username: 'tutor_combo_b_b',
};

const studentActor: UserDTO = {
  ...tutorA,
  id: 'student_combo_b_1',
  name: 'Học sinh An',
  email: 'student.an@synthetic.local',
  username: 'student_combo_b_1',
  roles: ['student'],
  activeWorkspace: 'student',
};

function setAuthenticatedActor(user: UserDTO | null) {
  if (!user) {
    currentAuthStatus = { status: 'unauthenticated' };
    return;
  }
  currentAuthStatus = {
    status: 'authenticated',
    session: {
      user,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    },
  };
}

function seedSampleExam(): string {
  const now = new Date('2026-04-10T08:00:00.000Z');
  const examId = 'exam_math9_midterm';
  mem.exams.set(examId, {
    id: examId,
    ownerTutorId: tutorA.id,
    title: 'Kiểm tra giữa kỳ Toán 9 - Phương trình bậc hai',
    description: 'Đề chuẩn GDPT 2018 gồm 2 câu trắc nghiệm và 1 câu tự luận.',
    subjectCode: 'MATH',
    gradeLevel: 'Lớp 9',
    proficiencyLevel: 'INTERMEDIATE',
    tags: ['toan-9', 'giua-ky'],
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  });

  // Q1: MCQ_SINGLE (3 points)
  mem.questions.set('q_mcq_1', {
    id: 'q_mcq_1',
    examId,
    position: 1,
    questionType: 'MCQ_SINGLE',
    prompt: 'Phương trình $x^2 - 5x + 6 = 0$ có tổng hai nghiệm bằng bao nhiêu?',
    latexExpression: 'x_1 + x_2 = -\\frac{b}{a}',
    points: 3,
    rubric: 'SECRET_RUBRIC_Q1_DO_NOT_LEAK',
    metadata: {
      sectionTitle: 'PHẦN I. TRẮC NGHIỆM (6 điểm)',
      explanation: 'SECRET_EXPLANATION_VIET_SUM_IS_5',
    },
    createdAt: now,
    updatedAt: now,
  });
  const q1Opts: Array<{ id: string; text: string; isCorrect: boolean; explanation: string | null }> = [
    { id: 'opt_q1_1', text: '$5$', isCorrect: true, explanation: 'SECRET_OPT_TRUE_5' },
    { id: 'opt_q1_2', text: '$-5$', isCorrect: false, explanation: null },
    { id: 'opt_q1_3', text: '$6$', isCorrect: false, explanation: null },
    { id: 'opt_q1_4', text: '$-6$', isCorrect: false, explanation: null },
  ];
  q1Opts.forEach((o, idx) => {
    mem.options.set(o.id, {
      id: o.id,
      questionId: 'q_mcq_1',
      position: idx + 1,
      text: o.text,
      isCorrect: o.isCorrect,
      explanation: o.explanation,
    });
  });

  // Q2: MCQ_SINGLE (3 points)
  mem.questions.set('q_mcq_2', {
    id: 'q_mcq_2',
    examId,
    position: 2,
    questionType: 'MCQ_SINGLE',
    prompt: 'Biệt thức $\\Delta$ của phương trình $x^2 - 4x + 3 = 0$ bằng:',
    latexExpression: null,
    points: 3,
    rubric: null,
    metadata: {
      sectionTitle: 'PHẦN I. TRẮC NGHIỆM (6 điểm)',
      explanation: 'SECRET_EXPLANATION_DELTA_IS_4',
    },
    createdAt: now,
    updatedAt: now,
  });
  const q2Opts = [
    { id: 'opt_q2_1', text: '$4$', isCorrect: true, explanation: 'SECRET_DELTA_4' },
    { id: 'opt_q2_2', text: '$16$', isCorrect: false, explanation: null },
    { id: 'opt_q2_3', text: '$28$', isCorrect: false, explanation: null },
    { id: 'opt_q2_4', text: '$-4$', isCorrect: false, explanation: null },
  ];
  q2Opts.forEach((o, idx) => {
    mem.options.set(o.id, {
      id: o.id,
      questionId: 'q_mcq_2',
      position: idx + 1,
      text: o.text,
      isCorrect: o.isCorrect,
      explanation: o.explanation,
    });
  });

  // Q3: WRITING / Essay (4 points)
  mem.questions.set('q_essay_3', {
    id: 'q_essay_3',
    examId,
    position: 3,
    questionType: 'WRITING',
    prompt: 'Giải phương trình $x^2 - 7x + 10 = 0$ và tìm giá trị biểu thức $A = x_1^2 + x_2^2$.',
    latexExpression: null,
    points: 4,
    rubric: 'SECRET_ESSAY_SAMPLE_ANSWER_X2_5_A_29',
    metadata: {
      sectionTitle: 'PHẦN II. TỰ LUẬN (4 điểm)',
    },
    createdAt: now,
    updatedAt: now,
  });

  return examId;
}

beforeEach(async () => {
  mem.exams.clear();
  mem.questions.clear();
  mem.options.clear();
  mem.shareLinks.clear();
  mem.shareAttempts.clear();
  setAuthenticatedActor(null);

  const { resetPublicQuizFallbackRateLimiterForTests } = await import(
    '../services/exam-share-service'
  );
  resetPublicQuizFallbackRateLimiterForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Combo B — A4 Word (.docx) Exam Exporter & Zalo Magic-Link Public Quiz', () => {
  it('generates a valid A4 .docx zip buffer (PK\\x03\\x04) and enforces Tutor RBAC + ownership on GET /api/v1/assessments/exams/[examId]/docx', async () => {
    const examId = seedSampleExam();
    const { GET } = await import(
      '@/app/api/v1/assessments/exams/[examId]/docx/route'
    );

    // 1. Unauthenticated -> 401
    setAuthenticatedActor(null);
    const unauthRes = await GET(
      new Request(`http://localhost:3000/api/v1/assessments/exams/${examId}/docx`),
      { params: { examId } },
    );
    expect(unauthRes.status).toBe(401);

    // 2. Student -> 403
    setAuthenticatedActor(studentActor);
    const studentRes = await GET(
      new Request(`http://localhost:3000/api/v1/assessments/exams/${examId}/docx`),
      { params: { examId } },
    );
    expect(studentRes.status).toBe(403);

    // 3. Other tutor (not owner) -> 403
    setAuthenticatedActor(tutorB);
    const crossTutorRes = await GET(
      new Request(`http://localhost:3000/api/v1/assessments/exams/${examId}/docx`),
      { params: { examId } },
    );
    expect(crossTutorRes.status).toBe(403);

    // 4. Unknown exam -> 404
    setAuthenticatedActor(tutorA);
    const missingRes = await GET(
      new Request('http://localhost:3000/api/v1/assessments/exams/exam_missing/docx'),
      { params: { examId: 'exam_missing' } },
    );
    expect(missingRes.status).toBe(404);

    // 5. Invalid examCode -> 400
    const badCodeRes = await GET(
      new Request(
        `http://localhost:3000/api/v1/assessments/exams/${examId}/docx?examCode=999`,
      ),
      { params: { examId } },
    );
    expect(badCodeRes.status).toBe(400);

    // 6. Owner tutorA -> 200 valid .docx attachment with PK\x03\x04 ZIP header
    const okRes = await GET(
      new Request(
        `http://localhost:3000/api/v1/assessments/exams/${examId}/docx?examCode=101&includeAnswers=true&includeExplanations=true&centerName=L%E1%BB%9Bp%20To%C3%A1n%20Th%E1%BA%A7y%20Minh&locale=vi`,
      ),
      { params: { examId } },
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Type')).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(okRes.headers.get('Content-Disposition')).toContain('attachment;');
    expect(okRes.headers.get('Content-Disposition')).toContain('101.docx');

    const bytes = Buffer.from(await okRes.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(2000);
    // Standard ZIP/DOCX magic header: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
  });

  it('enforces Tutor RBAC on share-link actions, guarantees ZERO answer leakage on public GET, and auto-grades shuffled MCQ accurately', async () => {
    const examId = seedSampleExam();
    const {
      createExamShareLinkAction,
      listExamShareLinksAction,
      revokeExamShareLinkAction,
    } = await import('../actions');
    const { GET: getPublicQuizRoute } = await import(
      '@/app/api/v1/public/quiz/[token]/route'
    );
    const { POST: submitPublicQuizRoute } = await import(
      '@/app/api/v1/public/quiz/[token]/submit/route'
    );

    // Non-tutor & cross-tutor cannot create share link
    setAuthenticatedActor(studentActor);
    const studentCreate = await createExamShareLinkAction({
      examId,
      examCode: '101',
      durationMinutes: 30,
      showScoreImmediately: true,
    });
    expect(studentCreate.success).toBe(false);
    if (!studentCreate.success) {
      expect(studentCreate.errorCode).toBe('FORBIDDEN');
    }

    setAuthenticatedActor(tutorB);
    const otherTutorCreate = await createExamShareLinkAction({
      examId,
      examCode: '101',
    });
    expect(otherTutorCreate.success).toBe(false);
    if (!otherTutorCreate.success) {
      expect(otherTutorCreate.errorCode).toBe('FORBIDDEN');
    }

    // Owning tutorA creates a shuffled code 101 link
    setAuthenticatedActor(tutorA);
    const createdRes = await createExamShareLinkAction({
      examId,
      examCode: '101',
      durationMinutes: 30,
      showScoreImmediately: true,
      expiresInDays: 7,
    });
    expect(createdRes.success).toBe(true);
    if (!createdRes.success) return;

    const shareLink = createdRes.data;
    expect(shareLink.examCode).toBe('101');
    expect(shareLink.sharePath).toBe(`/quiz/${shareLink.token}`);

    // Unauthenticated student opens public GET /api/v1/public/quiz/[token]
    setAuthenticatedActor(null);
    const publicGetRes = await getPublicQuizRoute(
      new Request(`http://localhost:3000/api/v1/public/quiz/${shareLink.token}`, {
        headers: { 'x-forwarded-for': '203.113.10.25' },
      }),
      { params: { token: shareLink.token } },
    );
    expect(publicGetRes.status).toBe(200);
    const publicPayload = await publicGetRes.json();
    expect(publicPayload.success).toBe(true);

    // ZERO ANSWER LEAKAGE CHECK: inspect entire serialized JSON response
    const serialized = JSON.stringify(publicPayload);
    expect(serialized).not.toContain('isCorrect');
    expect(serialized).not.toContain('explanation');
    expect(serialized).not.toContain('rubric');
    expect(serialized).not.toContain('sampleAnswer');
    expect(serialized).not.toContain('answerKey');
    expect(serialized).not.toContain('SECRET_RUBRIC_Q1_DO_NOT_LEAK');
    expect(serialized).not.toContain('SECRET_EXPLANATION_VIET_SUM_IS_5');
    expect(serialized).not.toContain('SECRET_OPT_TRUE_5');
    expect(serialized).not.toContain('SECRET_EXPLANATION_DELTA_IS_4');
    expect(serialized).not.toContain('SECRET_ESSAY_SAMPLE_ANSWER_X2_5_A_29');

    // Find the shuffled letter/id for Q1 ($5$) and Q2 (pick wrong answer $16$) from the public paper
    const paper = publicPayload.data as {
      questions: Array<{
        id: string;
        options: Array<{ id: string; letter: string; text: string }>;
      }>;
    };
    const publicQ1 = paper.questions.find((q) => q.id === 'q_mcq_1')!;
    const publicQ2 = paper.questions.find((q) => q.id === 'q_mcq_2')!;
    const correctQ1Opt = publicQ1.options.find((o) => o.text === '$5$')!;
    const wrongQ2Opt = publicQ2.options.find((o) => o.text === '$16$')!;

    // Submit public quiz without login (Q1 answered by shuffled letter, Q2 by optionId)
    const submitRes = await submitPublicQuizRoute(
      new Request(
        `http://localhost:3000/api/v1/public/quiz/${shareLink.token}/submit`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:3000',
            Host: 'localhost:3000',
            'x-forwarded-for': '203.113.10.25',
          },
          body: JSON.stringify({
            studentName: 'Nguyễn Minh Khôi - Lớp 9A1',
            studentNote: 'Em nộp bài ạ!',
            answers: {
              q_mcq_1: { selectedLetter: correctQ1Opt.letter },
              q_mcq_2: wrongQ2Opt.id,
              q_essay_3: 'x1 = 2, x2 = 5 => A = 29',
            },
          }),
        },
      ),
      { params: { token: shareLink.token } },
    );
    expect(submitRes.status).toBe(201);
    const submitBody = await submitRes.json();
    expect(submitBody.success).toBe(true);
    expect(submitBody.data.showScoreImmediately).toBe(true);
    expect(submitBody.data.autoScore).toBe(3); // Q1 (3 pts) correct, Q2 (0 pts), Essay manual (0 auto pts)
    expect(submitBody.data.maxPoints).toBe(10);
    expect(submitBody.data.correctCount).toBe(1);
    expect(submitBody.data.objectiveQuestionCount).toBe(2);
    expect(submitBody.data.manualQuestionCount).toBe(1);

    // Verify raw IP was hashed (never stored in plain text)
    const savedAttempt = Array.from(mem.shareAttempts.values())[0]!;
    expect(savedAttempt.ipHash).toBeTruthy();
    expect(savedAttempt.ipHash).not.toContain('203.113.10.25');

    // Tutor lists links -> sees student's attempt & score; cross-tutor is denied
    setAuthenticatedActor(tutorB);
    const deniedList = await listExamShareLinksAction(examId);
    expect(deniedList.success).toBe(false);

    setAuthenticatedActor(tutorA);
    const listed = await listExamShareLinksAction(examId);
    expect(listed.success).toBe(true);
    if (listed.success) {
      expect(listed.data).toHaveLength(1);
      expect(listed.data[0]!.attemptsCount).toBe(1);
      expect(listed.data[0]!.attempts[0]!.studentName).toBe(
        'Nguyễn Minh Khôi - Lớp 9A1',
      );
      expect(listed.data[0]!.attempts[0]!.autoScore).toBe(3);
      expect(listed.data[0]!.attempts[0]!.maxPoints).toBe(10);
    }

    // Cross-tutor revoke denied; owner tutor revoke succeeds -> subsequent public GET returns 410
    setAuthenticatedActor(tutorB);
    const deniedRevoke = await revokeExamShareLinkAction(shareLink.id);
    expect(deniedRevoke.success).toBe(false);

    setAuthenticatedActor(tutorA);
    const revoked = await revokeExamShareLinkAction(shareLink.id);
    expect(revoked.success).toBe(true);

    setAuthenticatedActor(null);
    const afterRevokeGet = await getPublicQuizRoute(
      new Request(`http://localhost:3000/api/v1/public/quiz/${shareLink.token}`),
      { params: { token: shareLink.token } },
    );
    expect(afterRevokeGet.status).toBe(410);

    // Unknown token returns 404
    const unknownGet = await getPublicQuizRoute(
      new Request('http://localhost:3000/api/v1/public/quiz/nonexistent_token_123456'),
      { params: { token: 'nonexistent_token_123456' } },
    );
    expect(unknownGet.status).toBe(404);
  });

  it('hides autoScore from public submit response when showScoreImmediately=false while recording full score for Tutor, and rejects expired links with 410', async () => {
    const examId = seedSampleExam();
    const { createExamShareLinkAction, listExamShareLinksAction } = await import(
      '../actions'
    );
    const { GET: getPublicQuizRoute } = await import(
      '@/app/api/v1/public/quiz/[token]/route'
    );
    const { POST: submitPublicQuizRoute } = await import(
      '@/app/api/v1/public/quiz/[token]/submit/route'
    );

    setAuthenticatedActor(tutorA);
    const hiddenScoreLinkRes = await createExamShareLinkAction({
      examId,
      examCode: '102',
      durationMinutes: 45,
      showScoreImmediately: false,
    });
    expect(hiddenScoreLinkRes.success).toBe(true);
    if (!hiddenScoreLinkRes.success) return;
    const link = hiddenScoreLinkRes.data;

    setAuthenticatedActor(null);
    const submitRes = await submitPublicQuizRoute(
      new Request(`http://localhost:3000/api/v1/public/quiz/${link.token}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
          Host: 'localhost:3000',
        },
        body: JSON.stringify({
          studentName: 'Trần Bảo Ngọc',
          answers: [
            { questionId: 'q_mcq_1', selectedOptionId: 'opt_q1_1' },
            { questionId: 'q_mcq_2', selectedOptionId: 'opt_q2_1' },
          ],
        }),
      }),
      { params: { token: link.token } },
    );
    expect(submitRes.status).toBe(201);
    const submitJson = await submitRes.json();
    expect(submitJson.data.showScoreImmediately).toBe(false);
    expect(submitJson.data.autoScore).toBeNull();
    expect(submitJson.data.maxPoints).toBeNull();
    expect(submitJson.data.correctCount).toBeNull();

    // Tutor still sees full 6/10 score in dashboard
    setAuthenticatedActor(tutorA);
    const tutorList = await listExamShareLinksAction(examId);
    expect(tutorList.success).toBe(true);
    if (tutorList.success) {
      expect(tutorList.data[0]!.attempts[0]!.autoScore).toBe(6);
      expect(tutorList.data[0]!.attempts[0]!.maxPoints).toBe(10);
    }

    // Expire link in DB -> GET returns 410
    const rawLink = mem.shareLinks.get(link.id)!;
    mem.shareLinks.set(link.id, {
      ...rawLink,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const expiredGet = await getPublicQuizRoute(
      new Request(`http://localhost:3000/api/v1/public/quiz/${link.token}`),
      { params: { token: link.token } },
    );
    expect(expiredGet.status).toBe(410);
  });
});
