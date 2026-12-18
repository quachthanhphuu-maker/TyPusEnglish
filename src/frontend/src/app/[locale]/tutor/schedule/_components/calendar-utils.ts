import type {
  LessonErrorCode,
  TutorHolidayDTO,
} from '@/modules/lessons/contracts/lesson-contract';

export const KNOWN_LESSON_ERRORS: readonly LessonErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'CLASS_NOT_FOUND',
  'CLASS_ARCHIVED',
  'LESSON_NOT_FOUND',
  'SERIES_NOT_FOUND',
  'HOLIDAY_NOT_FOUND',
  'RESCHEDULE_REQUEST_NOT_FOUND',
  'RESCHEDULE_ALREADY_RESOLVED',
  'STUDENT_PROFILE_NOT_FOUND',
  'ENROLLMENT_INACTIVE',
  'MATERIAL_NOT_FOUND',
  'LESSON_PLAN_NOT_FOUND',
  'ASSIGNMENT_NOT_FOUND',
  'SCHEDULE_CONFLICT',
  'UNSAFE_MEETING_URL',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function isSafeMeetingUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toDateKey(date: Date, timeZone = 'Asia/Ho_Chi_Minh'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatTimeRange(
  startIso: string,
  endIso: string,
  locale: 'vi' | 'en',
  timeZone?: string,
): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const fmt = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function formatDateTimeShort(
  iso: string,
  locale: 'vi' | 'en',
  timeZone?: string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

export function getWeekDates(anchorDateKey: string): string[] {
  const base = new Date(`${anchorDateKey}T12:00:00Z`);
  const day = base.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(base.getTime() + diffToMonday * 86_400_000);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  }
  return days;
}

export function getMonthGridDates(anchorDateKey: string): string[] {
  const [yStr, mStr] = anchorDateKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstOfMonth = new Date(Date.UTC(year, monthIdx, 1, 12));
  const firstDay = firstOfMonth.getUTCDay();
  const offset = firstDay === 0 ? -6 : 1 - firstDay;
  const gridStart = new Date(firstOfMonth.getTime() + offset * 86_400_000);
  const cells: string[] = [];
  for (let i = 0; i < 35; i++) {
    cells.push(new Date(gridStart.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  }
  return cells;
}

export function shiftAnchorDate(
  anchorDateKey: string,
  viewMode: 'DAY' | 'WEEK' | 'MONTH',
  direction: -1 | 1,
): string {
  const base = new Date(`${anchorDateKey}T12:00:00Z`);
  if (viewMode === 'DAY') {
    return new Date(base.getTime() + direction * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  if (viewMode === 'WEEK') {
    return new Date(base.getTime() + direction * 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  const shifted = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + direction, 1, 12),
  );
  return shifted.toISOString().slice(0, 10);
}

export function findHolidaysForDate(
  dateKey: string,
  holidays: TutorHolidayDTO[],
): TutorHolidayDTO[] {
  const monthDay = dateKey.slice(5); // MM-DD
  return holidays.filter((h) => {
    if (dateKey >= h.startDate && dateKey <= h.endDate) return true;
    if (h.isRecurringYearly) {
      const startMd = h.startDate.slice(5);
      const endMd = h.endDate.slice(5);
      return startMd <= endMd
        ? monthDay >= startMd && monthDay <= endMd
        : monthDay >= startMd || monthDay <= endMd;
    }
    return false;
  });
}

export function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}
