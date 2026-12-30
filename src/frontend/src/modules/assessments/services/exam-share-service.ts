import 'server-only';

import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  consumePersistentRateLimit,
  hashRateLimitIdentifier,
} from '@/lib/rate-limit';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { ExamDetailDTO } from '../contracts/assessment-contract';
import type {
  CreateExamShareLinkInput,
  ExamShareAttemptItemDTO,
  ExamShareLinkItemDTO,
  PrintableExamCode,
  PublicQuizErrorCode,
  PublicQuizPaperDTO,
  PublicQuizQuestionDTO,
  PublicQuizSectionDTO,
  PublicQuizSubmitResultDTO,
} from '../contracts/exam-share-contract';
import { roundScore } from '../lib/auto-grader';
import { canAssessment } from '../lib/authorization';
import { AssessmentDomainError } from '../lib/errors';
import { buildPrintableExamVersion } from '../lib/exam-print-utils';
import { toDecimalNumber, toIsoString } from '../mappers/assessment-dto-mapper';
import * as shareRepo from '../repositories/exam-share-repository';
import { parseAssessmentOrThrow } from '../validators/assessment-validators';
import { requireTutorActor } from './actor-context';
import { mapExamQuestionRecordToAuthorDTO } from './exam-service';

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const TOKEN_FORMAT_RE = /^[A-Za-z0-9_-]{12,96}$/;

export const PUBLIC_QUIZ_ERROR_HTTP_STATUS: Record<PublicQuizErrorCode, number> = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  QUIZ_NOT_FOUND: 404,
  QUIZ_EXPIRED_OR_REVOKED: 410,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class PublicQuizDomainError extends Error {
  readonly code: PublicQuizErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: PublicQuizErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
  ) {
    super(code);
    this.name = 'PublicQuizDomainError';
    this.code = code;
    this.httpStatus = PUBLIC_QUIZ_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function toSafePublicQuizError(error: unknown): PublicQuizDomainError {
  if (error instanceof PublicQuizDomainError) {
    return error;
  }
  if (
    error instanceof AssessmentDomainError &&
    (error.code === 'FORBIDDEN' || error.code === 'VALIDATION_ERROR')
  ) {
    return new PublicQuizDomainError(error.code, error.fieldErrors);
  }
  return new PublicQuizDomainError('INTERNAL_ERROR');
}

const CreateExamShareLinkSchema = z.object({
  examId: z.string().trim().min(1, 'EXAM_ID_REQUIRED').max(64),
  examCode: z.enum(['ORIGINAL', '101', '102']).default('ORIGINAL'),
  durationMinutes: z.number().int().min(5).max(300).default(45),
  showScoreImmediately: z.boolean().default(true),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
});

const PublicQuizAnswerObjectSchema = z.object({
  questionId: z.string().trim().min(1).max(64).optional(),
  selectedOptionId: z.string().trim().max(128).optional(),
  selectedOptionIds: z.array(z.string().trim().max(128)).max(12).optional(),
  selectedLetter: z.string().trim().max(8).optional(),
  textAnswer: z.string().max(4000).optional(),
  text: z.string().max(4000).optional(),
});

const SubmitPublicQuizSchema = z.object({
  studentName: z
    .string()
    .trim()
    .min(1, 'STUDENT_NAME_REQUIRED')
    .max(120, 'STUDENT_NAME_TOO_LONG')
    .refine((v) => !CONTROL_CHARS_RE.test(v), 'INVALID_STUDENT_NAME'),
  studentNote: z
    .string()
    .trim()
    .max(1000, 'STUDENT_NOTE_TOO_LONG')
    .refine((v) => !CONTROL_CHARS_RE.test(v), 'INVALID_STUDENT_NOTE')
    .nullable()
    .optional(),
  answers: z.union([
    z.record(
      z.string().trim().min(1).max(64),
      z.union([
        z.string().max(4000),
        z.array(z.string().max(4000)).max(12),
        z.boolean(),
        PublicQuizAnswerObjectSchema,
      ]),
    ),
    z
      .array(
        PublicQuizAnswerObjectSchema.extend({
          questionId: z.string().trim().min(1).max(64),
        }),
      )
      .max(100),
  ]),
});

// Fallback in-memory rate limit map used only when $queryRaw is unavailable in unit test mocks
const fallbackRateBuckets = new Map<string, { count: number; expiresAtMs: number }>();

export function resetPublicQuizFallbackRateLimiterForTests(): void {
  fallbackRateBuckets.clear();
}

function getRateLimitSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    'typus-public-quiz-rate-limit-fallback-secret'
  );
}

