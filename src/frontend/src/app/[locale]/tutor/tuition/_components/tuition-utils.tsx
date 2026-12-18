import * as React from 'react';
import type {
  RevenueSeriesPointDTO,
  TuitionCurrencyCode,
  TuitionErrorCode,
} from '@/modules/tuition/contracts/tuition-contract';

export const KNOWN_TUITION_ERRORS: readonly TuitionErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'CLASS_NOT_FOUND',
  'ENROLLMENT_NOT_FOUND',
  'FEE_PLAN_NOT_FOUND',
  'CHARGE_NOT_FOUND',
  'PAYMENT_NOT_FOUND',
  'BANK_ACCOUNT_NOT_FOUND',
  'INQUIRY_NOT_FOUND',
  'ATTACHMENT_NOT_FOUND',
  'OVERPAYMENT_NOT_ALLOWED',
  'DUPLICATE_REVERSAL',
  'MISMATCHED_REVERSAL',
  'PAYMENT_NOT_CONFIRMED',
  'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function formatTuitionMoney(
  amountMinor: number,
  currencyCode: TuitionCurrencyCode,
  locale: 'vi' | 'en',
): string {
  const numLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  if (currencyCode === 'USD') {
    return new Intl.NumberFormat(numLocale, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountMinor / 100);
  }
  return new Intl.NumberFormat(numLocale, {
    style: 'currency',
    currency: 'VND',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

export function newIdempotencyKey(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function RevenueGrowthSvgChart({
  points,
  currencyCode,
  locale,
  title,
  emptyText,
}: {
  points: RevenueSeriesPointDTO[];
  currencyCode: TuitionCurrencyCode;
  locale: 'vi' | 'en';
  title: string;
  emptyText: string;
}) {
  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-8 text-center text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.chargedMinor, p.collectedMinor)),
  );
  const width = 620;
  const height = 200;
  const padLeft = 20;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const step = innerW / points.length;
  const barW = Math.min(22, Math.max(8, step * 0.28));

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={title}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[440px] max-h-[220px]"
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + innerH - ratio * innerH;
            return (
              <line
                key={ratio}
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1E293B"
                strokeDasharray="3 3"
              />
            );
          })}

          {points.map((pt, i) => {
            const cx = padLeft + i * step + step / 2;
            const chargedH = (pt.chargedMinor / maxVal) * innerH;
            const collectedH = (pt.collectedMinor / maxVal) * innerH;
            return (
              <g key={pt.periodLabel}>
                <rect
                  x={cx - barW - 2}
                  y={padTop + innerH - chargedH}
                  width={barW}
                  height={Math.max(2, chargedH)}
                  rx="3"
                  fill="#38BDF8"
                  opacity="0.45"
                >
                  <title>{`${pt.periodLabel}: ${formatTuitionMoney(pt.chargedMinor, currencyCode, locale)}`}</title>
                </rect>
                <rect
                  x={cx + 2}
                  y={padTop + innerH - collectedH}
                  width={barW}
                  height={Math.max(2, collectedH)}
                  rx="3"
                  fill="#34D399"
                >
                  <title>{`${pt.periodLabel}: ${formatTuitionMoney(pt.collectedMinor, currencyCode, locale)}`}</title>
                </rect>
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#94A3B8"
                >
                  {pt.periodLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
