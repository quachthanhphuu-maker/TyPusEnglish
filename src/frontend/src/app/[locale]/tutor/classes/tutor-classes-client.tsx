'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  BellRing,
  Check,
  Copy,
  GraduationCap,
  Link2,
  Pencil,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  CLASS_STATUSES,
  CLASS_TYPES,
  SUBJECT_CODES,
  type ClassActionResult,
  type ClassStatus,
  type ClassType,
  type CreateClassInput,
  type SubjectCode,
  type TutorClassDetailDTO,
  type TutorClassSummaryDTO,
  type UpdateClassInput,
} from '@/modules/classes/contracts/class-contract';
import {
  createClassAction,
  getOrCreateClassInviteLinkAction,
  updateClassAction,
} from '@/modules/classes/actions';
import { ZaloShareButton } from '@/components/shared/zalo-share-button';
import { filterTutorClasses } from '@/modules/dashboards/lib/classes-ui-helpers';

type ZaloClassFields = {
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
};

interface TutorClassesClientProps {
  locale: 'vi' | 'en';
  initialClasses: TutorClassSummaryDTO[];
  initialSearch?: string;
  initialStatus?: ClassStatus | 'ALL';
  initialClassType?: ClassType | 'ALL';
  initialSubject?: string;
}

export function TutorClassesClient({
  locale,
  initialClasses,
  initialSearch = '',
  initialStatus = 'ALL',
  initialClassType = 'ALL',
  initialSubject = 'ALL',
}: TutorClassesClientProps) {
  const router = useRouter();
  const isEn = locale === 'en';
  const tClasses = useTranslations('classes');
  const tList = useTranslations('classes.tutorList');
  const tZalo = useTranslations('zalo');

  const [classes, setClasses] = React.useState<TutorClassSummaryDTO[]>(initialClasses);
  const [search, setSearch] = React.useState(initialSearch);
  const [statusFilter, setStatusFilter] = React.useState<ClassStatus | 'ALL'>(initialStatus);
  const [classTypeFilter, setClassTypeFilter] = React.useState<ClassType | 'ALL'>(
    initialClassType,
  );
  const [subjectFilter, setSubjectFilter] = React.useState<SubjectCode | 'ALL'>(
    SUBJECT_CODES.includes(initialSubject as SubjectCode)
      ? (initialSubject as SubjectCode)
      : 'ALL',
  );

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingClass, setEditingClass] = React.useState<TutorClassSummaryDTO | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [inviteModal, setInviteModal] = React.useState<{
    className: string;
    code: string;
    inviteUrl: string;
    zaloGroupUrl?: string | null;
  } | null>(null);
  const [copiedField, setCopiedField] = React.useState<'link' | 'code' | null>(null);
  const [banner, setBanner] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    setClasses(initialClasses);
  }, [initialClasses]);

  const filteredClasses = React.useMemo(
    () =>
      filterTutorClasses(classes, {
        status: statusFilter,
        classType: classTypeFilter,
        subjectCode: subjectFilter,
        search,
      }),
    [classes, statusFilter, classTypeFilter, subjectFilter, search],
  );

  const activeCount = classes.filter((c) => c.status === 'ACTIVE').length;
  const archivedCount = classes.filter((c) => c.status === 'ARCHIVED').length;
  const totalStudents = classes
    .filter((c) => c.status === 'ACTIVE')
    .reduce((sum, c) => sum + c.studentCount, 0);
  const totalPendingRequests = classes.reduce(
    (sum, c) => sum + c.pendingJoinRequestsCount,
    0,
  );

  const handleCopyText = async (field: 'link' | 'code', text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 2000);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleGetInviteLink = async (cls: TutorClassSummaryDTO) => {
    if (busyId) return;
    setBusyId(cls.id);
    setBanner(null);
    try {
      const result = await getOrCreateClassInviteLinkAction(cls.id);
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const inviteUrl = `${origin}/${locale}/invite?code=${encodeURIComponent(result.data.code)}`;
      const copied = await handleCopyText('link', inviteUrl);
      const clsZalo = cls as TutorClassSummaryDTO & ZaloClassFields;

      setInviteModal({
        className: cls.name,
        code: result.data.code,
        inviteUrl,
        zaloGroupUrl: clsZalo.zaloGroupUrl ?? null,
      });

      if (copied) {
        setBanner({
          tone: 'success',
          text: isEn
            ? `Invite link copied! Code: ${result.data.code}`
            : `Đã sao chép link mời! Mã lớp: ${result.data.code}`,
        });
      }
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">
            {tList('pageLabel')}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {tList('pageTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">{tList('pageSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0284C7]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{tList('createClassBtn')}</span>
        </button>
      </header>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-xs font-medium text-slate-400">{tList('statsActive')}</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-300">
            {activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-xs font-medium text-slate-400">{tList('statsArchived')}</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-300">
            {archivedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-xs font-medium text-slate-400">{tList('statsStudents')}</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#38BDF8]">
            {totalStudents}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-xs font-medium text-slate-400">{tList('statsPendingRequests')}</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-300">
            {totalPendingRequests}
          </p>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tList('searchPlaceholder')}
              aria-label={tList('searchPlaceholder')}
              className="h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClassStatus | 'ALL')}
            aria-label={tList('allStatuses')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tList('allStatuses')}</option>
            {CLASS_STATUSES.map((status) => (
              <option key={status} value={status}>
                {tClasses(`statuses.${status}`)}
              </option>
            ))}
          </select>

          <select
            value={classTypeFilter}
            onChange={(e) => setClassTypeFilter(e.target.value as ClassType | 'ALL')}
            aria-label={tList('allTypes')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tList('allTypes')}</option>
            {CLASS_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {tClasses(`classTypes.${ct}`)}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as SubjectCode | 'ALL')}
            aria-label={tList('allSubjects')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tList('allSubjects')}</option>
            {SUBJECT_CODES.map((code) => (
              <option key={code} value={code}>
                {tClasses(`subjects.${code}`)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {filteredClasses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-10 text-center">
          <GraduationCap className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-white">{tList('emptyTitle')}</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            {tList('emptyDescription')}
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
          >
            <Plus className="h-4 w-4" />
            <span>{tList('createClassBtn')}</span>
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredClasses.map((cls) => {
            const subjectLabel =
              cls.subjectCode === 'OTHER' && cls.customSubjectLabel
                ? cls.customSubjectLabel
                : tClasses(`subjects.${cls.subjectCode}`);
            const displayTitle = cls.name;

            return (
              <li
                key={cls.id}
                className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 transition-colors hover:border-[#334155]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        cls.status === 'ACTIVE'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {tClasses(`statuses.${cls.status}`)}
                    </span>

                    <span className="rounded-full border border-[#243244] bg-[#0B131E] px-2.5 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
                      {tClasses(`classTypes.${cls.classType}`)}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-extrabold text-white">{displayTitle}</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {subjectLabel} · {cls.gradeLevel}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {tList('capacityLabel', {
                        current: cls.studentCount,
                        max: cls.maxStudents,
                      })}
                    </span>

                    {cls.pendingJoinRequestsCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        <BellRing className="h-3 w-3" aria-hidden="true" />
                        {tList('pendingRequestsBadge', {
                          count: cls.pendingJoinRequestsCount,
                        })}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#1E293B] pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingClass(cls)}
                    title={tList('editAction')}
                    aria-label={`${tList('editAction')} ${displayTitle}`}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs font-medium text-slate-300 hover:border-[#334155] hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{tList('editAction')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === cls.id || cls.status !== 'ACTIVE'}
                    onClick={() => handleGetInviteLink(cls)}
                    title={isEn ? 'Get invite link / code' : 'Lấy link / mã mời'}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs font-medium text-slate-300 hover:border-[#334155] hover:text-white disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                    <span className="hidden sm:inline">
                      {isEn ? 'Invite link' : 'Lấy link / mã mời'}
                    </span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {createOpen && (
        <ClassWithZaloFormModal
          mode="create"
          onClose={() => setCreateOpen(false)}
          onSubmitCreate={createClassAction}
          onSuccess={(created) => {
            setClasses((prev) => [created, ...prev]);
            setCreateOpen(false);
            setBanner({ tone: 'success', text: tList('classCreatedSuccess') });
            router.refresh();
          }}
        />
      )}

      {editingClass && (
        <ClassWithZaloFormModal
          mode="edit"
          initialClass={editingClass}
          onClose={() => setEditingClass(null)}
          onSubmitUpdate={updateClassAction}
          onSuccess={(updated) => {
            setClasses((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
            setEditingClass(null);
            setBanner({ tone: 'success', text: tList('classUpdatedSuccess') });
            router.refresh();
          }}
        />
      )}
      {inviteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-base font-extrabold text-white">
                {isEn ? 'Class Invite Link & Code' : 'Link & Mã mời lớp học'}
              </h2>
              <button
                type="button"
                onClick={() => setInviteModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">{inviteModal.className}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Invite Link' : 'Đường dẫn mời'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteModal.inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-10 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText('link', inviteModal.inviteUrl)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3 text-xs font-bold text-white hover:bg-[#0284C7]"
                  >
                    {copiedField === 'link' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{isEn ? 'Copy' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Class Code' : 'Mã lớp'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteModal.code}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-10 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 font-mono text-sm tracking-wider text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText('code', inviteModal.code)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    {copiedField === 'code' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{isEn ? 'Copy' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
              <div className="pt-1">
                <ZaloShareButton
                  className="w-full"
                  zaloUrl={inviteModal.zaloGroupUrl}
                  label={tZalo('sendClassCode')}
                  copiedLabel={tZalo('copiedHint')}
                  message={
                    isEn
                      ? `[TyPusEnglish] Join class "${inviteModal.className}"\nClass code: ${inviteModal.code}\nInvite link: ${inviteModal.inviteUrl}`
                      : `[TyPusEnglish] Mời tham gia lớp "${inviteModal.className}"\nMã lớp: ${inviteModal.code}\nLink tham gia: ${inviteModal.inviteUrl}`
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ClassWithZaloFormModal({
  mode,
  initialClass,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
  onSuccess,
}: {
  mode: 'create' | 'edit';
  initialClass?: (TutorClassSummaryDTO & ZaloClassFields) | null;
  onClose: () => void;
  onSubmitCreate?: (
    input: CreateClassInput & ZaloClassFields,
  ) => Promise<ClassActionResult<TutorClassDetailDTO>>;
  onSubmitUpdate?: (
    classId: string,
    input: UpdateClassInput & ZaloClassFields,
  ) => Promise<ClassActionResult<TutorClassDetailDTO>>;
  onSuccess: (updated: TutorClassDetailDTO) => void;
}) {
  const tClasses = useTranslations('classes');
  const tList = useTranslations('classes.tutorList');
  const tForm = useTranslations('classes.tutorList.form');

  const [name, setName] = React.useState(initialClass?.name ?? '');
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

  const [busy, setBusy] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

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

    const payload: CreateClassInput = {
      name: name.trim(),
      subjectCode,
      customSubjectLabel:
        subjectCode === 'OTHER' ? customSubjectLabel.trim() || null : null,
      gradeLevel: gradeLevel.trim(),
      classType,
      maxStudents: classType === 'ONE_TO_ONE' ? 1 : Number(maxStudents) || 8,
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
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-4">
          <h2 id="class-form-modal-title" className="text-lg font-extrabold text-white">
            {mode === 'create' ? tList('createModalTitle') : tList('editModalTitle')}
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
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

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
            </div>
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