async function enforcePublicQuizRateLimit(
  scope: 'read' | 'submit',
  clientIp: string | undefined,
): Promise<void> {
  const ip = clientIp?.trim() || 'unknown';
  const limit = scope === 'read' ? 60 : 15;
  const windowMs = scope === 'read' ? 60_000 : 5 * 60_000;
  const key = `public-quiz:${scope}:${ip}`;
  const secret = getRateLimitSecret();

  if (typeof (prisma as { $queryRaw?: unknown }).$queryRaw === 'function') {
    try {
      const allowed = await consumePersistentRateLimit(
        prisma,
        key,
        secret,
        limit,
        windowMs,
      );
      if (!allowed) {
        throw new PublicQuizDomainError('RATE_LIMITED');
      }
      return;
    } catch (err) {
      if (err instanceof PublicQuizDomainError) {
        throw err;
      }
      // Fall through to in-memory bucket if raw SQL table is unavailable in unit test harness
    }
  }

  const nowMs = Date.now();
  const bucketKey = hashRateLimitIdentifier(key, secret);
  const current = fallbackRateBuckets.get(bucketKey);
  if (!current || current.expiresAtMs <= nowMs) {
    fallbackRateBuckets.set(bucketKey, {
      count: 1,
      expiresAtMs: nowMs + windowMs,
    });
    return;
  }
  if (current.count >= limit) {
    throw new PublicQuizDomainError('RATE_LIMITED');
  }
  current.count += 1;
}

function normalizeExamCode(raw: string): PrintableExamCode {
  if (raw === '101' || raw === '102') return raw;
  return 'ORIGINAL';
}

function mapExamShareLinkDTO(
  row: {
    id: string;
    examId: string;
    token: string;
    examCode: string;
    durationMinutes: number;
    showScoreImmediately: boolean;
    isActive: boolean;
    expiresAt: Date | null;
    createdAt: Date;
    exam: { id: string; title: string };
    attempts: Array<{
      id: string;
      studentName: string;
      studentNote: string | null;
      autoScore: unknown;
      maxPoints: unknown;
      submittedAt: Date;
    }>;
  },
  now: Date = new Date(),
): ExamShareLinkItemDTO {
  const isExpired = Boolean(
    row.expiresAt && row.expiresAt.getTime() <= now.getTime(),
  );
  const attempts: ExamShareAttemptItemDTO[] = row.attempts.map((att) => ({
    id: att.id,
    studentName: att.studentName,
    studentNote: att.studentNote ?? null,
    autoScore: toDecimalNumber(att.autoScore as number),
    maxPoints: toDecimalNumber(att.maxPoints as number),
    submittedAt: toIsoString(att.submittedAt),
  }));

  return {
    id: row.id,
    examId: row.examId,
    examTitle: row.exam.title,
    token: row.token,
    sharePath: `/quiz/${row.token}`,
    examCode: normalizeExamCode(row.examCode),
    durationMinutes: row.durationMinutes,
    showScoreImmediately: row.showScoreImmediately,
    isActive: row.isActive,
    isExpired,
    expiresAt: row.expiresAt ? toIsoString(row.expiresAt) : null,
    createdAt: toIsoString(row.createdAt),
    attemptsCount: attempts.length,
    attempts,
  };
}

