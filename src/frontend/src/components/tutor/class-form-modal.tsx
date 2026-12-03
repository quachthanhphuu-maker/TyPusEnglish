'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import {
  CLASS_TYPES,
  PROFICIENCY_LEVELS,
  SUBJECT_CODES,
  type ClassActionResult,
  type ClassType,
  type CreateClassInput,
  type ProficiencyLevel,
  type SubjectCode,
  type TutorClassDetailDTO,
  type TutorClassSummaryDTO,
  type UpdateClassInput,
} from '@/modules/classes/contracts/class-contract';
import { COMMON_TIMEZONES } from '@/modules/dashboards/lib/classes-ui-helpers';

interface ClassFormModalProps {
  mode: 'create' | 'edit';
  initialClass?: (TutorClassSummaryDTO & { description?: string | null }) | null;
  onClose: () => void;
  onSubmitCreate?: (input: CreateClassInput) => Promise<ClassActionResult<TutorClassDetailDTO>>;
  onSubmitUpdate?: (
    classId: string,
    input: UpdateClassInput,
  ) => Promise<ClassActionResult<TutorClassDetailDTO>>;
  onSuccess: (updated: TutorClassDetailDTO) => void;
}

export function ClassFormModal({
  mode,
  initialClass,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
  onSuccess,
}: ClassFormModalProps) {
  const tClasses = useTranslations('classes');
  const tList = useTranslations('classes.tutorList');
  const tForm = useTranslations('classes.tutorList.form');

  const [name, setName] = React.useState(initialClass?.name ?? '');
  const [nameEn, setNameEn] = React.useState(initialClass?.nameEn ?? '');
  const [subjectCode, setSubjectCode] = React.useState<SubjectCode>(
    initialClass?.subjectCode ?? 'ENGLISH',
  );
  const [customSubjectLabel, setCustomSubjectLabel] = React.useState(
    initialClass?.customSubjectLabel ?? '',
  );
  const [gradeLevel, setGradeLevel] = React.useState(initialClass?.gradeLevel ?? '');
  const [classType, setClassType] = React.useState<ClassType>(
    initialClass?.classType ?? 'SMALL_GROUP',
  );
  const [maxStudents, setMaxStudents] = React.useState<number>(
    initialClass?.classType === 'ONE_TO_ONE'
      ? 1
      : initialClass?.maxStudents && initialClass.maxStudents > 1
        ? initialClass.maxStudents
        : 8,
  );
  const [proficiencyLevel, setProficiencyLevel] = React.useState<ProficiencyLevel>(
    initialClass?.proficiencyLevel ?? 'UNSPECIFIED',
  );
  const [proficiencyTag, setProficiencyTag] = React.useState(
    initialClass?.proficiencyTag ?? '',
  );
  const [timezone, setTimezone] = React.useState(
    initialClass?.timezone ?? 'Asia/Ho_Chi_Minh',
  );
  const [description, setDescription] = React.useState(
    initialClass?.description ?? '',
  );

  const [busy, setBusy] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<string, string>>>({});

  const handleClassTypeChange = (nextType: ClassType) => {
    setClassType(nextType);
    if (nextType === 'ONE_TO_ONE') {
      setMaxStudents(1);
    } else if (maxStudents <= 1) {
      setMaxStudents(8);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    setFieldErrors({});

    const payload: CreateClassInput = {
      name: name.trim(),
      nameEn: nameEn.trim() || null,
      subjectCode,
      customSubjectLabel: subjectCode === 'OTHER' ? customSubjectLabel.trim() || null : null,
      gradeLevel: gradeLevel.trim(),
      proficiencyLevel,
      proficiencyTag: proficiencyTag.trim() || null,
      classType,
      maxStudents: classType === 'ONE_TO_ONE' ? 1 : Number(maxStudents) || 8,
      timezone,
      description: description.trim() || null,
    };

    try {
      const result =
        mode === 'create'
          ? await onSubmitCreate?.(payload)
          : initialClass
            ? await onSubmitUpdate?.(initialClass.id, payload)
            : undefined;

      if (!result) return;

      if (!result.success) {
        setErrorMessage(tClasses(`errors.${result.errorCode}`));
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      onSuccess(result.data);
    } catch {
      setErrorMessage(tClasses('errors.INTERNAL_ERROR'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-4">
          <h2 id="class-form-modal-title" className="text-lg font-extrabold text-white">
            {mode === 'create' ? tList('createClassTitle') : tList('editClassTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tForm('cancel')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('nameLabel')} *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tForm('namePlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-[11px] text-rose-300">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('nameEnLabel')}
              </label>
              <input
                type="text"
                maxLength={120}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder={tForm('nameEnPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('subjectLabel')} *
              </label>
              <select
                value={subjectCode}
                onChange={(e) => setSubjectCode(e.target.value as SubjectCode)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
              >
                {SUBJECT_CODES.map((code) => (
                  <option key={code} value={code}>
                    {tClasses(`subjects.${code}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('gradeLevelLabel')} *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder={tForm('gradeLevelPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
              {fieldErrors.gradeLevel && (
                <p className="mt-1 text-[11px] text-rose-300">{fieldErrors.gradeLevel}</p>
              )}
            </div>
          </div>

          {subjectCode === 'OTHER' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('customSubjectLabel')} *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={customSubjectLabel}
                onChange={(e) => setCustomSubjectLabel(e.target.value)}
                placeholder={tForm('customSubjectPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('classTypeLabel')} *
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {CLASS_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleClassTypeChange(type)}
                    className={`h-10 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      classType === type
                        ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#38BDF8]'
                        : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                    }`}
                  >
                    {tClasses(`classTypes.${type}`)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('maxStudentsLabel')}
              </label>
              {classType === 'ONE_TO_ONE' ? (
                <p className="mt-1.5 flex h-10 items-center rounded-xl border border-[#1E293B] bg-[#0B131E]/60 px-3 text-xs text-slate-400">
                  {tForm('oneToOneMaxHint')}
                </p>
              ) : (
                <input
                  type="number"
                  min={2}
                  max={50}
                  value={maxStudents}
                  onChange={(e) => setMaxStudents(Number(e.target.value))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                />
              )}
              {fieldErrors.maxStudents && (
                <p className="mt-1 text-[11px] text-rose-300">{fieldErrors.maxStudents}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('proficiencyLevelLabel')}
              </label>
              <select
                value={proficiencyLevel}
                onChange={(e) => setProficiencyLevel(e.target.value as ProficiencyLevel)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
              >
                {PROFICIENCY_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {tClasses(`proficiencyLevels.${lvl}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tForm('proficiencyTagLabel')}
              </label>
              <input
                type="text"
                maxLength={40}
                value={proficiencyTag}
                onChange={(e) => setProficiencyTag(e.target.value)}
                placeholder={tForm('proficiencyTagPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              {tForm('timezoneLabel')}
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              {tForm('descriptionLabel')}
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tForm('descriptionPlaceholder')}
              className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#1E293B] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-4 text-xs font-semibold text-slate-300 hover:text-white"
            >
              {tForm('cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-10 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0284C7] disabled:opacity-50"
            >
              {mode === 'create' ? tForm('submitCreate') : tForm('submitUpdate')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
