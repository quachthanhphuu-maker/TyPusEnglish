'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  RotateCcw,
  Save,
  ShieldAlert,
} from 'lucide-react';
import type {
  AssessmentErrorCode,
  ExamQuestionAuthorDTO,
  StudentAnswerPayload,
  TutorAssignmentDetailDTO,
  TutorSubmissionDetailDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import { gradeSubmissionAction } from '@/modules/assessments/actions';
import { KNOWN_ASSESSMENT_ERRORS } from '../../../../assessments/_components/assessment-helpers';

export function TutorSubmissionNotFound({
  locale,
  assignmentId,
}: {
  locale: 'vi' | 'en';
  assignmentId: string;
}) {
  const tGrading = useTranslations('assessments.assignments.grading');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{tGrading('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tGrading('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/assignments/${assignmentId}`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{tGrading('backToAssignment')}</span>
      </Link>
    </div>
  );
}

interface TutorSubmissionGradingClientProps {
  locale: 'vi' | 'en';
  assignment: TutorAssignmentDetailDTO;
  initialSubmission: TutorSubmissionDetailDTO;
}

function summarizeAnswer(
  payload: StudentAnswerPayload,
  question: ExamQuestionAuthorDTO | undefined,
  emptyLabel: string,
): string {
  if (payload.selectedOptionIds && payload.selectedOptionIds.length > 0) {
    if (!question) return payload.selectedOptionIds.join(', ');
    return payload.selectedOptionIds
      .map(
        (id) => question.options.find((o) => o.id === id)?.text ?? id,
      )
      .join(' | ');
  }
  if (payload.blankAnswers && Object.keys(payload.blankAnswers).length > 0) {
    return Object.entries(payload.blankAnswers)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
  }
  if (payload.matchingAnswers && Object.keys(payload.matchingAnswers).length > 0) {
    return Object.entries(payload.matchingAnswers)
      .map(([pairId, choiceId]) => `${pairId} → ${choiceId}`)
      .join(' | ');
  }
  if (payload.orderedTokens && payload.orderedTokens.length > 0) {
    return payload.orderedTokens.join(' → ');
  }
  if (typeof payload.booleanAnswer === 'boolean') {
    return payload.booleanAnswer ? 'TRUE' : 'FALSE';
  }
  if (payload.writtenText && payload.writtenText.trim()) {
    return payload.writtenText;
  }
  if (payload.readingSubAnswers && Object.keys(payload.readingSubAnswers).length > 0) {
    return Object.entries(payload.readingSubAnswers)
      .map(([subId, optId]) => `${subId}: ${optId}`)
      .join(' | ');
  }
  if (payload.flashcardCompletedIds && payload.flashcardCompletedIds.length > 0) {
    return `${payload.flashcardCompletedIds.length} flashcards reviewed`;
  }
  if (payload.speakingAttachmentId) {
    return `Audio recording (${payload.speakingAttachmentId})`;
  }
  return emptyLabel;
}

export function TutorSubmissionGradingClient({
  locale,
  assignment,
  initialSubmission,
}: TutorSubmissionGradingClientProps) {
  const router = useRouter();
  const t = useTranslations('assessments');
  const tGrading = useTranslations('assessments.assignments.grading');

  const [submission, setSubmission] =
    React.useState<TutorSubmissionDetailDTO>(initialSubmission);

  const [questionGrades, setQuestionGrades] = React.useState<
    Record<string, { score: string; feedback: string }>
  >(() => {
    const map: Record<string, { score: string; feedback: string }> = {};
    for (const ans of initialSubmission.answers) {
      map[ans.questionId] = {
        score: ans.awardedScore !== null ? String(ans.awardedScore) : '',
        feedback: ans.feedback ?? '',
      };
    }
    return map;
  });

  const [overallScore, setOverallScore] = React.useState<string>(
    initialSubmission.totalScore !== null ? String(initialSubmission.totalScore) : '',
  );
  const [overallFeedback, setOverallFeedback] = React.useState<string>(
    initialSubmission.overallFeedback ?? '',
  );
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleAction = async (action: 'SAVE_GRADE' | 'RETURN_FOR_REVISION') => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);

    const perQuestion = submission.answers.map((ans) => {
      const entry = questionGrades[ans.questionId];
      const parsed =
        entry && entry.score !== '' ? Number(entry.score) : ans.awardedScore;
      return {
        questionId: ans.questionId,
        awardedScore: Number.isFinite(parsed) ? parsed : null,
        feedback: entry?.feedback.trim() || null,
      };
    });

    const computedSum = perQuestion.reduce(
      (sum, q) => sum + (q.awardedScore ?? 0),
      0,
    );
    const finalOverall =
      overallScore !== ''
        ? Number(overallScore)
        : perQuestion.some((q) => q.awardedScore !== null)
          ? computedSum
          : null;

    try {
      const res = await gradeSubmissionAction(submission.submissionId, {
        action,
        overallScore: finalOverall,
        overallFeedback: overallFeedback.trim() || null,
        questionGrades: perQuestion,
      });

      if (res.success) {
        setSubmission(res.data);
        setOverallScore(
          res.data.totalScore !== null ? String(res.data.totalScore) : '',
        );
        setNotice(
          action === 'SAVE_GRADE'
            ? tGrading('gradeSavedSuccess')
            : tGrading('returnedSuccess'),
        );
        router.refresh();
      } else {
        const code = res.errorCode;
        setErrorMsg(
          (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)
            ? t(`errors.${code as AssessmentErrorCode}`)
            : t('errors.INTERNAL_ERROR'),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Link
            href={`/${locale}/tutor/assignments/${assignment.id}`}
            aria-label={tGrading('backToAssignment')}
            className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded bg-sky-500/15 px-2 py-0.5 font-bold text-sky-300">
                {tGrading('attemptLabel', { number: submission.attemptNumber })}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {submission.source === 'TUTOR'
                  ? tGrading('sourceTutor')
                  : tGrading('sourceStudent')}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {t(`timingStatuses.${submission.timingStatus}`)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {t(`gradingStatuses.${submission.gradingStatus}`)}
              </span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1 font-heading">
              {submission.studentName} — {assignment.title}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">{tGrading('workspaceTitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction('RETURN_FOR_REVISION')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{tGrading('returnRevisionBtn')}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction('SAVE_GRADE')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? t('common.saving') : tGrading('saveGradeBtn')}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Overall Score & Feedback + Student Note */}
      <div className="grid gap-4 lg:grid-cols-3 text-xs">
        <div className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="font-semibold text-slate-300">
                {tGrading('overallScoreLabel', { max: submission.maxPoints })}
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={submission.maxPoints}
                value={overallScore}
                onChange={(e) => setOverallScore(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-300">
                {tGrading('overallFeedbackLabel')}
              </label>
              <input
                type="text"
                value={overallFeedback}
                onChange={(e) => setOverallFeedback(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          {submission.submissionNote && (
            <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3">
              <span className="font-semibold text-slate-400">
                {tGrading('studentNoteLabel')}:{' '}
              </span>
              <span className="text-slate-200">{submission.submissionNote}</span>
            </div>
          )}
        </div>

        {/* Submitted Files */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="font-bold text-white">
            {tGrading('submittedFilesHeading', {
              count: submission.attachments.length,
            })}
          </h2>
          {submission.attachments.length === 0 ? (
            <p className="text-slate-400">{tGrading('emptyAnswer')}</p>
          ) : (
            <div className="space-y-2">
              {submission.attachments.map((att) => (
                <a
                  key={att.id}
                  href={`/api/v1/assessments/attachments/${att.id}/download`}
                  download={att.fileName}
                  className="flex items-center justify-between rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2 text-sky-300 hover:text-white"
                >
                  <span className="truncate">{att.fileName}</span>
                  <Download className="h-3.5 w-3.5 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Per-Question Grading */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-white">{tGrading('answersHeading')}</h2>
        {submission.answers.map((ans, idx) => {
          const question = assignment.questions.find((q) => q.id === ans.questionId);
          const gradeState = questionGrades[ans.questionId] ?? {
            score: '',
            feedback: '',
          };
          const answerText = summarizeAnswer(
            ans.answerPayload,
            question,
            tGrading('emptyAnswer'),
          );

          return (
            <div
              key={ans.questionId}
              className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">#{idx + 1}</span>
                  {question && (
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {t(`questionTypes.${question.questionType}`)}
                    </span>
                  )}
                  {ans.autoGraded && (
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300">
                      {tGrading('autoGradedBadge')}
                    </span>
                  )}
                  {ans.isCorrect !== null && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        ans.isCorrect
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {ans.isCorrect
                        ? tGrading('correctBadge')
                        : tGrading('incorrectBadge')}
                    </span>
                  )}
                </div>
                <span className="text-slate-400">
                  {t('common.points', { points: ans.maxPoints })}
                </span>
              </div>

              {question && <p className="font-semibold text-white">{question.prompt}</p>}

              <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 space-y-2">
                <span className="text-[11px] font-semibold text-slate-400">
                  {tGrading('studentAnswerLabel')}
                </span>
                <p className="text-slate-100 whitespace-pre-wrap">{answerText}</p>
                {ans.answerPayload.speakingAttachmentId && (
                  <audio
                    controls
                    preload="metadata"
                    src={`/api/v1/assessments/attachments/${ans.answerPayload.speakingAttachmentId}/download`}
                    className="w-full mt-2"
                  />
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="font-semibold text-slate-300">
                    {tGrading('awardedScoreLabel', { max: ans.maxPoints })}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={ans.maxPoints}
                    value={gradeState.score}
                    onChange={(e) =>
                      setQuestionGrades((prev) => ({
                        ...prev,
                        [ans.questionId]: {
                          ...gradeState,
                          score: e.target.value,
                        },
                      }))
                    }
                    className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="font-semibold text-slate-300">
                    {tGrading('questionFeedbackLabel')}
                  </label>
                  <input
                    type="text"
                    value={gradeState.feedback}
                    onChange={(e) =>
                      setQuestionGrades((prev) => ({
                        ...prev,
                        [ans.questionId]: {
                          ...gradeState,
                          feedback: e.target.value,
                        },
                      }))
                    }
                    className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attempt History */}
      {submission.attemptHistory.length > 0 && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs">
          <h3 className="font-bold text-white flex items-center gap-2">
            <History className="h-4 w-4 text-sky-400" />
            <span>
              {tGrading('attemptHistoryHeading', {
                count: submission.attemptHistory.length,
              })}
            </span>
          </h3>
          <div className="divide-y divide-[#1E293B]">
            {submission.attemptHistory.map((att) => (
              <div
                key={att.submissionId}
                className="flex items-center justify-between py-2 text-slate-300"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">#{att.attemptNumber}</span>
                  <span>{t(`timingStatuses.${att.timingStatus}`)}</span>
                  <span>•</span>
                  <span>{t(`gradingStatuses.${att.gradingStatus}`)}</span>
                </div>
                <span>
                  {new Date(att.submittedAt).toLocaleString(
                    locale === 'en' ? 'en-US' : 'vi-VN',
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
