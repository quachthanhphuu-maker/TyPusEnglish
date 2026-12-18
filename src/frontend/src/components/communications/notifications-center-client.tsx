'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react';
import {
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationErrorCode,
  type NotificationInboxBundleDTO,
  type NotificationItemDTO,
  type NotificationPreferenceDTO,
} from '@/modules/notifications/contracts/notification-contract';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  syncNotificationEventsAction,
  updateNotificationPreferencesAction,
} from '@/modules/notifications/actions';
import { KNOWN_NOTIFICATION_ERRORS, formatCommTime } from './comm-utils';

interface NotificationsCenterClientProps {
  locale: 'vi' | 'en';
  initialBundle: NotificationInboxBundleDTO;
}

export function NotificationsCenterClient({
  locale,
  initialBundle,
}: NotificationsCenterClientProps) {
  const t = useTranslations('communications');
  const tNotif = useTranslations('communications.notifications');

  const [items, setItems] = React.useState<NotificationItemDTO[]>(
    initialBundle.items,
  );
  const [prefs, setPrefs] = React.useState<NotificationPreferenceDTO>(
    initialBundle.preferences,
  );
  const [onlyUnread, setOnlyUnread] = React.useState(false);
  const [categoryFilter, setCategoryFilter] = React.useState<string>('ALL');

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const unreadCount = React.useMemo(
    () => items.filter((i) => !i.isRead).length,
    [items],
  );

  const filteredItems = React.useMemo(() => {
    return items.filter((item) => {
      if (onlyUnread && item.isRead) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [items, onlyUnread, categoryFilter]);

  const mapErr = (code: NotificationErrorCode) => {
    const safe = KNOWN_NOTIFICATION_ERRORS.includes(code)
      ? code
      : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleMarkRead = async (id: string) => {
    const res = await markNotificationReadAction(id);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, isRead: true, readAt: it.readAt ?? now } : it)),
    );
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    const res = await markAllNotificationsReadAction();
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    const now = new Date().toISOString();
    setItems((prev) => prev.map((it) => ({ ...it, isRead: true, readAt: now })));
  };

  const handleSync = async () => {
    setBusy(true);
    const res = await syncNotificationEventsAction();
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    window.location.reload();
  };

  const toggleMutedCategory = (cat: NotificationCategory) => {
    setPrefs((prev) => {
      const exists = prev.mutedCategories.includes(cat);
      return {
        ...prev,
        mutedCategories: exists
          ? prev.mutedCategories.filter((c) => c !== cat)
          : [...prev.mutedCategories, cat],
      };
    });
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    const res = await updateNotificationPreferencesAction({
      inAppEnabled: prefs.inAppEnabled,
      emailDigestEnabled: prefs.emailDigestEnabled,
      mutedCategories: prefs.mutedCategories,
      quietHoursStart: prefs.quietHoursStart || null,
      quietHoursEnd: prefs.quietHoursEnd || null,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setPrefs(res.data);
    setNotice(tNotif('prefsSavedSuccess'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
            <Bell className="h-6 w-6 text-amber-400" />
            <span>{tNotif('pageTitle')}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {tNotif('pageSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSync}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{tNotif('syncBtn')}</span>
          </button>
          <button
            type="button"
            disabled={busy || unreadCount === 0}
            onClick={handleMarkAllRead}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{tNotif('markAllReadBtn')}</span>
          </button>
        </div>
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

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Inbox */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3">
            <button
              type="button"
              onClick={() => setOnlyUnread(false)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                !onlyUnread
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#0B131E] text-slate-300'
              }`}
            >
              {tNotif('filterAll', { count: items.length })}
            </button>
            <button
              type="button"
              onClick={() => setOnlyUnread(true)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                onlyUnread
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#0B131E] text-slate-300'
              }`}
            >
              {tNotif('filterUnread', { count: unreadCount })}
            </button>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 ml-auto rounded-xl border border-[#243244] bg-[#0B131E] px-2.5 text-xs text-white"
            >
              <option value="ALL">{tNotif('filterAll', { count: items.length })}</option>
              {NOTIFICATION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`categories.${cat}`)}
                </option>
              ))}
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tNotif('empty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredItems.map((it) => (
                <div
                  key={it.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    it.isRead
                      ? 'border-[#1E293B] bg-[#131E2B]/70'
                      : 'border-sky-500/40 bg-[#131E2B]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`categories.${it.category}`)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatCommTime(it.createdAt, locale)}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-white">{it.title}</h2>
                  <p className="text-xs text-slate-300">{it.body}</p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {it.actionHref && (
                      <Link
                        href={it.actionHref}
                        className="rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-sky-300"
                      >
                        {tNotif('openActionBtn')}
                      </Link>
                    )}
                    {!it.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(it.id)}
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                      >
                        {tNotif('markReadBtn')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Customizable Preferences (07-030) */}
        <form
          onSubmit={handleSavePrefs}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 self-start"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-sky-400" />
            <span>{tNotif('prefsTitle')}</span>
          </h2>

          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.inAppEnabled}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, inAppEnabled: e.target.checked }))
              }
            />
            <span>{tNotif('inAppToggle')}</span>
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.emailDigestEnabled}
              onChange={(e) =>
                setPrefs((p) => ({
                  ...p,
                  emailDigestEnabled: e.target.checked,
                }))
              }
            />
            <span>{tNotif('emailDigestToggle')}</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">
                {tNotif('quietStartLabel')}
              </label>
              <input
                type="time"
                value={prefs.quietHoursStart ?? ''}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    quietHoursStart: e.target.value || null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#243244] bg-[#0B131E] px-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">
                {tNotif('quietEndLabel')}
              </label>
              <input
                type="time"
                value={prefs.quietHoursEnd ?? ''}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    quietHoursEnd: e.target.value || null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#243244] bg-[#0B131E] px-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-300">
              {tNotif('mutedCategoriesTitle')}
            </p>
            <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
              {NOTIFICATION_CATEGORIES.map((cat) => {
                const muted = prefs.mutedCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 py-1.5 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <span>{t(`categories.${cat}`)}</span>
                    <input
                      type="checkbox"
                      checked={muted}
                      onChange={() => toggleMutedCategory(cat)}
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-9 w-full rounded-xl bg-sky-500 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {busy ? t('common.saving') : tNotif('savePrefsBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}
