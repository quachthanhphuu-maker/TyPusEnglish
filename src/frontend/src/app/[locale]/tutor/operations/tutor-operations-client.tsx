'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  HardDrive,
  Lock,
  MessageSquareWarning,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  DatabaseBackupRecordDTO,
  OpsErrorCode,
  OpsObservatoryBundleDTO,
  UserFeedbackReportDTO,
} from '@/modules/ops/contracts/ops-contract';
import {
  resolveUserFeedbackAction,
  triggerBackupSnapshotAction,
  verifyBackupSnapshotAction,
} from '@/modules/ops/actions';

const KNOWN_OPS_ERRORS: readonly OpsErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'BACKUP_NOT_FOUND',
  'FEEDBACK_NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

type OpsTab = 'HEALTH' | 'BACKUPS' | 'ERRORS' | 'FEEDBACK';

const HEALTH_STYLE: Record<string, string> = {
  HEALTHY: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  DEGRADED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DOWN: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

interface TutorOperationsClientProps {
  locale: 'vi' | 'en';
  initialBundle: OpsObservatoryBundleDTO;
  initialFeedback: UserFeedbackReportDTO[];
}

export function TutorOperationsClient({
  initialBundle,
  initialFeedback,
}: TutorOperationsClientProps) {
  const t = useTranslations('ops');
  const tDash = useTranslations('ops.dashboard');

  const [tab, setTab] = React.useState<OpsTab>('HEALTH');
  const [backups, setBackups] = React.useState<DatabaseBackupRecordDTO[]>(
    initialBundle.backups,
  );
  const [feedbackList, setFeedbackList] =
    React.useState<UserFeedbackReportDTO[]>(initialFeedback);

  const [backupLabel, setBackupLabel] = React.useState('');
  const [resolutionNotes, setResolutionNotes] = React.useState<
    Record<string, string>
  >({});

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mapErr = (code: OpsErrorCode) => {
    const safe = KNOWN_OPS_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleTakeBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await triggerBackupSnapshotAction(
      backupLabel.trim() || undefined,
    );
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setBackups((prev) => [res.data, ...prev]);
    setBackupLabel('');
    setNotice(tDash('backupCreatedSuccess'));
  };

  const handleVerifyBackup = async (backupId: string) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await verifyBackupSnapshotAction(backupId);
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setBackups((prev) =>
      prev.map((b) => (b.id === backupId ? res.data : b)),
    );
    setNotice(tDash('backupVerifiedSuccess'));
  };

  const handleResolveFeedback = async (
    feedbackId: string,
    status: 'IN_REVIEW' | 'RESOLVED',
  ) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await resolveUserFeedbackAction(feedbackId, {
      status,
      resolutionNote: (resolutionNotes[feedbackId] ?? '').trim() || null,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setFeedbackList((prev) =>
      prev.map((f) => (f.id === feedbackId ? res.data : f)),
    );
    setNotice(tDash('feedbackUpdatedSuccess'));
  };

  const h = initialBundle.health;
  const ai = initialBundle.costAndStorage.aiTelemetry;
  const st = initialBundle.costAndStorage.storageTelemetry;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
          <Activity className="h-6 w-6 text-emerald-400" />
          <span>{tDash('pageTitle')}</span>
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-2xl">
          {tDash('pageSubtitle')}
        </p>
      </div>

      {/* Health Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-1">
          <p className="text-[11px] text-slate-400">
            {tDash('overallStatusLabel')}
          </p>
          <span
            className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${HEALTH_STYLE[h.overallStatus] ?? ''}`}
          >
            {t(`healthStatuses.${h.overallStatus}`)}
          </span>
          <p className="text-[10px] text-slate-400">
            {tDash('envProfileLabel', { env: h.environmentProfile })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-1">
          <p className="text-[11px] text-slate-400 flex items-center gap-1">
            <Database className="h-3.5 w-3.5 text-sky-400" />
            <span>{tDash('dbLatencyLabel')}</span>
          </p>
          <p className="text-2xl font-bold text-white tabular-nums">
            {h.database.latencyMs} ms
          </p>
          <p className="text-[10px] text-slate-400">
            {tDash('migrationsApplied', {
              count: h.database.appliedMigrationsCount,
            })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-1">
          <p className="text-[11px] text-slate-400 flex items-center gap-1">
            <HardDrive className="h-3.5 w-3.5 text-violet-400" />
            <span>{tDash('storageDriverLabel')}</span>
          </p>
          <p className="text-sm font-bold text-white">{h.storage.driverName}</p>
          <p className="text-[10px] text-emerald-300">
            {h.storage.outsidePublicVerified ? t('common.verified') : t('common.pending')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-1">
          <p className="text-[11px] text-slate-400">{tDash('outboxLabel')}</p>
          <p className="text-sm font-bold text-amber-300 tabular-nums">
            {tDash('outboxMeta', {
              pending: h.outbox.pendingCount,
              failed: h.outbox.failedCount,
            })}
          </p>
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2.5">
        {(
          [
            ['HEALTH', tDash('tabHealth')],
            ['BACKUPS', tDash('tabBackups')],
            [
              'ERRORS',
              tDash('tabErrors', { count: initialBundle.recentErrors.length }),
            ],
            [
              'FEEDBACK',
              tDash('tabFeedback', { count: feedbackList.length }),
            ],
          ] as Array<[OpsTab, string]>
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

      {/* TAB 1: Performance & Cost */}
      {tab === 'HEALTH' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] overflow-hidden">
            <div className="border-b border-[#1E293B] px-5 py-3.5">
              <h2 className="text-sm font-bold text-white">
                {tDash('perfTitle')}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B131E] text-[11px] uppercase text-slate-400 border-b border-[#1E293B]">
                  <tr>
                    <th className="px-4 py-3">{tDash('colRoute')}</th>
                    <th className="px-4 py-3 text-right">{tDash('colSamples')}</th>
                    <th className="px-4 py-3 text-right">{tDash('colAvg')}</th>
                    <th className="px-4 py-3 text-right">{tDash('colP95')}</th>
                    <th className="px-4 py-3 text-right">{tDash('colMax')}</th>
                    <th className="px-4 py-3 text-right">{tDash('colErrors')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {initialBundle.performance.map((row) => (
                    <tr key={row.routeOrOperation}>
                      <td className="px-4 py-3 font-mono text-white">
                        {row.routeOrOperation}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                        {row.sampleCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-sky-300">
                        {row.avgDurationMs}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold text-amber-300">
                        {row.p95DurationMs}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                        {row.maxDurationMs}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-300">
                        {row.errorCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-white">{tDash('costTitle')}</h2>
            <p className="text-sky-300 font-semibold">
              {tDash('aiUsageMeta', {
                tokens: (
                  ai.totalPromptTokens + ai.totalCompletionTokens
                ).toLocaleString(),
                cost: (ai.totalEstimatedCostUsdCents / 100).toFixed(2),
                count: ai.totalGenerationsCount,
              })}
            </p>
            <p className="text-emerald-300 font-semibold">
              {tDash('storageUsageMeta', {
                files: st.totalVerifiedFilesCount,
                mb: (st.totalStoredBytes / (1024 * 1024)).toFixed(2),
              })}
            </p>
          </section>
        </div>
      )}

      {/* TAB 2: Backups & Security */}
      {tab === 'BACKUPS' && (
        <div className="space-y-5">
          <form
            onSubmit={handleTakeBackup}
            className="flex flex-wrap gap-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4"
          >
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder={tDash('backupLabelPlaceholder')}
              className="h-9 flex-1 min-w-[200px] rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
            >
              {tDash('takeBackupBtn')}
            </button>
          </form>

          <div className="space-y-2.5">
            {backups.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{b.backupLabel}</p>
                  <p className="font-mono text-[10px] text-slate-400">
                    SHA-256: {b.checksumSha256.slice(0, 20)}...
                  </p>
                </div>
                {b.restoreVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{t('common.verified')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyBackup(b.id)}
                    className="h-8 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-[11px] font-bold text-sky-300"
                  >
                    {tDash('verifyBtn')}
                  </button>
                )}
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-400" />
              <span>{tDash('securityTitle')}</span>
            </h2>
            <p className="text-slate-300">
              Prisma {initialBundle.securityReport.pinnedPrismaVersion} • Next{' '}
              {initialBundle.securityReport.pinnedNextVersion} •{' '}
              {initialBundle.migrations.length} migrations tracked
            </p>
          </section>
        </div>
      )}

      {/* TAB 3: Sanitized Error Logs */}
      {tab === 'ERRORS' && (
        <section className="space-y-2.5">
          {initialBundle.recentErrors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tDash('errorsEmpty')}
            </div>
          ) : (
            initialBundle.recentErrors.map((err) => (
              <div
                key={err.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>{err.errorCode}</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {err.source} • {err.severity}
                  </span>
                </div>
                <p className="text-slate-200">{err.sanitizedMessage}</p>
                {err.routePath && (
                  <p className="font-mono text-[10px] text-slate-400">
                    {err.routePath}
                  </p>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB 4: User Feedback & Bug Reports */}
      {tab === 'FEEDBACK' && (
        <section className="space-y-3">
          {feedbackList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tDash('feedbackEmpty')}
            </div>
          ) : (
            feedbackList.map((fb) => (
              <div
                key={fb.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquareWarning className="h-4 w-4 text-amber-400" />
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`feedbackCategories.${fb.category}`)}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      {t(`feedbackStatuses.${fb.status}`)}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {fb.reporterName} ({fb.reporterRole})
                  </span>
                </div>

                <p className="font-bold text-white">{fb.title}</p>
                <p className="text-slate-300">{fb.description}</p>

                {fb.status !== 'RESOLVED' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={resolutionNotes[fb.id] ?? ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({
                          ...prev,
                          [fb.id]: e.target.value,
                        }))
                      }
                      placeholder={tDash('resolutionPlaceholder')}
                      className="h-8 flex-1 min-w-[180px] rounded-lg border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResolveFeedback(fb.id, 'IN_REVIEW')}
                      className="h-8 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 text-[11px] font-semibold text-sky-300"
                    >
                      {tDash('markInReviewBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResolveFeedback(fb.id, 'RESOLVED')}
                      className="h-8 rounded-lg bg-emerald-500 px-3 text-[11px] font-bold text-slate-950"
                    >
                      {tDash('markResolvedBtn')}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}
