import type {
  NotificationActionResult,
  NotificationErrorCode,
} from '../contracts/notification-contract';

export const NOTIFICATION_ERROR_HTTP_STATUS: Record<
  NotificationErrorCode,
  number
> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  ENROLLMENT_NOT_FOUND: 404,
  PARENT_LINK_INACTIVE: 403,
  THREAD_NOT_FOUND: 404,
  MESSAGE_NOT_FOUND: 404,
  MESSAGE_ALREADY_REVOKED: 409,
  ANNOUNCEMENT_NOT_FOUND: 404,
  NOTIFICATION_NOT_FOUND: 404,
  ATTACHMENT_NOT_FOUND: 404,
  UNSAFE_CALL_URL: 422,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_SIGNATURE_MISMATCH: 422,
  FILE_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

const MAPPABLE_FOREIGN_CODES = new Set<NotificationErrorCode>([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'ATTACHMENT_NOT_FOUND',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'RATE_LIMITED',
]);

export class NotificationDomainError extends Error {
  readonly code: NotificationErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: NotificationErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'NotificationDomainError';
    this.code = code;
    this.httpStatus = NOTIFICATION_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isNotificationDomainError(
  error: unknown,
): error is NotificationDomainError {
  return error instanceof NotificationDomainError;
}

export function toSafeNotificationDomainError(
  error: unknown,
): NotificationDomainError {
  if (isNotificationDomainError(error)) {
    return error;
  }
  const maybeCode = (error as { code?: unknown } | null)?.code;
  if (
    typeof maybeCode === 'string' &&
    MAPPABLE_FOREIGN_CODES.has(maybeCode as NotificationErrorCode)
  ) {
    const fieldErrors = (
      error as { fieldErrors?: Partial<Record<string, string>> }
    )?.fieldErrors;
    return new NotificationDomainError(
      maybeCode as NotificationErrorCode,
      fieldErrors,
    );
  }
  return new NotificationDomainError('INTERNAL_ERROR');
}

export function toNotificationActionFailure<T>(
  error: unknown,
): NotificationActionResult<T> {
  const safeError = toSafeNotificationDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
