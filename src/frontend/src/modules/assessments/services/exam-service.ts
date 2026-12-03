import 'server-only';

import crypto from 'node:crypto';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { verifyTutorOwnedMaterials } from '@/modules/materials/public-api';
import type {
  CreateExamInput,
  ExamDetailDTO,
  ExamQuestionAuthorDTO,
  ExamSummaryDTO,
  ListExamsFilter,
  QuestionAuthorMetadata,
  UpdateExamInput,
  UpsertExamQuestionInput,
} from '../contracts/assessment-contract';
import { roundScore } from '../lib/auto-grader';
import { canAssessment } from '../lib/authorization';
import { AssessmentDomainError, toSafeAssessmentDomainError } from '../lib/errors';
import { toDecimalNumber, toIsoString } from '../mappers/assessment-dto-mapper';
import * as repo from '../repositories/assessment-repository';
import {
  CreateExamSchema,
  parseAssessmentOrThrow,
  UpdateExamSchema,
} from '../validators/assessment-validators';
import { requireTutorActor } from './actor-context';

export function mapExamQuestionRecordToAuthorDTO(q: any): ExamQuestionAuthorDTO {
  return {
    id: q.id,
    position: q.position,
    questionType: q.questionType,
    prompt: q.prompt,
    points: toDecimalNumber(q.points),
    explanation: q.explanation ?? null,
    rubric: q.rubric ?? null,
    options: (q.options ?? []).map((opt: any) => ({
      id: opt.id,
      position: opt.position,
      text: opt.text,
      ...(opt.imageUrl !== undefined ? { imageUrl: opt.imageUrl } : {}),
      isCorrect: Boolean(opt.isCorrect),
    })),
    metadata: ((q.metadata && typeof q.metadata === 'object' ? q.metadata : {}) ??
      {}) as QuestionAuthorMetadata,
  };
}

export function normalizeUpsertQuestionsToSnapshot(
  questions: UpsertExamQuestionInput[],
): ExamQuestionAuthorDTO[] {
  return questions.map((q, qIdx) => {
    const qId = `q_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    return {
      id: qId,
      position: q.position ?? qIdx,
      questionType: q.questionType,
      prompt: q.prompt,
      points: roundScore(q.points),
      explanation: q.explanation ?? null,
      rubric: q.rubric ?? null,
      options: (q.options ?? []).map((opt, optIdx) => ({
        id: `opt_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        position: opt.position ?? optIdx,
        text: opt.text,
        imageUrl: opt.imageUrl ?? null,
        isCorrect: Boolean(opt.isCorrect),
      })),
      metadata: structuredClone(q.metadata ?? {}),
    };
  });
}

export async function verifyQuestionMaterialReferences(
  tutorId: string,
  questions: UpsertExamQuestionInput[] | undefined,
): Promise<void> {
  if (!questions || questions.length === 0) return;

  const materialIds = questions
    .map((q) => q.metadata?.materialId)
    .filter((id): id is string => Boolean(id && id.trim()));

  if (materialIds.length === 0) return;

  try {
    await verifyTutorOwnedMaterials(tutorId, materialIds);
  } catch (error) {
    throw toSafeAssessmentDomainError(error);
  }
}

function toExamSummaryDTO(exam: any): ExamSummaryDTO {
  const questions = exam.questions ?? [];
  const totalPoints = roundScore(
    questions.reduce((sum: number, q: any) => sum + toDecimalNumber(q.points), 0),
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
  };
}

function toExamDetailDTO(exam: any): ExamDetailDTO {
  return {
    ...toExamSummaryDTO(exam),
    questions: (exam.questions ?? []).map(mapExamQuestionRecordToAuthorDTO),
  };
}

export async function listTutorExams(
  filters?: ListExamsFilter,
  actorOverride?: UserDTO,
): Promise<ExamSummaryDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'exam:list')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const exams = await repo.findExamsByTutor(actor.id, filters);
  return exams.map(toExamSummaryDTO);
}

export async function getTutorExamDetail(
  examId: string,
  actorOverride?: UserDTO,
): Promise<ExamDetailDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  const exam = await repo.findExamById(examId, actor.id);
  if (!exam) {
    return null;
  }

  if (!canAssessment(actor, 'exam:read', { ownerTutorId: exam.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  return toExamDetailDTO(exam);
}

export async function createTutorExam(
  input: CreateExamInput,
  actorOverride?: UserDTO,
): Promise<ExamDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'exam:create')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(CreateExamSchema, input);
  await verifyQuestionMaterialReferences(actor.id, validated.questions);

  const created = await repo.createExamWithQuestions(actor.id, {
    title: validated.title,
    description: validated.description ?? null,
    subjectCode: validated.subjectCode,
    gradeLevel: validated.gradeLevel,
    proficiencyLevel: validated.proficiencyLevel,
    tags: validated.tags,
    questions: validated.questions,
  });

  return toExamDetailDTO(created);
}

export async function updateTutorExam(
  examId: string,
  input: UpdateExamInput,
  actorOverride?: UserDTO,
): Promise<ExamDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findExamById(examId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }

  if (existing.status === 'ARCHIVED') {
    throw new AssessmentDomainError('EXAM_ARCHIVED');
  }

  if (
    !canAssessment(actor, 'exam:update', {
      ownerTutorId: existing.ownerTutorId,
      examStatus: existing.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(UpdateExamSchema, input);
  await verifyQuestionMaterialReferences(actor.id, validated.questions);

  const updated = await repo.updateExamWithQuestions(examId, actor.id, validated);
  return toExamDetailDTO(updated);
}

export async function duplicateTutorExam(
  examId: string,
  actorOverride?: UserDTO,
): Promise<ExamDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findExamById(examId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }

  if (!canAssessment(actor, 'exam:duplicate', { ownerTutorId: existing.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const clonedQuestions: UpsertExamQuestionInput[] = existing.questions.map((q) => ({
    position: q.position,
    questionType: q.questionType,
    prompt: q.prompt,
    points: toDecimalNumber(q.points),
    explanation: q.explanation,
    rubric: q.rubric,
    options: q.options.map((opt) => ({
      position: opt.position,
      text: opt.text,
      imageUrl: opt.imageUrl,
      isCorrect: opt.isCorrect,
    })),
    metadata: structuredClone(
      ((q.metadata && typeof q.metadata === 'object' ? q.metadata : {}) ??
        {}) as QuestionAuthorMetadata,
    ),
  }));

  const duplicated = await repo.createExamWithQuestions(actor.id, {
    title: `${existing.title} (Copy)`,
    description: existing.description,
    subjectCode: existing.subjectCode,
    gradeLevel: existing.gradeLevel,
    proficiencyLevel: existing.proficiencyLevel,
    tags: existing.tags,
    questions: clonedQuestions,
  });

  return toExamDetailDTO(duplicated);
}

export async function archiveTutorExam(
  examId: string,
  actorOverride?: UserDTO,
): Promise<ExamSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findExamById(examId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('EXAM_NOT_FOUND');
  }

  if (!canAssessment(actor, 'exam:archive', { ownerTutorId: existing.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const archived = await repo.archiveExam(examId, actor.id);
  return toExamSummaryDTO(archived);
}
