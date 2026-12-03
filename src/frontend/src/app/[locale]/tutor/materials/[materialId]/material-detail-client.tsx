'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Download,
  Eye,
  FileCode,
  FileText,
  Layers,
  Share2,
  ShieldAlert,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type {
  MaterialDetailDTO,
  MaterialErrorCode,
} from '@/modules/materials/contracts/material-contract';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
} from '@/types';
import {
  revokeMaterialShareAction,
  shareMaterialAction,
  toggleMaterialFavoriteAction,
} from '@/modules/materials/actions';
import { AudioDrillPlayer } from '../_components/audio-drill-player';

interface MaterialDetailClientProps {
  locale: 'vi' | 'en';
  initialDetail: MaterialDetailDTO;
  classes: TutorClassSummaryDTO[];
  students: TutorStudentProfileDTO[];
}

export function TutorMaterialNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const t = useTranslations('materials');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{t('detail.notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {t('detail.notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/materials`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('detail.backToMaterials')}</span>
      </Link>
    </div>
  );
}

export function MaterialDetailClient({
  locale,
  initialDetail,
  classes,
  students,
}: MaterialDetailClientProps) {
  const t = useTranslations('materials');
  const tClasses = useTranslations('classes');

  const [detail, setDetail] = React.useState<MaterialDetailDTO>(initialDetail);
  const [activeTab, setActiveTab] = React.useState<'preview' | 'sharing' | 'tracking'>('preview');

  // Flashcard runner state
  const [currentCardIndex, setCurrentCardIndex] = React.useState(0);
  const [isFlipped, setIsFlipped] = React.useState(false);

  // Sharing state
  const [shareTargetType, setShareTargetType] = React.useState<'CLASS' | 'STUDENT'>('CLASS');
  const [selectedTargetId, setSelectedTargetId] = React.useState<string>(classes[0]?.id || '');
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const cards = detail.flashcardSet?.cards ?? [];
  const transcripts = detail.audioMetadata?.transcripts ?? [];

  const hasFile = Boolean(
    detail.previewUrl ||
      detail.downloadUrl ||
      detail.attachmentId ||
      detail.fileName ||
      (detail.fileUrl && !detail.fileUrl.startsWith('/mock/')),
  );

  const previewSrc = hasFile
    ? (detail.previewUrl ?? `/api/v1/materials/${detail.id}/download?disposition=inline`)
    : null;
  const downloadSrc = hasFile
    ? (detail.downloadUrl ?? `/api/v1/materials/${detail.id}/download`)
    : null;

  const isPdf =
    detail.mimeType === 'application/pdf' ||
    Boolean(detail.fileName?.toLowerCase().endsWith('.pdf'));
  const isImage =
    detail.materialType === 'IMAGE' || Boolean(detail.mimeType?.startsWith('image/'));

  const translateError = (code?: string | null) => {
    const known: MaterialErrorCode[] = [
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'ALREADY_SHARED',
      'SHARE_NOT_FOUND',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
    ];
    if (code && (known as string[]).includes(code)) {
      return t(`errors.${code as MaterialErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const handleToggleFavorite = async () => {
    try {
      const res = await toggleMaterialFavoriteAction(detail.id);
      if (res.success) {
        setDetail((prev) => ({ ...prev, isFavorite: res.data.isFavorite }));
      } else {
        setErrorMsg(translateError(res.errorCode));
      }
    } catch {
      setErrorMsg(t('errors.INTERNAL_ERROR'));
    }
  };

  const handleShare = async () => {
    if (!selectedTargetId || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await shareMaterialAction({
        materialId: detail.id,
        targetType: shareTargetType,
        targetId: selectedTargetId,
      });
      if (res.success) {
        setDetail((prev) => ({
          ...prev,
          shares: [res.data, ...prev.shares],
          shareCount: prev.shareCount + 1,
        }));
        setNotice(t('share.sharedSuccess'));
      } else {
        setErrorMsg(translateError(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    if (!confirm(t('share.confirmRevoke'))) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await revokeMaterialShareAction(shareId);
      if (res.success) {
        setDetail((prev) => ({
          ...prev,
          shares: prev.shares.filter((s) => s.id !== shareId),
          shareCount: Math.max(0, prev.shareCount - 1),
        }));
        setNotice(t('share.revokedSuccess'));
      } else {
        setErrorMsg(translateError(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePronounce = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={`/${locale}/tutor/materials`}
            aria-label={t('detail.backToMaterials')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:border-[#334155] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400 uppercase">
                {t(`types.${detail.materialType}`)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {tClasses(`subjects.${detail.subjectCode}`)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {detail.gradeLevel}
              </span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1 font-heading">{detail.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {downloadSrc && (
            <a
              href={downloadSrc}
              download={detail.fileName ?? undefined}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>{t('detail.downloadFile')}</span>
            </a>
          )}

          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              detail.isFavorite
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-[#1E293B] bg-[#131E2B] text-slate-300 hover:text-white'
            }`}
          >
            <Star
              className={`h-4 w-4 ${detail.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
            />
            <span>{detail.isFavorite ? t('detail.starred') : t('actions.star')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sharing')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 transition-opacity"
          >
            <Share2 className="h-4 w-4" />
            <span>{t('actions.share')}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-400 hover:text-emerald-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-400 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#1E293B] pb-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition-colors ${
            activeTab === 'preview'
              ? 'bg-[#0EA5E9]/15 text-sky-400 font-bold border border-sky-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Eye className="h-4 w-4" />
          <span>{t('detail.tabPreview')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sharing')}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition-colors ${
            activeTab === 'sharing'
              ? 'bg-[#0EA5E9]/15 text-sky-400 font-bold border border-sky-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Share2 className="h-4 w-4" />
          <span>{t('detail.tabSharing', { count: detail.shares.length })}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tracking')}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition-colors ${
            activeTab === 'tracking'
              ? 'bg-[#0EA5E9]/15 text-sky-400 font-bold border border-sky-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>{t('detail.tabTracking', { count: detail.viewLogs.length })}</span>
        </button>
      </div>

      {/* TAB 1: PREVIEW & VIEWER */}
      {activeTab === 'preview' && (
        <div className="space-y-6">
          {/* AUDIO PLAYER VIEWER */}
          {detail.materialType === 'AUDIO' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6">
              <AudioDrillPlayer
                audioSrc={previewSrc}
                initialDurationSeconds={detail.audioMetadata?.durationSeconds}
                initialLoopPoints={detail.audioMetadata?.loopPoints}
                transcripts={transcripts}
                labels={{
                  title: detail.title,
                  subtitle: t('detail.audioSubtitle'),
                  setA: t('detail.setA'),
                  setB: t('detail.setB'),
                  pointA: (seconds) => t('detail.pointA', { seconds }),
                  pointB: (seconds) => t('detail.pointB', { seconds }),
                  clearLoop: t('detail.clearLoop'),
                  transcriptHeading: t('detail.transcriptHeading'),
                  emptyTranscript: t('detail.emptyTranscript'),
                }}
              />
            </div>
          )}

          {/* FLASHCARD SET VIEWER */}
          {detail.materialType === 'FLASHCARD_SET' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-purple-400" />
                  <h3 className="text-sm font-bold text-white">
                    {detail.title} — {t('detail.cardsCountLabel', { count: cards.length })}
                  </h3>
                </div>
                {cards.length > 0 && (
                  <span className="text-xs text-slate-400 font-medium">
                    {t('detail.cardProgress', {
                      current: currentCardIndex + 1,
                      total: cards.length,
                    })}
                  </span>
                )}
              </div>

              {cards.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#243244] bg-[#0B131E] p-10 text-center text-xs text-slate-400">
                  {t('detail.emptyFlashcards')}
                </p>
              ) : (
                <>
                  <div
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="relative mx-auto flex min-h-[220px] max-w-lg cursor-pointer flex-col items-center justify-center rounded-3xl border border-[#243244] bg-gradient-to-br from-[#0B131E] to-[#152332] p-8 text-center shadow-2xl transition-all hover:border-purple-500/50 hover:shadow-purple-500/10 select-none"
                  >
                    {!isFlipped ? (
                      <div className="space-y-3">
                        <span className="text-[10px] uppercase font-bold text-purple-400">
                          {t('detail.targetTerm')}
                        </span>
                        <h2 className="text-2xl font-black text-white sm:text-3xl">
                          {cards[currentCardIndex]?.term}
                        </h2>
                        {cards[currentCardIndex]?.phonetic && (
                          <p className="font-mono text-xs text-slate-400">
                            {cards[currentCardIndex].phonetic}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePronounce(cards[currentCardIndex].term);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/20 px-3 py-1 text-xs text-purple-300 hover:bg-purple-500/30"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>{t('detail.pronounce')}</span>
                        </button>
                        <p className="text-[10px] text-slate-500">
                          {t('detail.flipHintFront')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <span className="text-[10px] uppercase font-bold text-emerald-400">
                          {t('detail.definitionAndExample')}
                        </span>
                        <p className="text-base font-semibold text-emerald-200">
                          {cards[currentCardIndex]?.definition}
                        </p>
                        {cards[currentCardIndex]?.example && (
                          <p className="text-xs italic text-slate-300 border-l-2 border-emerald-400/40 pl-3">
                            &quot;{cards[currentCardIndex].example}&quot;
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500">
                          {t('detail.flipHintBack')}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={currentCardIndex === 0}
                      onClick={() => {
                        setCurrentCardIndex((prev) => Math.max(0, prev - 1));
                        setIsFlipped(false);
                      }}
                      className="rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40 hover:text-white"
                    >
                      {t('detail.prevCard')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsFlipped(!isFlipped)}
                      className="rounded-xl border border-purple-500/40 bg-purple-500/15 px-4 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/25"
                    >
                      {t('detail.flipCard')}
                    </button>
                    <button
                      type="button"
                      disabled={currentCardIndex === cards.length - 1}
                      onClick={() => {
                        setCurrentCardIndex((prev) => Math.min(cards.length - 1, prev + 1));
                        setIsFlipped(false);
                      }}
                      className="rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40 hover:text-white"
                    >
                      {t('detail.nextCard')}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* IMAGE / DOCUMENT / WORKSHEET / LESSON PLAN VIEWER */}
          {detail.materialType !== 'AUDIO' && detail.materialType !== 'FLASHCARD_SET' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">
                    {detail.fileName || detail.title}
                  </h3>
                </div>

                {downloadSrc && (
                  <a
                    href={downloadSrc}
                    download={detail.fileName ?? undefined}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('detail.downloadFile')}</span>
                  </a>
                )}
              </div>

              {isImage && previewSrc ? (
                <div className="rounded-2xl border border-[#243244] bg-[#0B131E] p-4 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt={detail.title}
                    className="max-h-[560px] w-auto rounded-xl object-contain"
                  />
                </div>
              ) : isPdf && previewSrc ? (
                <iframe
                  src={previewSrc}
                  title={detail.title}
                  className="w-full h-[600px] rounded-2xl border border-[#243244] bg-white"
                />
              ) : hasFile && downloadSrc ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#243244] bg-[#0B131E] p-12 text-center min-h-[280px]">
                  <FileCode className="h-12 w-12 text-sky-400/80 mb-3" />
                  <h4 className="text-base font-bold text-white">{detail.fileName || detail.title}</h4>
                  <p className="text-xs text-slate-400 max-w-md mt-2">
                    {t('detail.officePreviewHint', {
                      mime: detail.mimeType ?? 'application/octet-stream',
                    })}
                  </p>
                  <a
                    href={downloadSrc}
                    download={detail.fileName ?? undefined}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t('detail.downloadFile')}</span>
                  </a>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#243244] bg-[#0B131E] p-12 text-center min-h-[260px]">
                  <FileCode className="h-12 w-12 text-sky-400/80 mb-3" />
                  <h4 className="text-base font-bold text-white">{detail.title}</h4>
                  <p className="text-xs text-slate-300 max-w-md mt-2">
                    {detail.description || t('detail.noFileAttachedNote')}
                  </p>
                  {detail.materialType === 'WORKSHEET' && (
                    <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                      {t('detail.worksheetPrintHint')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SHARING & ACCESS */}
      {activeTab === 'sharing' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Share2 className="h-4 w-4 text-sky-400" />
                <span>{t('share.activeSharesTitle')}</span>
              </h3>

              {detail.shares.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#243244] p-6 text-center text-xs text-slate-400">
                  {t('share.emptyShares')}
                </p>
              ) : (
                <div className="divide-y divide-[#1E293B]">
                  {detail.shares.map((share) => (
                    <div key={share.id} className="flex items-center justify-between py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              share.targetType === 'CLASS'
                                ? 'bg-sky-500/15 text-sky-400'
                                : 'bg-emerald-500/15 text-emerald-400'
                            }`}
                          >
                            {share.targetType}
                          </span>
                          <span className="text-xs font-semibold text-white">
                            {share.targetName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t('share.sharedOn', {
                            date: new Date(share.sharedAt).toLocaleDateString(
                              locale === 'en' ? 'en-US' : 'vi-VN',
                            ),
                          })}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRevokeShare(share.id)}
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
                      >
                        {t('share.revokeAccess')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
              <h3 className="text-sm font-bold text-white">{t('share.grantNewShare')}</h3>

              <div>
                <label className="text-xs font-semibold text-slate-300">
                  {t('share.targetTypeLabel')}
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShareTargetType('CLASS');
                      setSelectedTargetId(classes[0]?.id || '');
                    }}
                    className={`rounded-xl border py-2 text-center font-medium ${
                      shareTargetType === 'CLASS'
                        ? 'border-sky-500 bg-sky-500/10 text-sky-300 font-semibold'
                        : 'border-[#1E293B] bg-[#0B131E] text-slate-400'
                    }`}
                  >
                    {t('share.targetClass')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShareTargetType('STUDENT');
                      setSelectedTargetId(students[0]?.id || '');
                    }}
                    className={`rounded-xl border py-2 text-center font-medium ${
                      shareTargetType === 'STUDENT'
                        ? 'border-sky-500 bg-sky-500/10 text-sky-300 font-semibold'
                        : 'border-[#1E293B] bg-[#0B131E] text-slate-400'
                    }`}
                  >
                    {t('share.targetStudent')}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300">
                  {shareTargetType === 'CLASS'
                    ? t('share.selectClassLabel')
                    : t('share.selectStudentLabel')}
                </label>
                <select
                  value={selectedTargetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                >
                  {shareTargetType === 'CLASS'
                    ? classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    : students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName}
                        </option>
                      ))}
                </select>
              </div>

              <button
                type="button"
                disabled={busy || !selectedTargetId}
                onClick={handleShare}
                className="w-full rounded-xl bg-[#0EA5E9] py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
              >
                {busy ? t('share.sharing') : t('share.grantShareBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VIEW TRACKING LOGS */}
      {activeTab === 'tracking' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" />
              <span>{t('detail.trackingTitle')}</span>
            </h3>
            <span className="text-xs text-slate-400 font-semibold">
              {t('detail.totalViews', { count: detail.viewLogs.length })}
            </span>
          </div>

          {detail.viewLogs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#243244] p-8 text-center text-xs text-slate-400">
              {t('detail.emptyViews')}
            </p>
          ) : (
            <div className="divide-y divide-[#1E293B]">
              {detail.viewLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/10 text-sky-300 font-bold text-[11px]">
                      {log.viewerName.charAt(0)}
                    </div>
                    <div>
                      <p className="font-semibold text-white">{log.viewerName}</p>
                      <p className="text-[11px] text-slate-500">ID: {log.viewerUserId}</p>
                    </div>
                  </div>

                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(log.viewedAt).toLocaleString(
                      locale === 'en' ? 'en-US' : 'vi-VN',
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
