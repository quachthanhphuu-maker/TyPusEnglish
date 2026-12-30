'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  Archive,
  ClipboardPlus,
  Copy,
  Edit2,
  FileDown,
  FileQuestion,
  Plus,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  PROFICIENCY_LEVELS,
  SUBJECT_CODES,
} from '@/modules/classes/contracts/class-contract';
import type {
  AssessmentErrorCode,
  ExamSummaryDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import {
  archiveExamAction,
  duplicateExamAction,
} from '@/modules/assessments/actions';
import { KNOWN_ASSESSMENT_ERRORS } from './_components/assessment-helpers';
import { ZaloShareButton } from '@/components/shared/zalo-share-button';

interface ExamBankClientProps {
  locale: 'vi' | 'en';
  initialExams: ExamSummaryDTO[];
}

export function ExamBankClient({ locale, initialExams }: ExamBankClientProps) {
  const t = useTranslations('assessments');
  const tExams = useTranslations('assessments.exams');
  const tPrint = useTranslations('assessments.printPaper');
  const tClasses = useTranslations('classes');
  const tZalo = useTranslations('zalo');

  const [exams, setExams] = React.useState<ExamSummaryDTO[]>(initialExams);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = React.useState<string>('ALL');
  const [proficiencyFilter, setProficiencyFilter] = React.useState<string>('ALL');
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
    return exams.filter((ex) => {
      if (statusFilter !== 'ALL' && ex.status !== statusFilter) return false;
      if (subjectFilter !== 'ALL' && ex.subjectCode !== subjectFilter) return false;
      if (proficiencyFilter !== 'ALL' && ex.proficiencyLevel !== proficiencyFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = ex.title.toLowerCase().includes(q);
        const matchDesc = (ex.description ?? '').toLowerCase().includes(q);
        const matchTag = ex.tags.some((tag) => tag.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchTag) return false;
      }
      return true;
    });
  }, [exams, statusFilter, subjectFilter, proficiencyFilter, search]);

  const activeCount = exams.filter((e) => e.status === 'ACTIVE').length;
  const totalQuestions = exams.reduce((acc, e) => acc + e.questionCount, 0);

  const handleDuplicate = async (examId: string) => {
    if (busyId) return;
    setBusyId(examId);
    setErrorMsg(null);
    try {
      const res = await duplicateExamAction(examId);
      if (res.success) {
        setExams((prev) => [res.data, ...prev]);
        setNotice(tExams('duplicatedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (examId: string) => {
    if (busyId) return;
    setBusyId(examId);
    setErrorMsg(null);
    try {
      const res = await archiveExamAction(examId);
      if (res.success) {
        setExams((prev) =>
          prev.map((e) => (e.id === examId ? { ...e, status: 'ARCHIVED' } : e)),
        );
        setNotice(tExams('archivedSuccess'));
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
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {tExams('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">{tExams('pageSubtitle')}</p>
        </div>

        <Link
          href={`/${locale}/tutor/assessments/new`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          <span>{tExams('createBtn')}</span>
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">{tExams('statsTotal')}</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">{exams.length}</p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">{tExams('statsActive')}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">{tExams('statsQuestions')}</p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">{totalQuestions}</p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t('common.dismiss')}
          >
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
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label={t('common.dismiss')}
          >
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
            placeholder={tExams('searchPlaceholder')}
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label={tExams('filterSubject')}
          className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
        >
          <option value="ALL">{tExams('filterSubject')}</option>
          {SUBJECT_CODES.map((code) => (
            <option key={code} value={code}>
              {tClasses(`subjects.${code}`)}
            </option>
          ))}
        </select>

        <select
          value={proficiencyFilter}
          onChange={(e) => setProficiencyFilter(e.target.value)}
          aria-label={tExams('filterLevel')}
          className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
        >
          <option value="ALL">{tExams('filterLevel')}</option>
          {PROFICIENCY_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {tClasses(`proficiencyLevels.${lvl}`)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={tExams('filterStatus')}
          className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
        >
          <option value="ALL">{tExams('filterStatus')}</option>
          <option value="ACTIVE">{t('examStatuses.ACTIVE')}</option>
          <option value="ARCHIVED">{t('examStatuses.ARCHIVED')}</option>
        </select>
      </div>

      {/* Exam Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B]/60 p-12 text-center">
          <FileQuestion className="mx-auto h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-white">{tExams('emptyTitle')}</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            {tExams('emptyDescription')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((exam) => (
            <div
              key={exam.id}
              className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 hover:border-sky-500/40 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      exam.status === 'ACTIVE'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t(`examStatuses.${exam.status}`)}
                  </span>
                  <span className="text-[11px] font-semibold text-sky-300">
                    {t('common.points', { points: exam.totalPoints })}
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-white line-clamp-1">
                  {exam.title}
                </h3>
                {exam.description && (
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                    {exam.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-300">
                    {tClasses(`subjects.${exam.subjectCode}`)}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                    {tClasses(`proficiencyLevels.${exam.proficiencyLevel}`)}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                    {t('common.questionsCount', { count: exam.questionCount })}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
                <Link
                  href={`/${locale}/tutor/assignments?newFromExam=${exam.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0EA5E9]/15 px-2.5 py-1.5 font-semibold text-sky-300 hover:bg-[#0EA5E9]/25"
                >
                  <ClipboardPlus className="h-3.5 w-3.5" />
                  <span>{tExams('assignNow')}</span>
                </Link>

                <div className="flex items-center gap-1">
                  <Link
                    href={`/${locale}/tutor/exams/${exam.id}/print`}
                    aria-label={tPrint('openPrintLink')}
                    title={tPrint('openPrintLink')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-500/40 hover:text-white"
                  >
                    <Printer className="h-3 w-3 text-sky-300" aria-hidden="true" />
                    <span>{tPrint('openPrintLink')}</span>
                  </Link>
                  <a
                    href={`/api/v1/assessments/exams/${encodeURIComponent(exam.id)}/docx?examCode=ORIGINAL&includeAnswers=true&includeExplanations=false&locale=${locale}`}
                    download
                    aria-label={tPrint('downloadDocxBtn')}
                    title={tPrint('downloadDocxBtn')}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <FileDown className="h-3 w-3" aria-hidden="true" />
                    <span>.docx</span>
                  </a>
                  <Link
                    href={`/${locale}/tutor/assessments/${exam.id}`}
                    aria-label={t('common.edit')}
                    title={t('common.edit')}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-white"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === exam.id}
                    aria-label={t('common.duplicate')}
                    title={t('common.duplicate')}
                    onClick={() => handleDuplicate(exam.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-sky-300"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {exam.status === 'ACTIVE' && (
                    <>
                      <ZaloShareButton
                        compact
                        label={tZalo('remindAssignment')}
                        copiedLabel={tZalo('copiedHint')}
                        message={
                          locale === 'en'
                            ? `[TyPusEnglish] Assignment "${exam.title}" (${exam.totalPoints} pts)\nOpen: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/student/assignments`
                            : `[TyPusEnglish] Nhắc bài tập "${exam.title}" (${exam.totalPoints} điểm)\nLàm bài tại: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/student/assignments`
                        }
                      />
                      <button
                        type="button"
                        disabled={busyId === exam.id}
                        aria-label={t('common.archive')}
                        title={t('common.archive')}
                        onClick={() => handleArchive(exam.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
