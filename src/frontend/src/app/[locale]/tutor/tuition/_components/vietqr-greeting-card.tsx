'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Landmark,
  Palette,
  QrCode,
  Sparkles,
} from 'lucide-react';
import type { TutorBankAccountDTO } from '@/modules/tuition/contracts/tuition-contract';

export type QrCardTheme = 'EMERALD' | 'GOLD' | 'INDIGO';

interface ThemePalette {
  bgStart: string;
  bgEnd: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  cardClass: string;
  pillClass: string;
}

const THEME_PALETTES: Record<QrCardTheme, ThemePalette> = {
  EMERALD: {
    bgStart: '#064E3B',
    bgEnd: '#0F172A',
    accent: '#34D399',
    badgeBg: 'rgba(16, 185, 129, 0.18)',
    badgeText: '#6EE7B7',
    cardClass:
      'from-emerald-950 via-emerald-900/80 to-slate-950 border-emerald-500/35',
    pillClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
  GOLD: {
    bgStart: '#78350F',
    bgEnd: '#1C1917',
    accent: '#FBBF24',
    badgeBg: 'rgba(245, 158, 11, 0.18)',
    badgeText: '#FDE68A',
    cardClass:
      'from-amber-950 via-amber-900/70 to-stone-950 border-amber-400/35',
    pillClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
  INDIGO: {
    bgStart: '#312E81',
    bgEnd: '#0F172A',
    accent: '#818CF8',
    badgeBg: 'rgba(99, 102, 241, 0.2)',
    badgeText: '#C7D2FE',
    cardClass:
      'from-indigo-950 via-indigo-900/75 to-slate-950 border-indigo-400/35',
    pillClass: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
  },
};

function formatVnd(amount: number, locale: 'vi' | 'en'): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'vi-VN').format(safe)} ₫`;
}

function buildVietQrUrl(
  bank: TutorBankAccountDTO,
  amountVnd: number,
  memo: string,
): string {
  const cleanAmount = Math.max(0, Math.round(amountVnd || 0));
  const params = new URLSearchParams({
    bankBin: bank.bankBin,
    accountNumber: bank.accountNumber,
    amount: String(cleanAmount),
    addInfo: memo.trim(),
    accountName: bank.accountHolderName,
  });
  return `/api/v1/tuition/vietqr?${params.toString()}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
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
  return lines.slice(0, 5);
}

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

function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

