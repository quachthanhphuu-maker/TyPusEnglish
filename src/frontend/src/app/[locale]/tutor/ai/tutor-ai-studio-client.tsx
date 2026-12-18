'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Crown,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AI_DIFFICULTY_ADJUSTMENTS,
  AI_REVIEW_STATUSES,
  type AiDifficultyAdjustment,
  type AiDraftKind,
  type AiDraftRecordDTO,
  type AiErrorCode,
  type ClassAiPolicyDTO,
  type TutorEntitlementDTO,
} from '@/modules/ai/contracts/ai-contract';
import type { QuestionType } from '@/modules/assessments/contracts/assessment-contract';
import {
  commitReviewedAiDraftAction,
  discardAiDraftAction,
  generateAiExamDraftAction,
  generateAiProgressInsightAction,
  generateAiTeachingToolDraftAction,
  generateAiWritingEvaluationAction,
  updateTutorEntitlementCapAction,
  upsertClassAiPolicyAction,
} from '@/modules/ai/actions';
import type { TutorEnrollmentOption } from '../parents/tutor-parents-client';
import { KNOWN_AI_ERRORS, formatUsdCents } from './_components/ai-utils';

const EXAM_QUESTION_TYPES: QuestionType[] = [
  'MCQ_SINGLE',
  'MCQ_MULTIPLE',
  'FILL_BLANK',
  'MATCHING',
  'ORDERING',
  'READING_COMPREHENSION',
  'LISTENING',
  'SPEAKING',
  'WRITING',
];

const TEACHING_TOOL_KINDS = [
  'FLASHCARD_DECK',
  'PRINTABLE_WORKSHEET',
  'LESSON_PLAN',
  'PERIODIC_TEACHING_PLAN',
  'DIALOGUE_OR_STORY',
  'SIMPLIFIED_CONTENT',
] as const;

type StudioTab = 'EXAM' | 'TOOLS' | 'GRADING' | 'REVIEW' | 'POLICIES';

interface TutorAiStudioClientProps {
  locale: 'vi' | 'en';
  initialEntitlement: TutorEntitlementDTO;
  initialDrafts: AiDraftRecordDTO[];
  initialPolicies: ClassAiPolicyDTO[];
  materials: Array<{ id: string; title: string }>;
  enrollments: TutorEnrollmentOption[];
}

