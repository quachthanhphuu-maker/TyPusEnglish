'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  Lock,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  AI_STUDENT_ASSIST_MODES,
  type AiErrorCode,
  type AiStudentAssistMode,
  type StudentAiTutorTurnDTO,
  type StudentAiWorkspaceBundleDTO,
} from '@/modules/ai/contracts/ai-contract';
import { askStudentAiTutorAction } from '@/modules/ai/actions';
import { KNOWN_AI_ERRORS } from '../../tutor/ai/_components/ai-utils';

interface StudentAiTutorClientProps {
  locale: 'vi' | 'en';
  initialBundle: StudentAiWorkspaceBundleDTO;
}

export function StudentAiTutorClient({
  initialBundle,
}: StudentAiTutorClientProps) {
  const t = useTranslations('ai');
  const tStud = useTranslations('ai.studentTutor');

  const [classId, setClassId] = React.useState(
    initialBundle.enabledClasses[0]?.classId ?? '',
  );
  const [mode, setMode] = React.useState<AiStudentAssistMode>(
    'EXPLAIN_VOCAB_GRAMMAR',
  );
  const [prompt, setPrompt] = React.useState('');
  const [turns, setTurns] = React.useState<StudentAiTutorTurnDTO[]>(
    initialBundle.recentTurns,
  );
  const [remaining, setRemaining] = React.useState(
    initialBundle.remainingQueriesToday,
  );
  const [quizAnswers, setQuizAnswers] = React.useState<Record<string, number>>(
    {},
  );
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  if (initialBundle.enabledClasses.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6">
          <h1 className="text-2xl font-bold text-white font-heading flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-sky-400" />
            <span>{tStud('pageTitle')}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">{tStud('pageSubtitle')}</p>
        </div>

        <div className="rounded-2xl border border-dashed border-amber-500/30 bg-[#131E2B] p-10 text-center space-y-3">
          <Lock className="mx-auto h-8 w-8 text-amber-300" />
          <h2 className="text-base font-bold text-white">
            {tStud('disabledTitle')}
          </h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {tStud('disabledDesc')}
          </p>
        </div>
      </div>
    );
  }

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !prompt.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await askStudentAiTutorAction({
      classId,
      mode,
      prompt: prompt.trim(),
    });
    setBusy(false);

    if (!res.success) {
      const safe: AiErrorCode = KNOWN_AI_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${safe}`));
      return;
    }

    setTurns((prev) => [res.data, ...prev]);
    setRemaining((r) => Math.max(0, r - 1));
    setPrompt('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-sky-400" />
            <span>{tStud('pageTitle')}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">{tStud('pageSubtitle')}</p>
        </div>
        <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-3 py-1 text-xs font-bold text-sky-300">
          {tStud('remainingQueries', { count: remaining })}
        </span>
      </div>

      {initialBundle.hasActiveOpenAssignments && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
          <span>{tStud('activeExamBanner')}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Prompt + History */}
        <div className="lg:col-span-2 space-y-5">
          <form
            onSubmit={handleAsk}
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tStud('classLabel')}
                </label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                >
                  {initialBundle.enabledClasses.map((c) => (
                    <option key={c.classId} value={c.classId}>
                      {c.className}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tStud('modeLabel')}
                </label>
                <select
                  value={mode}
                  onChange={(e) =>
                    setMode(e.target.value as AiStudentAssistMode)
                  }
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                >
                  {AI_STUDENT_ASSIST_MODES.map((m) => (
                    <option key={m} value={m}>
                      {t(`studentModes.${m}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={3}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={tStud('promptPlaceholder')}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white"
            />

            <button
              type="submit"
              disabled={busy || remaining <= 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? t('common.generating') : tStud('sendBtn')}</span>
            </button>
          </form>

          {turns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-8 text-center text-xs text-slate-400">
              {tStud('historyEmpty')}
            </div>
          ) : (
            <div className="space-y-4">
              {turns.map((turn) => (
                <article
                  key={turn.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`studentModes.${turn.mode}`)}
                    </span>
                    {turn.guardrailApplied !== 'NONE' && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        {tStud('guardrailTag', { tag: turn.guardrailApplied })}
                      </span>
                    )}
                  </div>

                  <p className="font-bold text-white">{turn.studentPrompt}</p>
                  <p className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-slate-200 whitespace-pre-line">
                    {turn.tutorResponse}
                  </p>

                  {turn.personalizedMiniQuiz.length > 0 && (
                    <div className="space-y-2.5 pt-2">
                      <p className="font-bold text-emerald-300">
                        {tStud('quizTitle')}
                      </p>
                      {turn.personalizedMiniQuiz.map((q, qi) => {
                        const key = `${turn.id}-${qi}`;
                        const chosen = quizAnswers[key];
                        return (
                          <div
                            key={key}
                            className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-2"
                          >
                            <p className="font-semibold text-white">
                              {q.prompt}
                            </p>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {q.options.map((opt, oi) => (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() =>
                                    setQuizAnswers((prev) => ({
                                      ...prev,
                                      [key]: oi,
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] ${
                                    chosen === oi
                                      ? oi === q.correctIndex
                                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                                        : 'border-rose-500 bg-rose-500/15 text-rose-200'
                                      : 'border-[#243244] bg-[#131E2B] text-slate-300'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                            {chosen !== undefined && (
                              <p className="text-[11px] text-sky-300">
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Right: Words Needing Review (10-029) */}
        <aside className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 self-start">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-violet-400" />
            <span>{tStud('wordsTitle')}</span>
          </h2>
          {initialBundle.wordsNeedingReview.length === 0 ? (
            <p className="text-xs text-slate-400">{tStud('wordsEmpty')}</p>
          ) : (
            <div className="space-y-2">
              {initialBundle.wordsNeedingReview.map((w, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-0.5"
                >
                  <p className="font-bold text-violet-300">{w.term}</p>
                  <p className="text-slate-200">{w.definition}</p>
                  <p className="text-[10px] text-slate-500">{w.sourceTitle}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