async function copyPlainText(text: string): Promise<void> {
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

export interface VietQrCardPrefill {
  amountVnd?: number;
  memo?: string;
  greeting?: string;
  studentName?: string;
  sessionSummary?: string;
  sessionDates?: string[];
  key?: string;
}

export interface VietQrGreetingCardProps {
  bankAccounts: TutorBankAccountDTO[];
  locale: 'vi' | 'en';
  onGoToBankTab?: () => void;
  prefill?: VietQrCardPrefill | null;
  studentName?: string;
  sessionSummary?: string;
  sessionDates?: string[];
}

export function VietQrGreetingCard({
  bankAccounts,
  locale,
  onGoToBankTab,
  prefill,
  studentName: studentNameProp,
  sessionSummary: sessionSummaryProp,
  sessionDates: sessionDatesProp,
}: VietQrGreetingCardProps) {
  const t = useTranslations('tuition.qrCard');

  const defaultBank =
    bankAccounts.find((b) => b.isDefault) ?? bankAccounts[0] ?? null;

  const [selectedBankId, setSelectedBankId] = React.useState<string>(
    defaultBank?.id ?? '',
  );
  const [amountInput, setAmountInput] = React.useState<string>(
    prefill?.amountVnd !== undefined ? String(Math.round(prefill.amountVnd)) : '1500000',
  );
  const [memo, setMemo] = React.useState<string>(
    prefill?.memo ?? t('defaultMemo'),
  );
  const [greeting, setGreeting] = React.useState<string>(
    prefill?.greeting ?? t('preset1Body'),
  );
  const [studentName, setStudentName] = React.useState<string>(
    prefill?.studentName ?? studentNameProp ?? '',
  );
  const [sessionSummary, setSessionSummary] = React.useState<string>(
    prefill?.sessionSummary ?? sessionSummaryProp ?? '',
  );
  const [sessionDates, setSessionDates] = React.useState<string[]>(
    prefill?.sessionDates ?? sessionDatesProp ?? [],
  );
  const [theme, setTheme] = React.useState<QrCardTheme>('EMERALD');

  const [exportBusy, setExportBusy] = React.useState(false);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = React.useState(false);

  React.useEffect(() => {
    if (!prefill?.key) return;
    if (prefill.amountVnd !== undefined) {
      setAmountInput(String(Math.max(0, Math.round(prefill.amountVnd))));
    }
    if (prefill.memo !== undefined) {
      setMemo(prefill.memo);
    }
    if (prefill.greeting !== undefined) {
      setGreeting(prefill.greeting);
    }
    setStudentName(prefill.studentName ?? studentNameProp ?? '');
    setSessionSummary(prefill.sessionSummary ?? sessionSummaryProp ?? '');
    setSessionDates(prefill.sessionDates ?? sessionDatesProp ?? []);
  }, [
    prefill?.key,
    prefill?.amountVnd,
    prefill?.memo,
    prefill?.greeting,
    prefill?.studentName,
    prefill?.sessionSummary,
    prefill?.sessionDates,
    studentNameProp,
    sessionSummaryProp,
    sessionDatesProp,
  ]);

  React.useEffect(() => {
    if (
      bankAccounts.length > 0 &&
      !bankAccounts.some((b) => b.id === selectedBankId)
    ) {
      const next = bankAccounts.find((b) => b.isDefault) ?? bankAccounts[0];
      setSelectedBankId(next?.id ?? '');
    }
  }, [bankAccounts, selectedBankId]);

  const activeBank =
    bankAccounts.find((b) => b.id === selectedBankId) ?? defaultBank;

  const amountNum = Math.max(0, Number(amountInput.replace(/[^\d]/g, '')) || 0);
  const formattedVnd = formatVnd(amountNum, locale);
  const palette = THEME_PALETTES[theme];

  const qrUrl = activeBank
    ? buildVietQrUrl(activeBank, amountNum, memo)
    : null;

  const presets: Array<{ id: string; label: string; body: string }> = [
    { id: 'p1', label: t('preset1Label'), body: t('preset1Body') },
    { id: 'p2', label: t('preset2Label'), body: t('preset2Body') },
    { id: 'p3', label: t('preset3Label'), body: t('preset3Body') },
  ];

  const activeSessionDatesText = sessionDates.join(', ');
  const hasSessionBreakdown = Boolean(
    sessionSummary.trim() || activeSessionDatesText.trim(),
  );

  const renderCanvasBlob = async (): Promise<Blob | null> => {
    if (!activeBank || !qrUrl || typeof document === 'undefined') return null;

    const width = 760;
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return null;

    mCtx.font = '600 22px system-ui, -apple-system, sans-serif';
    const wrappedGreeting = wrapCanvasText(
      mCtx,
      greeting.trim() || t('preset1Body'),
      width - 112,
    );

    const breakdownHeader = [
      studentName.trim() ? `${t('studentLabel')} ${studentName.trim()}` : '',
      sessionSummary.trim(),
    ]
      .filter(Boolean)
      .join(' • ');

    mCtx.font = '500 16px system-ui, -apple-system, sans-serif';
    const wrappedDates = activeSessionDatesText
      ? wrapCanvasText(mCtx, activeSessionDatesText, width - 152).slice(0, 3)
      : [];

    const textEnd = 140 + wrappedGreeting.length * 32;
    const amountBoxY = Math.max(280, textEnd + 14);
    const breakdownBoxH = hasSessionBreakdown
      ? 54 +
        (breakdownHeader ? 24 : 0) +
        wrappedDates.length * 22
      : 0;
    const breakdownY = amountBoxY + 98;
    const qrBoxY = hasSessionBreakdown ? breakdownY + breakdownBoxH + 22 : amountBoxY + 104;
    const qrBoxSize = 360;
    const height = Math.max(980, qrBoxY + qrBoxSize + 150);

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

    // Subtle border frame
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 28);
    ctx.stroke();

    // Header pill
    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, 56, 56, 260, 42, 21);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillText('TyPusEnglish · VietQR', 78, 83);

    // Greeting message
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    let textY = 140;
    for (const line of wrappedGreeting) {
      ctx.fillText(line, 56, textY);
      textY += 32;
    }

    // Highlighted amount pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    drawRoundedRect(ctx, 56, amountBoxY, width - 112, 82, 18);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(t('amountLabel').toUpperCase(), 80, amountBoxY + 30);
    ctx.fillStyle = palette.accent;
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(formattedVnd, 80, amountBoxY + 67);

    // Optional Session Breakdown above VietQR
    if (hasSessionBreakdown) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      drawRoundedRect(ctx, 56, breakdownY, width - 112, breakdownBoxH, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = palette.badgeText;
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(t('sessionsLabel').toUpperCase(), 76, breakdownY + 26);

      let by = breakdownY + 50;
      if (breakdownHeader) {
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '600 17px system-ui, -apple-system, sans-serif';
        ctx.fillText(breakdownHeader, 76, by);
        by += 24;
      }
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      for (const dateLine of wrappedDates) {
        ctx.fillText(dateLine, 76, by);
        by += 22;
      }
    }

    // White QR container
    const qrBoxX = (width - qrBoxSize) / 2;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
    ctx.fill();

    const qrImg = await loadCorsImage(qrUrl);
    if (qrImg) {
      ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 18, qrBoxSize - 36, qrBoxSize - 36);
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(activeBank.bankShortName, width / 2, qrBoxY + 150);
      ctx.font = 'bold 26px monospace';
      ctx.fillText(activeBank.accountNumber, width / 2, qrBoxY + 190);
      ctx.font = '16px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText(formattedVnd, width / 2, qrBoxY + 230);
      ctx.textAlign = 'left';
    }

    // Bank footer details
    const footerY = qrBoxY + qrBoxSize + 36;
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${activeBank.bankShortName} • ${activeBank.accountNumber}`,
      width / 2,
      footerY,
    );
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(activeBank.accountHolderName, width / 2, footerY + 30);
    if (memo.trim()) {
      ctx.fillStyle = palette.badgeText;
      ctx.font = '600 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${t('memoShort')}: ${memo.trim()}`, width / 2, footerY + 62);
    }
    ctx.textAlign = 'left';

    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        resolve(null);
      }
    });
  };

  const handleDownloadPng = async () => {
    if (exportBusy || !activeBank) return;
    setExportBusy(true);
    setStatusNotice(null);
    try {
      const blob = await renderCanvasBlob();
      if (!blob) {
        setStatusNotice(t('exportFallbackNotice'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vietqr-tuition-card.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusNotice(t('downloadSuccess'));
    } catch {
      setStatusNotice(t('exportFallbackNotice'));
    } finally {
      setExportBusy(false);
    }
  };

  const handleCopyCardImage = async () => {
    if (exportBusy || !activeBank) return;
    setExportBusy(true);
    setStatusNotice(null);
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard?.write ||
        typeof ClipboardItem === 'undefined'
      ) {
        setStatusNotice(t('copyImageUnsupported'));
        return;
      }
      const blob = await renderCanvasBlob();
      if (!blob) {
        setStatusNotice(t('copyImageUnsupported'));
        return;
      }
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      setStatusNotice(t('copyImageSuccess'));
    } catch {
      setStatusNotice(t('copyImageUnsupported'));
    } finally {
      setExportBusy(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!activeBank) return;
    const text = [
      greeting.trim(),
      '',
      studentName.trim() ? `${t('studentLabel')} ${studentName.trim()}` : '',
      sessionSummary.trim() ? `${t('sessionsLabel')}: ${sessionSummary.trim()}` : '',
      activeSessionDatesText ? `(${activeSessionDatesText})` : '',
      `${t('amountLabel')}: ${formattedVnd}`,
      `${t('bankLabel')}: ${activeBank.bankShortName} - ${activeBank.accountNumber} (${activeBank.accountHolderName})`,
      memo.trim() ? `${t('memoShort')}: ${memo.trim()}` : '',
    ]
      .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
      .join('\n');

    await copyPlainText(text);
    setCopiedMsg(true);
    setStatusNotice(t('copyMessageSuccess'));
    setTimeout(() => setCopiedMsg(false), 2500);
  };

  if (bankAccounts.length === 0 || !activeBank) {
    return (
      <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-3">
        <Landmark className="mx-auto h-9 w-9 text-sky-400" aria-hidden="true" />
        <h2 className="text-base font-bold text-white">{t('noBankTitle')}</h2>
        <p className="mx-auto max-w-md text-xs text-slate-400">
          {t('noBankDescription')}
        </p>
        {onGoToBankTab && (
          <button
            type="button"
            onClick={onGoToBankTab}
            className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>{t('goToBankBtn')}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left: Configuration Form */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#1E293B] pb-3">
          <QrCode className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-white">{t('title')}</h2>
            <p className="text-xs text-slate-400">{t('subtitle')}</p>
          </div>
        </div>

        {/* Bank selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-300">
            {t('bankLabel')}
          </label>
          <select
            value={activeBank.id}
            onChange={(e) => setSelectedBankId(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-sky-500"
          >
            {bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bankShortName} · {b.accountNumber} ({b.accountHolderName})
              </option>
            ))}
          </select>
        </div>

        {/* Amount + Memo */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              {t('amountLabel')}
            </label>
            <input
              type="number"
              min={0}
              step={10000}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-sky-500"
            />
            <p className="mt-1 text-[11px] font-semibold text-emerald-300">
              {formattedVnd}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              {t('memoLabel')}
            </label>
            <input
              type="text"
              maxLength={80}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={t('memoPlaceholder')}
              className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Greeting Presets + Textarea */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{t('greetingLabel')}</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setGreeting(p.body)}
                  className="rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/40 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={3}
            maxLength={320}
            value={greeting}
            onChange={(e) => setGreeting(e.target.value)}
            placeholder={t('greetingPlaceholder')}
            className="w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
          />
        </div>

        {/* Card Theme */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Palette className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>{t('themeLabel')}</span>
          </label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['EMERALD', t('themeEmerald')],
                ['GOLD', t('themeGold')],
                ['INDIGO', t('themeIndigo')],
              ] as Array<[QrCardTheme, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTheme(key)}
                className={`h-9 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  theme === key
                    ? THEME_PALETTES[key].pillClass
                    : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Export Actions */}
        <div className="grid gap-2.5 border-t border-[#1E293B] pt-4 sm:grid-cols-3">
          <button
            type="button"
            disabled={exportBusy}
            onClick={handleDownloadPng}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('downloadPngBtn')}</span>
          </button>

          <button
            type="button"
            disabled={exportBusy}
            onClick={handleCopyCardImage}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:border-sky-500/40 hover:text-white disabled:opacity-50"
          >
            <ImageIcon className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>{t('copyImageBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMessage}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#0068FF]/40 bg-[#0068FF]/15 px-3 text-xs font-semibold text-sky-300 hover:bg-[#0068FF]/25 hover:text-white"
          >
            {copiedMsg ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{t('copyMessageBtn')}</span>
          </button>
        </div>

        {statusNotice && (
          <p
            role="status"
            className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200"
          >
            {statusNotice}
          </p>
        )}
      </section>

      {/* Right: Live Pretty Card Preview */}
      <section className="flex flex-col items-center justify-center">
        <div
          className={`w-full max-w-md rounded-3xl border bg-gradient-to-br p-6 text-white shadow-2xl space-y-4 ${palette.cardClass}`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-bold ${palette.pillClass}`}
            >
              TyPusEnglish · VietQR
            </span>
            <span className="text-[11px] font-medium text-slate-300">
              {activeBank.bankShortName}
            </span>
          </div>

          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
            {greeting.trim() || t('preset1Body')}
          </p>

          <div className="rounded-2xl border border-white/10 bg-slate-950/55 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('amountLabel')}
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-white">
              {formattedVnd}
            </p>
          </div>

          {hasSessionBreakdown && (
            <div className="rounded-2xl border border-white/10 bg-slate-950/45 px-4 py-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  {t('sessionsLabel')}
                </span>
                {studentName.trim() && (
                  <span className="text-[11px] font-semibold text-white">
                    {t('studentLabel')} {studentName.trim()}
                  </span>
                )}
              </div>
              {sessionSummary.trim() && (
                <p className="text-xs font-semibold text-emerald-200">
                  {sessionSummary.trim()}
                </p>
              )}
              {sessionDates.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {sessionDates.map((d, idx) => (
                    <span
                      key={`${idx}-${d}`}
                      className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-200"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {qrUrl && (
            <div className="mx-auto flex w-fit items-center justify-center rounded-2xl bg-white p-3 shadow-inner">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`VietQR ${activeBank.bankShortName}`}
                className="h-52 w-52 object-contain"
              />
            </div>
          )}

          <div className="space-y-1 text-center text-xs">
            <p className="font-bold text-white">
              {activeBank.bankShortName} • {activeBank.accountNumber}
            </p>
            <p className="text-slate-300">{activeBank.accountHolderName}</p>
            {memo.trim() && (
              <p className="text-[11px] font-medium text-sky-200">
                {t('memoShort')}: {memo.trim()}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
