'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Archive,
  ArrowRight,
  BellRing,
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  CLASS_STATUSES,
  CLASS_TYPES,
  SUBJECT_CODES,
  type ClassStatus,
  type ClassType,
  type SubjectCode,
  type TutorClassSummaryDTO,
} from '@/modules/classes/contracts/class-contract';
import {
  archiveClassAction,
  createClassAction,
  restoreClassAction,
  updateClassAction,
} from '@/modules/classes/actions';
import { ClassFormModal } from '@/components/tutor/class-form-modal';
import { filterTutorClasses } from '@/modules/dashboards/lib/classes-ui-helpers';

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

  const handleArchiveToggle = async (cls: TutorClassSummaryDTO) => {
    if (busyId) return;
    setBusyId(cls.id);
    setBanner(null);
    try {
      const result =
        cls.status === 'ACTIVE'
          ? await archiveClassAction(cls.id)
          : await restoreClassAction(cls.id);

      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }

      setClasses((prev) =>
        prev.map((item) => (item.id === cls.id ? result.data : item)),
      );
      setBanner({
        tone: 'success',
        text:
          cls.status === 'ACTIVE'
            ? tList('classArchivedSuccess')
            : tList('classRestoredSuccess'),
      });
      router.refresh();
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
            const displayTitle = isEn ? cls.nameEn ?? cls.name : cls.name;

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

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-1 text-[11px] font-medium text-violet-200">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {tClasses(`proficiencyLevels.${cls.proficiencyLevel}`)}
                    </span>
                    {cls.proficiencyTag && (
                      <span className="inline-flex items-center rounded-lg border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-2.5 py-1 text-[11px] font-semibold text-[#38BDF8]">
                        {cls.proficiencyTag}
                      </span>
                    )}
                  </div>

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

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#1E293B] pt-4">
                  <Link
                    href={`/${locale}/tutor/classes/${cls.id}`}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-3 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#0EA5E9]/20"
                  >
                    <span>{tList('viewDetail')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>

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
                    disabled={busyId === cls.id}
                    onClick={() => handleArchiveToggle(cls)}
                    title={
                      cls.status === 'ACTIVE'
                        ? tList('archiveAction')
                        : tList('restoreAction')
                    }
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs font-medium text-slate-300 hover:border-[#334155] hover:text-white disabled:opacity-50"
                  >
                    {cls.status === 'ACTIVE' ? (
                      <>
                        <Archive className="h-3.5 w-3.5 text-amber-300" />
                        <span className="hidden sm:inline">{tList('archiveAction')}</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                        <span className="hidden sm:inline">{tList('restoreAction')}</span>
                      </>
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {createOpen && (
        <ClassFormModal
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
        <ClassFormModal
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
    </div>
  );
}