function mapRawExamToDetailDTO(exam: {
  id: string;
  title: string;
  description: string | null;
  subjectCode: ExamDetailDTO['subjectCode'];
  gradeLevel: string;
  proficiencyLevel: ExamDetailDTO['proficiencyLevel'];
  tags: string[];
  status: ExamDetailDTO['status'];
  createdAt: Date;
  updatedAt: Date;
  questions: unknown[];
}): ExamDetailDTO {
  const questions = (exam.questions ?? []).map(mapExamQuestionRecordToAuthorDTO);
  const totalPoints = roundScore(
    questions.reduce((sum, q) => sum + q.points, 0),
  );
  return {
    id: exam.id,
    title: exam.title,
    description: exam.description ?? null,
    subjectCode: exam.subjectCode,
    gradeLevel: exam.gradeLevel,
    proficiencyLevel: exam.proficiencyLevel,
    tags: exam.tags ?? [],
    questionCount: questions.length,
    totalPoints,
    status: exam.status,
    createdAt: toIsoString(exam.createdAt),
    updatedAt: toIsoString(exam.updatedAt),
    questions,
  };
}

// ============================================================================
// TUTOR-AUTHENTICATED SHARE LINK MANAGEMENT
// ============================================================================

export async function createTutorExamShareLink(
  rawInput: CreateExamShareLinkInput,
  actorOverride?: UserDTO,
): Promise<ExamShareLinkItemDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'exam:read', { ownerTutorId: actor.id })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const input = parseAssessmentOrThrow(CreateExamShareLinkSchema, rawInput);
  const exam = await shareRepo.findExamHeaderById(input.examId);
  if (!exam) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }
  if (exam.ownerTutorId !== actor.id) {
    throw new AssessmentDomainError('FORBIDDEN');
  }
  if (exam.status === 'ARCHIVED') {
    throw new AssessmentDomainError('EXAM_ARCHIVED');
  }

  const token = crypto.randomBytes(18).toString('base64url');
  const expiresAt =
    typeof input.expiresInDays === 'number'
      ? new Date(Date.now() + input.expiresInDays * 86_400_000)
      : null;

  const created = await shareRepo.createExamShareLinkRecord({
    examId: exam.id,
    ownerTutorId: actor.id,
    token,
    examCode: input.examCode,
    durationMinutes: input.durationMinutes,
    showScoreImmediately: input.showScoreImmediately,
    expiresAt,
  });

  return mapExamShareLinkDTO(created);
}

export async function listTutorExamShareLinks(
  examId: string,
  actorOverride?: UserDTO,
): Promise<ExamShareLinkItemDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  const normalizedExamId = typeof examId === 'string' ? examId.trim() : '';
  if (!normalizedExamId) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      examId: 'EXAM_ID_REQUIRED',
    });
  }

  const exam = await shareRepo.findExamHeaderById(normalizedExamId);
  if (!exam) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }
  if (
    exam.ownerTutorId !== actor.id ||
    !canAssessment(actor, 'exam:read', { ownerTutorId: exam.ownerTutorId })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const rows = await shareRepo.findExamShareLinksByExam(exam.id);
  const now = new Date();
  return rows.map((r) => mapExamShareLinkDTO(r, now));
}

export async function revokeTutorExamShareLink(
  shareLinkId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string; isActive: false }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const normalizedId = typeof shareLinkId === 'string' ? shareLinkId.trim() : '';
  if (!normalizedId) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      shareLinkId: 'SHARE_LINK_ID_REQUIRED',
    });
  }

  const existing = await shareRepo.findExamShareLinkById(normalizedId);
  if (!existing) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }
  if (existing.ownerTutorId !== actor.id) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  await shareRepo.revokeExamShareLinkRecord(existing.id);
  return { id: existing.id, isActive: false };
}

