'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Download,
  FileCode,
  Layers,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { logMaterialViewAction } from '@/modules/materials/actions';
import type { StudentMaterialDetailDTO } from '@/modules/materials/contracts/material-contract';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

interface StudentMaterialDetailClientProps {
  locale: 'vi' | 'en';
  detail: StudentMaterialDetailDTO;
}

function formatSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec >= 0 ? Math.floor(sec) : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function StudentMaterialNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const t = useTranslations('materials');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">
        {t('student.notAccessibleTitle')}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {t('student.notAccessibleDescription')}
      </p>
      <Link
        href={`/${locale}/student/materials`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{t('student.backToMaterials')}</span>
      </Link>
    </div>
  );
}

export function StudentMaterialDetailClient({
  locale,
  detail,
}: StudentMaterialDetailClientProps) {
  const t = useTranslations('materials');
  const tClasses = useTranslations('classes');

  // Log view via useEffect on client mount instead of during RSC render (03-016)
  const loggedIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (loggedIdRef.current === detail.id) return;
    loggedIdRef.current = detail.id;
    logMaterialViewAction(detail.id).catch(() => {});
  }, [detail.id]);

  // Real HTML5 Audio state
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playbackSpeed, setPlaybackSpeed] = React.useState<number>(1.0);
  const [currentTime, setCurrentTime] = React.useState<number>(0);
  const [duration, setDuration] = React.useState<number>(
    detail.audioMetadata?.durationSeconds && detail.audioMetadata.durationSeconds > 0
      ? detail.audioMetadata.durationSeconds
      : 0,
  );
  const [loopA, setLoopA] = React.useState<number | null>(
    detail.audioMetadata?.loopPoints?.a ?? null,
  );
  const [loopB, setLoopB] = React.useState<number | null>(
    detail.audioMetadata?.loopPoints?.b ?? null,
  );

  React.useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Flashcards state
  const [cardIdx, setCardIdx] = React.useState(0);
  const [isFlipped, setIsFlipped] = React.useState(false);

  const cards = detail.flashcardSet?.cards ?? [];
  const transcripts = detail.audioMetadata?.transcripts ?? [];

  const hasFile = Boolean(detail.previewUrl || detail.downloadUrl || detail.fileName);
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

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !previewSrc) return;
    if (el.paused) {
      el.playbackRate = playbackSpeed;
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  };

  const handleSeek = (nextTime: number) => {
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  const handleAudioTimeUpdate = () => {
    const el = audioRef.current;
    if (!el) return;
    const now = el.currentTime;
    if (loopA !== null && loopB !== null && loopB > loopA && now >= loopB) {
      el.currentTime = loopA;
      setCurrentTime(loopA);
      return;
    }
    setCurrentTime(now);
  };

  const handleTranscriptClick = async (startTime: number) => {
    handleSeek(startTime);
    const el = audioRef.current;
    if (el && previewSrc) {
      el.playbackRate = playbackSpeed;
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        // ignore autoplay rejections in headless environments
      }
    }
  };

  const handlePronounce = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
    }
  };

  const maxRange =
    duration > 0
      ? duration
      : transcripts.length > 0
        ? Math.max(...transcripts.map((seg) => seg.endTime), 1)
        : 100;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={`/${locale}/student/materials`}
          className="inline-flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('student.backToMaterials')}</span>
        </Link>

        {downloadSrc && (
          <a
            href={downloadSrc}
            download={detail.fileName ?? undefined}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-xs text-slate-300 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('detail.downloadFile')}</span>
          </a>
        )}
      </div>

      {/* Material Header */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-2">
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
        <h1 className="text-2xl font-bold text-white font-heading">{detail.title}</h1>
        {detail.description && (
          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
            {detail.description}
          </p>
        )}
      </div>

      {/* AUDIO PLAYER */}
      {detail.materialType === 'AUDIO' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div className="flex items-center gap-2">
              <Music className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                {t('student.audioPracticeTitle')}
              </span>
            </div>
            <span className="font-mono text-xs text-sky-400">
              {formatSeconds(currentTime)} /{' '}
              {formatSeconds(duration > 0 ? duration : maxRange)}
            </span>
          </div>

          <audio
            ref={audioRef}
            src={previewSrc ?? undefined}
            preload="metadata"
            onLoadedMetadata={() => {
              const el = audioRef.current;
              if (!el) return;
              el.playbackRate = playbackSpeed;
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setDuration(el.duration);
              }
            }}
            onTimeUpdate={handleAudioTimeUpdate}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              if (loopA !== null && loopB !== null && loopB > loopA && audioRef.current) {
                audioRef.current.currentTime = loopA;
                audioRef.current.play().catch(() => {});
              } else {
                setIsPlaying(false);
              }
            }}
            controls
            className="w-full"
          />

          <input
            type="range"
            min={0}
            max={maxRange}
            step={0.5}
            value={Math.min(currentTime, maxRange)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            disabled={!previewSrc}
            className="w-full h-2 bg-[#0B131E] rounded-lg appearance-none cursor-pointer accent-[#0EA5E9] disabled:opacity-50"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!previewSrc}
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/30 disabled:opacity-40"
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
              </button>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] p-1 text-xs">
                {PLAYBACK_SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSpeedChange(s)}
                    className={`rounded-lg px-2 py-1 font-semibold ${
                      playbackSpeed === s
                        ? 'bg-[#0EA5E9] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setLoopA(Math.floor(currentTime))}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  loopA !== null
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                <span>
                  {loopA !== null
                    ? t('detail.pointA', { seconds: loopA })
                    : t('detail.setA')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setLoopB(Math.floor(currentTime))}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  loopB !== null
                    ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                <span>
                  {loopB !== null
                    ? t('detail.pointB', { seconds: loopB })
                    : t('detail.setB')}
                </span>
              </button>
              {(loopA !== null || loopB !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setLoopA(null);
                    setLoopB(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t('detail.clearLoop')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#1E293B] pt-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {t('student.transcriptHeading')}
            </h3>
            {transcripts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-xs text-slate-400">
                {t('detail.emptyTranscript')}
              </p>
            ) : (
              <div className="space-y-1.5">
                {transcripts.map((line, idx) => {
                  const isCurrent =
                    currentTime >= line.startTime &&
                    (idx === transcripts.length - 1
                      ? currentTime <= line.endTime
                      : currentTime < line.endTime);
                  return (
                    <button
                      key={`${line.startTime}-${idx}`}
                      type="button"
                      onClick={() => handleTranscriptClick(line.startTime)}
                      className={`w-full text-left rounded-xl p-3 text-xs cursor-pointer flex items-start gap-2.5 transition-colors ${
                        isCurrent
                          ? 'border border-sky-500/40 bg-sky-500/15 text-sky-200'
                          : 'border border-[#243244] bg-[#0B131E] text-slate-300 hover:border-sky-500/40'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-sky-400 font-bold shrink-0 mt-0.5">
                        {formatSeconds(line.startTime)} - {formatSeconds(line.endTime)}
                      </span>
                      <span className="flex-1">{line.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FLASHCARDS RUNNER */}
      {detail.materialType === 'FLASHCARD_SET' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3 text-xs">
            <span className="font-bold text-purple-400 uppercase tracking-wide flex items-center gap-2">
              <Layers className="h-4 w-4" />
              <span>{t('student.flashcardModeTitle')}</span>
            </span>
            {cards.length > 0 && (
              <span className="text-slate-400 font-medium">
                {t('detail.cardProgress', {
                  current: cardIdx + 1,
                  total: cards.length,
                })}
              </span>
            )}
          </div>

          {cards.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#243244] bg-[#0B131E] p-8 text-center text-xs text-slate-400">
              {t('detail.emptyFlashcards')}
            </p>
          ) : (
            <>
              <div
                onClick={() => setIsFlipped(!isFlipped)}
                className="mx-auto flex min-h-[220px] max-w-lg cursor-pointer flex-col items-center justify-center rounded-3xl border border-[#243244] bg-[#0B131E] p-8 text-center shadow-xl hover:border-purple-500/40 select-none"
              >
                {!isFlipped ? (
                  <div className="space-y-3">
                    <span className="text-[10px] uppercase font-bold text-purple-400">
                      {t('student.termLabel')}
                    </span>
                    <h2 className="text-3xl font-black text-white">
                      {cards[cardIdx]?.term}
                    </h2>
                    {cards[cardIdx]?.phonetic && (
                      <p className="font-mono text-xs text-slate-400">
                        {cards[cardIdx].phonetic}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePronounce(cards[cardIdx].term);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/20 px-3 py-1 text-xs text-purple-300"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{t('detail.pronounce')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <span className="text-[10px] uppercase font-bold text-emerald-400">
                      {t('student.meaningLabel')}
                    </span>
                    <p className="text-base font-semibold text-emerald-200">
                      {cards[cardIdx]?.definition}
                    </p>
                    {cards[cardIdx]?.example && (
                      <p className="text-xs italic text-slate-300">
                        &quot;{cards[cardIdx].example}&quot;
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={() => {
                    setCardIdx((prev) => Math.max(0, prev - 1));
                    setIsFlipped(false);
                  }}
                  className="rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-30"
                >
                  {t('detail.prevCard')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFlipped(!isFlipped)}
                  className="rounded-xl border border-purple-500/40 bg-purple-500/15 px-4 py-2 text-xs font-semibold text-purple-300"
                >
                  {t('detail.flipCard')}
                </button>
                <button
                  type="button"
                  disabled={cardIdx === cards.length - 1}
                  onClick={() => {
                    setCardIdx((prev) => Math.min(cards.length - 1, prev + 1));
                    setIsFlipped(false);
                  }}
                  className="rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-30"
                >
                  {t('detail.nextCard')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* IMAGE / DOCUMENT / WORKSHEET VIEWER */}
      {detail.materialType !== 'AUDIO' && detail.materialType !== 'FLASHCARD_SET' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-4">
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
            <div className="p-8 text-center space-y-3 rounded-2xl border border-[#243244] bg-[#0B131E]">
              <FileCode className="mx-auto h-12 w-12 text-sky-400" />
              <h3 className="text-base font-bold text-white">
                {detail.fileName || detail.title}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {t('detail.officePreviewHint', {
                  mime: detail.mimeType ?? 'application/octet-stream',
                })}
              </p>
              <a
                href={downloadSrc}
                download={detail.fileName ?? undefined}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow"
              >
                <Download className="h-4 w-4" />
                <span>{t('detail.downloadFile')}</span>
              </a>
            </div>
          ) : (
            <div className="p-8 text-center space-y-3 rounded-2xl border border-[#243244] bg-[#0B131E]">
              <FileCode className="mx-auto h-12 w-12 text-sky-400" />
              <h3 className="text-base font-bold text-white">{detail.title}</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {detail.description || t('student.openOrDownloadPrompt')}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
