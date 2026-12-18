import type { LearningStreakSummaryDTO } from '../contracts/report-contract';

export const DEFAULT_REPORT_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function isValidIanaTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timeZone?: string | null): string {
  if (typeof timeZone === 'string' && timeZone.trim().length > 0) {
    const trimmed = timeZone.trim();
    if (isValidIanaTimezone(trimmed)) {
      return trimmed;
    }
  }
  return DEFAULT_REPORT_TIMEZONE;
}

export function formatLocalDate(date: Date, timeZone: string): string {
  const safeTz = normalizeTimezone(timeZone);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function shiftUtcDateDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + deltaDays);
  const shifted = new Date(utc);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeStreakSummary(
  localDates: Iterable<string>,
  timeZone: string,
  now: Date = new Date(),
): LearningStreakSummaryDTO {
  const safeTz = normalizeTimezone(timeZone);
  const validDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  const dateSet = new Set<string>();
  for (const raw of Array.from(localDates)) {
    if (typeof raw === 'string' && validDatePattern.test(raw)) {
      dateSet.add(raw);
    }
  }

  const todayStr = formatLocalDate(now, safeTz);
  const yesterdayStr = shiftUtcDateDays(todayStr, -1);
  const todayActive = dateSet.has(todayStr);

  let currentStreakDays = 0;
  let cursor: string | null = todayActive
    ? todayStr
    : dateSet.has(yesterdayStr)
      ? yesterdayStr
      : null;

  while (cursor && dateSet.has(cursor)) {
    currentStreakDays += 1;
    cursor = shiftUtcDateDays(cursor, -1);
  }

  const sortedAsc = Array.from(dateSet).sort();
  let longestStreakDays = 0;
  let run = 0;
  let prevDate: string | null = null;

  for (const curr of sortedAsc) {
    if (prevDate && shiftUtcDateDays(prevDate, 1) === curr) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) {
      longestStreakDays = run;
    }
    prevDate = curr;
  }

  const windowStartStr = shiftUtcDateDays(todayStr, -29);
  const recentActiveLocalDates = sortedAsc.filter(
    (d) => d >= windowStartStr && d <= todayStr,
  );

  return {
    currentStreakDays,
    longestStreakDays,
    totalActiveDays: dateSet.size,
    timezone: safeTz,
    todayActive,
    recentActiveLocalDates,
  };
}
