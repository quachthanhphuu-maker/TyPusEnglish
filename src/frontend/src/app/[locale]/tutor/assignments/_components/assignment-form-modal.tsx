'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  Paperclip,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type {
  AssessmentErrorCode,
  AssignmentTargetScope,
  ExamSummaryDTO,
  LateSubmissionPolicy,
  TutorAssignmentDetailDTO,
  TutorAssignmentSummaryDTO,
  UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';
import { QUESTION_TYPES } from '@/modules/assessments/contracts/assessment-contract';
import type { QuestionType } from '@/modules/assessments/contracts/assessment-contract';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  createAssignmentAction,
  updateAssignmentAction,
} from '@/modules/assessments/actions';
import {
  KNOWN_ASSESSMENT_ERRORS,
  createDefaultQuestion,
  fromAuthorQuestionDTO,
} from '../../assessments/_components/assessment-helpers';
import { QuestionAuthorCard } from '../../assessments/_components/question-author-card';

export interface ClassRosterCandidate {
  studentProfileId: string;
  displayName: string;
}

interface AssignmentFormModalProps {
  classes: TutorClassSummaryDTO[];
  exams: ExamSummaryDTO[];
  materials: MaterialSummaryDTO[];
  studentsByClassId?: Record<string, ClassRosterCandidate[]>;
  fixedClassId?: string;
  initialExamId?: string;
  editingAssignment?: TutorAssignmentDetailDTO | null;
  onSaved: (assignment: TutorAssignmentSummaryDTO) => void;
  onClose: () => void;
}

function toLocalInputValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function defaultDueAtInputValue(): string {
  const d = new Date(Date.now() + 7 * 86_400_000);
  return toLocalInputValue(d.toISOString());
}