// ============================================================================
// PUBLIC MAGIC-LINK QUIZ READ & SUBMIT (NO AUTH, STRICT REDACTION & RATE-LIMIT)
// ============================================================================

async function loadActiveShareLinkOrThrow(rawToken: string, now: Date) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!TOKEN_FORMAT_RE.test(token)) {
    throw new PublicQuizDomainError('QUIZ_NOT_FOUND');
  }

  const shareLink = await shareRepo.findExamShareLinkByTokenWithExam(token);
  if (!shareLink) {
    throw new PublicQuizDomainError('QUIZ_NOT_FOUND');
  }

  if (
    !shareLink.isActive ||
    shareLink.exam.status === 'ARCHIVED' ||
    (shareLink.expiresAt && shareLink.expiresAt.getTime() <= now.getTime())
  ) {
    throw new PublicQuizDomainError('QUIZ_EXPIRED_OR_REVOKED');
  }

  return shareLink;
}

export async function getPublicQuizByToken(
  rawToken: string,
  clientIp?: string,
): Promise<PublicQuizPaperDTO> {
  await enforcePublicQuizRateLimit('read', clientIp);
  const now = new Date();
  const shareLink = await loadActiveShareLinkOrThrow(rawToken, now);

  const examDetail = mapRawExamToDetailDTO(shareLink.exam);
  const examCode = normalizeExamCode(shareLink.examCode);
  const printable = buildPrintableExamVersion(examDetail, { examCode });

  // Strict allowlist mapping — ZERO isCorrect, explanation, rubric, sampleAnswer, or answerKey!
  const redactQuestion = (
    q: (typeof printable.questions)[number],
  ): PublicQuizQuestionDTO => ({
    id: q.id,
    displayNumber: q.displayNumber,
    questionType: q.questionType,
    sectionTitle: q.sectionTitle,
    prompt: q.prompt,
    latexExpression: q.latexExpression,
    points: q.points,
    options: q.options.map((opt) => ({
      id: opt.id,
      letter: opt.letter,
      text: opt.text,
    })),
  });

  const sections: PublicQuizSectionDTO[] = printable.sections.map((sec) => ({
    sectionTitle: sec.sectionTitle,
    questions: sec.questions.map(redactQuestion),
  }));

  const questions: PublicQuizQuestionDTO[] = printable.questions.map(redactQuestion);

  return {
    token: shareLink.token,
    title: printable.title,
    subjectCode: printable.subjectCode,
    gradeLevel: printable.gradeLevel,
    examCode,
    durationMinutes: shareLink.durationMinutes,
    totalPoints: printable.totalPoints,
    showScoreImmediately: shareLink.showScoreImmediately,
    expiresAt: shareLink.expiresAt ? toIsoString(shareLink.expiresAt) : null,
    sections,
    questions,
  };
}

interface NormalizedQuestionAnswer {
  selections: string[];
  textValue: string;
}

function parsePublicQuizInputOrThrow(rawInput: unknown) {
  const parsed = SubmitPublicQuizSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const pathKey = issue.path.length > 0 ? String(issue.path[0]) : '_root';
      if (!fieldErrors[pathKey]) {
        fieldErrors[pathKey] = issue.message;
      }
    }
    throw new PublicQuizDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}

