'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  Flame,
  MessageSquare,
  Send,
  Target,
  X,
} from 'lucide-react';
import type {
  ParentChildOverviewBundleDTO,
  ParentErrorCode,
  ParentPedagogicalNoteDTO,
} from '@/modules/parents/contracts/parent-contract';
import type { LanguageSkillCategory } from '@/modules/reports/contracts/report-contract';
import { createParentPedagogicalNoteAction } from '@/modules/parents/actions';
import { SkillBreakdownBars } from '../../tutor/analytics/_components/analytics-charts';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';
import {
  KNOWN_PARENT_ERRORS,
  formatParentDateTime,
} from '../_components/parent-helpers';

interface ParentProgressClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

export function ParentProgressClient({
  locale,
  bundle,
}: ParentProgressClientProps) {
  const t = useTranslations('parents');
  const tProg = useTranslations('parents.portal.progress');
  const tRep = useTranslations('reports');

  const [notes, setNotes] = React.useState<ParentPedagogicalNoteDTO[]>(
    bundle?.pedagogicalNotes ?? [],
  );
  const [category, setCategory] = React.useState<
    'GOAL_DISCUSSION' | 'TEACHING_FEEDBACK'
  >('GOAL_DISCUSSION');
  const [goalId, setGoalId] = React.useState('');
  const [content, setContent] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await createParentPedagogicalNoteAction({
      parentLinkId: child.parentLinkId,
      category,
      goalId: category === 'GOAL_DISCUSSION' && goalId ? goalId : null,
      content: content.trim(),
    });
    setSending(false);

    if (!res.success) {
      const safe: ParentErrorCode = KNOWN_PARENT_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${safe}`));
      return;
    }

    setNotes((prev) => [res.data, ...prev]);
    setContent('');
    setNotice(tProg('noteSentSuccess'));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tProg('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">{tProg('pageSubtitle')}</p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent/progress`}
      />

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Streak + 4-Skill Breakdown (07-015) */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-amber-500/30 bg-[#131E2B] p-5 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Flame className="h-4 w-4" />
            <span>{tRep('student.streakTitle')}</span>
          </h2>
          <p className="text-3xl font-extrabold text-white tabular-nums">
            {tRep('student.streakDays', {
              count: bundle.streak.currentStreakDays,
            })}
          </p>
          <p className="text-[11px] text-slate-300">
            {tRep('student.streakBest', {
              best: bundle.streak.longestStreakDays,
              total: bundle.streak.totalActiveDays,
            })}
          </p>
        </section>

        <section className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">
            {tRep('student.skillsTitle')}
          </h2>
          <SkillBreakdownBars
            items={bundle.skillBreakdown}
            emptyText={tRep('student.skillsEmpty')}
            formatSkillLabel={(skill: LanguageSkillCategory) =>
              tRep(`skills.${skill}`)
            }
            formatQuestionMeta={(count) =>
              tRep('analytics.drilldown.skillQuestionsMeta', {
                questions: count,
              })
            }
            noScoreLabel={tRep('common.noScore')}
          />
        </section>
      </div>

      {/* Child Learning Goals (07-017) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Target className="h-4 w-4 text-sky-400" />
          <span>{tProg('goalsHeading', { count: bundle.goals.length })}</span>
        </h2>

        {bundle.goals.length === 0 ? (
          <p className="text-xs text-slate-400">{tProg('goalsEmpty')}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {bundle.goals.map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">{g.title}</p>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {tRep(`goalStatuses.${g.status}`)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{tRep(`goalMetrics.${g.metricType}`)}</span>
                  <span className="tabular-nums text-slate-200 font-semibold">
                    {g.currentValue} / {g.targetValue} ({g.progressPercent}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className="h-full rounded-full bg-sky-400"
                    style={{
                      width: `${Math.max(0, Math.min(100, g.progressPercent))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Goal Discussions & Teaching Feedback (07-021..022) */}
      <div className="grid gap-5 lg:grid-cols-3">
        <form
          onSubmit={handleSendNote}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-white">
            {tProg('newNoteTitle')}
          </h2>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tProg('categoryLabel')}
            </label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(
                  e.target.value as 'GOAL_DISCUSSION' | 'TEACHING_FEEDBACK',
                )
              }
              className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            >
              <option value="GOAL_DISCUSSION">
                {t('noteCategories.GOAL_DISCUSSION')}
              </option>
              <option value="TEACHING_FEEDBACK">
                {t('noteCategories.TEACHING_FEEDBACK')}
              </option>
            </select>
          </div>

          {category === 'GOAL_DISCUSSION' && bundle.goals.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tProg('goalOptionalLabel')}
              </label>
              <select
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                <option value="">{tProg('noGoalOption')}</option>
                {bundle.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tProg('contentLabel')}
            </label>
            <textarea
              rows={4}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={tProg('contentPlaceholder')}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? t('common.saving') : tProg('sendNoteBtn')}</span>
          </button>
        </form>

        <section className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-violet-400" />
            <span>
              {tProg('discussionHeading', { count: notes.length })}
            </span>
          </h2>

          {notes.length === 0 ? (
            <p className="text-xs text-slate-400">{tProg('notesEmpty')}</p>
          ) : (
            <div className="space-y-3">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                      {t(`noteCategories.${n.category}`)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {n.authorName} • {formatParentDateTime(n.createdAt, locale)}
                    </span>
                  </div>
                  <p className="text-slate-200 whitespace-pre-line">
                    {n.content}
                  </p>
                  {n.tutorReply && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-100">
                      <p className="font-bold text-emerald-300 mb-0.5">
                        {tProg('tutorReplyHeading')}
                      </p>
                      <p>{n.tutorReply}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
