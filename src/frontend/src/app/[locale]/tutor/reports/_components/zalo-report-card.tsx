'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Palette,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';

export type ReportCardTheme = 'EMERALD' | 'SKY' | 'AMBER';

interface ReportThemePalette {
  bgStart: string;
  bgEnd: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  cardClass: string;
  pillClass: string;
}

const REPORT_THEMES: Record<ReportCardTheme, ReportThemePalette> = {
  EMERALD: {
    bgStart: '#064E3B',
    bgEnd: '#0B131E',
    accent: '#34D399',
    badgeBg: 'rgba(16, 185, 129, 0.18)',
    badgeText: '#6EE7B7',
    cardClass:
      'from-emerald-950 via-emerald-900/75 to-[#0B131E] border-emerald-500/35',
    pillClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
  SKY: {
    bgStart: '#0C4A6E',
    bgEnd: '#0B131E',
    accent: '#38BDF8',
    badgeBg: 'rgba(14, 165, 233, 0.18)',
    badgeText: '#7DD3FC',
    cardClass:
      'from-sky-950 via-sky-900/75 to-[#0B131E] border-sky-500/35',
    pillClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  AMBER: {
    bgStart: '#78350F',
    bgEnd: '#111827',
    accent: '#FBBF24',
    badgeBg: 'rgba(245, 158, 11, 0.18)',
    badgeText: '#FDE68A',
    cardClass:
      'from-amber-950 via-amber-900/70 to-slate-950 border-amber-400/35',
    pillClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

async function copyTextSafely(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return;
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.left = '-9999px';
  document.body.appendChild(el);
  el.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(el);
  }
}

export interface ZaloReportCardData {
  studentName: string;
  className: string;
  subjectLabel?: string | null;
  periodLabel: string;
  attendanceRatePercent: number;
  averageScorePercent: number | null;
  homeworkCompletionRatePercent: number;
  tutorComments: string;
  strengths?: string | null;
  nextGoals?: string[];
  centerName?: string;
}

export interface ZaloReportCardProps {
  locale: 'vi' | 'en';
  data: ZaloReportCardData;
}

export function ZaloReportCard({ locale, data }: ZaloReportCardProps) {
  const t = useTranslations('reports.zaloCard');

  const [theme, setTheme] = React.useState<ReportCardTheme>('EMERALD');
  const [centerName, setCenterName] = React.useState<string>(
    data.centerName?.trim() || t('defaultCenterName'),
  );
  const [comments, setComments] = React.useState<string>(data.tutorComments);
  const [strengths, setStrengths] = React.useState<string>(data.strengths ?? '');
  const [nextGoalsText, setNextGoalsText] = React.useState<string>(
    (data.nextGoals ?? []).join('\n'),
  );

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = React.useState(false);

  React.useEffect(() => {
    setComments(data.tutorComments);
    setStrengths(data.strengths ?? '');
    setNextGoalsText((data.nextGoals ?? []).join('\n'));
    if (data.centerName?.trim()) {
      setCenterName(data.centerName.trim());
    }
  }, [
    data.studentName,
    data.className,
    data.periodLabel,
    data.tutorComments,
    data.strengths,
    data.nextGoals,
    data.centerName,
  ]);

  const palette = REPORT_THEMES[theme];
  const avgScoreText =
    data.averageScorePercent !== null ? `${data.averageScorePercent}%` : '--';
  const parsedGoals = React.useMemo(
    () =>
      nextGoalsText
        .split('\n')
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 4),
    [nextGoalsText],
  );

  const renderPngBlob = async (): Promise<Blob | null> => {
    if (typeof document === 'undefined') return null;

    const width = 800;
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return null;

    mCtx.font = '500 20px system-ui, -apple-system, sans-serif';
    const commentLines = wrapCanvasText(mCtx, comments.trim() || '-', width - 140, 6);
    mCtx.font = '500 18px system-ui, -apple-system, sans-serif';
    const strengthLines = strengths.trim()
      ? wrapCanvasText(mCtx, strengths.trim(), width - 140, 3)
      : [];
    const goalLines = parsedGoals.flatMap((g) =>
      wrapCanvasText(mCtx, `• ${g}`, width - 140, 2),
    );

    const dynamicHeight =
      460 +
      Math.max(commentLines.length, 2) * 30 +
      (strengthLines.length > 0 ? 74 + strengthLines.length * 26 : 0) +
      (goalLines.length > 0 ? 74 + goalLines.length * 26 : 0);

    const height = Math.max(780, dynamicHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, palette.bgStart);
    grad.addColorStop(1, palette.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Outer frame
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 28);
    ctx.stroke();

    // Header badge + Period
    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, 52, 52, 300, 40, 20);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(centerName.trim() || t('defaultCenterName'), 72, 78);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(data.periodLabel, width - 56, 78);
    ctx.textAlign = 'left';

    // Student Name & Class
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(data.studentName, 52, 144);

    ctx.fillStyle = palette.badgeText;
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    const classLine = data.subjectLabel
      ? `${data.className} • ${data.subjectLabel}`
      : data.className;
    ctx.fillText(classLine, 52, 178);

    // 3 KPI Boxes
    const boxW = (width - 104 - 32) / 3;
    const kpiY = 210;
    const kpis: Array<{ label: string; value: string; color: string }> = [
      {
        label: t('attendanceLabel'),
        value: `${data.attendanceRatePercent}%`,
        color: '#38BDF8',
      },
      {
        label: t('avgScoreLabel'),
        value: avgScoreText,
        color: palette.accent,
      },
      {
        label: t('homeworkLabel'),
        value: `${data.homeworkCompletionRatePercent}%`,
        color: '#FBBF24',
      },
    ];

    kpis.forEach((kpi, idx) => {
      const bx = 52 + idx * (boxW + 16);
      ctx.fillStyle = 'rgba(11, 19, 30, 0.72)';
      drawRoundedRect(ctx, bx, kpiY, boxW, 96, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(kpi.label.toUpperCase(), bx + 18, kpiY + 32);

      ctx.fillStyle = kpi.color;
      ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(kpi.value, bx + 18, kpiY + 74);
    });

    // Tutor Comments card
    let cursorY = 334;
    const commentBoxH = 56 + Math.max(commentLines.length, 2) * 30;
    ctx.fillStyle = 'rgba(11, 19, 30, 0.68)';
    drawRoundedRect(ctx, 52, cursorY, width - 104, commentBoxH, 18);
    ctx.fill();

    ctx.fillStyle = palette.badgeText;
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(t('commentLabel').toUpperCase(), 72, cursorY + 30);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    let cy = cursorY + 64;
    for (const line of commentLines) {
      ctx.fillText(line, 72, cy);
      cy += 30;
    }
    cursorY += commentBoxH + 18;

    // Strengths box (if present)
    if (strengthLines.length > 0) {
      const boxH = 52 + strengthLines.length * 26;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      drawRoundedRect(ctx, 52, cursorY, width - 104, boxH, 16);
      ctx.fill();
      ctx.fillStyle = '#6EE7B7';
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(t('strengthsLabel').toUpperCase(), 72, cursorY + 28);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      let sy = cursorY + 56;
      for (const line of strengthLines) {
        ctx.fillText(line, 72, sy);
        sy += 26;
      }
      cursorY += boxH + 16;
    }

    // Next Goals box (if present)
    if (goalLines.length > 0) {
      const boxH = 52 + goalLines.length * 26;
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      drawRoundedRect(ctx, 52, cursorY, width - 104, boxH, 16);
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(t('nextGoalsLabel').toUpperCase(), 72, cursorY + 28);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      let gy = cursorY + 56;
      for (const line of goalLines) {
        ctx.fillText(line, 72, gy);
        gy += 26;
      }
    }

    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        resolve(null);
      }
    });
  };

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = data.studentName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    a.download = `report-${safeName || 'student'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyImage = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const blob = await renderPngBlob();
      if (!blob) {
        setNotice(t('exportError'));
        return;
      }
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.write &&
        typeof ClipboardItem !== 'undefined'
      ) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob }),
          ]);
          setNotice(t('copyImageSuccess'));
          return;
        } catch {
          // Fall back to download below
        }
      }
      triggerDownload(blob);
      setNotice(t('copyImageFallback'));
    } catch {
      setNotice(t('exportError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const blob = await renderPngBlob();
      if (!blob) {
        setNotice(t('exportError'));
        return;
      }
      triggerDownload(blob);
      setNotice(t('downloadSuccess'));
    } catch {
      setNotice(t('exportError'));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyMessage = async () => {
    const greetingLine =
      locale === 'en'
        ? `Dear Parent, here is the learning progress summary for ${data.studentName} (${data.className}) — ${data.periodLabel}:`
        : `Kính gửi Quý phụ huynh báo cáo học tập của em ${data.studentName} (${data.className}) — ${data.periodLabel}:`;

    const summaryLines = [
      greetingLine,
      `- ${t('attendanceLabel')}: ${data.attendanceRatePercent}% | ${t('avgScoreLabel')}: ${avgScoreText} | ${t('homeworkLabel')}: ${data.homeworkCompletionRatePercent}%`,
      comments.trim() ? `\n${comments.trim()}` : '',
      strengths.trim() ? `\n✓ ${t('strengthsLabel')}: ${strengths.trim()}` : '',
      parsedGoals.length > 0
        ? `\n🎯 ${t('nextGoalsLabel')}:\n${parsedGoals.map((g) => `• ${g}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await copyTextSafely(summaryLines);
    setCopiedMsg(true);
    setNotice(t('copyMessageSuccess'));
    setTimeout(() => setCopiedMsg(false), 2500);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      {/* Editor Controls */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0B131E] p-4 sm:p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {t('centerNameLabel')}
            </label>
            <input
              type="text"
              maxLength={60}
              value={centerName}
              onChange={(e) => setCenterName(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-1">
              <Palette className="h-3.5 w-3.5 text-sky-400" />
              <span>{t('themeLabel')}</span>
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['EMERALD', t('themeEmerald')],
                  ['SKY', t('themeSky')],
                  ['AMBER', t('themeAmber')],
                ] as Array<[ReportCardTheme, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`h-9 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                    theme === key
                      ? REPORT_THEMES[key].pillClass
                      : 'border-[#243244] bg-[#131E2B] text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            {t('commentLabel')}
          </label>
          <textarea
            rows={4}
            maxLength={450}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-3 text-xs text-white outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            {t('strengthsLabel')}
          </label>
          <input
            type="text"
            maxLength={180}
            value={strengths}
            onChange={(e) => setStrengths(e.target.value)}
            className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            {t('nextGoalsLabel')}
          </label>
          <textarea
            rows={2}
            value={nextGoalsText}
            onChange={(e) => setNextGoalsText(e.target.value)}
            className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white outline-none focus:border-sky-500"
          />
        </div>

        <div className="grid gap-2 pt-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleCopyImage}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0068FF] px-3 text-xs font-bold text-white hover:bg-[#0055D4] disabled:opacity-50"
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('copyImageBtn')}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadPng}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs font-semibold text-slate-200 hover:border-sky-500/40 hover:text-white disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('downloadPngBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMessage}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
          >
            {copiedMsg ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{t('copyMessageBtn')}</span>
          </button>
        </div>

        {notice && (
          <p
            role="status"
            className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200"
          >
            {notice}
          </p>
        )}
      </div>

      {/* Live Preview Card */}
      <div className="flex items-start justify-center">
        <div
          className={`w-full rounded-3xl border bg-gradient-to-br p-6 text-white shadow-2xl space-y-4 ${palette.cardClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-bold ${palette.pillClass}`}
            >
              {centerName.trim() || t('defaultCenterName')}
            </span>
            <span className="text-xs font-semibold text-slate-300">
              {data.periodLabel}
            </span>
          </div>

          <div>
            <h3 className="text-xl font-extrabold text-white">
              {data.studentName}
            </h3>
            <p className="text-xs font-medium text-sky-200">
              {data.subjectLabel
                ? `${data.className} • ${data.subjectLabel}`
                : data.className}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t('attendanceLabel')}
              </p>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-sky-300">
                {data.attendanceRatePercent}%
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t('avgScoreLabel')}
              </p>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-300">
                {avgScoreText}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t('homeworkLabel')}
              </p>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-300">
                {data.homeworkCompletionRatePercent}%
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>{t('commentLabel')}</span>
            </p>
            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-100">
              {comments.trim() || '-'}
            </p>
          </div>

          {strengths.trim() && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                <span>{t('strengthsLabel')}</span>
              </p>
              <p className="mt-1 text-slate-100">{strengths.trim()}</p>
            </div>
          )}

          {parsedGoals.length > 0 && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2.5 text-xs">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                <Target className="h-3 w-3" aria-hidden="true" />
                <span>{t('nextGoalsLabel')}</span>
              </p>
              <ul className="mt-1 space-y-0.5 text-slate-100">
                {parsedGoals.map((goal, idx) => (
                  <li key={`${idx}-${goal}`}>• {goal}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
