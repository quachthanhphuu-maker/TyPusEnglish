export interface HolidayRangeLike {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isRecurringYearly: boolean;
}

export function isValidIanaTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function getTimeZoneOffsetMs(utcGuessMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(utcGuessMs));
  const lookup: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup[part.type] = Number(part.value);
    }
  }

  const hour = lookup.hour === 24 ? 0 : lookup.hour ?? 0;
  const asUtc = Date.UTC(
    lookup.year ?? 1970,
    (lookup.month ?? 1) - 1,
    lookup.day ?? 1,
    hour,
    lookup.minute ?? 0,
    lookup.second ?? 0,
  );

  return asUtc - utcGuessMs;
}

/**
 * Converts a local calendar date (`YYYY-MM-DD`) and local clock time (`HH:mm`)
 * in `timeZone` into an exact UTC `Date`, performing a two-pass offset adjustment for DST accuracy.
 */
export function localDateTimeToUtcDate(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);

  const wallUtcMs = Date.UTC(year!, month! - 1, day!, hour!, minute!, 0, 0);
  const firstOffset = getTimeZoneOffsetMs(wallUtcMs, timeZone);
  const firstCandidate = wallUtcMs - firstOffset;
  const secondOffset = getTimeZoneOffsetMs(firstCandidate, timeZone);

  return new Date(wallUtcMs - secondOffset);
}

/**
 * Formats a UTC instant as `YYYY-MM-DD` inside `timeZone`.
 */
export function formatDateInTimezone(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Iterates inclusive calendar dates `YYYY-MM-DD` from `startDateStr` to `endDateStr`,
 * computing weekday (`0 = Sunday .. 6 = Saturday`) safely in pure UTC date math.
 */
export function enumerateCalendarDates(
  startDateStr: string,
  endDateStr: string,
): Array<{ dateStr: string; dayOfWeek: number }> {
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);

  let cursorMs = Date.UTC(sy!, sm! - 1, sd!);
  const endMs = Date.UTC(ey!, em! - 1, ed!);
  const out: Array<{ dateStr: string; dayOfWeek: number }> = [];

  while (cursorMs <= endMs) {
    const d = new Date(cursorMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    out.push({
      dateStr: `${y}-${m}-${day}`,
      dayOfWeek: d.getUTCDay(),
    });
    cursorMs += 86_400_000;
  }

  return out;
}

export function isDateInHoliday(
  dateStr: string,
  holidays: readonly HolidayRangeLike[],
): boolean {
  const mmdd = dateStr.slice(5); // MM-DD
  for (const holiday of holidays) {
    if (!holiday.isRecurringYearly) {
      if (dateStr >= holiday.startDate && dateStr <= holiday.endDate) {
        return true;
      }
    } else {
      const startMmDd = holiday.startDate.slice(5);
      const endMmDd = holiday.endDate.slice(5);
      if (startMmDd <= endMmDd) {
        if (mmdd >= startMmDd && mmdd <= endMmDd) {
          return true;
        }
      } else {
        // Year wrap-around recurring range (e.g. 12-28 .. 01-03)
        if (mmdd >= startMmDd || mmdd <= endMmDd) {
          return true;
        }
      }
    }
  }
  return false;
}
