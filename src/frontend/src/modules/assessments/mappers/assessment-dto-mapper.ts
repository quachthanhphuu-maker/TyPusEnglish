import crypto from 'node:crypto';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';
import type {
  AssignmentAttachedMaterialDTO,
  ExamQuestionAuthorDTO,
  QuestionStudentRedactedMetadata,
  StudentAnswerPayload,
  StudentAssignmentDetailDTO,
  StudentAssignmentListItemDTO,
  StudentQuestionRedactedDTO,
  StudentQuestionRevealedDTO,
  StudentSubmissionAnswerViewDTO,
  SubmissionAttemptSummaryDTO,
} from '../contracts/assessment-contract';
import { deriveMatchingChoiceId, roundScore } from '../lib/auto-grader';

export function toDecimalNumber(value: unknown): number {
  if (typeof value === 'number') return roundScore(value);
  if (value === null || value === undefined) return 0;
  if (typeof value === 'object' && value !== null && 'toNumber' in value) {
    return roundScore((value as { toNumber: () => number }).toNumber());
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? roundScore(parsed) : 0;
}

export function toNullableDecimalNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return toDecimalNumber(value);
}

export function toIsoString(dateOrStr: Date | string): string {
  return dateOrStr instanceof Date ? dateOrStr.toISOString() : String(dateOrStr);
}

export function toAssessmentAttachmentDTO(att: {
  id: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status: AttachmentDTO['status'];
  createdAt: Date | string;
}): AttachmentDTO {
  return {
    id: att.id,
    fileName: att.fileName,
    detectedMimeType: att.detectedMimeType,
    sizeBytes: att.sizeBytes,
    checksumSha256: att.checksumSha256,
    status: att.status,
    downloadUrl: `/api/v1/assessments/attachments/${att.id}/download`,
    createdAt: toIsoString(att.createdAt),
  };
}

/**
 * Deterministic Fisher-Yates shuffle driven by SHA-256 digest of `seed`.
 * Ensures a student sees a stable choice/token ordering across page reloads
 * without revealing the author's original answer-key order.
 */
export function deterministicShuffle<T>(
  items: readonly T[],
  seed: string,
  avoidIdentityOrder = false,
): T[] {
  const copy = [...items];
  if (copy.length <= 1) return copy;

  let digest = crypto.createHash('sha256').update(seed, 'utf8').digest();
  let byteIndex = 0;

  const nextUint32 = (): number => {
    if (byteIndex + 4 > digest.length) {
      digest = crypto.createHash('sha256').update(digest).digest();
      byteIndex = 0;
    }
    const val = digest.readUInt32BE(byteIndex);
    byteIndex += 4;
    return val;
  };

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = nextUint32() % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }

  if (avoidIdentityOrder && copy.length >= 2) {
    const identicalToOriginal = copy.every((item, idx) => item === items[idx]);
    const hasDistinctElements = copy.some((item) => item !== copy[0]);
    if (identicalToOriginal && hasDistinctElements) {
      const shift = 1 + (nextUint32() % (copy.length - 1));
      return [...copy.slice(shift), ...copy.slice(0, shift)];
    }
  }

  return copy;
}

function resolveListeningMediaDownloadUrl(question: ExamQuestionAuthorDTO): string | null {
  if (question.metadata.attachmentId) {
    return `/api/v1/assessments/attachments/${question.metadata.attachmentId}/download?disposition=inline`;
  }
  if (question.metadata.materialId) {
    return `/api/v1/materials/${question.metadata.materialId}/download?disposition=inline`;
  }
  return null;
}

/**
 * Strictly redacts a question for student consumption prior to answer-key publication.
 * Strips `explanation`, `rubric`, `options[].isCorrect`, `blanks[].acceptedAnswers`,
 * `matchingPairs`, `orderedTokens`, `correctBoolean`, `sampleAnswer`, and `readingSubItems[].options[].isCorrect`.
 */
