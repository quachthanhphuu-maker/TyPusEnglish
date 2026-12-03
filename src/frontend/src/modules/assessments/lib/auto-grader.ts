import crypto from 'node:crypto';
import type {
  ExamQuestionAuthorDTO,
  GradingStatus,
  StudentAnswerPayload,
} from '../contracts/assessment-contract';

const CHOICE_TOKEN_NAMESPACE = 'typus-assessment-matching-choice-v1';

export function roundScore(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Derives an opaque deterministic choiceId for a matching pair so that
 * Student-facing redacted DTOs never expose raw `pairId` correlation.
 */
export function deriveMatchingChoiceId(questionId: string, pairId: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${CHOICE_TOKEN_NAMESPACE}:${questionId}:${pairId}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
  return `mc_${digest}`;
}

export interface AutoGradedQuestionResult {
  questionId: string;
  answerPayload: StudentAnswerPayload;
  isCorrect: boolean | null;
  autoGraded: boolean;
  awardedScore: number | null; // null = manual grading required; 0 = explicit zero
  maxPoints: number;
}

export interface AutoGradedSubmissionSummary {
  questionResults: AutoGradedQuestionResult[];
  gradingStatus: GradingStatus;
  totalScore: number | null;
}

export function autoGradeQuestion(
  question: ExamQuestionAuthorDTO,
  submittedAnswer?: StudentAnswerPayload,
): AutoGradedQuestionResult {
  const payload: StudentAnswerPayload = submittedAnswer ?? {
    questionId: question.id,
  };
  const maxPoints = roundScore(Math.max(0, question.points));

  switch (question.questionType) {
    case 'MCQ_SINGLE': {
      const correctOption = question.options.find((opt) => opt.isCorrect);
      const selected = payload.selectedOptionIds ?? [];
      const isCorrect = Boolean(
        correctOption && selected.length === 1 && selected[0] === correctOption.id,
      );
      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore: isCorrect ? maxPoints : 0,
        maxPoints,
      };
    }

    case 'MCQ_MULTIPLE': {
      const correctIds = new Set(
        question.options.filter((opt) => opt.isCorrect).map((opt) => opt.id),
      );
      const selectedIds = new Set((payload.selectedOptionIds ?? []).filter(Boolean));
      const exactMatch =
        correctIds.size > 0 &&
        selectedIds.size === correctIds.size &&
        Array.from(selectedIds).every((id) => correctIds.has(id));
      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect: exactMatch,
        autoGraded: true,
        awardedScore: exactMatch ? maxPoints : 0,
        maxPoints,
      };
    }

    case 'TRUE_FALSE': {
      const expected = question.metadata.correctBoolean;
      const actual = payload.booleanAnswer;
      const isCorrect = typeof expected === 'boolean' && typeof actual === 'boolean' && actual === expected;
      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore: isCorrect ? maxPoints : 0,
        maxPoints,
      };
    }

    case 'FILL_BLANK': {
      const slots = question.metadata.blanks ?? [];
      if (slots.length === 0) {
        return {
          questionId: question.id,
          answerPayload: payload,
          isCorrect: false,
          autoGraded: true,
          awardedScore: 0,
          maxPoints,
        };
      }

      let matchedCount = 0;
      for (const slot of slots) {
        const rawActual = (payload.blankAnswers?.[slot.slotId] ?? '').trim();
        if (!rawActual) continue;
        const matched = slot.caseSensitive
          ? slot.acceptedAnswers.some((expected) => expected.trim() === rawActual)
          : slot.acceptedAnswers.some(
              (expected) => expected.trim().toLowerCase() === rawActual.toLowerCase(),
            );
        if (matched) {
          matchedCount += 1;
        }
      }

      const isCorrect = matchedCount === slots.length;
      const awardedScore = isCorrect
        ? maxPoints
        : roundScore((matchedCount / slots.length) * maxPoints);

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore,
        maxPoints,
      };
    }

    case 'MATCHING': {
      const pairs = question.metadata.matchingPairs ?? [];
      if (pairs.length === 0) {
        return {
          questionId: question.id,
          answerPayload: payload,
          isCorrect: false,
          autoGraded: true,
          awardedScore: 0,
          maxPoints,
        };
      }

      let correctPairs = 0;
      for (const pair of pairs) {
        const chosen = payload.matchingAnswers?.[pair.pairId];
        if (!chosen) continue;
        const expectedOpaqueChoiceId = deriveMatchingChoiceId(question.id, pair.pairId);
        if (chosen === expectedOpaqueChoiceId || chosen === pair.pairId) {
          correctPairs += 1;
        }
      }

      const isCorrect = correctPairs === pairs.length;
      const awardedScore = isCorrect
        ? maxPoints
        : roundScore((correctPairs / pairs.length) * maxPoints);

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore,
        maxPoints,
      };
    }

    case 'ORDERING': {
      const expectedTokens = question.metadata.orderedTokens ?? [];
      const actualTokens = payload.orderedTokens ?? [];
      const isCorrect =
        expectedTokens.length > 0 &&
        actualTokens.length === expectedTokens.length &&
        expectedTokens.every((token, idx) => actualTokens[idx] === token);

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore: isCorrect ? maxPoints : 0,
        maxPoints,
      };
    }

    case 'FLASHCARD': {
      const cards = question.metadata.flashcardItems ?? [];
      const completedSet = new Set(payload.flashcardCompletedIds ?? []);
      const isCorrect = cards.length > 0 && cards.every((card) => completedSet.has(card.id));

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect,
        autoGraded: true,
        awardedScore: isCorrect ? maxPoints : 0,
        maxPoints,
      };
    }

    case 'READING_COMPREHENSION': {
      const subItems = question.metadata.readingSubItems ?? [];
      if (subItems.length === 0) {
        return {
          questionId: question.id,
          answerPayload: payload,
          isCorrect: false,
          autoGraded: true,
          awardedScore: 0,
          maxPoints,
        };
      }

      let subEarned = 0;
      let subMaxSum = 0;
      let allCorrect = true;

      for (const sub of subItems) {
        subMaxSum += sub.points;
        const correctOpt = sub.options.find((opt) => opt.isCorrect);
        const studentChoice = payload.readingSubAnswers?.[sub.subId];
        if (correctOpt && studentChoice === correctOpt.id) {
          subEarned += sub.points;
        } else {
          allCorrect = false;
        }
      }

      let awardedScore = 0;
      if (subMaxSum > 0) {
        awardedScore = allCorrect
          ? maxPoints
          : roundScore((subEarned / subMaxSum) * maxPoints);
      }

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect: allCorrect,
        autoGraded: true,
        awardedScore: Math.min(maxPoints, Math.max(0, awardedScore)),
        maxPoints,
      };
    }

    case 'LISTENING': {
      // Listening with objective options or sub-items is auto-graded;
      // open written listening stays UNGRADED (null !== 0).
      if (question.options.length > 0) {
        const correctIds = new Set(
          question.options.filter((opt) => opt.isCorrect).map((opt) => opt.id),
        );
        const selectedIds = new Set((payload.selectedOptionIds ?? []).filter(Boolean));
        const isCorrect =
          correctIds.size > 0 &&
          selectedIds.size === correctIds.size &&
          Array.from(selectedIds).every((id) => correctIds.has(id));
        return {
          questionId: question.id,
          answerPayload: payload,
          isCorrect,
          autoGraded: true,
          awardedScore: isCorrect ? maxPoints : 0,
          maxPoints,
        };
      }

      if (question.metadata.readingSubItems && question.metadata.readingSubItems.length > 0) {
        return autoGradeQuestion(
          {
            ...question,
            questionType: 'READING_COMPREHENSION',
          },
          payload,
        );
      }

      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect: null,
        autoGraded: false,
        awardedScore: null,
        maxPoints,
      };
    }

    case 'WRITING':
    case 'SPEAKING':
    default: {
      return {
        questionId: question.id,
        answerPayload: payload,
        isCorrect: null,
        autoGraded: false,
        awardedScore: null,
        maxPoints,
      };
    }
  }
}