function normalizeSubmittedAnswersMap(
  rawAnswers: z.infer<typeof SubmitPublicQuizSchema>['answers'],
): Map<string, NormalizedQuestionAnswer> {
  const map = new Map<string, NormalizedQuestionAnswer>();

  const ingestValue = (questionId: string, val: unknown) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      map.set(questionId, {
        selections: trimmed ? [trimmed] : [],
        textValue: trimmed,
      });
      return;
    }
    if (typeof val === 'boolean') {
      const boolStr = val ? 'true' : 'false';
      map.set(questionId, {
        selections: [boolStr],
        textValue: boolStr,
      });
      return;
    }
    if (Array.isArray(val)) {
      const clean = val
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim())
        .filter(Boolean);
      map.set(questionId, {
        selections: clean,
        textValue: clean.join(', '),
      });
      return;
    }
    if (val && typeof val === 'object') {
      const obj = val as {
        selectedOptionId?: string;
        selectedOptionIds?: string[];
        selectedLetter?: string;
        textAnswer?: string;
        text?: string;
      };
      const selections: string[] = [];
      if (obj.selectedOptionIds && obj.selectedOptionIds.length > 0) {
        for (const id of obj.selectedOptionIds) {
          if (id.trim()) selections.push(id.trim());
        }
      } else if (obj.selectedOptionId?.trim()) {
        selections.push(obj.selectedOptionId.trim());
      } else if (obj.selectedLetter?.trim()) {
        selections.push(obj.selectedLetter.trim());
      }
      const textValue = (
        obj.textAnswer ??
        obj.text ??
        selections.join(', ')
      ).trim();
      map.set(questionId, { selections, textValue });
    }
  };

  if (Array.isArray(rawAnswers)) {
    for (const entry of rawAnswers) {
      ingestValue(entry.questionId, entry);
    }
  } else {
    for (const [qId, val] of Object.entries(rawAnswers)) {
      ingestValue(qId, val);
    }
  }

  return map;
}