export function toStudentQuestionRedactedDTO(
  question: ExamQuestionAuthorDTO,
  studentProfileId: string,
): StudentQuestionRedactedDTO {
  const redactedOptions = (question.options ?? []).map((opt) => ({
    id: opt.id,
    position: opt.position,
    text: opt.text,
    ...(opt.imageUrl !== undefined ? { imageUrl: opt.imageUrl } : {}),
  }));

  const meta = question.metadata ?? {};
  const redactedMetadata: QuestionStudentRedactedMetadata = {};

  switch (question.questionType) {
    case 'FILL_BLANK': {
      redactedMetadata.blankSlotIds = (meta.blanks ?? []).map((slot) => slot.slotId);
      break;
    }

    case 'MATCHING': {
      const pairs = meta.matchingPairs ?? [];
      const leftItems = pairs.map((p) => ({
        pairId: p.pairId,
        leftText: p.leftText,
      }));
      const rawChoices = pairs.map((p) => ({
        choiceId: deriveMatchingChoiceId(question.id, p.pairId),
        rightText: p.rightText,
        ...(p.rightImageUrl !== undefined ? { rightImageUrl: p.rightImageUrl } : {}),
      }));
      const rightChoices = deterministicShuffle(
        rawChoices,
        `${studentProfileId}:${question.id}:matching`,
        true,
      );
      redactedMetadata.matchingPrompt = {
        leftItems,
        rightChoices,
      };
      break;
    }

    case 'ORDERING': {
      redactedMetadata.shuffledTokens = deterministicShuffle(
        meta.orderedTokens ?? [],
        `${studentProfileId}:${question.id}:ordering`,
        true,
      );
      break;
    }

    case 'WRITING': {
      if (meta.minWords !== undefined) redactedMetadata.minWords = meta.minWords;
      if (meta.maxWords !== undefined) redactedMetadata.maxWords = meta.maxWords;
      break;
    }

    case 'LISTENING': {
      redactedMetadata.mediaDownloadUrl = resolveListeningMediaDownloadUrl(question);
      redactedMetadata.externalVideoEmbedUrl = meta.externalVideoEmbedUrl ?? null;
      redactedMetadata.audioMetadata = meta.audioMetadata ?? null;
      if (meta.readingSubItems && meta.readingSubItems.length > 0) {
        redactedMetadata.readingSubItems = meta.readingSubItems.map((sub) => ({
          subId: sub.subId,
          prompt: sub.prompt,
          points: sub.points,
          options: sub.options.map((opt) => ({
            id: opt.id,
            text: opt.text,
          })),
        }));
      }
      break;
    }

    case 'SPEAKING': {
      if (meta.maxRecordingSeconds !== undefined) {
        redactedMetadata.maxRecordingSeconds = meta.maxRecordingSeconds;
      }
      break;
    }

    case 'READING_COMPREHENSION': {
      redactedMetadata.passageTitle = meta.passageTitle ?? null;
      redactedMetadata.passageText = meta.passageText ?? null;
      redactedMetadata.readingSubItems = (meta.readingSubItems ?? []).map((sub) => ({
        subId: sub.subId,
        prompt: sub.prompt,
        points: sub.points,
        options: sub.options.map((opt) => ({
          id: opt.id,
          text: opt.text,
        })),
      }));
      break;
    }

    case 'FLASHCARD': {
      redactedMetadata.flashcardItems = meta.flashcardItems ?? [];
      break;
    }

    case 'MCQ_SINGLE':
    case 'MCQ_MULTIPLE':
    case 'TRUE_FALSE':
    default:
      break;
  }

  return {
    id: question.id,
    position: question.position,
    questionType: question.questionType,
    prompt: question.prompt,
    points: question.points,
    options: redactedOptions,
    metadata: redactedMetadata,
  };
}

export function toStudentQuestionRevealedDTO(
  question: ExamQuestionAuthorDTO,
): StudentQuestionRevealedDTO {
  return {
    id: question.id,
    position: question.position,
    questionType: question.questionType,
    prompt: question.prompt,
    points: question.points,
    explanation: question.explanation ?? null,
    rubric: question.rubric ?? null,
    options: (question.options ?? []).map((opt) => ({
      id: opt.id,
      position: opt.position,
      text: opt.text,
      ...(opt.imageUrl !== undefined ? { imageUrl: opt.imageUrl } : {}),
      isCorrect: opt.isCorrect,
    })),
    metadata: structuredClone(question.metadata ?? {}),
  };
}

