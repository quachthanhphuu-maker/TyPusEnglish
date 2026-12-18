'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Award, ClipboardCheck, Clock } from 'lucide-react';
import type { ParentChildOverviewBundleDTO } from '@/modules/parents/contracts/parent-contract';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';
import { formatParentDateTime } from '../_components/parent-helpers';

interface ParentAssignmentsClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

export function ParentAssignmentsClient({
  locale,
  bundle,
}: ParentAssignmentsClientProps) {
  const tAsg = useTranslations('parents.portal.assignments');

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tAsg('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">{tAsg('pageSubtitle')}</p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent/assignments`}
      />

      {/* Homework List (04-029, 07-012..013) */}
      {bundle.assignments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
          <ClipboardCheck className="mx-auto h-7 w-7 text-slate-500" />
          <p className="text-xs text-slate-400">{tAsg('assignmentsEmpty')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bundle.assignments.map((item) => {
            const isPastDue = new Date(item.effectiveDueAt) < new Date();
            const isMissing = item.timingStatus === 'NOT_SUBMITTED' && isPastDue;
            const badgeText =
              item.timingStatus === 'ON_TIME'
                ? tAsg('onTimeBadge')
                : item.timingStatus === 'LATE'
                  ? tAsg('lateBadge')
                  : isMissing
                    ? tAsg('missingBadge')
                    : tAsg('todoBadge');

            const badgeStyle =
              item.timingStatus === 'ON_TIME'
                ? 'bg-emerald-500/15 text-emerald-300'
                : item.timingStatus === 'LATE'
                  ? 'bg-amber-500/15 text-amber-300'
                  : isMissing
                    ? 'bg-rose-500/15 text-rose-300'
                    : 'bg-slate-800 text-slate-300';

            return (
              <div
                key={item.assignmentId}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                    >
                      {badgeText}
                    </span>
                    {item.timingStatus !== 'NOT_SUBMITTED' &&
                      item.gradesPublishedAt === null && (
                        <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          {tAsg('pendingGradeBadge')}
                        </span>
                      )}
                  </div>
                  <h2 className="text-sm font-bold text-white">{item.title}</h2>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Clock className="h-3 w-3" />
                    <span>
                      {tAsg('dueLabel', {
                        date: formatParentDateTime(item.effectiveDueAt, locale),
                      })}
                    </span>
                  </p>
                </div>

                {item.gradesPublishedAt && item.publishedScore !== null && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 tabular-nums self-start sm:self-center">
                    {item.publishedScore} / {item.totalPoints}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Published Grades & Tutor Feedback (07-014) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Award className="h-4 w-4 text-sky-400" />
          <span>
            {tAsg('gradesHeading', { count: bundle.gradeHistory.length })}
          </span>
        </h2>

        {bundle.gradeHistory.length === 0 ? (
          <p className="text-xs text-slate-400">{tAsg('gradesEmpty')}</p>
        ) : (
          <div className="space-y-2.5">
            {bundle.gradeHistory.map((gr) => (
              <div
                key={gr.submissionId}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">
                    {gr.assignmentTitle}
                  </p>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300 tabular-nums">
                    {tAsg('scoreLabel', {
                      score: gr.score,
                      max: gr.maxPoints,
                      percent: gr.percentage,
                    })}
                  </span>
                </div>
                {gr.overallFeedback && (
                  <p className="text-xs text-slate-300">{gr.overallFeedback}</p>
                )}
                <p className="text-[10px] text-slate-500">
                  {formatParentDateTime(gr.publishedAt, locale)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
