'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CalendarClock,
  ClipboardList,
  Copy,
  Eye,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import type {
  AssessmentErrorCode,
  ExamSummaryDTO,
  TutorAssignmentSummaryDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  archiveAssignmentAction,
  duplicateAssignmentAction,
  publishAssignmentAction,
} from '@/modules/assessments/actions';
import { KNOWN_ASSESSMENT_ERRORS } from '../assessments/_components/assessment-helpers';
import {
  AssignmentFormModal,
  type ClassRosterCandidate,
} from './_components/assignment-form-modal';

interface TutorAssignmentsClientProps {
  locale: 'vi' | 'en';
  initialAssignments: TutorAssignmentSummaryDTO[];
  classes: TutorClassSummaryDTO[];
  exams: ExamSummaryDTO[];
  materials: MaterialSummaryDTO[];
  studentsByClassId?: Record<string, ClassRosterCandidate[]>;
  fixedClassId?: string;
  fixedClassName?: string;
  initialOpenExamId?: string;
}

export function TutorAssignmentsClient({
  locale,
  initialAssignments,
  classes,
  exams,
  materials,
  studentsByClassId,
  fixedClassId,
  fixedClassName,
  initialOpenExamId,
}: TutorAssignmentsClientProps) {
  const t = useTranslations('assessments');
  const tAssign = useTranslations('assessments.assignments');

  const [assignments, setAssignments] =
    React.useState<TutorAssignmentSummaryDTO[]>(initialAssignments);
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(fixedClassId ?? 'ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [createOpen, setCreateOpen] = React.useState(Boolean(initialOpenExamId));
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as AssessmentErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const filtered = React.useMemo(() => {
    return assignments.filter((a) => {
      if (classFilter !== 'ALL' && a.classId !== classFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !a.title.toLowerCase().includes(q) &&
          !a.className.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assignments, classFilter, statusFilter, search]);

  const handlePublish = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await publishAssignmentAction(id);
      if (res.success) {
        setAssignments((prev) => prev.map((a) => (a.id === id ? res.data : a)));
        setNotice(tAssign('publishedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await duplicateAssignmentAction(id);
      if (res.success) {
        setAssignments((prev) => [res.data, ...prev]);
        setNotice(tAssign('duplicatedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await archiveAssignmentAction(id);
      if (res.success) {
        setAssignments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: 'ARCHIVED' } : a)),
        );
        setNotice(tAssign('archivedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {fixedClassId && (
            <Link
              href={`/${locale}/tutor/classes/${fixedClassId}`}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{tAssign('backToClass')}</span>
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {fixedClassName
              ? `${fixedClassName} — ${tAssign('pageTitle')}`
              : tAssign('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {fixedClassId ? tAssign('classPageSubtitle') : tAssign('pageSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          <span>{tAssign('createBtn')}</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tAssign('searchPlaceholder')}
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
          />
        </div>

        {!fixedClassId && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label={tAssign('filterAllClasses')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tAssign('filterAllClasses')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={tAssign('filterAllStatuses')}
          className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
        >
          <option value="ALL">{tAssign('filterAllStatuses')}</option>
          <option value="DRAFT">{t('assignmentStatuses.DRAFT')}</option>
          <option value="SCHEDULED">{t('assignmentStatuses.SCHEDULED')}</option>
          <option value="PUBLISHED">{t('assignmentStatuses.PUBLISHED')}</option>
          <option value="ARCHIVED">{t('assignmentStatuses.ARCHIVED')}</option>
        </select>
      </div>

      {/* Assignments List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B]/60 p-12 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-white">{tAssign('emptyTitle')}</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            {tAssign('emptyDescription')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between hover:border-sky-500/40 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      item.status === 'PUBLISHED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : item.status === 'SCHEDULED'
                          ? 'bg-amber-500/15 text-amber-300'
                          : item.status === 'DRAFT'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t(`assignmentStatuses.${item.status}`)}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    {item.className}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {t(`targetScopes.${item.targetScope}`)}
                  </span>
                  <span className="text-[11px] font-semibold text-sky-300">
                    {t('common.points', { points: item.totalPoints })}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-white truncate">{item.title}</h3>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {tAssign('dueAtLabel', {
                        date: new Date(item.dueAt).toLocaleString(
                          locale === 'en' ? 'en-US' : 'vi-VN',
                        ),
                      })}
                    </span>
                  </span>
                  <span>
                    {tAssign('detail.statsAssigned')}: {item.stats.assignedCount}
                  </span>
                  <span>
                    {tAssign('detail.statsUngraded')}: {item.stats.ungradedCount}
                  </span>
                  <span>
                    {tAssign('detail.statsGraded')}: {item.stats.gradedCount}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(item.status === 'DRAFT' || item.status === 'SCHEDULED') && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handlePublish(item.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{t('common.publish')}</span>
                  </button>
                )}

                <Link
                  href={`/${locale}/tutor/assignments/${item.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3.5 py-2 text-xs font-semibold text-white shadow hover:opacity-95"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{tAssign('openDetail')}</span>
                </Link>

                <button
                  type="button"
                  disabled={busyId === item.id}
                  aria-label={t('common.duplicate')}
                  title={t('common.duplicate')}
                  onClick={() => handleDuplicate(item.id)}
                  className="rounded-xl border border-[#243244] bg-[#0B131E] p-2 text-slate-300 hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>

                {item.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    aria-label={t('common.archive')}
                    title={t('common.archive')}
                    onClick={() => handleArchive(item.id)}
                    className="rounded-xl border border-[#243244] bg-[#0B131E] p-2 text-slate-300 hover:text-rose-300"
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {createOpen && (
        <AssignmentFormModal
          classes={classes}
          exams={exams}
          materials={materials}
          studentsByClassId={studentsByClassId}
          fixedClassId={fixedClassId}
          initialExamId={initialOpenExamId}
          onSaved={(created) => {
            setAssignments((prev) => [created, ...prev]);
            setCreateOpen(false);
            setNotice(tAssign('createdSuccess'));
          }}
          onClose={() => setCreateOpen(false)}
        />
      )}
    </div>
  );
}