export interface BuildStudentAssignmentViewInput {
  assignment: {
    id: string;
    classId: string;
    className: string;
    tutorName: string;
    subjectCode: StudentAssignmentListItemDTO['subjectCode'];
    title: string;
    instructions: string | null;
    openAt: Date | null;
    dueAt: Date;
    latePolicy: StudentAssignmentListItemDTO['latePolicy'];
    allowResubmission: boolean;
    gradesPublishedAt: Date | null;
    publishAnswerKey: boolean;
  };
  version: {
    totalPoints: unknown;
    questionsSnapshot: ExamQuestionAuthorDTO[];
    attachedMaterialSnapshots: AssignmentAttachedMaterialDTO[];
    attachments: Array<{
      id: string;
      fileName: string;
      detectedMimeType: string;
      sizeBytes: number;
      checksumSha256: string;
      status: AttachmentDTO['status'];
      createdAt: Date | string;
    }>;
  };
  studentProfileId: string;
  extensionDueAt: Date | null;
  submissionsDesc: Array<{
    id: string;
    attemptNumber: number;
    isLatest: boolean;
    source: SubmissionAttemptSummaryDTO['source'];
    timingStatus: 'ON_TIME' | 'LATE';
    gradingStatus: SubmissionAttemptSummaryDTO['gradingStatus'];
    submittedAt: Date;
    submissionNote: string | null;
    totalScore: unknown;
    overallFeedback: string | null;
    gradePublishedAt: Date | null;
    attachments: Array<{
      id: string;
      fileName: string;
      detectedMimeType: string;
      sizeBytes: number;
      checksumSha256: string;
      status: AttachmentDTO['status'];
      createdAt: Date | string;
    }>;
    answers: Array<{
      questionId: string;
      answerPayload: StudentAnswerPayload;
      isCorrect: boolean | null;
      awardedScore: unknown;
      feedback: string | null;
    }>;
  }>;
  now?: Date;
}

export function computeCanStudentSubmitNow(params: {
  openAt: Date | null;
  effectiveDueAt: Date;
  latePolicy: 'ALLOW_LATE' | 'REJECT_LATE';
  allowResubmission: boolean;
  latestSubmission: { gradingStatus: string } | null;
  now: Date;
}): boolean {
  if (params.openAt && params.now < params.openAt) {
    return false;
  }
  if (params.latePolicy === 'REJECT_LATE' && params.now > params.effectiveDueAt) {
    return false;
  }
  if (!params.latestSubmission) {
    return true;
  }
  return (
    params.allowResubmission ||
    params.latestSubmission.gradingStatus === 'RETURNED_FOR_REVISION'
  );
}

export function buildStudentAssignmentListItemDTO(
  input: BuildStudentAssignmentViewInput,
): StudentAssignmentListItemDTO {
  const now = input.now ?? new Date();
  const effectiveDueDate = input.extensionDueAt ?? input.assignment.dueAt;
  const latest =
    input.submissionsDesc.find((s) => s.isLatest) ?? input.submissionsDesc[0] ?? null;

  const isScorePublished = Boolean(
    input.assignment.gradesPublishedAt && latest?.gradePublishedAt,
  );

  // Before grade publication, keep student-visible gradingStatus conservative ('UNGRADED' vs 'RETURNED_FOR_REVISION' vs 'GRADED' once published)
  let studentVisibleGradingStatus: StudentAssignmentListItemDTO['gradingStatus'] = 'UNGRADED';
  if (latest) {
    if (latest.gradingStatus === 'RETURNED_FOR_REVISION') {
      studentVisibleGradingStatus = 'RETURNED_FOR_REVISION';
    } else if (isScorePublished) {
      studentVisibleGradingStatus = latest.gradingStatus;
    } else {
      studentVisibleGradingStatus = 'UNGRADED';
    }
  }

  return {
    assignmentId: input.assignment.id,
    classId: input.assignment.classId,
    className: input.assignment.className,
    tutorName: input.assignment.tutorName,
    subjectCode: input.assignment.subjectCode,
    title: input.assignment.title,
    openAt: input.assignment.openAt ? input.assignment.openAt.toISOString() : null,
    effectiveDueAt: effectiveDueDate.toISOString(),
    hasExtension: Boolean(input.extensionDueAt),
    latePolicy: input.assignment.latePolicy,
    canSubmitNow: computeCanStudentSubmitNow({
      openAt: input.assignment.openAt,
      effectiveDueAt: effectiveDueDate,
      latePolicy: input.assignment.latePolicy,
      allowResubmission: input.assignment.allowResubmission,
      latestSubmission: latest,
      now,
    }),
    timingStatus: latest ? latest.timingStatus : 'NOT_SUBMITTED',
    gradingStatus: studentVisibleGradingStatus,
    totalPoints: toDecimalNumber(input.version.totalPoints),
    publishedScore: isScorePublished ? toNullableDecimalNumber(latest?.totalScore) : null,
    gradesPublishedAt:
      isScorePublished && latest?.gradePublishedAt
        ? latest.gradePublishedAt.toISOString()
        : null,
  };
}

