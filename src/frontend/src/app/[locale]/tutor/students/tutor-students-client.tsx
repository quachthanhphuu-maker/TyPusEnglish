'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Archive,
  BookOpen,
  GraduationCap,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  PROFICIENCY_LEVELS,
  STUDENT_PROFILE_STATUSES,
  type ProficiencyLevel,
  type StudentProfileStatus,
  type TutorClassSummaryDTO,
  type TutorStudentProfileDTO,
  type TutorStudentProfileDetailDTO,
} from '@/modules/classes/contracts/class-contract';
import {
  createStudentProfileAction,
  updateStudentProfileAction,
} from '@/modules/classes/actions';
import { filterTutorStudents } from '@/modules/dashboards/lib/classes-ui-helpers';

interface TutorStudentsClientProps {
  locale: 'vi' | 'en';
  initialStudents: TutorStudentProfileDTO[];
  activeClasses: TutorClassSummaryDTO[];
  selectedProfile: TutorStudentProfileDetailDTO | null;
  initialSearch?: string;
  initialStatus?: StudentProfileStatus | 'ALL';
}

export function TutorStudentsClient({
  locale,
  initialStudents,
  activeClasses,
  selectedProfile: selectedProfileProp,
  initialSearch = '',
  initialStatus = 'ALL',
}: TutorStudentsClientProps) {
  const router = useRouter();
  const isEn = locale === 'en';
  const tClasses = useTranslations('classes');
  const tStudents = useTranslations('classes.tutorStudents');
  const tDetail = useTranslations('classes.tutorDetail');
  const tEnroll = useTranslations('classes.tutorDetail.enrollModal');

  const [students, setStudents] = React.useState<TutorStudentProfileDTO[]>(initialStudents);
  const [search, setSearch] = React.useState(initialSearch);
  const [statusFilter, setStatusFilter] = React.useState<StudentProfileStatus | 'ALL'>(
    initialStatus,
  );
  const [accountFilter, setAccountFilter] = React.useState<'ALL' | 'LINKED' | 'MANUAL'>(
    'ALL',
  );
  const [proficiencyFilter, setProficiencyFilter] = React.useState<
    ProficiencyLevel | 'ALL'
  >('ALL');

  const [createOpen, setCreateOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Create form state
  const [newFullName, setNewFullName] = React.useState('');
  const [newDisplayName, setNewDisplayName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPhone, setNewPhone] = React.useState('');
  const [newGrade, setNewGrade] = React.useState('');
  const [newProficiency, setNewProficiency] =
    React.useState<ProficiencyLevel>('UNSPECIFIED');
  const [newProficiencyTag, setNewProficiencyTag] = React.useState('');
  const [newLearningGoals, setNewLearningGoals] = React.useState('');
  const [newTutorNotes, setNewTutorNotes] = React.useState('');
  const [newInitialClassId, setNewInitialClassId] = React.useState('');

  // Selected profile edit state
  const [activeProfile, setActiveProfile] =
    React.useState<TutorStudentProfileDetailDTO | null>(selectedProfileProp);
  const [editFullName, setEditFullName] = React.useState(
    selectedProfileProp?.fullName ?? '',
  );
  const [editDisplayName, setEditDisplayName] = React.useState(
    selectedProfileProp?.displayName ?? '',
  );
  const [editEmail, setEditEmail] = React.useState(
    selectedProfileProp?.contactEmail ?? '',
  );
  const [editPhone, setEditPhone] = React.useState(
    selectedProfileProp?.contactPhone ?? '',
  );
  const [editGrade, setEditGrade] = React.useState(
    selectedProfileProp?.gradeLevel ?? '',
  );
  const [editProficiency, setEditProficiency] = React.useState<ProficiencyLevel>(
    selectedProfileProp?.proficiencyLevel ?? 'UNSPECIFIED',
  );
  const [editProficiencyTag, setEditProficiencyTag] = React.useState(
    selectedProfileProp?.proficiencyTag ?? '',
  );
  const [editLearningGoals, setEditLearningGoals] = React.useState(
    selectedProfileProp?.learningGoals ?? '',
  );
  const [editTutorNotes, setEditTutorNotes] = React.useState(
    selectedProfileProp?.tutorNotes ?? '',
  );

  React.useEffect(() => {
    setStudents(initialStudents);
  }, [initialStudents]);

  React.useEffect(() => {
    setActiveProfile(selectedProfileProp);
    if (selectedProfileProp) {
      setEditFullName(selectedProfileProp.fullName);
      setEditDisplayName(selectedProfileProp.displayName ?? '');
      setEditEmail(selectedProfileProp.contactEmail ?? '');
      setEditPhone(selectedProfileProp.contactPhone ?? '');
      setEditGrade(selectedProfileProp.gradeLevel ?? '');
      setEditProficiency(selectedProfileProp.proficiencyLevel);
      setEditProficiencyTag(selectedProfileProp.proficiencyTag ?? '');
      setEditLearningGoals(selectedProfileProp.learningGoals ?? '');
      setEditTutorNotes(selectedProfileProp.tutorNotes ?? '');
    }
  }, [selectedProfileProp]);

  const filteredStudents = React.useMemo(
    () =>
      filterTutorStudents(students, {
        status: statusFilter,
        accountState: accountFilter,
        proficiencyLevel: proficiencyFilter,
        search,
      }),
    [students, statusFilter, accountFilter, proficiencyFilter, search],
  );

  const handleOpenProfile = (student: TutorStudentProfileDTO) => {
    // Immediately hydrate visible fields while server component fetches full detail (tutorNotes + enrollments)
    setActiveProfile((prev) =>
      prev?.id === student.id
        ? prev
        : {
            ...student,
            tutorNotes: '',
            enrollments: [],
          },
    );
    setEditFullName(student.fullName);
    setEditDisplayName(student.displayName ?? '');
    setEditEmail(student.contactEmail ?? '');
    setEditPhone(student.contactPhone ?? '');
    setEditGrade(student.gradeLevel ?? '');
    setEditProficiency(student.proficiencyLevel);
    setEditProficiencyTag(student.proficiencyTag ?? '');
    setEditLearningGoals(student.learningGoals ?? '');
    setEditTutorNotes('');
    router.push(`/${locale}/tutor/students?profileId=${encodeURIComponent(student.id)}`);
  };

  const handleCreateProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setBanner(null);
    try {
      const result = await createStudentProfileAction({
        fullName: newFullName.trim(),
        displayName: newDisplayName.trim() || null,
        contactEmail: newEmail.trim() || null,
        contactPhone: newPhone.trim() || null,
        gradeLevel: newGrade.trim() || null,
        proficiencyLevel: newProficiency,
        proficiencyTag: newProficiencyTag.trim() || null,
        learningGoals: newLearningGoals.trim() || null,
        tutorNotes: newTutorNotes.trim() || null,
        initialClassId: newInitialClassId || null,
      });

      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }

      setStudents((prev) => [result.data, ...prev]);
      setCreateOpen(false);
      setNewFullName('');
      setNewDisplayName('');
      setNewEmail('');
      setNewPhone('');
      setNewGrade('');
      setNewProficiency('UNSPECIFIED');
      setNewProficiencyTag('');
      setNewLearningGoals('');
      setNewTutorNotes('');
      setNewInitialClassId('');
      setBanner({ tone: 'success', text: tStudents('profileCreatedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeProfile || busy) return;
    setBusy(true);
    setBanner(null);
    try {
      const result = await updateStudentProfileAction(activeProfile.id, {
        fullName: editFullName.trim(),
        displayName: editDisplayName.trim() || null,
        contactEmail: editEmail.trim() || null,
        contactPhone: editPhone.trim() || null,
        gradeLevel: editGrade.trim() || null,
        proficiencyLevel: editProficiency,
        proficiencyTag: editProficiencyTag.trim() || null,
        learningGoals: editLearningGoals.trim() || null,
        tutorNotes: editTutorNotes.trim() || null,
      });

      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }

      setStudents((prev) =>
        prev.map((s) => (s.id === result.data.id ? result.data : s)),
      );
      setActiveProfile((prev) =>
        prev
          ? {
              ...prev,
              ...result.data,
              tutorNotes: editTutorNotes.trim() || null,
            }
          : null,
      );
      setBanner({ tone: 'success', text: tStudents('profileUpdatedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProfileStatus = async () => {
    if (!activeProfile || busy) return;
    setBusy(true);
    setBanner(null);
    const nextStatus: StudentProfileStatus =
      activeProfile.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    try {
      const result = await updateStudentProfileAction(activeProfile.id, {
        status: nextStatus,
      });
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      setStudents((prev) =>
        prev.map((s) => (s.id === result.data.id ? result.data : s)),
      );
      setActiveProfile((prev) => (prev ? { ...prev, status: nextStatus } : null));
      setBanner({ tone: 'success', text: tStudents('profileUpdatedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">
            {tStudents('pageLabel')}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {tStudents('pageTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">{tStudents('pageSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0284C7]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{tStudents('createStudentBtn')}</span>
        </button>
      </header>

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
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tStudents('searchPlaceholder')}
              aria-label={tStudents('searchPlaceholder')}
              className="h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as StudentProfileStatus | 'ALL')
            }
            aria-label={tStudents('allStatuses')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tStudents('allStatuses')}</option>
            {STUDENT_PROFILE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {tClasses(`statuses.${st}`)}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) =>
              setAccountFilter(e.target.value as 'ALL' | 'LINKED' | 'MANUAL')
            }
            aria-label={tStudents('accountFilterAll')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tStudents('accountFilterAll')}</option>
            <option value="LINKED">{tStudents('accountFilterLinked')}</option>
            <option value="MANUAL">{tStudents('accountFilterManual')}</option>
          </select>

          <select
            value={proficiencyFilter}
            onChange={(e) =>
              setProficiencyFilter(e.target.value as ProficiencyLevel | 'ALL')
            }
            aria-label={tStudents('allProficiencies')}
            className="h-10 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{tStudents('allProficiencies')}</option>
            {PROFICIENCY_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {tClasses(`proficiencyLevels.${lvl}`)}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div
        className={`grid gap-6 ${
          activeProfile ? 'xl:grid-cols-[1.05fr_0.95fr]' : 'grid-cols-1'
        }`}
      >
        {/* Roster List */}
        <div>
          {filteredStudents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-10 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 text-base font-bold text-white">
                {tStudents('emptyTitle')}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                {tStudents('emptyDescription')}
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {filteredStudents.map((stu) => {
                const isSelected = activeProfile?.id === stu.id;
                return (
                  <li
                    key={stu.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-[#0EA5E9] bg-[#131E2B]'
                        : 'border-[#1E293B] bg-[#131E2B] hover:border-[#334155]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            stu.hasAccount
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-500/20 text-slate-300'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {stu.hasAccount
                            ? tDetail('linkedAccountBadge')
                            : tDetail('manualProfileBadge')}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            stu.status === 'ACTIVE'
                              ? 'bg-sky-500/15 text-[#38BDF8]'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {tClasses(`statuses.${stu.status}`)}
                        </span>
                      </div>

                      <h2 className="mt-3 text-base font-extrabold text-white">
                        {stu.fullName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {[stu.contactEmail, stu.contactPhone, stu.gradeLevel]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2 py-0.5 text-[11px] font-medium text-violet-200">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          {tClasses(`proficiencyLevels.${stu.proficiencyLevel}`)}
                        </span>
                        {stu.proficiencyTag && (
                          <span className="rounded-lg border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-2 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
                            {stu.proficiencyTag}
                          </span>
                        )}
                      </div>

                      {stu.learningGoals && (
                        <p className="mt-3 line-clamp-2 text-xs text-slate-300">
                          {stu.learningGoals}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#1E293B] pt-3">
                      <span className="text-xs text-slate-400">
                        {tStudents('activeClassesCount', { count: stu.activeClassCount })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenProfile(stu)}
                        className="rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#0EA5E9]/20"
                      >
                        {tStudents('viewDetails')}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Profile Detail & Edit Drawer/Panel */}
        {activeProfile && (
          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-[#1E293B] pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  {tStudents('profileDetailTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {tStudents('profileDetailSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveProfile(null);
                  router.push(`/${locale}/tutor/students`);
                }}
                aria-label={tStudents('closeDetails')}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('fullNameLabel')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('displayNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('contactEmailLabel')}
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('contactPhoneLabel')}
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('gradeLevelLabel')}
                  </label>
                  <input
                    type="text"
                    value={editGrade}
                    onChange={(e) => setEditGrade(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('proficiencyLevelLabel')}
                  </label>
                  <select
                    value={editProficiency}
                    onChange={(e) =>
                      setEditProficiency(e.target.value as ProficiencyLevel)
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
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
                    {tEnroll('proficiencyTagLabel')}
                  </label>
                  <input
                    type="text"
                    value={editProficiencyTag}
                    onChange={(e) => setEditProficiencyTag(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {tStudents('learningGoalsLabel')}
                </label>
                <textarea
                  rows={2}
                  value={editLearningGoals}
                  onChange={(e) => setEditLearningGoals(e.target.value)}
                  placeholder={tStudents('learningGoalsPlaceholder')}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tStudents('tutorNotesLabel')}</span>
                </label>
                <textarea
                  rows={3}
                  value={editTutorNotes}
                  onChange={(e) => setEditTutorNotes(e.target.value)}
                  placeholder={tStudents('tutorNotesPlaceholder')}
                  className="mt-1 w-full rounded-xl border border-amber-500/25 bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-amber-400"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  {tStudents('tutorNotesPrivateHint')}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleToggleProfileStatus}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3.5 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white disabled:opacity-50"
                >
                  {activeProfile.status === 'ACTIVE' ? (
                    <>
                      <Archive className="h-3.5 w-3.5 text-amber-300" />
                      <span>{tStudents('archiveProfileBtn')}</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                      <span>{tStudents('restoreProfileBtn')}</span>
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white hover:bg-[#0284C7] disabled:opacity-50"
                >
                  {tStudents('saveProfileBtn')}
                </button>
              </div>
            </form>

            {/* Enrolled Classes List */}
            <div className="border-t border-[#1E293B] pt-4 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BookOpen className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                <span>{tStudents('enrolledClassesTitle')}</span>
              </h3>

              {activeProfile.enrollments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#334155] p-4 text-center text-xs text-slate-400">
                  {tStudents('noEnrolledClasses')}
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeProfile.enrollments.map((enr) => (
                    <li
                      key={enr.enrollmentId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#243244] bg-[#0B131E] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/${locale}/tutor/classes/${enr.classId}`}
                          className="font-bold text-white hover:text-[#38BDF8]"
                        >
                          {enr.className}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {tClasses(`subjects.${enr.subjectCode}`)} ·{' '}
                          {tClasses(`classTypes.${enr.classType}`)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          enr.enrollmentStatus === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {enr.enrollmentStatus === 'ACTIVE'
                          ? tStudents('enrollmentActive')
                          : tStudents('enrollmentRemoved')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Create Manual Student Profile Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-student-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-4">
              <h2
                id="create-student-modal-title"
                className="flex items-center gap-2 text-lg font-extrabold text-white"
              >
                <GraduationCap className="h-5 w-5 text-[#38BDF8]" />
                <span>{tStudents('createModalTitle')}</span>
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProfile} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('fullNameLabel')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder={tEnroll('fullNamePlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('displayNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder={tEnroll('displayNamePlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('contactEmailLabel')}
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={tEnroll('contactEmailPlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('contactPhoneLabel')}
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder={tEnroll('contactPhonePlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('gradeLevelLabel')}
                  </label>
                  <input
                    type="text"
                    value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    placeholder={tEnroll('gradeLevelPlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    {tEnroll('proficiencyLevelLabel')}
                  </label>
                  <select
                    value={newProficiency}
                    onChange={(e) =>
                      setNewProficiency(e.target.value as ProficiencyLevel)
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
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
                    {tEnroll('proficiencyTagLabel')}
                  </label>
                  <input
                    type="text"
                    value={newProficiencyTag}
                    onChange={(e) => setNewProficiencyTag(e.target.value)}
                    placeholder={tEnroll('proficiencyTagPlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {tStudents('initialClassLabel')}
                </label>
                <select
                  value={newInitialClassId}
                  onChange={(e) => setNewInitialClassId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                >
                  <option value="">{tStudents('initialClassNone')}</option>
                  {activeClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {isEn ? cls.nameEn ?? cls.name : cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {tStudents('learningGoalsLabel')}
                </label>
                <textarea
                  rows={2}
                  value={newLearningGoals}
                  onChange={(e) => setNewLearningGoals(e.target.value)}
                  placeholder={tStudents('learningGoalsPlaceholder')}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {tStudents('tutorNotesLabel')}
                </label>
                <textarea
                  rows={2}
                  value={newTutorNotes}
                  onChange={(e) => setNewTutorNotes(e.target.value)}
                  placeholder={tStudents('tutorNotesPlaceholder')}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#1E293B] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {tClasses('tutorList.form.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white hover:bg-[#0284C7] disabled:opacity-50"
                >
                  {tStudents('createStudentBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
