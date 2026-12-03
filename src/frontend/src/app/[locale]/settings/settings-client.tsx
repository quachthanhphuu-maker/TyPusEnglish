'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  GraduationCap,
  Monitor,
  Moon,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  X,
} from 'lucide-react';
import type {
  AccountSettingsDTO,
  DateFormatPreference,
  ThemePreference,
} from '@/modules/accounts/contracts/auth-contract';
import {
  updatePersonalProfileAction,
  updateTutorProfileAction,
  updateUserPreferencesAction,
} from '@/modules/accounts/actions';
import { getStudentInitials } from '@/modules/dashboards/lib/student-helpers';
import {
  COMMON_TIMEZONES,
  applyThemePreference,
} from '@/modules/dashboards/lib/classes-ui-helpers';

const DATE_FORMATS: DateFormatPreference[] = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
];

const PRESET_SUBJECTS = [
  'English',
  'IELTS',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Literature',
];

export type SettingsTabKey = 'personal' | 'tutor' | 'preferences';

interface SettingsClientProps {
  locale: 'vi' | 'en';
  initialSettings: AccountSettingsDTO;
  workspacePath: string;
  initialTab?: SettingsTabKey;
}

export function SettingsClient({
  locale,
  initialSettings,
  workspacePath,
  initialTab = 'personal',
}: SettingsClientProps) {
  const router = useRouter();
  const t = useTranslations('settings');
  const tAuth = useTranslations('auth');

  const isTutor = initialSettings.roles.includes('tutor');
  const [activeTab, setActiveTab] = React.useState<SettingsTabKey>(
    initialTab === 'tutor' && !isTutor ? 'personal' : initialTab,
  );
  const [settings, setSettings] = React.useState<AccountSettingsDTO>(initialSettings);

  // Personal form state
  const [name, setName] = React.useState(initialSettings.name ?? '');
  const [avatarUrl, setAvatarUrl] = React.useState(initialSettings.avatarUrl ?? '');
  const [personalBusy, setPersonalBusy] = React.useState(false);
  const [personalFeedback, setPersonalFeedback] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tutor profile form state
  const [headline, setHeadline] = React.useState(
    initialSettings.tutorProfile?.headline ?? '',
  );
  const [bio, setBio] = React.useState(initialSettings.tutorProfile?.bio ?? '');
  const [subjects, setSubjects] = React.useState<string[]>(
    initialSettings.tutorProfile?.subjects ?? [],
  );
  const [subjectDraft, setSubjectDraft] = React.useState('');
  const [yearsOfExperience, setYearsOfExperience] = React.useState<string>(
    initialSettings.tutorProfile?.yearsOfExperience != null
      ? String(initialSettings.tutorProfile.yearsOfExperience)
      : '',
  );
  const [publicContactNote, setPublicContactNote] = React.useState(
    initialSettings.tutorProfile?.publicContactNote ?? '',
  );
  const [tutorBusy, setTutorBusy] = React.useState(false);
  const [tutorFeedback, setTutorFeedback] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Preferences form state
  const [theme, setTheme] = React.useState<ThemePreference>(
    initialSettings.preferences.theme,
  );
  const [timezone, setTimezone] = React.useState(
    initialSettings.preferences.timezone || 'Asia/Ho_Chi_Minh',
  );
  const [dateFormat, setDateFormat] = React.useState<DateFormatPreference>(
    initialSettings.preferences.dateFormat,
  );
  const [prefsBusy, setPrefsBusy] = React.useState(false);
  const [prefsFeedback, setPrefsFeedback] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    applyThemePreference(theme);
  }, [theme]);

  const timezoneOptions = React.useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (timezone) set.add(timezone);
    return Array.from(set);
  }, [timezone]);

  const handlePersonalSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (personalBusy) return;
    setPersonalFeedback(null);

    if (!name.trim()) {
      setPersonalFeedback({ tone: 'error', text: t('personal.nameRequired') });
      return;
    }

    setPersonalBusy(true);
    try {
      const result = await updatePersonalProfileAction({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
      });

      if (!result.success) {
        const fieldMsg = result.fieldErrors?.name ?? result.fieldErrors?.avatarUrl;
        setPersonalFeedback({
          tone: 'error',
          text: fieldMsg || tAuth(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      setSettings(result.data);
      setPersonalFeedback({ tone: 'success', text: t('personal.savedSuccess') });
      router.refresh();
    } catch {
      setPersonalFeedback({
        tone: 'error',
        text: tAuth('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setPersonalBusy(false);
    }
  };

  const addSubject = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (!subjects.includes(cleaned)) {
      setSubjects((prev) => [...prev, cleaned]);
    }
    setSubjectDraft('');
  };

  const removeSubject = (target: string) => {
    setSubjects((prev) => prev.filter((item) => item !== target));
  };

  const handleTutorSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (tutorBusy) return;
    setTutorFeedback(null);
    setTutorBusy(true);

    try {
      const parsedYears =
        yearsOfExperience.trim() === '' ? null : Number(yearsOfExperience);

      const result = await updateTutorProfileAction({
        headline: headline.trim() || null,
        bio: bio.trim() || null,
        subjects,
        yearsOfExperience:
          parsedYears != null && !Number.isNaN(parsedYears) ? parsedYears : null,
        publicContactNote: publicContactNote.trim() || null,
      });

      if (!result.success) {
        setTutorFeedback({
          tone: 'error',
          text: tAuth(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      setSettings(result.data);
      setTutorFeedback({ tone: 'success', text: t('tutor.savedSuccess') });
      router.refresh();
    } catch {
      setTutorFeedback({
        tone: 'error',
        text: tAuth('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setTutorBusy(false);
    }
  };

  const handlePreferencesSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (prefsBusy) return;
    setPrefsFeedback(null);
    setPrefsBusy(true);

    try {
      const result = await updateUserPreferencesAction({
        theme,
        timezone,
        dateFormat,
      });

      if (!result.success) {
        setPrefsFeedback({
          tone: 'error',
          text: tAuth(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      applyThemePreference(result.data.theme);
      setTheme(result.data.theme);
      setTimezone(result.data.timezone);
      setDateFormat(result.data.dateFormat);
      setPrefsFeedback({ tone: 'success', text: t('preferences.savedSuccess') });
      router.refresh();
    } catch {
      setPrefsFeedback({
        tone: 'error',
        text: tAuth('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setPrefsBusy(false);
    }
  };

  const initials = getStudentInitials(name || settings.username || 'TP');

  return (
    <div className="min-h-screen w-full bg-[#0B131E] px-4 py-10 text-slate-200">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={workspacePath}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('backToWorkspace')}</span>
          </Link>

          <Link
            href={`/${locale}/account-security`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
            <span>{t('securityShortcut')}</span>
          </Link>
        </div>

        <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-6">
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            {t('title')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">{t('subtitle')}</p>
        </header>

        {/* Tab Bar */}
        <div
          role="tablist"
          className="flex flex-wrap gap-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'personal'}
            onClick={() => setActiveTab('personal')}
            className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
              activeTab === 'personal'
                ? 'bg-[#0EA5E9] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <User className="h-4 w-4" aria-hidden="true" />
            <span>{t('tabs.personal')}</span>
          </button>

          {isTutor && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tutor'}
              onClick={() => setActiveTab('tutor')}
              className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
                activeTab === 'tutor'
                  ? 'bg-[#0EA5E9] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>{t('tabs.tutor')}</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preferences'}
            onClick={() => setActiveTab('preferences')}
            className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
              activeTab === 'preferences'
                ? 'bg-[#0EA5E9] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{t('tabs.preferences')}</span>
          </button>
        </div>

        {/* Personal Info Panel */}
        {activeTab === 'personal' && (
          <section
            role="tabpanel"
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {t('personal.title')}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t('personal.description')}
              </p>
            </div>

            {personalFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                  personalFeedback.tone === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {personalFeedback.text}
              </div>
            )}

            <div className="flex items-center gap-4 rounded-xl border border-[#243244] bg-[#0B131E] p-4">
              {avatarUrl.trim() ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl.trim()}
                  alt={name || 'Avatar'}
                  className="h-14 w-14 rounded-2xl object-cover border border-[#1E293B]"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0EA5E9] text-base font-extrabold text-white">
                  {initials}
                </div>
              )}
              <div className="min-w-0 space-y-1 text-xs">
                <p className="text-slate-400">
                  {t('personal.emailLabel')}:{' '}
                  <span className="font-semibold text-white">
                    {settings.email ?? t('personal.notSet')}
                  </span>
                </p>
                <p className="text-slate-400">
                  {t('personal.usernameLabel')}:{' '}
                  <span className="font-semibold text-white">
                    {settings.username ?? t('personal.notSet')}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-slate-400">{t('personal.rolesLabel')}:</span>
                  {settings.roles.map((r) => (
                    <span
                      key={r}
                      className="rounded-full bg-[#0EA5E9]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#38BDF8]"
                    >
                      {tAuth(`registerRoles.${r}`)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handlePersonalSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="personal-name-input"
                  className="block text-xs font-semibold text-slate-300"
                >
                  {t('personal.nameLabel')} *
                </label>
                <input
                  id="personal-name-input"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('personal.namePlaceholder')}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label
                  htmlFor="personal-avatar-input"
                  className="block text-xs font-semibold text-slate-300"
                >
                  {t('personal.avatarUrlLabel')}
                </label>
                <input
                  id="personal-avatar-input"
                  type="url"
                  maxLength={500}
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder={t('personal.avatarUrlPlaceholder')}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <button
                type="submit"
                disabled={personalBusy}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50"
              >
                {t('personal.savePersonal')}
              </button>
            </form>
          </section>
        )}

        {/* Tutor Profile Panel (Shown ONLY when roles includes 'tutor') */}
        {isTutor && activeTab === 'tutor' && (
          <section
            role="tabpanel"
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-extrabold text-white">{t('tutor.title')}</h2>
              <p className="mt-1 text-xs text-slate-400">{t('tutor.description')}</p>
            </div>

            {tutorFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                  tutorFeedback.tone === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {tutorFeedback.text}
              </div>
            )}

            <form onSubmit={handleTutorSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
                <div>
                  <label
                    htmlFor="tutor-headline-input"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {t('tutor.headlineLabel')}
                  </label>
                  <input
                    id="tutor-headline-input"
                    type="text"
                    maxLength={140}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={t('tutor.headlinePlaceholder')}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tutor-years-input"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {t('tutor.yearsOfExperienceLabel')}
                  </label>
                  <input
                    id="tutor-years-input"
                    type="number"
                    min={0}
                    max={60}
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tutor-bio-input"
                  className="block text-xs font-semibold text-slate-300"
                >
                  {t('tutor.bioLabel')}
                </label>
                <textarea
                  id="tutor-bio-input"
                  rows={4}
                  maxLength={2000}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t('tutor.bioPlaceholder')}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  {t('tutor.subjectsLabel')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_SUBJECTS.map((preset) => {
                    const selected = subjects.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          selected ? removeSubject(preset) : addSubject(preset)
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#38BDF8]'
                            : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={60}
                    value={subjectDraft}
                    onChange={(e) => setSubjectDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSubject(subjectDraft);
                      }
                    }}
                    placeholder={t('tutor.subjectsPlaceholder')}
                    className="h-9 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                  />
                  <button
                    type="button"
                    onClick={() => addSubject(subjectDraft)}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3.5 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('tutor.addSubjectBtn')}</span>
                  </button>
                </div>

                {subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {subjects.map((sub) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0EA5E9]/15 px-2.5 py-1 text-xs font-semibold text-[#38BDF8]"
                      >
                        <span>{sub}</span>
                        <button
                          type="button"
                          onClick={() => removeSubject(sub)}
                          aria-label={`Remove ${sub}`}
                          className="hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="tutor-contact-note-input"
                  className="block text-xs font-semibold text-slate-300"
                >
                  {t('tutor.publicContactNoteLabel')}
                </label>
                <input
                  id="tutor-contact-note-input"
                  type="text"
                  maxLength={300}
                  value={publicContactNote}
                  onChange={(e) => setPublicContactNote(e.target.value)}
                  placeholder={t('tutor.publicContactNotePlaceholder')}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <button
                type="submit"
                disabled={tutorBusy}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50"
              >
                {t('tutor.saveTutor')}
              </button>
            </form>
          </section>
        )}

        {/* Preferences Panel */}
        {activeTab === 'preferences' && (
          <section
            role="tabpanel"
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {t('preferences.title')}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t('preferences.description')}
              </p>
            </div>

            {prefsFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                  prefsFeedback.tone === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {prefsFeedback.text}
              </div>
            )}

            <form onSubmit={handlePreferencesSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {t('preferences.themeLabel')}
                </label>
                <div className="mt-2 grid grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'light', label: t('preferences.themeLight'), icon: Sun },
                      { key: 'dark', label: t('preferences.themeDark'), icon: Moon },
                      {
                        key: 'system',
                        label: t('preferences.themeSystem'),
                        icon: Monitor,
                      },
                    ] as const
                  ).map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTheme(key)}
                      className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
                        theme === key
                          ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#38BDF8]'
                          : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="preferences-timezone-select"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {t('preferences.timezoneLabel')}
                  </label>
                  <select
                    id="preferences-timezone-select"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="preferences-dateformat-select"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {t('preferences.dateFormatLabel')}
                  </label>
                  <select
                    id="preferences-dateformat-select"
                    value={dateFormat}
                    onChange={(e) =>
                      setDateFormat(e.target.value as DateFormatPreference)
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                  >
                    {DATE_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={prefsBusy}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50"
              >
                {t('preferences.savePreferences')}
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
