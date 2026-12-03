'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  PROFICIENCY_LEVELS,
  SUBJECT_CODES,
} from '@/modules/classes/contracts/class-contract';
import {
  QUESTION_TYPES,
  type AssessmentErrorCode,
  type ExamDetailDTO,
  type ProficiencyLevel,
  type QuestionType,
  type SubjectCode,
  type UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import {
  createExamAction,
  updateExamAction,
} from '@/modules/assessments/actions';
import {
  KNOWN_ASSESSMENT_ERRORS,
  createDefaultQuestion,
  fromAuthorQuestionDTO,
} from './assessment-helpers';
import { QuestionAuthorCard } from './question-author-card';

export function ExamNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tBuilder = useTranslations('assessments.exams.builder');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{tBuilder('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tBuilder('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/assessments`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{tBuilder('backToBank')}</span>
      </Link>
    </div>
  );
}

interface ExamBuilderClientProps {
  locale: 'vi' | 'en';
  initialExam: ExamDetailDTO | null;
  audioMaterials: MaterialSummaryDTO[];
}

export function ExamBuilderClient({
  locale,
  initialExam,
  audioMaterials,
}: ExamBuilderClientProps) {
  const router = useRouter();
  const t = useTranslations('assessments');
  const tBuilder = useTranslations('assessments.exams.builder');
  const tClasses = useTranslations('classes');

  const [title, setTitle] = React.useState(initialExam?.title ?? '');
  const [description, setDescription] = React.useState(initialExam?.description ?? '');
  const [subjectCode, setSubjectCode] = React.useState<SubjectCode>(
    initialExam?.subjectCode ?? 'ENGLISH',
  );
  const [gradeLevel, setGradeLevel] = React.useState(
    initialExam?.gradeLevel ?? 'Grade 10',
  );
  const [proficiencyLevel, setProficiencyLevel] = React.useState<ProficiencyLevel>(
    initialExam?.proficiencyLevel ?? 'INTERMEDIATE',
  );
  const [tagsText, setTagsText] = React.useState(
    initialExam?.tags.join(', ') ?? '',
  );

  const [questions, setQuestions] = React.useState<UpsertExamQuestionInput[]>(() =>
    initialExam && initialExam.questions.length > 0
      ? initialExam.questions.map(fromAuthorQuestionDTO)
      : [createDefaultQuestion('MCQ_SINGLE', 0)],
  );
  const [newQuestionType, setNewQuestionType] =
    React.useState<QuestionType>('MCQ_SINGLE');

  const [busy, setBusy] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const totalPoints = questions.reduce((sum, q) => sum + (q.points || 0), 0);

  const handleAddQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      createDefaultQuestion(newQuestionType, prev.length),
    ]);
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next.map((q, pos) => ({ ...q, position: pos }));
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || questions.length === 0 || busy) {
      setErrorMsg(t('errors.VALIDATION_ERROR'));
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSavedNotice(null);

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      subjectCode,
      gradeLevel: gradeLevel.trim() || 'ALL',
      proficiencyLevel,
      tags: tagsText
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      questions: questions.map((q, idx) => ({ ...q, position: idx })),
    };

    try {
      if (initialExam) {
        const res = await updateExamAction(initialExam.id, payload);
        if (res.success) {
          setSavedNotice(tBuilder('savedSuccess'));
          router.refresh();
        } else {
          const code = res.errorCode;
          setErrorMsg(
            (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)
              ? t(`errors.${code as AssessmentErrorCode}`)
              : t('errors.INTERNAL_ERROR'),
          );
        }
      } else {
        const res = await createExamAction(payload);
        if (res.success) {
          setSavedNotice(tBuilder('savedSuccess'));
          router.push(`/${locale}/tutor/assessments/${res.data.id}`);
        } else {
          const code = res.errorCode;
          setErrorMsg(
            (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)
              ? t(`errors.${code as AssessmentErrorCode}`)
              : t('errors.INTERNAL_ERROR'),
          );
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={`/${locale}/tutor/assessments`}
            aria-label={tBuilder('backToBank')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:border-[#334155] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-white font-heading">
              {initialExam ? tBuilder('editTitle') : tBuilder('newTitle')}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {tBuilder('questionsSection', {
                count: questions.length,
                points: totalPoints,
              })}
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          <span>{busy ? t('common.saving') : tBuilder('saveExam')}</span>
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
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

      {/* Exam Metadata Card */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="font-semibold text-slate-300">{tBuilder('titleLabel')}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tBuilder('titlePlaceholder')}
              className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
          <div>
            <label className="font-semibold text-slate-300">{tBuilder('tagsLabel')}</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder={tBuilder('tagsPlaceholder')}
              className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
        </div>

        <div>
          <label className="font-semibold text-slate-300">
            {tBuilder('descriptionLabel')}
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tBuilder('descriptionPlaceholder')}
            className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="font-semibold text-slate-300">{tBuilder('subjectLabel')}</label>
            <select
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value as SubjectCode)}
              className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
            >
              {SUBJECT_CODES.map((code) => (
                <option key={code} value={code}>
                  {tClasses(`subjects.${code}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold text-slate-300">{tBuilder('gradeLabel')}</label>
            <input
              type="text"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
          <div>
            <label className="font-semibold text-slate-300">
              {tBuilder('proficiencyLabel')}
            </label>
            <select
              value={proficiencyLevel}
              onChange={(e) =>
                setProficiencyLevel(e.target.value as ProficiencyLevel)
              }
              className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
            >
              {PROFICIENCY_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {tClasses(`proficiencyLevels.${lvl}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Add Question Toolbar (All 11 Formats) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 text-xs">
        <span className="font-bold text-white">
          {tBuilder('questionsSection', {
            count: questions.length,
            points: totalPoints,
          })}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={newQuestionType}
            onChange={(e) => setNewQuestionType(e.target.value as QuestionType)}
            aria-label={tBuilder('addQuestionType')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
          >
            {QUESTION_TYPES.map((qt) => (
              <option key={qt} value={qt}>
                {t(`questionTypes.${qt}`)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 px-3.5 py-2 font-semibold text-sky-300 hover:bg-sky-500/25"
          >
            <Plus className="h-4 w-4" />
            <span>{tBuilder('addQuestionBtn')}</span>
          </button>
        </div>
      </div>

      {/* Question Cards */}
      <div className="space-y-4">
        {questions.map((q, idx) => (
          <QuestionAuthorCard
            key={idx}
            index={idx}
            totalCount={questions.length}
            question={q}
            audioMaterials={audioMaterials}
            onChange={(next) =>
              setQuestions((prev) => prev.map((item, i) => (i === idx ? next : item)))
            }
            onMove={(dir) => handleMoveQuestion(idx, dir)}
            onRemove={() =>
              setQuestions((prev) =>
                prev
                  .filter((_, i) => i !== idx)
                  .map((item, pos) => ({ ...item, position: pos })),
              )
            }
          />
        ))}
      </div>
    </form>
  );
}
