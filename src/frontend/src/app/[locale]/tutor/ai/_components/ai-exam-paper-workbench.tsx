'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SUBJECT_CODES,
  type SubjectCode,
} from '@/modules/classes/contracts/class-contract';
import type {
  AiDraftRecordDTO,
  AiErrorCode,
} from '@/modules/ai/contracts/ai-contract';
import {
  EXAM_FALLBACK_REASONS,
  EXAM_PAPER_DIFFICULTIES,
  type ExamFallbackReason,
  type ExamPaperDTO,
  type ExamPaperDifficulty,
  type ExamPaperOptionDTO,
  type ExamPaperQuestionDTO,
} from '@/modules/ai/contracts/exam-paper-schema';
import {
  MOET_EDUCATION_LEVELS,
  getMoetPresetByGradeNumber,
  type MoetEducationLevel,
} from '@/modules/ai/contracts/moet-exam-presets';
import {
  commitReviewedAiDraftAction,
  generateExamPaperDraftAction,
  regenerateSingleQuestionAction,
  saveAiExamDraftAction,
} from '@/modules/ai/actions';
import { MathBlock, MathText } from '@/components/shared/math-text';
import { KNOWN_AI_ERRORS } from './ai-utils';

interface AiExamPaperWorkbenchProps {
  locale: 'vi' | 'en';
  selectedDraft?: AiDraftRecordDTO | null;
  onDraftCreated: (draft: AiDraftRecordDTO) => void;
  onDraftUpdated: (draft: AiDraftRecordDTO) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function extractExamPaper(draft: AiDraftRecordDTO | null | undefined): ExamPaperDTO | null {
  if (!draft || draft.payload.kind !== 'EXAM_QUESTIONS') return null;
  return draft.payload.examPaper ?? null;
}

function makeLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function AiExamPaperWorkbench({
  locale,
  selectedDraft,
  onDraftCreated,
  onDraftUpdated,
}: AiExamPaperWorkbenchProps) {
  const t = useTranslations('ai');
  const tExam = useTranslations('ai.examPaper');
  const tClasses = useTranslations('classes');

  // Generator form state (MOET GDPT 2018 presets for Grades 1-12)
  const initialPreset = getMoetPresetByGradeNumber(5);
  const [educationLevel, setEducationLevel] =
    React.useState<MoetEducationLevel>(initialPreset.level);
  const [selectedGradeNumber, setSelectedGradeNumber] = React.useState<number>(
    initialPreset.gradeNumber,
  );
  const [subjectCode, setSubjectCode] = React.useState<SubjectCode>('MATH');
  const [gradeLevel, setGradeLevel] = React.useState<string>(
    locale === 'en' ? initialPreset.gradeLabelEn : initialPreset.gradeLabelVi,
  );
  const [title, setTitle] = React.useState<string>('');
  const [topic, setTopic] = React.useState<string>('');
  const [sourceText, setSourceText] = React.useState<string>('');
  const [durationMinutes, setDurationMinutes] = React.useState<number>(
    initialPreset.durationMinutes,
  );
  const [mcqCount, setMcqCount] = React.useState<number>(initialPreset.mcqCount);
  const [essayCount, setEssayCount] = React.useState<number>(
    initialPreset.essayCount,
  );
  const [easyPct, setEasyPct] = React.useState<number>(
    initialPreset.difficultyDistribution.easy,
  );
  const [mediumPct, setMediumPct] = React.useState<number>(
    initialPreset.difficultyDistribution.medium,
  );
  const [hardPct, setHardPct] = React.useState<number>(
    initialPreset.difficultyDistribution.hard,
  );
  const [totalScore, setTotalScore] = React.useState<number>(
    initialPreset.totalScore,
  );
  const [centerName, setCenterName] = React.useState<string>('');
  const [language, setLanguage] = React.useState<'vi' | 'en'>(locale);
  const [customInstructions, setCustomInstructions] = React.useState<string>('');
  const [sourceImage, setSourceImage] = React.useState<{
    previewDataUrl: string;
    base64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    fileName: string;
  } | null>(null);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const [isDraggingImage, setIsDraggingImage] = React.useState(false);
  const imageInputRef = React.useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = React.useState<'PREVIEW' | 'EDIT'>('PREVIEW');
  const [showPreviewAnswers, setShowPreviewAnswers] = React.useState<boolean>(false);
  const paperSectionRef = React.useRef<HTMLElement | null>(null);

  const activeMoetPreset = getMoetPresetByGradeNumber(selectedGradeNumber);

  const applyMoetGrade = (gradeNum: number) => {
    const preset = getMoetPresetByGradeNumber(gradeNum);
    setSelectedGradeNumber(preset.gradeNumber);
    setEducationLevel(preset.level);
    setGradeLevel(locale === 'en' ? preset.gradeLabelEn : preset.gradeLabelVi);
    setDurationMinutes(preset.durationMinutes);
    setMcqCount(preset.mcqCount);
    setEssayCount(preset.essayCount);
    setEasyPct(preset.difficultyDistribution.easy);
    setMediumPct(preset.difficultyDistribution.medium);
    setHardPct(preset.difficultyDistribution.hard);
    setTotalScore(preset.totalScore);
  };

  // Workbench state
  const [activeDraft, setActiveDraft] = React.useState<AiDraftRecordDTO | null>(
    selectedDraft ?? null,
  );
  const [paper, setPaper] = React.useState<ExamPaperDTO | null>(() =>
    extractExamPaper(selectedDraft),
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = React.useState(false);

  const [generating, setGenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [committing, setCommitting] = React.useState(false);
  const [regeneratingQuestionId, setRegeneratingQuestionId] = React.useState<
    string | null
  >(null);
  const [regenHints, setRegenHints] = React.useState<Record<string, string>>({});
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);

  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!selectedDraft) return;
    const nextPaper = extractExamPaper(selectedDraft);
    if (!nextPaper) return;
    setActiveDraft(selectedDraft);
    setPaper(nextPaper);
    setHasUnsavedChanges(false);
    setNotice(null);
    setErrorMsg(null);
  }, [selectedDraft]);

  React.useEffect(() => {
    if (!hasUnsavedChanges || typeof window === 'undefined') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const mapErr = (code: AiErrorCode) => {
    const safe = KNOWN_AI_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const diffSum = Number(easyPct) + Number(mediumPct) + Number(hardPct);
  const totalQuestionsRequested = Number(mcqCount) + Number(essayCount);
  const isFormValid = diffSum === 100 && totalQuestionsRequested >= 1;

  const updatePaper = (updater: (prev: ExamPaperDTO) => ExamPaperDTO) => {
    setPaper((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
    setHasUnsavedChanges(true);
  };

  const handleSourceImageFile = (file: File | null | undefined) => {
    if (!file) return;
    setImageError(null);
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'] as const;
    const normalizedType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    if (!allowedMimes.includes(normalizedType as (typeof allowedMimes)[number])) {
      setImageError(tExam('sourceImageInvalidType'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setImageError(tExam('sourceImageTooLarge'));
      return;
    }
    const mimeType = normalizedType as 'image/jpeg' | 'image/png' | 'image/webp';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      if (!base64) return;
      setSourceImage({
        previewDataUrl: dataUrl,
        base64,
        mimeType,
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    setNotice(null);

    const moetGuide =
      language === 'en'
        ? activeMoetPreset.moetPromptGuidanceEn
        : activeMoetPreset.moetPromptGuidanceVi;
    const combinedInstructions = [moetGuide, customInstructions.trim()]
      .filter(Boolean)
      .join('\n');

    const payload: Parameters<typeof generateExamPaperDraftAction>[0] & {
      sourceImageBase64?: string | null;
      sourceImageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
    } = {
      title: title.trim(),
      subjectCode,
      gradeLevel: gradeLevel.trim() || activeMoetPreset.gradeLabelVi,
      topic: topic.trim(),
      sourceText: sourceText.trim() || null,
      sourceImageBase64: sourceImage?.base64 ?? null,
      sourceImageMimeType: sourceImage?.mimeType ?? null,
      durationMinutes: Number(durationMinutes) || activeMoetPreset.durationMinutes,
      mcqCount: Number(mcqCount) || 0,
      essayCount: Number(essayCount) || 0,
      difficultyDistribution: {
        easy: Number(easyPct),
        medium: Number(mediumPct),
        hard: Number(hardPct),
      },
      totalScore: Number(totalScore) || 10,
      centerName: centerName.trim() || null,
      language,
      customInstructions: combinedInstructions || null,
    };

    const res = await generateExamPaperDraftAction(payload);

    setGenerating(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    const generatedPaper = extractExamPaper(res.data);
    setActiveDraft(res.data);
    setPaper(generatedPaper);
    setViewMode('PREVIEW');
    setHasUnsavedChanges(false);
    setNotice(
      locale === 'en'
        ? 'Exam paper generated! Review it directly below or switch to Edit mode.'
        : 'Đã tạo xong đề thi! Xem trực tiếp tờ đề bên dưới hoặc bấm Chỉnh sửa từng câu.',
    );
    onDraftCreated(res.data);
    setTimeout(() => {
      paperSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleSaveDraft = async () => {
    if (!activeDraft || !paper || saving) return;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await saveAiExamDraftAction(activeDraft.id, {
      examPaper: paper,
    });

    setSaving(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveDraft(res.data);
    const updatedPaper = extractExamPaper(res.data);
    if (updatedPaper) setPaper(updatedPaper);
    setHasUnsavedChanges(false);
    setNotice(tExam('savedDraftSuccess'));
    onDraftUpdated(res.data);
  };

  const handleCommitToBank = async () => {
    if (!activeDraft || !paper || committing) return;
    setCommitting(true);
    setErrorMsg(null);
    setNotice(null);

    const currentPayload =
      activeDraft.payload.kind === 'EXAM_QUESTIONS'
        ? {
            ...activeDraft.payload,
            examPaper: paper,
          }
        : undefined;

    const res = await commitReviewedAiDraftAction(activeDraft.id, {
      editedPayload: currentPayload,
    });

    setCommitting(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveDraft(res.data);
    setHasUnsavedChanges(false);
    setNotice(tExam('committedSuccess'));
    onDraftUpdated(res.data);
  };

  const handleRegenerateQuestion = async (questionId: string) => {
    if (!activeDraft || regeneratingQuestionId) return;
    setRegeneratingQuestionId(questionId);
    setErrorMsg(null);
    setNotice(null);

    const res = await regenerateSingleQuestionAction(activeDraft.id, {
      questionId,
      customHint: regenHints[questionId]?.trim() || null,
    });

    setRegeneratingQuestionId(null);
    if (!res.success) {
      // Preserve existing question untouched on error
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    const refreshedPaper = extractExamPaper(res.data);
    setActiveDraft(res.data);
    if (refreshedPaper) {
      setPaper(refreshedPaper);
    }
    setHasUnsavedChanges(false);
    setNotice(tExam('regenerateSuccess'));
    onDraftUpdated(res.data);
  };

  const reorderQuestion = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0) return;
    updatePaper((prev) => {
      if (toIndex >= prev.questions.length) return prev;
      const next = [...prev.questions];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return prev;
      next.splice(toIndex, 0, moved);
      return { ...prev, questions: next };
    });
  };

  const handleAddManualQuestion = (questionType: 'MCQ_SINGLE' | 'WRITING') => {
    updatePaper((prev) => {
      let targetSection = prev.sections.find((s) => s.questionType === questionType);
      const nextSections = [...prev.sections];
      if (!targetSection) {
        targetSection = {
          id: makeLocalId('sec'),
          title:
            questionType === 'MCQ_SINGLE'
              ? tExam('sectionMcqTitle')
              : tExam('sectionEssayTitle'),
          instructions: null,
          questionType,
        };
        nextSections.push(targetSection);
      }

      const newQuestion: ExamPaperQuestionDTO =
        questionType === 'MCQ_SINGLE'
          ? {
              id: makeLocalId('q'),
              sectionId: targetSection.id,
              questionType: 'MCQ_SINGLE',
              prompt: tExam('newQuestionPrompt'),
              latexExpression: null,
              options: [
                { id: makeLocalId('opt'), text: tExam('optionPlaceholder', { letter: 'A' }), isCorrect: true },
                { id: makeLocalId('opt'), text: tExam('optionPlaceholder', { letter: 'B' }), isCorrect: false },
                { id: makeLocalId('opt'), text: tExam('optionPlaceholder', { letter: 'C' }), isCorrect: false },
                { id: makeLocalId('opt'), text: tExam('optionPlaceholder', { letter: 'D' }), isCorrect: false },
              ],
              sampleAnswer: null,
              explanation: '',
              difficulty: 'MEDIUM',
              points: 0.5,
            }
          : {
              id: makeLocalId('q'),
              sectionId: targetSection.id,
              questionType: 'WRITING',
              prompt: tExam('newQuestionPrompt'),
              latexExpression: null,
              sampleAnswer: '',
              explanation: '',
              difficulty: 'MEDIUM',
              points: 2,
            };

      return {
        ...prev,
        sections: nextSections,
        questions: [...prev.questions, newQuestion],
      };
    });
  };

  const currentPointsSum = paper
    ? Math.round(
        paper.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0) * 100,
      ) / 100
    : 0;
  const hasPointsMismatch =
    paper !== null && Math.abs(currentPointsSum - paper.header.totalScore) > 0.05;

  const isFallbackPaper = Boolean(
    paper?.generationMeta?.isFallback ??
      (activeDraft?.providerName === 'deterministic-structured'),
  );
  const rawFallbackReason = paper?.generationMeta?.fallbackReason ?? null;
  const safeFallbackReason: ExamFallbackReason =
    rawFallbackReason &&
    (EXAM_FALLBACK_REASONS as readonly string[]).includes(rawFallbackReason)
      ? rawFallbackReason
      : 'API_ERROR';

  return (
    <div className="space-y-6">
      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-4"
      >
        <div className="border-b border-[#1E293B] pb-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span>{tExam('formTitle')}</span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">{tExam('formSubtitle')}</p>
        </div>

        {/* MOET (GDPT 2018) Level & Grade Selector (Grades 1–12) */}
        <div className="rounded-xl border border-sky-500/25 bg-[#0B131E]/90 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-sky-300">
              {locale === 'en'
                ? 'Vietnam MOET Exam Structure (GDPT 2018 · Grades 1–12)'
                : 'Cấu trúc đề thi chuẩn Bộ GD&ĐT (GDPT 2018 · Lớp 1–12)'}
            </span>
            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
              {locale === 'en'
                ? activeMoetPreset.standardTitleEn
                : activeMoetPreset.standardTitleVi}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MOET_EDUCATION_LEVELS.map((lvl) => {
              const active = educationLevel === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => applyMoetGrade(lvl.grades[0]!)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-[#243244] bg-[#131E2B] text-slate-300 hover:text-white'
                  }`}
                >
                  {locale === 'en' ? lvl.labelEn : lvl.labelVi}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              MOET_EDUCATION_LEVELS.find((l) => l.id === educationLevel)
                ?.grades ?? [5]
            ).map((g) => {
              const active = selectedGradeNumber === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => applyMoetGrade(g)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-[#243244] bg-[#131E2B] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {locale === 'en' ? `Grade ${g}` : `Lớp ${g}`}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-300">
            {locale === 'en'
              ? activeMoetPreset.structureSummaryEn
              : activeMoetPreset.structureSummaryVi}
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('subjectLabel')}
            </label>
            <select
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value as SubjectCode)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            >
              {SUBJECT_CODES.map((code) => (
                <option key={code} value={code}>
                  {tClasses(`subjects.${code}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('gradeLevelLabel')}
            </label>
            <input
              type="text"
              required
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('languageLabel')}
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            >
              <option value="vi">{tExam('langVi')}</option>
              <option value="en">{tExam('langEn')}</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('titleLabel')} *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tExam('titlePlaceholder')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('topicLabel')} *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={tExam('topicPlaceholder')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('durationLabel')}
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('mcqCountLabel')}
            </label>
            <input
              type="number"
              min={0}
              max={40}
              value={mcqCount}
              onChange={(e) => setMcqCount(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('essayCountLabel')}
            </label>
            <input
              type="number"
              min={0}
              max={15}
              value={essayCount}
              onChange={(e) => setEssayCount(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('totalScoreLabel')}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              step={0.5}
              value={totalScore}
              onChange={(e) => setTotalScore(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('centerNameLabel')}
            </label>
            <input
              type="text"
              value={centerName}
              onChange={(e) => setCenterName(e.target.value)}
              placeholder={tExam('centerNamePlaceholder')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Difficulty Split */}
        <div className="rounded-xl border border-[#1E293B] bg-[#0B131E]/80 p-3.5 space-y-2">
          <p className="text-[11px] font-semibold text-slate-300">
            {tExam('difficultySplitLabel')}
          </p>
          <div className="grid gap-3 grid-cols-3">
            <div>
              <label className="block text-[10px] text-emerald-300 mb-1">
                {tExam('easyLabel')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={easyPct}
                onChange={(e) => setEasyPct(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-amber-300 mb-1">
                {tExam('mediumLabel')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={mediumPct}
                onChange={(e) => setMediumPct(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-rose-300 mb-1">
                {tExam('hardLabel')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={hardPct}
                onChange={(e) => setHardPct(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
              />
            </div>
          </div>
          {diffSum !== 100 && (
            <p className="text-xs font-medium text-rose-400">
              {tExam('difficultySumError', { sum: diffSum })}
            </p>
          )}
          {totalQuestionsRequested < 1 && (
            <p className="text-xs font-medium text-rose-400">
              {tExam('questionCountError')}
            </p>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('sourceTextLabel')}
            </label>
            <textarea
              rows={3}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder={tExam('sourceTextPlaceholder')}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tExam('customInstructionsLabel')}
            </label>
            <textarea
              rows={3}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder={tExam('customInstructionsPlaceholder')}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Optional Syllabus / Textbook Image Upload */}
        <div className="space-y-2">
          <label className="block text-[11px] font-semibold text-slate-300">
            {tExam('sourceImageLabel')}
          </label>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              handleSourceImageFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {sourceImage ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-[#0B131E] p-3">
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sourceImage.previewDataUrl}
                  alt={sourceImage.fileName}
                  className="h-16 w-16 shrink-0 rounded-lg border border-[#243244] object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-emerald-300">
                    {tExam('sourceImageReady')}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {sourceImage.fileName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSourceImage(null);
                  setImageError(null);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tExam('sourceImageRemoveBtn')}</span>
              </button>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => imageInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  imageInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingImage(true);
              }}
              onDragLeave={() => setIsDraggingImage(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingImage(false);
                handleSourceImageFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3.5 text-xs transition-colors ${
                isDraggingImage
                  ? 'border-sky-400 bg-sky-500/10 text-sky-200'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:border-sky-500/50 hover:text-white'
              }`}
            >
              <ImagePlus className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
              <span>{tExam('sourceImageDropHint')}</span>
            </div>
          )}

          {imageError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {imageError}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={!isFormValid || generating}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{generating ? tExam('generatingBtn') : tExam('generateBtn')}</span>
        </button>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </span>
          {activeDraft?.committedTargetId && (
            <Link
              href={`/${locale}/tutor/exams/${activeDraft.committedTargetId}/print`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tExam('openPrintPaperBtn')}</span>
            </Link>
          )}
        </div>
      )}

      {/* Interactive Review & Edit Workbench */}
      {activeDraft && paper && (
        <section
          ref={paperSectionRef}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-5"
        >
          {/* Compact Provider Status Bar */}
          {isFallbackPaper ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="font-semibold text-amber-100">
                {tExam('providerFallback')}:
              </span>
              <span className="text-amber-200/90">
                {tExam(`fallbackReasons.${safeFallbackReason}`)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>{tExam('providerGemini')}</span>
            </div>
          )}

          {/* Workbench Header & Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-4">
            <div>
              <h3 className="text-base font-bold text-white">
                {tExam('editorTitle')}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    hasPointsMismatch
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {tExam('totalPointsMeter', {
                    current: currentPointsSum,
                    target: paper.header.totalScore,
                  })}
                </span>
                {hasUnsavedChanges && (
                  <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                    {tExam('unsavedBadge')}
                  </span>
                )}
                {activeDraft.reviewStatus === 'APPROVED_COMMITTED' && (
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    {tExam('committedBadge')}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeDraft.reviewStatus !== 'APPROVED_COMMITTED' && (
                <>
                  <button
                    type="button"
                    disabled={saving || committing}
                    onClick={handleSaveDraft}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-white disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                    <span>
                      {saving ? tExam('savingDraftBtn') : tExam('saveDraftBtn')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={saving || committing}
                    onClick={handleCommitToBank}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {committing ? tExam('approvingBtn') : tExam('approveBankBtn')}
                    </span>
                  </button>
                </>
              )}

              {activeDraft.committedTargetId && (
                <Link
                  href={`/${locale}/tutor/exams/${activeDraft.committedTargetId}/print`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tExam('openPrintPaperBtn')}</span>
                </Link>
              )}
            </div>
          </div>

          {hasPointsMismatch && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              {tExam('totalPointsWarning', { target: paper.header.totalScore })}
            </div>
          )}

          {/* View Mode Switcher: Friendly Readable Paper vs Inline Editor */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#0B131E] p-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('PREVIEW')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === 'PREVIEW'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {locale === 'en' ? 'Readable Exam Preview' : 'Xem đề dễ đọc'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('EDIT')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === 'EDIT'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {locale === 'en' ? 'Edit Questions' : 'Chỉnh sửa từng câu'}
                </span>
              </button>
            </div>
            {viewMode === 'PREVIEW' && (
              <button
                type="button"
                onClick={() => setShowPreviewAnswers((prev) => !prev)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs font-semibold text-slate-200 hover:border-sky-500/40"
              >
                {showPreviewAnswers ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showPreviewAnswers
                    ? locale === 'en'
                      ? 'Hide Answers'
                      : 'Ẩn đáp án & lời giải'
                    : locale === 'en'
                      ? 'Show Answers & Explanations'
                      : 'Xem đáp án & lời giải'}
                </span>
              </button>
            )}
          </div>

          {viewMode === 'PREVIEW' ? (
            <div className="rounded-2xl border border-[#1E293B] bg-slate-200/90 p-3 sm:p-6">
              {/* Clean A4 PDF-like Vietnamese MOET Exam Sheet */}
              <article className="mx-auto max-w-[794px] rounded-sm border border-slate-300 bg-white px-6 py-8 sm:px-12 sm:py-10 text-slate-950 shadow-xl font-serif space-y-6">
                {/* Official 2-Column Vietnamese MOET Exam Header */}
                <header className="grid gap-4 border-b-2 border-slate-900 pb-4 sm:grid-cols-2">
                  <div className="text-center space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      {paper.header.centerName ||
                        (locale === 'en'
                          ? 'TYPUS TUTORING CENTER'
                          : 'TRUNG TÂM GIA SƯ TYPUSENGLISH')}
                    </p>
                    <div className="mx-auto h-px w-24 bg-slate-800" />
                    <p className="text-xs text-slate-700">
                      {locale === 'en' ? 'Grade:' : 'Khối lớp:'}{' '}
                      <span className="font-bold text-slate-950">
                        {paper.header.gradeLevel}
                      </span>
                    </p>
                    <p className="inline-block border border-slate-800 px-2 py-0.5 text-[11px] font-bold">
                      {locale === 'en' ? 'Exam Code: 101' : 'Mã đề: 101'}
                    </p>
                  </div>
                  <div className="text-center space-y-1">
                    <h4 className="text-base font-extrabold uppercase tracking-wide text-slate-950">
                      {paper.header.title}
                    </h4>
                    <p className="text-xs font-bold uppercase text-slate-800">
                      {locale === 'en' ? 'Subject: ' : 'Môn: '}
                      {tClasses(`subjects.${paper.header.subjectCode}`)}
                    </p>
                    <p className="text-xs italic text-slate-700">
                      {locale === 'en'
                        ? `Time allowed: ${paper.header.durationMinutes} minutes (excluding distribution time)`
                        : `Thời gian làm bài: ${paper.header.durationMinutes} phút (không kể thời gian phát đề)`}
                    </p>
                  </div>
                </header>

                {/* Official Student Info & Score Box */}
                <div className="grid grid-cols-1 border border-slate-800 text-xs sm:grid-cols-12">
                  <div className="border-b border-slate-800 p-2.5 sm:col-span-8 sm:border-b-0 sm:border-r space-y-2">
                    <p>
                      <span className="font-bold">
                        {locale === 'en' ? 'Student name: ' : 'Họ và tên học sinh: '}
                      </span>
                      <span className="inline-block w-48 border-b border-dotted border-slate-600" />
                    </p>
                    <p>
                      <span className="font-bold">
                        {locale === 'en' ? 'Class: ' : 'Lớp: '}
                      </span>
                      <span className="inline-block w-24 border-b border-dotted border-slate-600" />
                      <span className="ml-4 font-bold">
                        {locale === 'en' ? 'Date: ' : 'Ngày kiểm tra: '}
                      </span>
                      <span className="inline-block w-24 border-b border-dotted border-slate-600" />
                    </p>
                  </div>
                  <div className="p-2.5 text-center sm:col-span-4 flex flex-col justify-between">
                    <p className="font-bold uppercase text-[11px]">
                      {locale === 'en'
                        ? `Score (/${paper.header.totalScore})`
                        : `Điểm (/${paper.header.totalScore})`}
                    </p>
                    <div className="my-2 h-6" />
                    <p className="text-[10px] italic text-slate-600">
                      {locale === 'en' ? "Teacher's remarks" : 'Lời phê của giáo viên'}
                    </p>
                  </div>
                </div>

                {/* Exam Sections & Questions (Clean PDF layout) */}
                {paper.sections.map((sec) => {
                  const secQuestions = paper.questions.filter(
                    (q) => q.sectionId === sec.id,
                  );
                  if (secQuestions.length === 0) return null;
                  const isEssaySection = sec.questionType === 'WRITING';
                  return (
                    <section key={sec.id} className="space-y-3.5">
                      <div>
                        <h5 className="text-sm font-extrabold uppercase text-slate-950">
                          {sec.title}
                        </h5>
                        {sec.instructions && (
                          <p className="mt-0.5 text-xs italic text-slate-700">
                            {sec.instructions}
                          </p>
                        )}
                      </div>

                      <div className="space-y-4">
                        {secQuestions.map((q, sIdx) => {
                          const globalIdx = paper.questions.findIndex(
                            (item) => item.id === q.id,
                          );
                          const isShortOptions =
                            q.options &&
                            q.options.every((opt) => opt.text.length <= 24);
                          const questionLabel = isEssaySection
                            ? locale === 'en'
                              ? `Problem ${sIdx + 1}`
                              : `Bài ${sIdx + 1}`
                            : locale === 'en'
                              ? `Question ${globalIdx + 1}`
                              : `Câu ${globalIdx + 1}`;
                          const ptsLabel =
                            locale === 'en'
                              ? `${q.points} pts`
                              : `${String(q.points).replace('.', ',')} điểm`;

                          return (
                            <div key={q.id} className="space-y-2">
                              <div className="text-[14px] leading-relaxed text-slate-950">
                                <span className="font-bold">
                                  {questionLabel}{' '}
                                  <span className="font-normal italic text-slate-700">
                                    ({ptsLabel})
                                  </span>
                                  :{' '}
                                </span>
                                <MathText text={q.prompt} />
                              </div>

                              {q.latexExpression && (
                                <div className="py-1 text-center text-slate-950">
                                  <MathBlock expression={q.latexExpression} />
                                </div>
                              )}

                              {q.questionType === 'MCQ_SINGLE' && q.options && (
                                <div
                                  className={`grid gap-x-6 gap-y-1.5 pl-4 text-[13.5px] ${
                                    isShortOptions
                                      ? 'grid-cols-2 sm:grid-cols-4'
                                      : 'grid-cols-1 sm:grid-cols-2'
                                  }`}
                                >
                                  {q.options.map((opt, oIdx) => {
                                    const letter =
                                      OPTION_LETTERS[oIdx] ?? String(oIdx + 1);
                                    const highlight =
                                      showPreviewAnswers && opt.isCorrect;
                                    return (
                                      <div
                                        key={opt.id}
                                        className={`flex items-baseline gap-1.5 rounded px-1.5 py-0.5 ${
                                          highlight
                                            ? 'bg-emerald-100 font-bold text-emerald-950 ring-1 ring-emerald-500'
                                            : 'text-slate-900'
                                        }`}
                                      >
                                        <span className="font-bold">
                                          {letter}.
                                        </span>
                                        <MathText text={opt.text} />
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {q.questionType === 'WRITING' && (
                                <div className="space-y-4 pl-2 pt-1">
                                  <div className="h-4 border-b border-dotted border-slate-400" />
                                  <div className="h-4 border-b border-dotted border-slate-400" />
                                  <div className="h-4 border-b border-dotted border-slate-400" />
                                </div>
                              )}

                              {showPreviewAnswers && (
                                <div className="mt-2 rounded border border-emerald-300 bg-emerald-50/80 px-3 py-2 font-sans text-xs text-emerald-950 space-y-1">
                                  {q.questionType === 'WRITING' &&
                                    q.sampleAnswer && (
                                      <p>
                                        <span className="font-bold">
                                          {locale === 'en'
                                            ? 'Sample Answer: '
                                            : 'Đáp án mẫu: '}
                                        </span>
                                        <MathText text={q.sampleAnswer} />
                                      </p>
                                    )}
                                  {q.explanation && (
                                    <p>
                                      <span className="font-bold">
                                        {locale === 'en'
                                          ? 'Explanation: '
                                          : 'Hướng dẫn giải: '}
                                      </span>
                                      <MathText text={q.explanation} />
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}

                <footer className="border-t border-slate-300 pt-3 text-center text-xs italic text-slate-600">
                  {locale === 'en'
                    ? '--- END OF EXAMINATION PAPER ---'
                    : '--- HẾT ---'}
                </footer>
              </article>
            </div>
          ) : (
            <>
          {/* Editable Exam Header */}
          <div className="grid gap-3 rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tExam('headerTitleLabel')}
              </label>
              <input
                type="text"
                value={paper.header.title}
                onChange={(e) =>
                  updatePaper((prev) => ({
                    ...prev,
                    header: { ...prev.header, title: e.target.value },
                  }))
                }
                className="h-9 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tExam('headerDurationLabel')}
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={paper.header.durationMinutes}
                onChange={(e) =>
                  updatePaper((prev) => ({
                    ...prev,
                    header: {
                      ...prev.header,
                      durationMinutes: Number(e.target.value) || 45,
                    },
                  }))
                }
                className="h-9 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tExam('headerCenterLabel')}
              </label>
              <input
                type="text"
                value={paper.header.centerName ?? ''}
                onChange={(e) =>
                  updatePaper((prev) => ({
                    ...prev,
                    header: {
                      ...prev.header,
                      centerName: e.target.value || null,
                    },
                  }))
                }
                className="h-9 w-full rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
            </div>
          </div>

          {/* Question Cards */}
          <div className="space-y-4">
            {paper.questions.map((q, qIdx) => {
              const isRegenBusy = regeneratingQuestionId === q.id;
              return (
                <div
                  key={q.id}
                  draggable
                  onDragStart={() => setDragIndex(qIdx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== qIdx) {
                      reorderQuestion(dragIndex, qIdx);
                    }
                    setDragIndex(null);
                  }}
                  className="rounded-2xl border border-[#243244] bg-[#0B131E] p-4 space-y-3"
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        title={tExam('dragHint')}
                        className="inline-flex cursor-grab items-center gap-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2 py-1 text-[11px] text-slate-400"
                      >
                        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-bold text-white">
                          {tExam('questionLabel', { number: qIdx + 1 })}
                        </span>
                      </span>

                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {q.questionType === 'MCQ_SINGLE'
                          ? tExam('questionTypeMcq')
                          : tExam('questionTypeWriting')}
                      </span>

                      <select
                        value={q.difficulty}
                        onChange={(e) =>
                          updatePaper((prev) => ({
                            ...prev,
                            questions: prev.questions.map((item) =>
                              item.id === q.id
                                ? {
                                    ...item,
                                    difficulty: e.target.value as ExamPaperDifficulty,
                                  }
                                : item,
                            ),
                          }))
                        }
                        className="h-7 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2 text-[11px] text-slate-200"
                      >
                        {EXAM_PAPER_DIFFICULTIES.map((diff) => (
                          <option key={diff} value={diff}>
                            {diff === 'EASY'
                              ? tExam('difficultyEasy')
                              : diff === 'MEDIUM'
                                ? tExam('difficultyMedium')
                                : tExam('difficultyHard')}
                          </option>
                        ))}
                      </select>

                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                        <span>{tExam('pointsLabel')}:</span>
                        <input
                          type="number"
                          min={0.25}
                          max={100}
                          step={0.25}
                          value={q.points}
                          onChange={(e) =>
                            updatePaper((prev) => ({
                              ...prev,
                              questions: prev.questions.map((item) =>
                                item.id === q.id
                                  ? {
                                      ...item,
                                      points: Math.max(
                                        0.25,
                                        Number(e.target.value) || 0.25,
                                      ),
                                    }
                                  : item,
                              ),
                            }))
                          }
                          className="h-7 w-16 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2 text-xs text-white"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={qIdx === 0}
                        aria-label={tExam('moveUp')}
                        title={tExam('moveUp')}
                        onClick={() => reorderQuestion(qIdx, qIdx - 1)}
                        className="rounded-lg border border-[#1E293B] bg-[#131E2B] p-1.5 text-slate-300 hover:text-white disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={qIdx === paper.questions.length - 1}
                        aria-label={tExam('moveDown')}
                        title={tExam('moveDown')}
                        onClick={() => reorderQuestion(qIdx, qIdx + 1)}
                        className="rounded-lg border border-[#1E293B] bg-[#131E2B] p-1.5 text-slate-300 hover:text-white disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={paper.questions.length <= 1}
                        aria-label={tExam('deleteQuestion')}
                        title={tExam('deleteQuestion')}
                        onClick={() =>
                          updatePaper((prev) => ({
                            ...prev,
                            questions: prev.questions.filter(
                              (item) => item.id !== q.id,
                            ),
                          }))
                        }
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Prompt + KaTeX Live Preview */}
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {tExam('promptLabel')}
                      </label>
                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) =>
                          updatePaper((prev) => ({
                            ...prev,
                            questions: prev.questions.map((item) =>
                              item.id === q.id
                                ? { ...item, prompt: e.target.value }
                                : item,
                            ),
                          }))
                        }
                        className="w-full rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400 mb-1">
                        {tExam('previewLabel')}
                      </p>
                      <div className="min-h-[58px] rounded-xl border border-[#1E293B] bg-white p-2.5 text-xs text-slate-900">
                        <MathText text={q.prompt} />
                        {q.latexExpression && (
                          <div className="mt-1">
                            <MathBlock expression={q.latexExpression} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Standalone LaTeX expression */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {tExam('latexLabel')}
                    </label>
                    <input
                      type="text"
                      value={q.latexExpression ?? ''}
                      onChange={(e) =>
                        updatePaper((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id
                              ? {
                                  ...item,
                                  latexExpression: e.target.value || null,
                                }
                              : item,
                          ),
                        }))
                      }
                      placeholder={tExam('latexPlaceholder')}
                      className="h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-3 font-mono text-xs text-white placeholder:text-slate-500"
                    />
                  </div>

                  {/* MCQ Options */}
                  {q.questionType === 'MCQ_SINGLE' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-300">
                          {tExam('optionsLabel')}
                        </span>
                        {(q.options?.length ?? 0) < 8 && (
                          <button
                            type="button"
                            onClick={() =>
                              updatePaper((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item) => {
                                  if (item.id !== q.id) return item;
                                  const existing = item.options ?? [];
                                  const letter =
                                    OPTION_LETTERS[existing.length] ??
                                    String(existing.length + 1);
                                  const nextOpt: ExamPaperOptionDTO = {
                                    id: makeLocalId('opt'),
                                    text: tExam('optionPlaceholder', { letter }),
                                    isCorrect: existing.length === 0,
                                  };
                                  return {
                                    ...item,
                                    options: [...existing, nextOpt],
                                  };
                                }),
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{tExam('addOptionBtn')}</span>
                          </button>
                        )}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {(q.options ?? []).map((opt, oIdx) => (
                          <div
                            key={opt.id}
                            className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                              opt.isCorrect
                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                : 'border-[#1E293B] bg-[#131E2B]'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`correct-${q.id}`}
                              checked={opt.isCorrect}
                              onChange={() =>
                                updatePaper((prev) => ({
                                  ...prev,
                                  questions: prev.questions.map((item) =>
                                    item.id === q.id
                                      ? {
                                          ...item,
                                          options: (item.options ?? []).map((o) => ({
                                            ...o,
                                            isCorrect: o.id === opt.id,
                                          })),
                                        }
                                      : item,
                                  ),
                                }))
                              }
                            />
                            <span className="text-[11px] font-bold text-slate-300">
                              {OPTION_LETTERS[oIdx] ?? oIdx + 1}.
                            </span>
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) =>
                                updatePaper((prev) => ({
                                  ...prev,
                                  questions: prev.questions.map((item) =>
                                    item.id === q.id
                                      ? {
                                          ...item,
                                          options: (item.options ?? []).map((o) =>
                                            o.id === opt.id
                                              ? { ...o, text: e.target.value }
                                              : o,
                                          ),
                                        }
                                      : item,
                                  ),
                                }))
                              }
                              className="h-7 flex-1 rounded-lg bg-[#0B131E] px-2 text-xs text-white outline-none"
                            />
                            {(q.options?.length ?? 0) > 2 && (
                              <button
                                type="button"
                                aria-label={tExam('removeOptionBtn')}
                                title={tExam('removeOptionBtn')}
                                onClick={() =>
                                  updatePaper((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((item) => {
                                      if (item.id !== q.id) return item;
                                      const filtered = (item.options ?? []).filter(
                                        (o) => o.id !== opt.id,
                                      );
                                      if (
                                        filtered.length > 0 &&
                                        !filtered.some((o) => o.isCorrect)
                                      ) {
                                        filtered[0] = {
                                          ...filtered[0]!,
                                          isCorrect: true,
                                        };
                                      }
                                      return { ...item, options: filtered };
                                    }),
                                  }))
                                }
                                className="rounded p-1 text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Essay Sample Answer */}
                  {q.questionType === 'WRITING' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {tExam('sampleAnswerLabel')}
                      </label>
                      <textarea
                        rows={2}
                        value={q.sampleAnswer ?? ''}
                        onChange={(e) =>
                          updatePaper((prev) => ({
                            ...prev,
                            questions: prev.questions.map((item) =>
                              item.id === q.id
                                ? { ...item, sampleAnswer: e.target.value }
                                : item,
                            ),
                          }))
                        }
                        className="w-full rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 text-xs text-white"
                      />
                    </div>
                  )}

                  {/* Explanation */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {tExam('explanationLabel')}
                    </label>
                    <textarea
                      rows={2}
                      value={q.explanation ?? ''}
                      onChange={(e) =>
                        updatePaper((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id
                              ? { ...item, explanation: e.target.value }
                              : item,
                          ),
                        }))
                      }
                      className="w-full rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 text-xs text-white"
                    />
                  </div>

                  {/* Regenerate Single Question */}
                  {activeDraft.reviewStatus !== 'APPROVED_COMMITTED' && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#1E293B] pt-2.5">
                      <input
                        type="text"
                        value={regenHints[q.id] ?? ''}
                        onChange={(e) =>
                          setRegenHints((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder={tExam('regenerateHintPlaceholder')}
                        className="h-8 flex-1 min-w-[180px] rounded-lg border border-[#1E293B] bg-[#131E2B] px-3 text-xs text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={Boolean(regeneratingQuestionId)}
                        onClick={() => handleRegenerateQuestion(q.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        {isRegenBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isRegenBusy
                            ? tExam('regeneratingBtn')
                            : tExam('regenerateBtn')}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Manual Question Controls */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-[#1E293B] pt-4">
            <button
              type="button"
              onClick={() => handleAddManualQuestion('MCQ_SINGLE')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tExam('addMcqBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddManualQuestion('WRITING')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tExam('addEssayBtn')}</span>
            </button>
          </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
