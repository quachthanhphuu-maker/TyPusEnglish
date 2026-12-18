import type { ParentErrorCode } from '@/modules/parents/contracts/parent-contract';

export const KNOWN_PARENT_ERRORS: readonly ParentErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'CLASS_NOT_FOUND',
  'CLASS_ARCHIVED',
  'ENROLLMENT_NOT_FOUND',
  'ENROLLMENT_INACTIVE',
  'STUDENT_PROFILE_NOT_FOUND',
  'INVITATION_NOT_FOUND',
  'INVITATION_EXPIRED',
  'INVITATION_REVOKED',
  'INVITATION_ALREADY_REDEEMED',
  'EMAIL_MISSING_OR_UNVERIFIED',
  'EMAIL_MISMATCH',
  'LINK_ALREADY_ACTIVE',
  'LINK_NOT_FOUND',
  'REQUEST_NOT_FOUND',
  'REQUEST_ALREADY_RESOLVED',
  'LESSON_NOT_FOUND',
  'REPORT_NOT_FOUND',
  'MATERIAL_NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function formatParentDateTime(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatParentShortDate(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
