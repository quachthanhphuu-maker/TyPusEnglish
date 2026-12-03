'use client';

import * as React from 'react';
import { Music, Pause, Play, Repeat, RotateCcw } from 'lucide-react';
import type { AudioTranscriptSegmentDTO } from '@/modules/materials/contracts/material-contract';

export const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

export interface AudioDrillPlayerLabels {
  title: string;
  subtitle: string;
  setA: string;
  setB: string;
  pointA: (seconds: number) => string;
  pointB: (seconds: number) => string;
  clearLoop: string;
  transcriptHeading: string;
  emptyTranscript: string;
  noSourceHint?: string;
}

interface AudioDrillPlayerProps {
  audioSrc: string | null;
  initialDurationSeconds?: number;
  initialLoopPoints?: { a: number; b: number } | null;
  transcripts: AudioTranscriptSegmentDTO[];
  labels: AudioDrillPlayerLabels;
}

function formatSeconds(sec: number): string {
  const safe = Number.isFinite(sec) && sec >= 0 ? Math.floor(sec) : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function AudioDrillPlayer({
  audioSrc,
  initialDurationSeconds,
  initialLoopPoints,
  transcripts,
  labels,
}: AudioDrillPlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playbackSpeed, setPlaybackSpeed] = React.useState<number>(1.0);
  const [currentTime, setCurrentTime] = React.useState<number>(0);
  const [duration, setDuration] = React.useState<number>(
    initialDurationSeconds && initialDurationSeconds > 0 ? initialDurationSeconds : 0,
  );
  const [loopA, setLoopA] = React.useState<number | null>(initialLoopPoints?.a ?? null);
  const [loopB, setLoopB] = React.useState<number | null>(initialLoopPoints?.b ?? null);

  React.useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(initialDurationSeconds && initialDurationSeconds > 0 ? initialDurationSeconds : 0);
    setLoopA(initialLoopPoints?.a ?? null);
    setLoopB(initialLoopPoints?.b ?? null);
  }, [audioSrc, initialDurationSeconds, initialLoopPoints]);

  React.useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, audioSrc]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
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

  const handleTimeUpdate = () => {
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

  const handleLoadedMetadata = () => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackSpeed;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setDuration(el.duration);
    }
  };

  const handleTranscriptClick = async (startTime: number) => {
    handleSeek(startTime);
    const el = audioRef.current;
    if (el && audioSrc) {
      el.playbackRate = playbackSpeed;
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        // Autoplay or missing codec in test environment
      }
    }
  };

  const maxRange =
    duration > 0
      ? duration
      : transcripts.length > 0
        ? Math.max(...transcripts.map((t) => t.endTime), 1)
        : 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1E293B] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Music className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{labels.title}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{labels.subtitle}</p>
          </div>
        </div>

        <span className="font-mono text-xs text-sky-400 font-bold bg-[#0B131E] px-3 py-1.5 rounded-xl border border-[#243244] self-start sm:self-auto">
          {formatSeconds(currentTime)} / {formatSeconds(duration > 0 ? duration : maxRange)}
        </span>
      </div>

      {/* Hidden/native HTML5 audio element wired to real state & controls */}
      <audio
        ref={audioRef}
        src={audioSrc ?? undefined}
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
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
        className="w-full"
        controls
      />

      {!audioSrc && labels.noSourceHint && (
        <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] px-4 py-3 text-xs text-slate-400">
          {labels.noSourceHint}
        </p>
      )}

      {/* Seek Slider */}
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={maxRange}
          step={0.5}
          value={Math.min(currentTime, maxRange)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          disabled={!audioSrc}
          className="w-full h-2 bg-[#0B131E] rounded-lg appearance-none cursor-pointer accent-[#0EA5E9] disabled:opacity-50"
        />
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!audioSrc}
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/30 hover:opacity-90 disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
          </button>

          {/* 6 Playback Speeds: 0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] p-1 text-xs">
            {PLAYBACK_SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleSpeedChange(s)}
                aria-pressed={playbackSpeed === s}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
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

        {/* A-B Loop Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLoopA(Math.floor(currentTime))}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              loopA !== null
                ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                : 'border-[#243244] bg-[#0B131E] text-slate-400 hover:text-white'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>{loopA !== null ? labels.pointA(loopA) : labels.setA}</span>
          </button>

          <button
            type="button"
            onClick={() => setLoopB(Math.floor(currentTime))}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              loopB !== null
                ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                : 'border-[#243244] bg-[#0B131E] text-slate-400 hover:text-white'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>{loopB !== null ? labels.pointB(loopB) : labels.setB}</span>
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
              <span>{labels.clearLoop}</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Synchronized Transcript */}
      <div className="space-y-2 border-t border-[#1E293B] pt-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {labels.transcriptHeading}
        </h4>

        {transcripts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-xs text-slate-400">
            {labels.emptyTranscript}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {transcripts.map((seg, idx) => {
              const isCurrent =
                currentTime >= seg.startTime &&
                (idx === transcripts.length - 1 ? currentTime <= seg.endTime : currentTime < seg.endTime);
              return (
                <button
                  key={`${seg.startTime}-${idx}`}
                  type="button"
                  onClick={() => handleTranscriptClick(seg.startTime)}
                  className={`w-full text-left flex items-start gap-3 rounded-xl p-2.5 text-xs cursor-pointer transition-colors ${
                    isCurrent
                      ? 'border border-sky-500/40 bg-sky-500/15 text-sky-200'
                      : 'border border-[#243244] bg-[#0B131E] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="font-mono text-[11px] text-sky-400 font-bold shrink-0 mt-0.5">
                    {formatSeconds(seg.startTime)} - {formatSeconds(seg.endTime)}
                  </span>
                  <span className="flex-1 leading-relaxed">{seg.text}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
