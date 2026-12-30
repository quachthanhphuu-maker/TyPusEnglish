'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  FileDown,
  Link2,
  Printer,
  Shuffle,
} from 'lucide-react';
import type { ExamDetailDTO } from '@/modules/assessments/contracts/assessment-contract';
import {
  buildPrintableExamVersion,
  type PrintableExamCode,
} from '@/modules/assessments/lib/exam-print-utils';
import { MathBlock, MathText } from '@/components/shared/math-text';
import { ExamShareLinkModal } from './_components/exam-share-link-modal';

export interface ExamPrintClientProps {
  locale: 'vi' | 'en';
  exam: ExamDetailDTO;
}

const EXAM_CODE_OPTIONS: PrintableExamCode[] = ['ORIGINAL', '101', '102'];

export function ExamPrintClient({ locale, exam }: ExamPrintClientProps) {
  const tPrint = useTranslations('assessments.printPaper');
  const tClasses = useTranslations('classes');

  const [showAnswerKey, setShowAnswerKey] = React.useState(false);
  const [showExplanations, setShowExplanations] = React.useState(false);
  const [shuffleQuestions, setShuffleQuestions] = React.useState(false);
  const [examCode, setExamCode] = React.useState<PrintableExamCode>('ORIGINAL');
  const [centerName, setCenterName] = React.useState<string>(
    tPrint('defaultCenterName'),
  );
  const [shareOpen, setShareOpen] = React.useState(false);

  const docxHref = `/api/v1/assessments/exams/${encodeURIComponent(exam.id)}/docx?examCode=${encodeURIComponent(examCode)}&includeAnswers=${showAnswerKey}&includeExplanations=${showExplanations}&locale=${locale}`;

  const printable = React.useMemo(
    () =>
      buildPrintableExamVersion(exam, {
        examCode,
        shuffleQuestions,
        shuffleOptions: examCode !== 'ORIGINAL' || shuffleQuestions,
      }),
    [exam, examCode, shuffleQuestions],
  );

  const codeDisplay =
    examCode === 'ORIGINAL' ? tPrint('codeOriginal') : examCode;

  return (
    <div className="space-y-6 pb-12">
      {/* Interactive Print Toolbar (hidden when printing) */}
      <div className="no-print print:hidden rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/${locale}/tutor/assessments`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{tPrint('backToBank')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={docxHref}
              download
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 hover:text-white"
            >
              <FileDown className="h-4 w-4" aria-hidden="true" />
              <span>{tPrint('downloadDocxBtn')}</span>
            </a>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0068FF] px-3.5 text-xs font-bold text-white hover:bg-[#0055D4]"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>{tPrint('shareZaloQuizBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{tPrint('printBtn')}</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {/* Exam Code Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tPrint('examCodeLabel')}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {EXAM_CODE_OPTIONS.map((code) => {
                const label =
                  code === 'ORIGINAL'
                    ? tPrint('codeOriginal')
                    : code === '101'
                      ? tPrint('code101')
                      : tPrint('code102');
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setExamCode(code)}
                    className={`h-9 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                      examCode === code
                        ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                        : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center / Tutor Name */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tPrint('centerNameLabel')}
            </label>
            <input
              type="text"
              value={centerName}
              onChange={(e) => setCenterName(e.target.value)}
              placeholder={tPrint('centerNamePlaceholder')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-sky-500"
            />
          </div>

          {/* Shuffle & Answer Key Toggles */}
          <div className="flex flex-wrap items-end gap-2 lg:col-span-2">
            <button
              type="button"
              onClick={() => setShuffleQuestions((prev) => !prev)}
              aria-pressed={shuffleQuestions}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                shuffleQuestions
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:text-white'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tPrint('shuffleQuestions')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAnswerKey((prev) => {
                  const next = !prev;
                  if (!next) setShowExplanations(false);
                  return next;
                });
              }}
              aria-pressed={showAnswerKey}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                showAnswerKey
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:text-white'
              }`}
            >
              {showAnswerKey ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {showAnswerKey ? tPrint('hideAnswerKey') : tPrint('showAnswerKey')}
              </span>
            </button>

            {showAnswerKey && (
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={showExplanations}
                  onChange={(e) => setShowExplanations(e.target.checked)}
                />
                <span>{tPrint('showExplanations')}</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* A4 Exam Paper Preview Sheet */}
      <article className="exam-a4-sheet mx-auto w-full max-w-[210mm] rounded-xl border border-slate-300 bg-white p-8 sm:p-[15mm] text-slate-900 shadow-2xl">
        {/* Two-Column Vietnamese Exam Header */}
        <header className="exam-paper-header grid grid-cols-1 gap-4 border-b-2 border-slate-900 pb-3 sm:grid-cols-2">
          <div className="space-y-1.5 text-center sm:text-left">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              {centerName.trim() || tPrint('defaultCenterName')}
            </p>
            <p className="text-xs font-medium text-slate-700">
              {tPrint('gradeLabel', { grade: printable.gradeLevel })}
            </p>
            <div className="pt-0.5">
              <span className="inline-block border-2 border-slate-900 px-2.5 py-0.5 text-xs font-extrabold uppercase text-slate-900">
                {tPrint('examCodeBadge', { code: codeDisplay })}
              </span>
            </div>
          </div>

          <div className="space-y-1 text-center sm:text-right">
            <h1 className="text-base font-extrabold uppercase text-slate-950">
              {printable.title}
            </h1>
            <p className="text-xs font-semibold text-slate-800">
              {tClasses(`subjects.${printable.subjectCode}`)} •{' '}
              {tPrint('totalPointsLabel', { points: printable.totalPoints })}
            </p>
            <p className="text-xs italic text-slate-700">
              {tPrint('durationText', { minutes: printable.durationMinutes })}
            </p>
          </div>
        </header>

        {/* Student Info Line */}
        <div className="mt-3 grid grid-cols-1 gap-2 border-b border-slate-300 pb-3 text-xs text-slate-800 sm:grid-cols-[1.5fr_0.8fr_0.7fr]">
          <span>{tPrint('studentNameLine')}</span>
          <span>{tPrint('studentClassLine')}</span>
          <span>{tPrint('studentScoreLine')}</span>
        </div>

        {/* Sections & Questions */}
        <div className="mt-5 space-y-6 text-sm leading-relaxed text-slate-900">
          {printable.sections.map((section) => (
            <section key={section.sectionTitle} className="space-y-3.5">
              <h2 className="exam-section-heading border-b border-slate-300 pb-1 text-sm font-extrabold uppercase tracking-wide text-slate-950">
                {section.sectionTitle}
              </h2>

              <div className="space-y-4">
                {section.questions.map((q) => {
                  const isAllShortOptions =
                    q.options.length > 0 &&
                    q.options.every((opt) => opt.text.length <= 20 && !opt.text.includes('$$'));

                  return (
                    <div
                      key={q.id}
                      data-testid={`print-question-${q.displayNumber}`}
                      className="exam-question-card space-y-2"
                    >
                      <div className="text-[13.5px] text-slate-950">
                        <span className="font-bold">
                          {tPrint('questionPrefix', { number: q.displayNumber })}{' '}
                        </span>
                        <MathText text={q.prompt} />
                        <span className="ml-1.5 text-xs italic text-slate-600">
                          ({q.points} đ)
                        </span>
                      </div>

                      {q.latexExpression && (
                        <div className="pl-4 text-slate-950">
                          <MathBlock expression={q.latexExpression} />
                        </div>
                      )}

                      {q.options.length > 0 ? (
                        <ul
                          className={`grid gap-x-4 gap-y-1.5 pl-4 text-[13px] ${
                            isAllShortOptions
                              ? 'grid-cols-2 sm:grid-cols-4'
                              : 'grid-cols-1 sm:grid-cols-2'
                          }`}
                        >
                          {q.options.map((opt) => (
                            <li key={opt.id} className="flex items-baseline gap-1.5">
                              <span className="font-bold text-slate-950">
                                {opt.letter}.
                              </span>
                              <MathText text={opt.text} />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="space-y-3 pl-4 pt-1">
                          <p className="text-[11px] italic text-slate-500">
                            {tPrint('answerLineHint')}
                          </p>
                          <div className="h-5 border-b border-dotted border-slate-400" />
                          <div className="h-5 border-b border-dotted border-slate-400" />
                          <div className="h-5 border-b border-dotted border-slate-400" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Synchronized Answer Key & Explanations Page (ONLY in DOM when toggled ON!) */}
        {showAnswerKey && (
          <section
            data-testid="exam-answer-key-section"
            className="exam-answer-key-page mt-10 border-t-2 border-slate-900 pt-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold uppercase text-slate-950">
                {tPrint('answerKeyTitle')}
              </h2>
              <span className="border border-slate-800 px-2 py-0.5 text-xs font-bold text-slate-900">
                {tPrint('examCodeBadge', { code: codeDisplay })}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-950">
                    <th className="border border-slate-400 px-3 py-2 text-left w-20">
                      {tPrint('colQuestion')}
                    </th>
                    <th className="border border-slate-400 px-3 py-2 text-left">
                      {tPrint('colAnswer')}
                    </th>
                    <th className="border border-slate-400 px-3 py-2 text-right w-20">
                      {tPrint('colPoints')}
                    </th>
                    {showExplanations && (
                      <th className="border border-slate-400 px-3 py-2 text-left">
                        {tPrint('colExplanation')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {printable.answerKey.map((entry) => (
                    <tr key={entry.questionId}>
                      <td className="border border-slate-400 px-3 py-2 font-bold text-slate-950">
                        {entry.displayNumber}
                      </td>
                      <td className="border border-slate-400 px-3 py-2 font-semibold text-slate-900">
                        <MathText text={entry.answerLabel} />
                      </td>
                      <td className="border border-slate-400 px-3 py-2 text-right tabular-nums text-slate-800">
                        {entry.points}
                      </td>
                      {showExplanations && (
                        <td className="border border-slate-400 px-3 py-2 text-slate-700">
                          {entry.explanation ? (
                            <MathText text={entry.explanation} />
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </article>

      {shareOpen && (
        <ExamShareLinkModal
          locale={locale}
          examId={exam.id}
          examTitle={exam.title}
          defaultDurationMinutes={printable.durationMinutes}
          defaultExamCode={examCode}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
