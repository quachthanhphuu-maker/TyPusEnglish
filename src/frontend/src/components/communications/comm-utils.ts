import type { NotificationErrorCode } from '@/modules/notifications/contracts/notification-contract';

export const KNOWN_NOTIFICATION_ERRORS: readonly NotificationErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'CLASS_NOT_FOUND',
  'ENROLLMENT_NOT_FOUND',
  'PARENT_LINK_INACTIVE',
  'THREAD_NOT_FOUND',
  'MESSAGE_NOT_FOUND',
  'MESSAGE_ALREADY_REVOKED',
  'ANNOUNCEMENT_NOT_FOUND',
  'NOTIFICATION_NOT_FOUND',
  'ATTACHMENT_NOT_FOUND',
  'UNSAFE_CALL_URL',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function isSafeCallUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatCommTime(iso: string, locale: 'vi' | 'en'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
