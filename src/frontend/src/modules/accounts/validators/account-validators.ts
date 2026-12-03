import { z } from 'zod';
import type {
  DateFormatPreference,
  ThemePreference,
} from '../contracts/auth-contract';

const SINGLE_LINE_CONTROL_RE = /[\u0000-\u001f\u007f]/;
const MULTILINE_CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{2,64}$/;

export const THEME_PREFERENCES: readonly [ThemePreference, ...ThemePreference[]] = [
  'light',
  'dark',
  'system',
];

export const DATE_FORMAT_PREFERENCES: readonly [
  DateFormatPreference,
  ...DateFormatPreference[]
] = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];

function hasNoSingleLineControlChars(value: string): boolean {
  return !SINGLE_LINE_CONTROL_RE.test(value);
}

function hasNoMultilineControlChars(value: string): boolean {
  return !MULTILINE_CONTROL_RE.test(value);
}

export function isValidAccountTimezone(tz: string): boolean {
  if (!tz || tz.length > 64 || !hasNoSingleLineControlChars(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidAvatarUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.length > 500 || !hasNoSingleLineControlChars(rawUrl)) {
    return false;
  }
  if (rawUrl.startsWith('/')) {
    return !rawUrl.startsWith('//') && !/\s/.test(rawUrl);
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function optionalTrimmedLine(maxLen: number) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        (val.length <= maxLen && hasNoSingleLineControlChars(val)),
      { message: `MAX_${maxLen}` },
    );
}

function optionalTrimmedMultiline(maxLen: number) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        (val.length <= maxLen && hasNoMultilineControlChars(val)),
      { message: `MAX_${maxLen}` },
    );
}

export const SessionIdSchema = z
  .string()
  .trim()
  .refine((val) => SAFE_ID_RE.test(val), { message: 'INVALID_ID' });

export const UpdatePersonalProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'REQUIRED')
    .max(120, 'MAX_120')
    .refine(hasNoSingleLineControlChars, 'INVALID_TEXT'),
  avatarUrl: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine(
      (val) => val === undefined || val === null || isValidAvatarUrl(val),
      { message: 'INVALID_AVATAR_URL' },
    ),
});

export const UpdateTutorProfileSchema = z.object({
  headline: optionalTrimmedLine(160),
  bio: optionalTrimmedMultiline(2000),
  subjects: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'EMPTY_SUBJECT')
        .max(60, 'MAX_60')
        .refine(hasNoSingleLineControlChars, 'INVALID_TEXT'),
    )
    .max(20, 'MAX_20_SUBJECTS')
    .optional()
    .transform((items) => {
      if (items === undefined) return undefined;
      const seen = new Set<string>();
      const deduped: string[] = [];
      for (const item of items) {
        const key = item.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          deduped.push(item);
        }
      }
      return deduped;
    }),
  yearsOfExperience: z
    .union([z.number().int().min(0, 'MIN_0').max(80, 'MAX_80'), z.null()])
    .optional(),
  publicContactNote: optionalTrimmedMultiline(500),
});

export const UpdateUserPreferencesSchema = z.object({
  theme: z.enum(THEME_PREFERENCES).optional(),
  timezone: z
    .string()
    .trim()
    .refine(isValidAccountTimezone, 'INVALID_TIMEZONE')
    .optional(),
  dateFormat: z.enum(DATE_FORMAT_PREFERENCES).optional(),
});

export function extractZodFieldErrors(error: z.ZodError): Partial<Record<string, string>> {
  const fieldErrors: Partial<Record<string, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