export function buildStudentAssignmentDetailDTO(
  input: BuildStudentAssignmentViewInput,
): StudentAssignmentDetailDTO {
  const listItem = buildStudentAssignmentListItemDTO(input);
  const latest =
    input.submissionsDesc.find((s) => s.isLatest) ?? input.submissionsDesc[0] ?? null;

  const isScorePublished = Boolean(
    input.assignment.gradesPublishedAt && latest?.gradePublishedAt,
  );
  const canRevealAnswerKey = Boolean(
    input.assignment.gradesPublishedAt &&
      input.assignment.publishAnswerKey &&
      (isScorePublished || !listItem.canSubmitNow),
  );

  const redactedQuestions = input.version.questionsSnapshot.map((q) =>
    toStudentQuestionRedactedDTO(q, input.studentProfileId),
  );

  const revealedQuestions = canRevealAnswerKey
    ? input.version.questionsSnapshot.map(toStudentQuestionRevealedDTO)
    : null;

  const attemptHistory: SubmissionAttemptSummaryDTO[] = input.submissionsDesc.map((sub) => {
    const attemptPublished = Boolean(
      input.assignment.gradesPublishedAt && sub.gradePublishedAt,
    );
    return {
      submissionId: sub.id,
      attemptNumber: sub.attemptNumber,
      isLatest: sub.isLatest,
      source: sub.source,
      timingStatus: sub.timingStatus,
      gradingStatus:
        sub.gradingStatus === 'RETURNED_FOR_REVISION'
          ? 'RETURNED_FOR_REVISION'
          : attemptPublished
            ? sub.gradingStatus
            : 'UNGRADED',
      submittedAt: sub.submittedAt.toISOString(),
      totalScore: attemptPublished ? toNullableDecimalNumber(sub.totalScore) : null,
    };
  });

  let latestSubmissionView: StudentAssignmentDetailDTO['latestSubmission'] = null;
  if (latest) {
    const answers: StudentSubmissionAnswerViewDTO[] = latest.answers.map((ans) => ({
      questionId: ans.questionId,
      answerPayload: ans.answerPayload,
      isCorrect: isScorePublished ? ans.isCorrect : null,
      awardedScore: isScorePublished ? toNullableDecimalNumber(ans.awardedScore) : null,
      feedback:
        isScorePublished || latest.gradingStatus === 'RETURNED_FOR_REVISION'
          ? ans.feedback ?? null
          : null,
    }));

    latestSubmissionView = {
      submissionId: latest.id,
      attemptNumber: latest.attemptNumber,
      source: latest.source,
      timingStatus: latest.timingStatus,
      gradingStatus: listItem.gradingStatus,
      submittedAt: latest.submittedAt.toISOString(),
      submissionNote: latest.submissionNote ?? null,
      attachments: latest.attachments.map(toAssessmentAttachmentDTO),
      answers,
      publishedScore: isScorePublished ? toNullableDecimalNumber(latest.totalScore) : null,
      publishedOverallFeedback:
        isScorePublished || latest.gradingStatus === 'RETURNED_FOR_REVISION'
          ? latest.overallFeedback ?? null
          : null,
    };
  }

  return {
    ...listItem,
    instructions: input.assignment.instructions ?? null,
    attachments: input.version.attachments.map(toAssessmentAttachmentDTO),
    attachedMaterials: input.version.attachedMaterialSnapshots ?? [],
    questions: redactedQuestions,
    revealedQuestions,
    latestSubmission: latestSubmissionView,
    attemptHistory,
  };
}
