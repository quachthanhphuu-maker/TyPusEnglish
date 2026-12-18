import * as React from 'react';
import type {
  LanguageSkillCategory,
  ReportErrorCode,
  ScoreTrendPointDTO,
  SkillPerformanceItemDTO,
} from '@/modules/reports/contracts/report-contract';

export const KNOWN_REPORT_ERRORS: readonly ReportErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'CLASS_NOT_FOUND',
  'STUDENT_PROFILE_NOT_FOUND',
  'ENROLLMENT_NOT_FOUND',
  'GOAL_NOT_FOUND',
  'REPORT_NOT_FOUND',
  'REPORT_ARCHIVED',
  'REPORT_ALREADY_EXISTS_FOR_PERIOD',
  'PARENT_LINK_BLOCKED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function formatShortDate(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatDateTime(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function ScoreTrendSvgChart({
  points,
  title,
  subtitle,
  emptyText,
  locale,
}: {
  points: ScoreTrendPointDTO[];
  title: string;
  subtitle: string;
  emptyText: string;
  locale: 'vi' | 'en';
}) {
  const width = 640;
  const height = 210;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const coords = React.useMemo(() => {
    if (points.length === 0) return [];
    return points.map((p, idx) => {
      const x =
        points.length === 1
          ? padLeft + innerW / 2
          : padLeft + (idx / (points.length - 1)) * innerW;
      const clamped = Math.max(0, Math.min(100, p.percentage));
      const y = padTop + innerH - (clamped / 100) * innerH;
      return { ...p, x, y, clamped };
    });
  }, [points, innerH, innerW]);

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x.toFixed(1)},${padTop + innerH} ` +
        coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
        ` L ${coords[coords.length - 1].x.toFixed(1)},${padTop + innerH} Z`
      : '';

  return (
    <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
      <div>
        <h2 className="text-sm font-bold text-white">{title}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      {coords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-8 text-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <svg
              role="img"
              aria-label={title}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[460px] max-h-[240px]"
            >
              <defs>
                <linearGradient id="scoreTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 25, 50, 75, 100].map((tick) => {
                const y = padTop + innerH - (tick / 100) * innerH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#1E293B"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="#94A3B8"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#scoreTrendFill)" />}
              {coords.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                />
              )}

              {coords.map((pt) => (
                <g key={pt.submissionOrAssignmentId}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#0EA5E9"
                    stroke="#0B131E"
                    strokeWidth="2"
                  >
                    <title>
                      {`${pt.title}: ${pt.score}/${pt.maxPoints} (${pt.percentage}%)`}
                    </title>
                  </circle>
                  <text
                    x={pt.x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#94A3B8"
                  >
                    {formatShortDate(pt.date, locale)}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="flex flex-wrap gap-2">
            {points.slice(-6).map((pt) => (
              <div
                key={pt.submissionOrAssignmentId}
                className="rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 py-1 text-[11px] text-slate-300"
              >
                <span className="font-semibold text-white">{pt.title}</span>{' '}
                <span className="text-sky-300 font-bold tabular-nums">
                  {pt.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const SKILL_COLOR_MAP: Record<LanguageSkillCategory, string> = {
  LISTENING: 'bg-sky-400',
  SPEAKING: 'bg-violet-400',
  READING: 'bg-emerald-400',
  WRITING: 'bg-amber-400',
  GRAMMAR_VOCAB: 'bg-rose-400',
};

export function SkillBreakdownBars({
  items,
  emptyText,
  formatSkillLabel,
  formatQuestionMeta,
  noScoreLabel,
}: {
  items: SkillPerformanceItemDTO[];
  emptyText: string;
  formatSkillLabel: (skill: LanguageSkillCategory) => string;
  formatQuestionMeta: (count: number) => string;
  noScoreLabel: string;
}) {
  const hasAny = items.some((i) => i.questionCount > 0);
  if (!hasAny) {
    return (
      <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = item.accuracyPercent ?? 0;
        return (
          <div key={item.skill} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">
                  {formatSkillLabel(item.skill)}
                </span>
                <span className="text-[11px] text-slate-400">
                  ({formatQuestionMeta(item.questionCount)})
                </span>
              </div>
              <span className="font-bold tabular-nums text-slate-200">
                {item.accuracyPercent !== null ? `${item.accuracyPercent}%` : noScoreLabel}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0B131E] border border-[#1E293B]">
              <div
                className={`h-full rounded-full transition-all ${SKILL_COLOR_MAP[item.skill]}`}
                style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