export function TutorAiStudioClient({
  initialEntitlement,
  initialDrafts,
  initialPolicies,
  materials,
  enrollments,
}: TutorAiStudioClientProps) {
  const t = useTranslations('ai');
  const tSt = useTranslations('ai.tutorStudio');

  const [tab, setTab] = React.useState<StudioTab>('EXAM');
  const [entitlement, setEntitlement] =
    React.useState<TutorEntitlementDTO>(initialEntitlement);
  const [capUsd, setCapUsd] = React.useState(
    Math.round(initialEntitlement.monthlyBudgetUsdCents / 100),
  );
  const [drafts, setDrafts] = React.useState<AiDraftRecordDTO[]>(initialDrafts);
  const [policies, setPolicies] =
    React.useState<ClassAiPolicyDTO[]>(initialPolicies);

  // Exam generator state
  const [examSource, setExamSource] = React.useState<
    'TOPIC' | 'MATERIAL' | 'PASSAGE' | 'MISTAKES'
  >('TOPIC');
  const [examTitle, setExamTitle] = React.useState('');
  const [examTopic, setExamTopic] = React.useState('');
  const [examPassage, setExamPassage] = React.useState('');
  const [examMaterialId, setExamMaterialId] = React.useState(
    materials[0]?.id ?? '',
  );
  const [examStudentId, setExamStudentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [selectedQTypes, setSelectedQTypes] = React.useState<QuestionType[]>([
    'MCQ_SINGLE',
    'FILL_BLANK',
  ]);
  const [questionCount, setQuestionCount] = React.useState(10);
  const [difficulty, setDifficulty] =
    React.useState<AiDifficultyAdjustment>('SAME');
  const [variantCount, setVariantCount] = React.useState(1);

  // Teaching tools state
  const [toolKind, setToolKind] =
    React.useState<(typeof TEACHING_TOOL_KINDS)[number]>('FLASHCARD_DECK');
  const [toolTitle, setToolTitle] = React.useState('');
  const [toolText, setToolText] = React.useState('');
  const [toolDuration, setToolDuration] = React.useState(60);
  const [toolAgeGroup, setToolAgeGroup] = React.useState('12-15');
  const [toolHorizon, setToolHorizon] = React.useState<'WEEKLY' | 'MONTHLY'>(
    'WEEKLY',
  );

  // Writing & Progress state
  const [submissionId, setSubmissionId] = React.useState('');
  const [questionId, setQuestionId] = React.useState('');
  const [insightEnrollmentId, setInsightEnrollmentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [insightHorizon, setInsightHorizon] = React.useState<
    'WEEKLY' | 'MONTHLY'
  >('WEEKLY');

  // Review queue filter
  const [reviewFilter, setReviewFilter] = React.useState<string>('ALL');

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mapErr = (code: AiErrorCode) => {
    const safe = KNOWN_AI_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleTogglePro = async () => {
    setBusy(true);
    setErrorMsg(null);
    const nextTier = entitlement.isProActive ? 'BASIC' : 'PRO';
    const res = await updateTutorEntitlementCapAction({ planTier: nextTier });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setEntitlement(res.data);
    setNotice(tSt('capSavedSuccess'));
  };

  const handleSaveCap = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await updateTutorEntitlementCapAction({
      monthlyBudgetUsdCents: Math.max(0, Math.round(capUsd * 100)),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setEntitlement(res.data);
    setNotice(tSt('capSavedSuccess'));
  };

  const toggleQType = (qt: QuestionType) => {
    setSelectedQTypes((prev) =>
      prev.includes(qt) ? prev.filter((x) => x !== qt) : [...prev, qt],
    );
  };

  const handleGenerateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedQTypes.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await generateAiExamDraftAction({
      title: examTitle.trim(),
      topic: examSource === 'TOPIC' ? examTopic.trim() : undefined,
      sourcePassage:
        examSource === 'PASSAGE' ? examPassage.trim() || null : null,
      sourceMaterialId:
        examSource === 'MATERIAL' ? examMaterialId || null : null,
      fromStudentMistakesProfileId:
        examSource === 'MISTAKES' ? examStudentId || null : null,
      questionTypes: selectedQTypes,
      questionCount: Number(questionCount),
      difficulty,
      variantCount: Number(variantCount),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) => [res.data, ...prev]);
    setTab('REVIEW');
  };

  const handleGenerateTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await generateAiTeachingToolDraftAction({
      kind: toolKind as Exclude<
        AiDraftKind,
        'EXAM_QUESTIONS' | 'WRITING_EVALUATION' | 'PROGRESS_REPORT_INSIGHT'
      >,
      title: toolTitle.trim(),
      topicOrSourceText: toolText.trim(),
      durationMinutes: Number(toolDuration),
      ageGroup: toolAgeGroup.trim(),
      planHorizon: toolHorizon,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) => [res.data, ...prev]);
    setTab('REVIEW');
  };

  const handleGenerateWriting = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await generateAiWritingEvaluationAction({
      submissionId: submissionId.trim(),
      questionId: questionId.trim(),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) => [res.data, ...prev]);
    setTab('REVIEW');
  };

  const handleGenerateInsight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!insightEnrollmentId) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await generateAiProgressInsightAction({
      enrollmentId: insightEnrollmentId,
      horizon: insightHorizon,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) => [res.data, ...prev]);
    setTab('REVIEW');
  };

  const handleCommitDraft = async (draftId: string) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await commitReviewedAiDraftAction(draftId, {});
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) => prev.map((d) => (d.id === draftId ? res.data : d)));
    setNotice(tSt('review.commitSuccess'));
  };

  const handleDiscardDraft = async (draftId: string) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await discardAiDraftAction(draftId);
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === res.data.id
          ? { ...d, reviewStatus: 'DISCARDED' as const }
          : d,
      ),
    );
    setNotice(tSt('review.discardSuccess'));
  };

  const handleSavePolicy = async (policy: ClassAiPolicyDTO) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await upsertClassAiPolicyAction({
      classId: policy.classId,
      studentAiEnabled: policy.studentAiEnabled,
      allowGrammarVocabExplain: policy.allowGrammarVocabExplain,
      allowStepByStepHints: policy.allowStepByStepHints,
      allowPersonalizedDrills: policy.allowPersonalizedDrills,
      dailyStudentQueryLimit: policy.dailyStudentQueryLimit,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setPolicies((prev) =>
      prev.map((p) => (p.classId === policy.classId ? res.data : p)),
    );
    setNotice(tSt('policies.savedSuccess'));
  };

  const pendingCount = drafts.filter(
    (d) => d.reviewStatus === 'DRAFT_PENDING_REVIEW',
  ).length;
  const filteredDrafts = drafts.filter((d) =>
    reviewFilter === 'ALL' ? true : d.reviewStatus === reviewFilter,
  );

  return (
    <div className="space-y-6">
      {/* Header & Entitlement Banner (10-039, 10-040) */}
      <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131E2B] to-[#0B131E] p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-sky-400" />
              <span>{tSt('pageTitle')}</span>
            </h1>
            <p className="mt-1 text-xs text-slate-400 max-w-2xl">
              {tSt('pageSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                entitlement.isProActive
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{tSt('planBadge', { tier: entitlement.planTier })}</span>
            </span>

            {entitlement.piiRedactionEnforced && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{tSt('piiBadge')}</span>
              </span>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleTogglePro}
              className="h-8 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-bold text-sky-300 hover:bg-sky-500/25"
            >
              {tSt('toggleProBtn', {
                tier: entitlement.isProActive ? 'BASIC' : 'PRO',
              })}
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSaveCap}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs"
        >
          <span className="text-slate-300 font-semibold tabular-nums">
            {tSt('budgetLabel', {
              used: formatUsdCents(entitlement.usedCostUsdCentsThisMonth),
              cap: formatUsdCents(entitlement.monthlyBudgetUsdCents),
              tokens: entitlement.usedTokensThisMonth.toLocaleString(),
            })}
          </span>
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-slate-400">
              {tSt('capLabel')}
            </label>
            <input
              type="number"
              min={0}
              value={capUsd}
              onChange={(e) => setCapUsd(Number(e.target.value))}
              className="h-8 w-24 rounded-lg border border-[#243244] bg-[#131E2B] px-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-8 rounded-lg bg-sky-500 px-3 text-[11px] font-bold text-slate-950"
            >
              {tSt('updateCapBtn')}
            </button>
          </div>
        </form>
      </div>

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
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2.5">
        {(
          [
            ['EXAM', tSt('tabExam')],
            ['TOOLS', tSt('tabTools')],
            ['GRADING', tSt('tabGrading')],
            ['REVIEW', tSt('tabReview', { count: pendingCount })],
            ['POLICIES', tSt('tabPolicies')],
          ] as Array<[StudioTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === key
                ? 'bg-sky-500 text-slate-950'
                : 'bg-[#0B131E] text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Exam Generator */}
      {tab === 'EXAM' && (
        <form
          onSubmit={handleGenerateExam}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4"
        >
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['TOPIC', tSt('exam.sourceTopic')],
                ['MATERIAL', tSt('exam.sourceMaterial')],
                ['PASSAGE', tSt('exam.sourcePassage')],
                ['MISTAKES', tSt('exam.sourceMistakes')],
              ] as const
            ).map(([src, label]) => (
              <button
                key={src}
                type="button"
                onClick={() => setExamSource(src)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  examSource === src
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('exam.titleLabel')}
              </label>
              <input
                type="text"
                required
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>

            {examSource === 'TOPIC' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tSt('exam.topicLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={examTopic}
                  onChange={(e) => setExamTopic(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                />
              </div>
            )}

            {examSource === 'MATERIAL' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tSt('exam.materialLabel')}
                </label>
                <select
                  value={examMaterialId}
                  onChange={(e) => setExamMaterialId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {examSource === 'MISTAKES' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tSt('exam.studentLabel')}
                </label>
                <select
                  value={examStudentId}
                  onChange={(e) => setExamStudentId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.enrollmentId} value={enr.enrollmentId}>
                      {enr.studentName} — {enr.className}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {examSource === 'PASSAGE' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('exam.passageLabel')}
              </label>
              <textarea
                rows={4}
                required
                value={examPassage}
                onChange={(e) => setExamPassage(e.target.value)}
                className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white"
              />
            </div>
          )}

          <div>
            <p className="text-[11px] font-semibold text-slate-300 mb-2">
              {tSt('exam.questionTypesLabel')}
            </p>
            <div className="flex flex-wrap gap-2">
              {EXAM_QUESTION_TYPES.map((qt) => {
                const active = selectedQTypes.includes(qt);
                return (
                  <button
                    key={qt}
                    type="button"
                    onClick={() => toggleQType(qt)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#243244] bg-[#0B131E] text-slate-400'
                    }`}
                  >
                    {qt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('exam.countLabel')}
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('exam.difficultyLabel')}
              </label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as AiDifficultyAdjustment)
                }
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                {AI_DIFFICULTY_ADJUSTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('exam.variantsLabel')}
              </label>
              <input
                type="number"
                min={1}
                max={3}
                value={variantCount}
                onChange={(e) => setVariantCount(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{busy ? t('common.generating') : t('common.generate')}</span>
          </button>
        </form>
      )}

      {/* TAB 2: Teaching Tools */}
      {tab === 'TOOLS' && (
        <form
          onSubmit={handleGenerateTool}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('tools.toolKindLabel')}
              </label>
              <select
                value={toolKind}
                onChange={(e) =>
                  setToolKind(
                    e.target.value as (typeof TEACHING_TOOL_KINDS)[number],
                  )
                }
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                {TEACHING_TOOL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`draftKinds.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('tools.titleLabel')}
              </label>
              <input
                type="text"
                required
                value={toolTitle}
                onChange={(e) => setToolTitle(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('tools.durationLabel')}
              </label>
              <input
                type="number"
                min={15}
                value={toolDuration}
                onChange={(e) => setToolDuration(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('tools.ageGroupLabel')}
              </label>
              <input
                type="text"
                value={toolAgeGroup}
                onChange={(e) => setToolAgeGroup(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('tools.horizonLabel')}
              </label>
              <select
                value={toolHorizon}
                onChange={(e) =>
                  setToolHorizon(e.target.value as 'WEEKLY' | 'MONTHLY')
                }
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                <option value="WEEKLY">WEEKLY</option>
                <option value="MONTHLY">MONTHLY</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tSt('tools.topicOrTextLabel')}
            </label>
            <textarea
              rows={4}
              required
              value={toolText}
              onChange={(e) => setToolText(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <BookOpen className="h-4 w-4" />
            <span>{busy ? t('common.generating') : t('common.generate')}</span>
          </button>
        </form>
      )}

      {/* TAB 3: Writing Grader & Progress Insight */}
      {tab === 'GRADING' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleGenerateWriting}
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-white">
              {tSt('grading.writingHeading')}
            </h2>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('grading.submissionIdLabel')}
              </label>
              <input
                type="text"
                required
                value={submissionId}
                onChange={(e) => setSubmissionId(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('grading.questionIdLabel')}
              </label>
              <input
                type="text"
                required
                value={questionId}
                onChange={(e) => setQuestionId(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
            >
              {tSt('grading.runWritingBtn')}
            </button>
          </form>

          <form
            onSubmit={handleGenerateInsight}
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-white">
              {tSt('grading.insightHeading')}
            </h2>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('grading.enrollmentLabel')}
              </label>
              <select
                value={insightEnrollmentId}
                onChange={(e) => setInsightEnrollmentId(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                {enrollments.map((enr) => (
                  <option key={enr.enrollmentId} value={enr.enrollmentId}>
                    {enr.studentName} — {enr.className}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tSt('grading.horizonLabel')}
              </label>
              <select
                value={insightHorizon}
                onChange={(e) =>
                  setInsightHorizon(e.target.value as 'WEEKLY' | 'MONTHLY')
                }
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                <option value="WEEKLY">WEEKLY</option>
                <option value="MONTHLY">MONTHLY</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy || enrollments.length === 0}
              className="h-9 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 disabled:opacity-50"
            >
              {tSt('grading.runInsightBtn')}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: Mandatory Human Review Queue & History (10-036..038) */}
      {tab === 'REVIEW' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['ALL', ...AI_REVIEW_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReviewFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  reviewFilter === st
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-[#131E2B] text-slate-300'
                }`}
              >
                {st === 'ALL' ? 'All' : t(`reviewStatuses.${st}`)}
              </button>
            ))}
          </div>

          {filteredDrafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tSt('review.empty')}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDrafts.map((dr) => (
                <article
                  key={dr.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {t(`draftKinds.${dr.kind}`)}
                      </span>
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        {t(`reviewStatuses.${dr.reviewStatus}`)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {tSt('review.piiScrubbedMeta', {
                        count: dr.piiScrubbedCount,
                      })}{' '}
                      • {tSt('review.providerMeta', { provider: dr.providerName })}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white">{dr.title}</h3>

                  {dr.payload.kind === 'WRITING_EVALUATION' && (
                    <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1.5">
                      <p className="font-bold text-emerald-300">
                        {tSt('review.suggestedScore', {
                          score: dr.payload.evaluation.suggestedScore,
                          max: dr.payload.evaluation.maxPoints,
                        })}
                      </p>
                      <p className="text-slate-300">
                        {dr.payload.evaluation.suggestedOverallFeedback}
                      </p>
                      {dr.payload.evaluation.issues.map((iss, idx) => (
                        <p key={idx} className="text-[11px] text-amber-200">
                          <span className="line-through text-rose-300">
                            {iss.originalSnippet}
                          </span>{' '}
                          →{' '}
                          <span className="text-emerald-300 font-semibold">
                            {iss.correctedSnippet}
                          </span>
                        </p>
                      ))}
                    </div>
                  )}

                  {dr.payload.kind === 'PROGRESS_REPORT_INSIGHT' && (
                    <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1.5">
                      {dr.payload.insight.declineWarning.isDeclining && (
                        <div className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{tSt('review.declineWarningBadge')}</span>
                        </div>
                      )}
                      <p className="text-slate-200">
                        {dr.payload.insight.executiveSummary}
                      </p>
                    </div>
                  )}

                  {dr.reviewStatus === 'DRAFT_PENDING_REVIEW' && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCommitDraft(dr.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{t('common.approveCommit')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDiscardDraft(dr.id)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('common.discard')}</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: Class AI Permissions (10-030, 10-041) */}
      {tab === 'POLICIES' && (
        <section className="space-y-4">
          <h2 className="text-sm font-bold text-white">
            {tSt('policies.heading')}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {policies.map((pol) => (
              <div
                key={pol.classId}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-sky-400" />
                    <span>{pol.className}</span>
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Lock className="h-3 w-3" />
                    <span>{tSt('policies.antiCheatLocked')}</span>
                  </span>
                </div>

                {(
                  [
                    ['studentAiEnabled', tSt('policies.enabledToggle')],
                    ['allowGrammarVocabExplain', tSt('policies.explainToggle')],
                    ['allowStepByStepHints', tSt('policies.hintsToggle')],
                    ['allowPersonalizedDrills', tSt('policies.drillsToggle')],
                  ] as const
                ).map(([field, label]) => (
                  <label
                    key={field}
                    className="flex items-center gap-2 text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(pol[field])}
                      onChange={(e) =>
                        setPolicies((prev) =>
                          prev.map((p) =>
                            p.classId === pol.classId
                              ? { ...p, [field]: e.target.checked }
                              : p,
                          ),
                        )
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}

                <div className="flex items-center justify-between pt-2">
                  <label className="text-slate-400">
                    {tSt('policies.dailyLimitLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={pol.dailyStudentQueryLimit}
                    onChange={(e) =>
                      setPolicies((prev) =>
                        prev.map((p) =>
                          p.classId === pol.classId
                            ? {
                                ...p,
                                dailyStudentQueryLimit: Number(e.target.value),
                              }
                            : p,
                        ),
                      )
                    }
                    className="h-8 w-20 rounded-lg border border-[#243244] bg-[#0B131E] px-2 text-xs text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSavePolicy(pol)}
                  className="h-9 w-full rounded-xl bg-sky-500 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  {t('common.save')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