export function autoGradeSubmission(
  questions: ExamQuestionAuthorDTO[],
  submittedAnswers: StudentAnswerPayload[],
  effectiveMaxPoints: number,
): AutoGradedSubmissionSummary {
  if (questions.length === 0) {
    return {
      questionResults: [],
      gradingStatus: 'UNGRADED',
      totalScore: null,
    };
  }

  const answerMap = new Map<string, StudentAnswerPayload>();
  for (const ans of submittedAnswers) {
    answerMap.set(ans.questionId, ans);
  }

  const questionResults = questions.map((q) => autoGradeQuestion(q, answerMap.get(q.id)));
  const autoCount = questionResults.filter((r) => r.autoGraded).length;
  const manualCount = questionResults.length - autoCount;

  if (autoCount === 0) {
    return {
      questionResults,
      gradingStatus: 'UNGRADED',
      totalScore: null,
    };
  }

  if (manualCount > 0) {
    return {
      questionResults,
      gradingStatus: 'PARTIALLY_GRADED',
      totalScore: null,
    };
  }

  // All questions were auto-graded -> compute exact totalScore (0 is explicit 0, never null)
  const rawQuestionsSum = questionResults.reduce((acc, r) => acc + r.maxPoints, 0);
  const rawEarnedSum = questionResults.reduce((acc, r) => acc + (r.awardedScore ?? 0), 0);

  let totalScore = 0;
  if (rawQuestionsSum > 0) {
    totalScore =
      Math.abs(effectiveMaxPoints - rawQuestionsSum) < 0.001
        ? roundScore(rawEarnedSum)
        : roundScore((rawEarnedSum / rawQuestionsSum) * effectiveMaxPoints);
  }

  totalScore = Math.min(roundScore(effectiveMaxPoints), Math.max(0, totalScore));

  return {
    questionResults,
    gradingStatus: 'AUTO_GRADED',
    totalScore,
  };
}
