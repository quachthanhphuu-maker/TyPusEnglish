'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  CheckCircle2,
  Download,
  History,
  Layers,
  Mic,
  Paperclip,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  AssessmentErrorCode,
  ExamQuestionAuthorDTO,
  StudentAnswerPayload,
  StudentAssignmentDetailDTO,
  StudentQuestionRedactedDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import {
  FILE_UPLOAD_LIMITS,
  SUBMISSION_ALLOWED_MIME_TYPES,
  type AttachmentDTO,
} from '@/modules/files/contracts/file-contract';
import { submitStudentWorkAction } from '@/modules/assessments/actions';

const KNOWN_ERR_CODES: readonly AssessmentErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'ASSIGNMENT_NOT_FOUND',
  'ASSIGNMENT_ARCHIVED',
  'ASSIGNMENT_NOT_OPEN',
  'DEADLINE_PASSED_LATE_REJECTED',
  'RESUBMISSION_NOT_ALLOWED',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'TOO_MANY_FILES',
  'STORAGE_QUOTA_EXCEEDED',
  'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
];

export function StudentAssignmentNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tStu = useTranslations('assessments.student');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{tStu('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tStu('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/student/assignments`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{tStu('backToList')}</span>
      </Link>
    </div>
  );
}

interface StudentAssignmentSolverClientProps {
  locale: 'vi' | 'en';
  initialDetail: StudentAssignmentDetailDTO;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function isSafeHttpsEmbedUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatRevealedOfficialAnswer(q: ExamQuestionAuthorDTO): string {
  const meta = q.metadata ?? {};
  switch (q.questionType) {
    case 'MCQ_SINGLE':
    case 'MCQ_MULTIPLE':
      return q.options
        .filter((o) => o.isCorrect)
        .map((o) => o.text)
        .join(' | ');
    case 'FILL_BLANK':
      return (meta.blanks ?? [])
        .map((b) => `${b.slotId}: ${b.acceptedAnswers.join(' / ')}`)
        .join(' | ');
    case 'MATCHING':
      return (meta.matchingPairs ?? [])
        .map((p) => `${p.leftText} → ${p.rightText}`)
        .join(' | ');
    case 'ORDERING':
      return (meta.orderedTokens ?? []).join(' → ');
    case 'TRUE_FALSE':
      return meta.correctBoolean ? 'TRUE' : 'FALSE';
    case 'WRITING':
      return meta.sampleAnswer ?? '';
    case 'READING_COMPREHENSION':
      return (meta.readingSubItems ?? [])
        .map((sub) => {
          const correct = sub.options.find((o) => o.isCorrect)?.text ?? '';
          return `${sub.prompt}: ${correct}`;
        })
        .join(' | ');
    default:
      return '';
  }
}

export function StudentAssignmentSolverClient({
  locale,
  initialDetail,
}: StudentAssignmentSolverClientProps) {
  const router = useRouter();
  const t = useTranslations('assessments');
  const tStu = useTranslations('assessments.student');

  const [detail] = React.useState<StudentAssignmentDetailDTO>(initialDetail);

  // Answers state seeded from latestSubmission if present
  const [answersMap, setAnswersMap] = React.useState<Record<string, StudentAnswerPayload>>(
    () => {
      const initial: Record<string, StudentAnswerPayload> = {};
      for (const q of initialDetail.questions) {
        const existing = initialDetail.latestSubmission?.answers.find(
          (a) => a.questionId === q.id,
        );
        if (existing) {
          initial[q.id] = existing.answerPayload;
        } else if (q.questionType === 'ORDERING') {
          initial[q.id] = {
            questionId: q.id,
            orderedTokens: [...(q.metadata.shuffledTokens ?? [])],
          };
        } else {
          initial[q.id] = { questionId: q.id };
        }
      }
      return initial;
    },
  );

  // Flashcard flip state per question
  const [flashcardIndexMap, setFlashcardIndexMap] = React.useState<
    Record<string, number>
  >({});
  const [flashcardFlippedMap, setFlashcardFlippedMap] = React.useState<
    Record<string, boolean>
  >({});

  // Speaking recorder state
  const [recordingQuestionId, setRecordingQuestionId] = React.useState<string | null>(
    null,
  );
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recordingChunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  // Attachments & Submission Note
  const [attachments, setAttachments] = React.useState<AttachmentDTO[]>(
    initialDetail.latestSubmission?.attachments ?? [],
  );
  const [uploadingFiles, setUploadingFiles] = React.useState(false);
  const [submissionNote, setSubmissionNote] = React.useState(
    initialDetail.latestSubmission?.submissionNote ?? '',
  );
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() =>
    generateUuid(),
  );

  const [busy, setBusy] = React.useState(false);
  const [submitNotice, setSubmitNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_ERR_CODES as readonly string[]).includes(code)) {
      return t(`errors.${code as AssessmentErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const updateAnswer = (
    questionId: string,
    updater: (prev: StudentAnswerPayload) => StudentAnswerPayload,
  ) => {
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: updater(prev[questionId] ?? { questionId }),
    }));
    // Rotate idempotency key when answers change so new edits create a fresh key
    setIdempotencyKey(generateUuid());
  };

  // File submission upload (PDF/JPEG/PNG <= 10 MB, max 5 files — 04-019)
  const handleUploadSubmissionFiles = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setErrorMsg(null);

    if (attachments.length + files.length > FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILES) {
      setErrorMsg(t('errors.TOO_MANY_FILES'));
      e.target.value = '';
      return;
    }

    for (const file of files) {
      if (
        file.type &&
        !(SUBMISSION_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)
      ) {
        setErrorMsg(t('errors.UNSUPPORTED_FILE_TYPE'));
        e.target.value = '';
        return;
      }
      if (file.size > FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES) {
        setErrorMsg(t('errors.FILE_TOO_LARGE'));
        e.target.value = '';
        return;
      }
    }

    setUploadingFiles(true);
    try {
      const uploaded: AttachmentDTO[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('scope', 'SUBMISSION');
        const res = await fetch('/api/v1/assessments/attachments/upload', {
          method: 'POST',
          body: formData,
        });
        const payload = (await res.json().catch(() => null)) as
          | { success?: boolean; data?: AttachmentDTO; errorCode?: string }
          | null;
        if (!res.ok || payload?.success === false || !payload?.data) {
          setErrorMsg(translateErr(payload?.errorCode));
          return;
        }
        uploaded.push(payload.data);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
      setIdempotencyKey(generateUuid());
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  // Upload speaking audio blob or local file
  const uploadSpeakingAudioFile = async (questionId: string, file: File) => {
    setErrorMsg(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'SPEAKING_AUDIO');
    const res = await fetch('/api/v1/assessments/attachments/upload', {
      method: 'POST',
      body: formData,
    });
    const payload = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: AttachmentDTO; errorCode?: string }
      | null;
    if (!res.ok || payload?.success === false || !payload?.data) {
      setErrorMsg(translateErr(payload?.errorCode));
      return;
    }
    updateAnswer(questionId, (prev) => ({
      ...prev,
      speakingAttachmentId: payload.data!.id,
    }));
  };

  const handleStopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecordingQuestionId(null);
  };

  const handleStartRecording = async (questionId: string, maxSeconds: number) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(t('errors.UNSUPPORTED_FILE_TYPE'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordingChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordingChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const file = new File([blob], `speaking-${questionId}.webm`, {
          type: blob.type || 'audio/webm',
        });
        void uploadSpeakingAudioFile(questionId, file);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingQuestionId(questionId);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= maxSeconds) {
            handleStopRecording();
          }
          return next;
        });
      }, 1000);
    } catch {
      setErrorMsg(t('errors.FORBIDDEN'));
    }
  };

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail.canSubmitNow || busy || uploadingFiles) return;

    setBusy(true);
    setErrorMsg(null);
    setSubmitNotice(null);

    try {
      const res = await submitStudentWorkAction(detail.assignmentId, {
        idempotencyKey,
        answers: Object.values(answersMap),
        submissionNote: submissionNote.trim() || null,
        attachmentIds: attachments.map((a) => a.id),
      });

      if (res.success) {
        setSubmitNotice(tStu('submitSuccess'));
        setIdempotencyKey(generateUuid());
        router.refresh();
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const renderQuestionSolver = (q: StudentQuestionRedactedDTO, idx: number) => {
    const answer = answersMap[q.id] ?? { questionId: q.id };
    const submissionView = detail.latestSubmission?.answers.find(
      (a) => a.questionId === q.id,
    );
    const revealed =
      detail.gradesPublishedAt !== null && detail.revealedQuestions
        ? detail.revealedQuestions.find((rq) => rq.id === q.id) ?? null
        : null;

    return (
      <div
        key={q.id}
        className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0EA5E9]/15 font-bold text-sky-300">
              {idx + 1}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
              {t(`questionTypes.${q.questionType}`)}
            </span>
          </div>
          <span className="font-semibold text-slate-300">
            {t('common.points', { points: q.points })}
          </span>
        </div>

        <p className="text-sm font-semibold text-white leading-relaxed">{q.prompt}</p>

        {/* 1. MCQ_SINGLE & 2. MCQ_MULTIPLE */}
        {(q.questionType === 'MCQ_SINGLE' || q.questionType === 'MCQ_MULTIPLE') && (
          <div className="space-y-2">
            {q.options.map((opt) => {
              const selected = (answer.selectedOptionIds ?? []).includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                    selected
                      ? 'border-sky-500 bg-sky-500/10 text-white'
                      : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <input
                    type={q.questionType === 'MCQ_SINGLE' ? 'radio' : 'checkbox'}
                    name={`stu-q-${q.id}`}
                    checked={selected}
                    disabled={!detail.canSubmitNow}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateAnswer(q.id, (prev) => {
                        if (q.questionType === 'MCQ_SINGLE') {
                          return { ...prev, selectedOptionIds: [opt.id] };
                        }
                        const current = prev.selectedOptionIds ?? [];
                        return {
                          ...prev,
                          selectedOptionIds: checked
                            ? [...current, opt.id]
                            : current.filter((id) => id !== opt.id),
                        };
                      });
                    }}
                  />
                  <span>{opt.text}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* 3. FILL_BLANK */}
        {q.questionType === 'FILL_BLANK' && (
          <div className="space-y-2">
            {(q.metadata.blankSlotIds ?? []).map((slotId) => (
              <div key={slotId} className="flex items-center gap-3">
                <span className="w-24 font-mono text-sky-300">{slotId}</span>
                <input
                  type="text"
                  disabled={!detail.canSubmitNow}
                  value={answer.blankAnswers?.[slotId] ?? ''}
                  onChange={(e) =>
                    updateAnswer(q.id, (prev) => ({
                      ...prev,
                      blankAnswers: {
                        ...(prev.blankAnswers ?? {}),
                        [slotId]: e.target.value,
                      },
                    }))
                  }
                  className="h-9 flex-1 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
            ))}
          </div>
        )}

        {/* 4. MATCHING */}
        {q.questionType === 'MATCHING' && q.metadata.matchingPrompt && (
          <div className="space-y-2.5">
            {q.metadata.matchingPrompt.leftItems.map((left) => (
              <div
                key={left.pairId}
                className="grid gap-3 sm:grid-cols-2 items-center rounded-xl border border-[#243244] bg-[#0B131E] p-3"
              >
                <span className="font-semibold text-white">{left.leftText}</span>
                <select
                  disabled={!detail.canSubmitNow}
                  value={answer.matchingAnswers?.[left.pairId] ?? ''}
                  onChange={(e) =>
                    updateAnswer(q.id, (prev) => ({
                      ...prev,
                      matchingAnswers: {
                        ...(prev.matchingAnswers ?? {}),
                        [left.pairId]: e.target.value,
                      },
                    }))
                  }
                  className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                >
                  <option value="">{tStu('matchingSelectPlaceholder')}</option>
                  {q.metadata.matchingPrompt!.rightChoices.map((rc) => (
                    <option key={rc.choiceId} value={rc.choiceId}>
                      {rc.rightText}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* 5. ORDERING */}
        {q.questionType === 'ORDERING' && (
          <div className="space-y-2">
            <p className="text-slate-400">{tStu('orderingHint')}</p>
            {(answer.orderedTokens ?? q.metadata.shuffledTokens ?? []).map(
              (tok, tIdx, list) => (
                <div
                  key={`${tok}-${tIdx}`}
                  className="flex items-center justify-between rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2"
                >
                  <span className="font-medium text-white">
                    {tIdx + 1}. {tok}
                  </span>
                  {detail.canSubmitNow && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={tIdx === 0}
                        aria-label={t('common.up')}
                        onClick={() => {
                          const next = [...list];
                          const tmp = next[tIdx - 1];
                          next[tIdx - 1] = next[tIdx];
                          next[tIdx] = tmp;
                          updateAnswer(q.id, (prev) => ({
                            ...prev,
                            orderedTokens: next,
                          }));
                        }}
                        className="rounded border border-[#1E293B] p-1 text-slate-300 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={tIdx === list.length - 1}
                        aria-label={t('common.down')}
                        onClick={() => {
                          const next = [...list];
                          const tmp = next[tIdx + 1];
                          next[tIdx + 1] = next[tIdx];
                          next[tIdx] = tmp;
                          updateAnswer(q.id, (prev) => ({
                            ...prev,
                            orderedTokens: next,
                          }));
                        }}
                        className="rounded border border-[#1E293B] p-1 text-slate-300 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        )}

        {/* 6. TRUE_FALSE */}
        {q.questionType === 'TRUE_FALSE' && (
          <div className="flex gap-3">
            {[true, false].map((val) => (
              <button
                key={String(val)}
                type="button"
                disabled={!detail.canSubmitNow}
                onClick={() =>
                  updateAnswer(q.id, (prev) => ({ ...prev, booleanAnswer: val }))
                }
                className={`rounded-xl border px-4 py-2 font-semibold ${
                  answer.booleanAnswer === val
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-300'
                }`}
              >
                {val
                  ? t('exams.builder.trueValue')
                  : t('exams.builder.falseValue')}
              </button>
            ))}
          </div>
        )}

        {/* 7. WRITING */}
        {q.questionType === 'WRITING' && (
          <div className="space-y-2">
            {(q.metadata.minWords || q.metadata.maxWords) && (
              <p className="text-[11px] text-slate-400">
                {tStu('wordLimitHint', {
                  min: q.metadata.minWords ?? 0,
                  max: q.metadata.maxWords ?? 999,
                })}
              </p>
            )}
            <textarea
              rows={5}
              disabled={!detail.canSubmitNow}
              value={answer.writtenText ?? ''}
              onChange={(e) =>
                updateAnswer(q.id, (prev) => ({
                  ...prev,
                  writtenText: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-white outline-none focus:border-[#0EA5E9]"
            />
            <p className="text-right text-[11px] text-sky-300 font-semibold">
              {tStu('wordCountLabel', {
                count: countWords(answer.writtenText ?? ''),
              })}
            </p>
          </div>
        )}

        {/* 8. LISTENING */}
        {q.questionType === 'LISTENING' && (
          <div className="space-y-3">
            {q.metadata.mediaDownloadUrl && (
              <audio
                controls
                preload="metadata"
                src={q.metadata.mediaDownloadUrl}
                className="w-full"
              />
            )}
            {isSafeHttpsEmbedUrl(q.metadata.externalVideoEmbedUrl) && (
              <iframe
                src={q.metadata.externalVideoEmbedUrl!}
                title={q.prompt}
                className="w-full h-64 rounded-xl border border-[#243244]"
                allowFullScreen
              />
            )}
            {q.metadata.audioMetadata?.transcripts &&
              q.metadata.audioMetadata.transcripts.length > 0 && (
                <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 space-y-1.5 max-h-40 overflow-y-auto">
                  {q.metadata.audioMetadata.transcripts.map((seg, sIdx) => (
                    <p key={sIdx} className="text-[11px] text-slate-300">
                      <span className="font-mono text-sky-400 mr-2">
                        {Math.floor(seg.startTime)}s–{Math.floor(seg.endTime)}s
                      </span>
                      <span>{seg.text}</span>
                    </p>
                  ))}
                </div>
              )}
            <textarea
              rows={3}
              disabled={!detail.canSubmitNow}
              value={answer.writtenText ?? ''}
              onChange={(e) =>
                updateAnswer(q.id, (prev) => ({
                  ...prev,
                  writtenText: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
        )}

        {/* 9. SPEAKING */}
        {q.questionType === 'SPEAKING' && (
          <div className="space-y-3 rounded-xl border border-[#243244] bg-[#0B131E] p-4">
            <p className="text-slate-400">
              {tStu('speakingMaxDuration', {
                seconds: q.metadata.maxRecordingSeconds ?? 120,
              })}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {recordingQuestionId === q.id ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-semibold text-white"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>
                    {tStu('speakingRecordStop')} —{' '}
                    {tStu('speakingRecordingActive', {
                      seconds: recordingSeconds,
                      max: q.metadata.maxRecordingSeconds ?? 120,
                    })}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!detail.canSubmitNow}
                  onClick={() =>
                    handleStartRecording(
                      q.id,
                      q.metadata.maxRecordingSeconds ?? 120,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3.5 py-2 font-semibold text-white disabled:opacity-40"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{tStu('speakingRecordStart')}</span>
                </button>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3 py-2 text-slate-300 hover:text-white">
                <input
                  type="file"
                  accept="audio/*"
                  disabled={!detail.canSubmitNow}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadSpeakingAudioFile(q.id, file);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{tStu('speakingUploadFallback')}</span>
              </label>
            </div>

            {answer.speakingAttachmentId && (
              <div className="space-y-2 pt-2">
                <p className="text-emerald-300 font-semibold">
                  {tStu('speakingRecordedReady')}
                </p>
                <audio
                  controls
                  preload="metadata"
                  src={`/api/v1/assessments/attachments/${answer.speakingAttachmentId}/download`}
                  className="w-full"
                />
              </div>
            )}
          </div>
        )}

        {/* 10. READING_COMPREHENSION */}
        {q.questionType === 'READING_COMPREHENSION' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-2">
              {q.metadata.passageTitle && (
                <h4 className="text-sm font-bold text-sky-300">
                  {q.metadata.passageTitle}
                </h4>
              )}
              <p className="whitespace-pre-wrap text-slate-200 leading-relaxed">
                {q.metadata.passageText}
              </p>
            </div>

            <div className="space-y-3">
              {(q.metadata.readingSubItems ?? []).map((sub, sIdx) => (
                <div
                  key={sub.subId}
                  className="rounded-xl border border-[#243244] bg-[#0B131E] p-3.5 space-y-2"
                >
                  <p className="font-semibold text-white">
                    {sIdx + 1}. {sub.prompt} ({sub.points} pts)
                  </p>
                  <div className="space-y-1.5">
                    {sub.options.map((opt) => {
                      const chosen = answer.readingSubAnswers?.[sub.subId] === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className="flex items-center gap-2 text-slate-300 cursor-pointer"
                        >
                          <input
                            type="radio"
                            name={`stu-reading-${q.id}-${sub.subId}`}
                            checked={chosen}
                            disabled={!detail.canSubmitNow}
                            onChange={() =>
                              updateAnswer(q.id, (prev) => ({
                                ...prev,
                                readingSubAnswers: {
                                  ...(prev.readingSubAnswers ?? {}),
                                  [sub.subId]: opt.id,
                                },
                              }))
                            }
                          />
                          <span>{opt.text}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 11. FLASHCARD */}
        {q.questionType === 'FLASHCARD' && (
          <div className="space-y-3">
            {(() => {
              const items = q.metadata.flashcardItems ?? [];
              if (items.length === 0) return null;
              const currentIdx = Math.min(
                flashcardIndexMap[q.id] ?? 0,
                items.length - 1,
              );
              const card = items[currentIdx];
              const flipped = Boolean(flashcardFlippedMap[q.id]);
              const reviewed = (answer.flashcardCompletedIds ?? []).includes(card.id);

              return (
                <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-3 text-center">
                  <div
                    onClick={() =>
                      setFlashcardFlippedMap((prev) => ({
                        ...prev,
                        [q.id]: !flipped,
                      }))
                    }
                    className="cursor-pointer rounded-xl border border-[#1E293B] bg-[#131E2B] p-6"
                  >
                    <Layers className="mx-auto h-5 w-5 text-purple-400 mb-2" />
                    <p className="text-lg font-bold text-white">
                      {flipped ? card.definition : card.term}
                    </p>
                    {!flipped && card.phonetic && (
                      <p className="font-mono text-slate-400 mt-1">{card.phonetic}</p>
                    )}
                    {flipped && card.example && (
                      <p className="italic text-slate-300 mt-2">&quot;{card.example}&quot;</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() =>
                        setFlashcardIndexMap((prev) => ({
                          ...prev,
                          [q.id]: Math.max(0, currentIdx - 1),
                        }))
                      }
                      className="rounded-lg border border-[#1E293B] px-3 py-1.5 text-slate-300 disabled:opacity-30"
                    >
                      {t('common.up')}
                    </button>
                    <button
                      type="button"
                      disabled={!detail.canSubmitNow}
                      onClick={() =>
                        updateAnswer(q.id, (prev) => {
                          const existing = prev.flashcardCompletedIds ?? [];
                          return {
                            ...prev,
                            flashcardCompletedIds: existing.includes(card.id)
                              ? existing
                              : [...existing, card.id],
                          };
                        })
                      }
                      className={`rounded-lg px-3 py-1.5 font-semibold ${
                        reviewed
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-purple-600 text-white'
                      }`}
                    >
                      {reviewed
                        ? tStu('flashcardReviewedDone')
                        : tStu('flashcardReviewedBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx === items.length - 1}
                      onClick={() =>
                        setFlashcardIndexMap((prev) => ({
                          ...prev,
                          [q.id]: Math.min(items.length - 1, currentIdx + 1),
                        }))
                      }
                      className="rounded-lg border border-[#1E293B] px-3 py-1.5 text-slate-300 disabled:opacity-30"
                    >
                      {t('common.down')}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Published Score, Tutor Feedback, & Revealed Answer Key (04-028) */}
        {detail.gradesPublishedAt !== null && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1.5">
            {submissionView?.awardedScore !== null &&
              submissionView?.awardedScore !== undefined && (
                <p className="font-bold text-emerald-300">
                  {tStu('yourScoreLabel', { score: submissionView.awardedScore })} /{' '}
                  {q.points}
                </p>
              )}
            {submissionView?.feedback && (
              <p className="text-slate-200">
                {tStu('tutorCommentLabel', { feedback: submissionView.feedback })}
              </p>
            )}
            {revealed && (
              <div className="pt-2 border-t border-emerald-500/20 space-y-1">
                <p className="font-bold text-sky-300">
                  {tStu('officialAnswerLabel')}{' '}
                  <span className="text-white font-medium">
                    {formatRevealedOfficialAnswer(revealed)}
                  </span>
                </p>
                {revealed.explanation && (
                  <p className="text-slate-300">
                    {tStu('explanationLabel')} {revealed.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const publishedScoreValue =
    detail.latestSubmission?.publishedScore ?? detail.publishedScore;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${locale}/student/assignments`}
          className="inline-flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{tStu('backToList')}</span>
        </Link>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-300">
            {t(`timingStatuses.${detail.timingStatus}`)}
          </span>
          <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-slate-200">
            {t(`gradingStatuses.${detail.gradingStatus}`)}
          </span>
        </div>
      </div>

      {/* Assignment Header */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>{detail.className}</span>
          <span>•</span>
          <span>{tStu('tutorLabel', { name: detail.tutorName })}</span>
          <span>•</span>
          <span>{tStu('pointsBadge', { points: detail.totalPoints })}</span>
        </div>
        <h1 className="text-2xl font-bold text-white font-heading">{detail.title}</h1>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span>
            {tStu('dueAtLabel', {
              date: new Date(detail.effectiveDueAt).toLocaleString(
                locale === 'en' ? 'en-US' : 'vi-VN',
              ),
            })}
          </span>
          {detail.hasExtension && (
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
              {tStu('extendedNotice')}
            </span>
          )}
        </div>
      </div>

      {/* Published Result Banner vs Strictly Hidden Pre-Publication Banner */}
      {detail.gradesPublishedAt !== null ? (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <Award className="h-5 w-5" />
              <span>{tStu('publishedBannerTitle')}</span>
            </span>
            {publishedScoreValue !== null && (
              <span className="rounded-xl bg-emerald-500/20 px-3 py-1 text-sm font-black text-emerald-200">
                {tStu('publishedScoreLabel', {
                  score: publishedScoreValue,
                  total: detail.totalPoints,
                })}
              </span>
            )}
          </div>
          {detail.latestSubmission?.publishedOverallFeedback && (
            <p className="text-xs text-slate-200">
              {tStu('tutorCommentLabel', {
                feedback: detail.latestSubmission.publishedOverallFeedback,
              })}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#243244] bg-[#0B131E] px-4 py-3 text-xs text-slate-300">
          {tStu('pendingGradeBanner')}
        </div>
      )}

      {/* Instructions & Attached Files/Materials */}
      {(detail.instructions ||
        detail.attachments.length > 0 ||
        detail.attachedMaterials.length > 0) && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs">
          <h2 className="font-bold text-white">{tStu('instructionsHeading')}</h2>
          {detail.instructions && (
            <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">
              {detail.instructions}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {detail.attachedMaterials.map((mat) => (
              <a
                key={mat.materialId}
                href={
                  mat.downloadUrl ??
                  `/api/v1/materials/${mat.materialId}/download`
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-sky-300 hover:text-white"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>{mat.title}</span>
              </a>
            ))}
            {detail.attachments.map((att) => (
              <a
                key={att.id}
                href={`/api/v1/assessments/attachments/${att.id}/download`}
                download={att.fileName}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-slate-200 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{att.fileName}</span>
              </a>
            ))}
          </div>

          {detail.attachments.some((att) =>
            att.detectedMimeType?.startsWith('image/'),
          ) && (
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {detail.attachments
                .filter((att) => att.detectedMimeType?.startsWith('image/'))
                .map((att) => (
                  <a
                    key={`preview-${att.id}`}
                    href={`/api/v1/assessments/attachments/${att.id}/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group overflow-hidden rounded-xl border border-[#243244] bg-[#0B131E] block"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/v1/assessments/attachments/${att.id}/download`}
                      alt={att.fileName}
                      className="max-h-72 w-full object-contain bg-[#060C14] transition group-hover:opacity-90"
                    />
                    <div className="flex items-center justify-between px-3 py-2 text-[11px] text-slate-300">
                      <span className="truncate">{att.fileName}</span>
                      <Download className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    </div>
                  </a>
                ))}
            </div>
          )}
        </div>
      )}

      {submitNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{submitNotice}</span>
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

      {/* Main Solver Form */}
      <form onSubmit={handleSubmitWork} className="space-y-4">
        {detail.questions.length > 0 && (
          <>
            <h2 className="text-sm font-bold text-white">
              {tStu('questionsHeading', { count: detail.questions.length })}
            </h2>
            {detail.questions.map((q, idx) => renderQuestionSolver(q, idx))}
          </>
        )}

        {/* Submission File Upload (PDF/JPEG/PNG <= 10 MB, max 5 files) */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 text-xs">
          <h3 className="font-bold text-white">
            {tStu('attachmentsUploadHeading')}
          </h3>

          {detail.canSubmitNow && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/10 px-4 py-2 font-semibold text-sky-300 hover:bg-sky-500/20">
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={handleUploadSubmissionFiles}
                className="sr-only"
              />
              <UploadCloud className="h-4 w-4" />
              <span>
                {uploadingFiles ? tStu('uploadingFiles') : tStu('chooseFilesBtn')}
              </span>
            </label>
          )}

          {attachments.length > 0 && (
            <ul className="space-y-1.5">
              {attachments.map((att) => (
                <li
                  key={att.id}
                  className="flex items-center justify-between rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2"
                >
                  <a
                    href={`/api/v1/assessments/attachments/${att.id}/download`}
                    download={att.fileName}
                    className="text-sky-300 hover:underline truncate"
                  >
                    {att.fileName}
                  </a>
                  {detail.canSubmitNow && (
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div>
            <label className="font-semibold text-slate-300">
              {tStu('submissionNoteLabel')}
            </label>
            <textarea
              rows={2}
              disabled={!detail.canSubmitNow}
              value={submissionNote}
              onChange={(e) => setSubmissionNote(e.target.value)}
              placeholder={tStu('submissionNotePlaceholder')}
              className="mt-1 w-full rounded-xl border border-[#243244] bg-[#0B131E] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>

          {!detail.canSubmitNow ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
              {tStu('cannotSubmitNotice')}
            </p>
          ) : (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || uploadingFiles}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-5 py-2.5 font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>
                  {busy
                    ? tStu('submitting')
                    : detail.latestSubmission
                      ? tStu('resubmitBtn')
                      : tStu('submitBtn')}
                </span>
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Attempt History (04-021) */}
      {detail.attemptHistory.length > 0 && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs">
          <h3 className="font-bold text-white flex items-center gap-2">
            <History className="h-4 w-4 text-sky-400" />
            <span>
              {tStu('attemptHistoryHeading', {
                count: detail.attemptHistory.length,
              })}
            </span>
          </h3>
          <div className="divide-y divide-[#1E293B]">
            {detail.attemptHistory.map((att) => (
              <div
                key={att.submissionId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-slate-300"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">#{att.attemptNumber}</span>
                  <span>{t(`timingStatuses.${att.timingStatus}`)}</span>
                  <span>•</span>
                  <span>{t(`gradingStatuses.${att.gradingStatus}`)}</span>
                </div>
                <div className="flex items-center gap-3">
                  {att.totalScore !== null && (
                    <span className="font-bold text-emerald-300">
                      {att.totalScore} / {detail.totalPoints}
                    </span>
                  )}
                  <span className="text-slate-400">
                    {new Date(att.submittedAt).toLocaleString(
                      locale === 'en' ? 'en-US' : 'vi-VN',
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