export function AssignmentFormModal({
  classes,
  exams,
  materials,
  studentsByClassId = {},
  fixedClassId,
  initialExamId,
  editingAssignment,
  onSaved,
  onClose,
}: AssignmentFormModalProps) {
  const t = useTranslations('assessments');
  const tForm = useTranslations('assessments.assignments.form');

  const initialClass =
    editingAssignment?.classId ?? fixedClassId ?? classes[0]?.id ?? '';
  const [classId, setClassId] = React.useState(initialClass);
  const [title, setTitle] = React.useState(editingAssignment?.title ?? '');
  const [instructions, setInstructions] = React.useState(
    editingAssignment?.instructions ?? '',
  );

  const [sourceMode, setSourceMode] = React.useState<'EXAM' | 'CUSTOM'>(
    editingAssignment?.sourceExamId || initialExamId || !editingAssignment
      ? editingAssignment && !editingAssignment.sourceExamId
        ? 'CUSTOM'
        : 'EXAM'
      : 'CUSTOM',
  );
  const [sourceExamId, setSourceExamId] = React.useState(
    editingAssignment?.sourceExamId ?? initialExamId ?? exams[0]?.id ?? '',
  );
  const [customQuestions, setCustomQuestions] = React.useState<UpsertExamQuestionInput[]>(
    () =>
      editingAssignment && !editingAssignment.sourceExamId
        ? editingAssignment.questions.map(fromAuthorQuestionDTO)
        : [createDefaultQuestion('MCQ_SINGLE', 0)],
  );
  const [addQuestionType, setAddQuestionType] =
    React.useState<QuestionType>('MCQ_SINGLE');

  const [targetScope, setTargetScope] = React.useState<AssignmentTargetScope>(
    editingAssignment?.targetScope ?? 'CLASS',
  );
  const [targetStudentProfileIds, setTargetStudentProfileIds] = React.useState<string[]>(
    editingAssignment?.targetStudentProfileIds ?? [],
  );
  const [classRosterCache, setClassRosterCache] =
    React.useState<Record<string, ClassRosterCandidate[]>>(studentsByClassId);

  const [openAt, setOpenAt] = React.useState(
    toLocalInputValue(editingAssignment?.openAt),
  );
  const [dueAt, setDueAt] = React.useState(
    editingAssignment ? toLocalInputValue(editingAssignment.dueAt) : defaultDueAtInputValue(),
  );
  const [scheduledPublishAt, setScheduledPublishAt] = React.useState(
    toLocalInputValue(editingAssignment?.scheduledPublishAt),
  );
  const [publishNow, setPublishNow] = React.useState(false);
  const [latePolicy, setLatePolicy] = React.useState<LateSubmissionPolicy>(
    editingAssignment?.latePolicy ?? 'ALLOW_LATE',
  );
  const [allowResubmission, setAllowResubmission] = React.useState(
    editingAssignment?.allowResubmission ?? true,
  );
  const [maxPointsOverride, setMaxPointsOverride] = React.useState(
    editingAssignment ? String(editingAssignment.totalPoints) : '',
  );

  const [attachedMaterialIds, setAttachedMaterialIds] = React.useState<string[]>(
    editingAssignment?.attachedMaterials.map((m) => m.materialId) ?? [],
  );
  const [uploadedAttachments, setUploadedAttachments] = React.useState<AttachmentDTO[]>(
    editingAssignment?.attachments ?? [],
  );
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const audioMaterials = React.useMemo(
    () => materials.filter((m) => m.materialType === 'AUDIO'),
    [materials],
  );

  // Load enrolled roster when tutor selects INDIVIDUAL_STUDENTS for a class not yet cached
  React.useEffect(() => {
    if (targetScope !== 'INDIVIDUAL_STUDENTS' || !classId || classRosterCache[classId]) {
      return;
    }
    let cancelled = false;
    fetch(`/api/v1/tutor/classes/${classId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload) return;
        const detail = payload?.data ?? payload;
        const members = Array.isArray(detail?.members) ? detail.members : [];
        const mapped: ClassRosterCandidate[] = members
          .filter((m: { status?: string }) => !m.status || m.status === 'ACTIVE')
          .map(
            (m: {
              studentProfileId: string;
              displayName?: string;
              fullName?: string;
            }) => ({
              studentProfileId: m.studentProfileId,
              displayName: m.displayName || m.fullName || m.studentProfileId,
            }),
          );
        setClassRosterCache((prev) => ({ ...prev, [classId]: mapped }));
      })
      .catch(() => {
        // ignore in offline/unit-test environments
      });
    return () => {
      cancelled = true;
    };
  }, [targetScope, classId, classRosterCache]);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as AssessmentErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('scope', 'ASSIGNMENT_DRAFT');
      const res = await fetch('/api/v1/assessments/attachments/upload', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => null)) as
        | { success?: boolean; errorCode?: string; data?: AttachmentDTO }
        | null;

      if (!res.ok || payload?.success === false || !payload?.data) {
        setErrorMsg(translateErr(payload?.errorCode));
        return;
      }
      setUploadedAttachments((prev) => [...prev, payload.data!]);
    } catch {
      setErrorMsg(t('errors.INTERNAL_ERROR'));
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !classId || !dueAt || busy) {
      setErrorMsg(t('errors.VALIDATION_ERROR'));
      return;
    }

    setBusy(true);
    setErrorMsg(null);

    const parsedDueAt = new Date(dueAt).toISOString();
    const parsedOpenAt = openAt ? new Date(openAt).toISOString() : null;
    const parsedScheduled = scheduledPublishAt
      ? new Date(scheduledPublishAt).toISOString()
      : null;

    const attachmentIds = uploadedAttachments.map((a) => a.id);

    try {
      if (editingAssignment) {
        const res = await updateAssignmentAction(editingAssignment.id, {
          title: title.trim(),
          instructions: instructions.trim() || null,
          sourceExamId: sourceMode === 'EXAM' ? sourceExamId || null : null,
          customQuestions:
            sourceMode === 'CUSTOM'
              ? customQuestions.map((q, idx) => ({ ...q, position: idx }))
              : undefined,
          targetScope,
          targetStudentProfileIds:
            targetScope === 'INDIVIDUAL_STUDENTS' ? targetStudentProfileIds : [],
          openAt: parsedOpenAt,
          dueAt: parsedDueAt,
          scheduledPublishAt: parsedScheduled,
          latePolicy,
          allowResubmission,
          maxPointsOverride: maxPointsOverride ? Number(maxPointsOverride) : null,
          attachmentIds,
          attachedMaterialIds,
        });
        if (res.success) {
          onSaved(res.data);
        } else {
          setErrorMsg(translateErr(res.errorCode));
        }
      } else {
        const res = await createAssignmentAction({
          classId,
          title: title.trim(),
          instructions: instructions.trim() || null,
          sourceExamId: sourceMode === 'EXAM' ? sourceExamId || null : null,
          customQuestions:
            sourceMode === 'CUSTOM'
              ? customQuestions.map((q, idx) => ({ ...q, position: idx }))
              : undefined,
          targetScope,
          targetStudentProfileIds:
            targetScope === 'INDIVIDUAL_STUDENTS' ? targetStudentProfileIds : undefined,
          openAt: parsedOpenAt,
          dueAt: parsedDueAt,
          scheduledPublishAt: parsedScheduled,
          publishNow,
          latePolicy,
          allowResubmission,
          maxPointsOverride: maxPointsOverride ? Number(maxPointsOverride) : null,
          attachmentIds,
          attachedMaterialIds,
        });
        if (res.success) {
          onSaved(res.data);
        } else {
          setErrorMsg(translateErr(res.errorCode));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const candidates = classRosterCache[classId] ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
          <h2 className="text-base font-bold text-white">
            {editingAssignment ? tForm('editTitle') : tForm('createTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold text-slate-300">{tForm('classLabel')}</label>
              <select
                disabled={Boolean(fixedClassId || editingAssignment)}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9] disabled:opacity-60"
              >
                {classes.length === 0 ? (
                  <option value="">{tForm('selectClassPlaceholder')}</option>
                ) : (
                  classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-300">{tForm('titleLabel')}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tForm('titlePlaceholder')}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-300">
              {tForm('instructionsLabel')}
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={tForm('instructionsPlaceholder')}
              className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>

          {/* Question Source: Exam vs Custom Inline */}
          <div className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3">
            <label className="font-semibold text-slate-300">{tForm('sourceModeLabel')}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSourceMode('EXAM')}
                className={`rounded-xl border py-2 font-semibold ${
                  sourceMode === 'EXAM'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                {tForm('sourceExamOption')}
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('CUSTOM')}
                className={`rounded-xl border py-2 font-semibold ${
                  sourceMode === 'CUSTOM'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                {tForm('sourceCustomOption')}
              </button>
            </div>

            {sourceMode === 'EXAM' ? (
              <div>
                <label className="font-semibold text-slate-300">
                  {tForm('selectExamLabel')}
                </label>
                <select
                  value={sourceExamId}
                  onChange={(e) => setSourceExamId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                >
                  <option value="">{tForm('noExamSelected')}</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.questionCount} q · {ex.totalPoints} pts)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={addQuestionType}
                    onChange={(e) => setAddQuestionType(e.target.value as QuestionType)}
                    className="h-8 rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  >
                    {QUESTION_TYPES.map((qt) => (
                      <option key={qt} value={qt}>
                        {t(`questionTypes.${qt}`)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomQuestions((prev) => [
                        ...prev,
                        createDefaultQuestion(addQuestionType, prev.length),
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('exams.builder.addQuestionBtn')}</span>
                  </button>
                </div>

                {customQuestions.map((q, idx) => (
                  <QuestionAuthorCard
                    key={idx}
                    index={idx}
                    totalCount={customQuestions.length}
                    question={q}
                    audioMaterials={audioMaterials}
                    onChange={(next) =>
                      setCustomQuestions((prev) =>
                        prev.map((item, i) => (i === idx ? next : item)),
                      )
                    }
                    onMove={(dir) => {
                      const target = dir === 'up' ? idx - 1 : idx + 1;
                      if (target < 0 || target >= customQuestions.length) return;
                      setCustomQuestions((prev) => {
                        const copy = [...prev];
                        const tmp = copy[idx];
                        copy[idx] = copy[target];
                        copy[target] = tmp;
                        return copy.map((item, p) => ({ ...item, position: p }));
                      });
                    }}
                    onRemove={() =>
                      setCustomQuestions((prev) =>
                        prev
                          .filter((_, i) => i !== idx)
                          .map((item, p) => ({ ...item, position: p })),
                      )
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {/* Target Scope */}
          <div className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3">
            <label className="font-semibold text-slate-300">
              {tForm('targetScopeLabel')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['CLASS', 'INDIVIDUAL_STUDENTS'] as AssignmentTargetScope[]).map(
                (scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setTargetScope(scope)}
                    className={`rounded-xl border py-2 font-semibold ${
                      targetScope === scope
                        ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                        : 'border-[#243244] bg-[#0B131E] text-slate-400'
                    }`}
                  >
                    {t(`targetScopes.${scope}`)}
                  </button>
                ),
              )}
            </div>

            {targetScope === 'INDIVIDUAL_STUDENTS' && (
              <div className="space-y-2 pt-1">
                <p className="text-slate-400">
                  {tForm('selectStudentsLabel', {
                    count: targetStudentProfileIds.length,
                  })}
                </p>
                {candidates.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#243244] p-3 text-slate-400">
                    {tForm('noClassStudents')}
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 max-h-36 overflow-y-auto">
                    {candidates.map((stu) => {
                      const checked = targetStudentProfileIds.includes(
                        stu.studentProfileId,
                      );
                      return (
                        <label
                          key={stu.studentProfileId}
                          className="flex items-center gap-2 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1.5 text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTargetStudentProfileIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== stu.studentProfileId)
                                  : [...prev, stu.studentProfileId],
                              )
                            }
                          />
                          <span className="truncate">{stu.displayName}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Schedule, Deadline & Policies */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="font-semibold text-slate-300">{tForm('openAtLabel')}</label>
              <input
                type="datetime-local"
                value={openAt}
                onChange={(e) => setOpenAt(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-300">{tForm('dueAtLabel')}</label>
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-300">
                {tForm('scheduledPublishLabel')}
              </label>
              <input
                type="datetime-local"
                value={scheduledPublishAt}
                onChange={(e) => setScheduledPublishAt(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 items-center">
            <div>
              <label className="font-semibold text-slate-300">
                {tForm('latePolicyLabel')}
              </label>
              <select
                value={latePolicy}
                onChange={(e) =>
                  setLatePolicy(e.target.value as LateSubmissionPolicy)
                }
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              >
                <option value="ALLOW_LATE">{t('latePolicies.ALLOW_LATE')}</option>
                <option value="REJECT_LATE">{t('latePolicies.REJECT_LATE')}</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-300">
                {tForm('maxPointsOverrideLabel')}
              </label>
              <input
                type="number"
                min={1}
                value={maxPointsOverride}
                onChange={(e) => setMaxPointsOverride(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <div className="space-y-1.5 pt-4">
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowResubmission}
                  onChange={(e) => setAllowResubmission(e.target.checked)}
                />
                <span>{tForm('allowResubmissionLabel')}</span>
              </label>
              {!editingAssignment && (
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishNow}
                    onChange={(e) => setPublishNow(e.target.checked)}
                  />
                  <span>{tForm('publishNowLabel')}</span>
                </label>
              )}
            </div>
          </div>

          {/* Materials & File Attachments (03-012 & 04-018) */}
          <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-[#1E293B] bg-[#131E2B] p-4">
            <div className="space-y-2">
              <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-sky-400" />
                <span>
                  {tForm('attachMaterialsLabel', {
                    count: attachedMaterialIds.length,
                  })}
                </span>
              </span>
              <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                {materials.map((mat) => {
                  const checked = attachedMaterialIds.includes(mat.id);
                  return (
                    <label
                      key={mat.id}
                      className="flex items-center gap-2 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1.5 text-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAttachedMaterialIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== mat.id)
                              : [...prev, mat.id],
                          )
                        }
                      />
                      <span className="truncate">{mat.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                <UploadCloud className="h-3.5 w-3.5 text-sky-400" />
                <span>{tForm('uploadFilesLabel')}</span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/10 px-3 py-2 font-semibold text-sky-300 hover:bg-sky-500/20">
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                  onChange={handleUploadAttachment}
                  className="sr-only"
                />
                <span>
                  {uploadingFile ? tForm('uploadingFile') : tForm('uploadFilesBtn')}
                </span>
              </label>

              {uploadedAttachments.length > 0 && (
                <ul className="space-y-1">
                  {uploadedAttachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between rounded-lg bg-[#0B131E] px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      <span className="truncate">{att.fileName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedAttachments((prev) =>
                            prev.filter((a) => a.id !== att.id),
                          )
                        }
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#1E293B] px-4 py-2 text-slate-300 hover:text-white"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || uploadingFile}
              className="rounded-xl bg-[#0EA5E9] px-5 py-2 font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              {busy
                ? t('common.saving')
                : editingAssignment
                  ? tForm('submitUpdate')
                  : tForm('submitCreate')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
