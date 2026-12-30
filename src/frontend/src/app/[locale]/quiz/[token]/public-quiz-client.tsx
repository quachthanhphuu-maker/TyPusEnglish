'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  GraduationCap,
  Loader2,
  Play,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { MathBlock, MathText } from '@/components/shared/math-text';
import { Logo } from '@/components/brand/logo';

interface PublicQuizOptionDTO {
  id: string;
  letter: string;
  text: string;
}

interface PublicQuizQuestionDTO {
  id: string;
  displayNumber: number;
  sectionTitle?: string | null;
  questionType: string;
  prompt: string;
  latexExpression?: string | null;
  points: number;
  options: PublicQuizOptionDTO[];
}

interface PublicQuizPayloadDTO {
  title: string;
  subjectCode: string;
  gradeLevel: string;
  durationMinutes: number;
  examCode: string;
  showScoreImmediately: boolean;
  questions: PublicQuizQuestionDTO[];
}

interface PublicQuizSubmitResultDTO {
  attemptId: string;
  studentName: string;
  autoScore: number | null;
  maxPoints: number;
  showScoreImmediately: boolean;
  submittedAt: string;
}

type QuizPhase = 'LOADING' | 'EXPIRED' | 'WELCOME' | 'TAKING' | 'RESULT';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PublicQuizClient({
  locale,
  token,
}: {
  locale: 'vi' | 'en';
  token: string;
}) {
  const t = useTranslations('publicQuiz');
  const tClasses = useTranslations('classes');

  const [phase, setPhase] = React.useState<QuizPhase>('LOADING');
  const [quiz, setQuiz] = React.useState<PublicQuizPayloadDTO | null>(null);

  const [studentName, setStudentName] = React.useState('');
  const [studentNote, setStudentNote] = React.useState('');
  const [nameError, setNameError] = React.useState(false);

  const [selectedOptions, setSelectedOptions] = React.useState<
    Record<string, string>
  >({});
  const [textAnswers, setTextAnswers] = React.useState<Record<string, string>>(
    {},
  );
  const [secondsLeft, setSecondsLeft] = React.useState<number>(0);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<PublicQuizSubmitResultDTO | null>(
    null,
  );
  const autoSubmittedRef = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    async function fetchQuiz() {
      setPhase('LOADING');
      try {
        const res = await fetch(
          `/api/v1/public/quiz/${encodeURIComponent(token)}`,
          { cache: 'no-store' },
        );
        if (!res.ok) {
          if (!cancelled) setPhase('EXPIRED');
          return;
        }
        const json = (await res.json().catch(() => null)) as
          | { data?: PublicQuizPayloadDTO }
          | PublicQuizPayloadDTO
          | null;
        const payload =
          json && typeof json === 'object' && 'data' in json && json.data
            ? json.data
            : (json as PublicQuizPayloadDTO | null);

        if (!payload || !Array.isArray(payload.questions)) {
          if (!cancelled) setPhase('EXPIRED');
          return;
        }
        if (!cancelled) {
          setQuiz(payload);
          setSecondsLeft(Math.max(60, (payload.durationMinutes || 30) * 60));
          setPhase('WELCOME');
        }
      } catch {
        if (!cancelled) setPhase('EXPIRED');
      }
    }
    void fetchQuiz();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submitAnswers = React.useCallback(async () => {
    if (!quiz || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const answers = quiz.questions.map((q) => ({
        questionId: q.id,
        selectedOptionId: selectedOptions[q.id] ?? undefined,
        textAnswer: textAnswers[q.id]?.trim() || undefined,
      }));

      const res = await fetch(
        `/api/v1/public/quiz/${encodeURIComponent(token)}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: studentName.trim(),
            studentNote: studentNote.trim() || undefined,
            answers,
          }),
        },
      );

      if (res.status === 404 || res.status === 410) {
        setPhase('EXPIRED');
        return;
      }

      const json = (await res.json().catch(() => null)) as
        | { data?: PublicQuizSubmitResultDTO }
        | PublicQuizSubmitResultDTO
        | null;
      const payload =
        json && typeof json === 'object' && 'data' in json && json.data
          ? json.data
          : (json as PublicQuizSubmitResultDTO | null);

      if (!res.ok || !payload) {
        setSubmitError(t('submitError'));
        autoSubmittedRef.current = false;
        return;
      }

      setResult(payload);
      setPhase('RESULT');
    } catch {
      setSubmitError(t('submitError'));
      autoSubmittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [quiz, submitting, selectedOptions, textAnswers, token, studentName, studentNote, t]);

  React.useEffect(() => {
    if (phase !== 'TAKING') return;
    if (secondsLeft <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitAnswers();
      }
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, secondsLeft, submitAnswers]);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    autoSubmittedRef.current = false;
    setPhase('TAKING');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const questions = quiz?.questions ?? [];
  const answeredCount = questions.filter((q) =>
    q.options.length > 0
      ? Boolean(selectedOptions[q.id])
      : Boolean(textAnswers[q.id]?.trim()),
  ).length;
  const progressPct =
    questions.length > 0
      ? Math.round((answeredCount / questions.length) * 100)
      : 0;

  const subjectLabel = quiz?.subjectCode
    ? tClasses(`subjects.${quiz.subjectCode}`)
    : '';

  return (
    <div className="min-h-screen bg-[#070D14] text-slate-100">
      {/* Top Brand Bar */}
      {phase !== 'TAKING' && (
        <header className="border-b border-[#1E293B] bg-[#0B131E]/90 px-4 py-3">
          <div className="mx-auto flex max-w-2xl items-center justify-between">
            <Logo size="sm" />
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-[10px] font-bold tracking-wider text-sky-300">
              {t('badge')}
            </span>
          </div>
        </header>
      )}

      {/* LOADING */}
      {phase === 'LOADING' && (
        <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
          <p className="mt-3 text-sm text-slate-400">{t('loading')}</p>
        </main>
      )}

      {/* EXPIRED / REVOKED */}
      {phase === 'EXPIRED' && (
        <main className="mx-auto max-w-lg px-4 py-16">
          <div className="rounded-3xl border border-rose-500/30 bg-[#131E2B] p-8 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-12 w-12 text-rose-400" />
            <h1 className="mt-4 text-lg font-extrabold text-white">
              {t('expiredTitle')}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {t('expiredDescription')}
            </p>
          </div>
        </main>
      )}

      {/* WELCOME SCREEN */}
      {phase === 'WELCOME' && quiz && (
        <main className="mx-auto max-w-xl px-4 py-8 sm:py-12">
          <form
            onSubmit={handleStart}
            className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-6 sm:p-8 shadow-2xl space-y-6"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                  <BookOpen className="h-3 w-3" />
                  {subjectLabel}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#243244] bg-[#0B131E] px-2.5 py-0.5 text-slate-300">
                  <GraduationCap className="h-3 w-3" />
                  {quiz.gradeLevel}
                </span>
                <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-sky-300">
                  {t('examCodeLabel')}: {quiz.examCode}
                </span>
              </div>

              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                {quiz.title}
              </h1>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl border border-[#243244] bg-[#0B131E] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    {t('timeLeftLabel')}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-amber-300">
                    <Clock className="h-4 w-4" />
                    {t('durationText', { minutes: quiz.durationMinutes })}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#243244] bg-[#0B131E] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    {t('examCodeLabel')}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-sky-300">
                    <FileCheck2 className="h-4 w-4" />
                    {t('questionCountText', { count: questions.length })}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-[#1E293B] pt-5">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  {t('studentNameLabel')} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={studentName}
                  onChange={(e) => {
                    setStudentName(e.target.value);
                    if (nameError) setNameError(false);
                  }}
                  placeholder={t('studentNamePlaceholder')}
                  className="h-12 w-full rounded-2xl border border-[#243244] bg-[#0B131E] px-4 text-sm text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
                />
                {nameError && (
                  <p className="mt-1 text-xs text-rose-400">
                    {t('nameRequiredError')}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {t('studentNoteLabel')}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={studentNote}
                  onChange={(e) => setStudentNote(e.target.value)}
                  placeholder={t('studentNotePlaceholder')}
                  className="h-11 w-full rounded-2xl border border-[#243244] bg-[#0B131E] px-4 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-sky-500/20 hover:bg-sky-400 active:scale-[0.99]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t('startBtn')}</span>
            </button>
          </form>
        </main>
      )}

      {/* QUIZ TAKING SCREEN */}
      {phase === 'TAKING' && quiz && (
        <>
          <div className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#0B131E]/95 px-4 py-3 backdrop-blur-md">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-bold text-white">
                    {studentName}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                      secondsLeft <= 60
                        ? 'animate-pulse bg-rose-500/20 text-rose-300'
                        : 'bg-sky-500/15 text-sky-300'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {formatCountdown(secondsLeft)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#1E293B]">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-300">
                    {t('progressText', {
                      answered: answeredCount,
                      total: questions.length,
                    })}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitAnswers()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>
                  {submitting ? t('submittingBtn') : t('submitBtn')}
                </span>
              </button>
            </div>
          </div>

          <main className="mx-auto max-w-2xl space-y-5 px-4 py-6 pb-20">
            {secondsLeft === 0 && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200">
                {t('autoSubmitNotice')}
              </p>
            )}

            {submitError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200"
              >
                {submitError}
              </p>
            )}

            {questions.map((q) => {
              const selectedId = selectedOptions[q.id];
              const textVal = textAnswers[q.id] ?? '';

              return (
                <article
                  key={q.id}
                  className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 shadow-lg"
                >
                  {q.sectionTitle && (
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      {q.sectionTitle}
                    </p>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-extrabold text-sky-300">
                      {t('questionNumber', { number: q.displayNumber })}
                    </span>
                    <span className="rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                      {t('pointsBadge', { points: q.points })}
                    </span>
                  </div>

                  <div className="text-sm leading-relaxed text-white sm:text-base">
                    <MathText text={q.prompt} />
                  </div>

                  {q.latexExpression && (
                    <div className="overflow-x-auto rounded-2xl border border-[#243244] bg-[#0B131E] p-3 text-white">
                      <MathBlock expression={q.latexExpression} />
                    </div>
                  )}

                  {q.options.length > 0 ? (
                    <div className="grid gap-2.5 pt-1">
                      {q.options.map((opt) => {
                        const isSelected = selectedId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [q.id]: opt.id,
                              }))
                            }
                            className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.99] ${
                              isSelected
                                ? 'border-sky-400 bg-sky-500/20 text-white shadow-sm'
                                : 'border-[#243244] bg-[#0B131E] text-slate-200 hover:border-slate-500'
                            }`}
                          >
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                                isSelected
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-[#131E2B] text-sky-300'
                              }`}
                            >
                              {opt.letter}
                            </span>
                            <span className="min-w-0 flex-1 text-sm leading-snug">
                              <MathText text={opt.text} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      value={textVal}
                      onChange={(e) =>
                        setTextAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder={t('writtenAnswerPlaceholder')}
                      className="w-full rounded-2xl border border-[#243244] bg-[#0B131E] p-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
                    />
                  )}
                </article>
              );
            })}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitAnswers()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{submitting ? t('submittingBtn') : t('submitBtn')}</span>
            </button>
          </main>
        </>
      )}

      {/* RESULT SCREEN */}
      {phase === 'RESULT' && result && (
        <main className="mx-auto max-w-lg px-4 py-12">
          <div className="rounded-3xl border border-emerald-500/35 bg-[#131E2B] p-8 text-center shadow-2xl space-y-5">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold text-white">
                {t('resultTitle')}
              </h1>
              <p className="text-sm text-slate-300">
                {t('resultSubtitle', { name: result.studentName })}
              </p>
            </div>

            {result.showScoreImmediately && result.autoScore !== null && (
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0B131E] p-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  {t('scoreLabel')}
                </p>
                <p className="mt-1 text-4xl font-extrabold tabular-nums text-white">
                  {result.autoScore}{' '}
                  <span className="text-xl font-semibold text-slate-400">
                    / {result.maxPoints}
                  </span>
                </p>
              </div>
            )}

            <p className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
              {t('sentToTutorNotice')}
            </p>
            <p className="text-[11px] text-slate-400">
              {t('submittedAtLabel', {
                time: new Intl.DateTimeFormat(
                  locale === 'en' ? 'en-US' : 'vi-VN',
                  { dateStyle: 'medium', timeStyle: 'short' },
                ).format(new Date(result.submittedAt)),
              })}
            </p>
          </div>
        </main>
      )}
    </div>
  );
}