export async function submitPublicQuizAttempt(
  rawToken: string,
  rawInput: unknown,
  clientIp?: string,
): Promise<PublicQuizSubmitResultDTO> {
  await enforcePublicQuizRateLimit('submit', clientIp);
  const now = new Date();
  const shareLink = await loadActiveShareLinkOrThrow(rawToken, now);
  const validated = parsePublicQuizInputOrThrow(rawInput);

  const examDetail = mapRawExamToDetailDTO(shareLink.exam);
  const authorQuestionById = new Map(
    examDetail.questions.map((q) => [q.id, q]),
  );
  const examCode = normalizeExamCode(shareLink.examCode);
  const printable = buildPrintableExamVersion(examDetail, { examCode });
  const answerMap = normalizeSubmittedAnswersMap(validated.answers);

  let earnedScore = 0;
  let correctCount = 0;
  let objectiveQuestionCount = 0;
  let manualQuestionCount = 0;

  const storedAnswersRecord: Record<
    string,
    { selections: string[]; text: string; isCorrect: boolean | null; awardedPoints: number }
  > = {};

  for (const q of printable.questions) {
    const submitted = answerMap.get(q.id) ?? { selections: [], textValue: '' };
    const authorQ = authorQuestionById.get(q.id);

    const resolveOptionMatch = (tokenVal: string) => {
      const upper = tokenVal.trim().toUpperCase();
      return (
        q.options.find((o) => o.id === tokenVal.trim()) ??
        q.options.find((o) => o.letter.toUpperCase() === upper) ??
        null
      );
    };

    if (q.questionType === 'MCQ_SINGLE' || (q.options.length > 0 && q.questionType !== 'MCQ_MULTIPLE')) {
      objectiveQuestionCount += 1;
      const chosen =
        submitted.selections.length === 1
          ? resolveOptionMatch(submitted.selections[0]!)
          : null;
      const isCorrect = Boolean(chosen && chosen.isCorrect);
      const pts = isCorrect ? q.points : 0;
      if (isCorrect) {
        correctCount += 1;
        earnedScore += pts;
      }
      storedAnswersRecord[q.id] = {
        selections: submitted.selections,
        text: submitted.textValue,
        isCorrect,
        awardedPoints: pts,
      };
      continue;
    }

    if (q.questionType === 'MCQ_MULTIPLE') {
      objectiveQuestionCount += 1;
      const chosenIds = new Set(
        submitted.selections
          .map(resolveOptionMatch)
          .filter((o): o is NonNullable<typeof o> => o !== null)
          .map((o) => o.id),
      );
      const correctIds = new Set(
        q.options.filter((o) => o.isCorrect).map((o) => o.id),
      );
      const isCorrect =
        correctIds.size > 0 &&
        chosenIds.size === correctIds.size &&
        Array.from(correctIds).every((cid) => chosenIds.has(cid));
      const pts = isCorrect ? q.points : 0;
      if (isCorrect) {
        correctCount += 1;
        earnedScore += pts;
      }
      storedAnswersRecord[q.id] = {
        selections: submitted.selections,
        text: submitted.textValue,
        isCorrect,
        awardedPoints: pts,
      };
      continue;
    }

    if (
      q.questionType === 'TRUE_FALSE' &&
      typeof authorQ?.metadata?.correctBoolean === 'boolean'
    ) {
      objectiveQuestionCount += 1;
      const normalizedBool = submitted.textValue.trim().toLowerCase();
      const expected = authorQ.metadata.correctBoolean ? 'true' : 'false';
      const isCorrect = normalizedBool === expected;
      const pts = isCorrect ? q.points : 0;
      if (isCorrect) {
        correctCount += 1;
        earnedScore += pts;
      }
      storedAnswersRecord[q.id] = {
        selections: submitted.selections,
        text: submitted.textValue,
        isCorrect,
        awardedPoints: pts,
      };
      continue;
    }

    if (
      q.questionType === 'FILL_BLANK' &&
      authorQ?.metadata?.blanks &&
      authorQ.metadata.blanks.length > 0
    ) {
      objectiveQuestionCount += 1;
      const blank = authorQ.metadata.blanks[0]!;
      const candidate = blank.caseSensitive
        ? submitted.textValue.trim()
        : submitted.textValue.trim().toLowerCase();
      const isCorrect = blank.acceptedAnswers.some((acc) =>
        blank.caseSensitive
          ? acc.trim() === candidate
          : acc.trim().toLowerCase() === candidate,
      );
      const pts = isCorrect ? q.points : 0;
      if (isCorrect) {
        correctCount += 1;
        earnedScore += pts;
      }
      storedAnswersRecord[q.id] = {
        selections: submitted.selections,
        text: submitted.textValue,
        isCorrect,
        awardedPoints: pts,
      };
      continue;
    }

    // Constructed response / manual grading question
    manualQuestionCount += 1;
    storedAnswersRecord[q.id] = {
      selections: submitted.selections,
      text: submitted.textValue,
      isCorrect: null,
      awardedPoints: 0,
    };
  }

  const finalAutoScore = roundScore(earnedScore);
  const finalMaxPoints = roundScore(printable.totalPoints);
  const ipHash =
    clientIp && clientIp !== 'unknown'
      ? hashRateLimitIdentifier(clientIp, getRateLimitSecret())
      : null;

  const createdAttempt = await shareRepo.createExamShareAttemptRecord({
    shareLinkId: shareLink.id,
    studentName: validated.studentName,
    studentNote: validated.studentNote ?? null,
    answersJson: storedAnswersRecord as unknown as Prisma.InputJsonValue,
    autoScore: finalAutoScore,
    maxPoints: finalMaxPoints,
    ipHash,
  });

  if (!shareLink.showScoreImmediately) {
    return {
      attemptId: createdAttempt.id,
      studentName: createdAttempt.studentName,
      submittedAt: toIsoString(createdAttempt.submittedAt),
      showScoreImmediately: false,
      autoScore: null,
      maxPoints: null,
      correctCount: null,
      objectiveQuestionCount,
      manualQuestionCount,
    };
  }

  return {
    attemptId: createdAttempt.id,
    studentName: createdAttempt.studentName,
    submittedAt: toIsoString(createdAttempt.submittedAt),
    showScoreImmediately: true,
    autoScore: finalAutoScore,
    maxPoints: finalMaxPoints,
    correctCount,
    objectiveQuestionCount,
    manualQuestionCount,
  };
}
