import type {
  ParentActionResult,
  ParentErrorCode,
} from '../contracts/parent-contract';

export const PARENT_ERROR_HTTP_STATUS: Record<ParentErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  CLASS_ARCHIVED: 409,
  ENROLLMENT_NOT_FOUND: 404,
  ENROLLMENT_INACTIVE: 409,
  STUDENT_PROFILE_NOT_FOUND: 404,
  INVITATION_NOT_FOUND: 404,
  INVITATION_EXPIRED: 410,
  INVITATION_REVOKED: 410,
  INVITATION_ALREADY_REDEEMED: 409,
  EMAIL_MISSING_OR_UNVERIFIED: 403,
  EMAIL_MISMATCH: 403,
  LINK_ALREADY_ACTIVE: 409,
  LINK_NOT_FOUND: 404,
  REQUEST_NOT_FOUND: 404,
  REQUEST_ALREADY_RESOLVED: 409,
  LESSON_NOT_FOUND: 404,
  REPORT_NOT_FOUND: 404,
  MATERIAL_NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class ParentDomainError extends Error {
  readonly code: ParentErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: ParentErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ParentDomainError';
    this.code = code;
    this.httpStatus = PARENT_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isParentDomainError(error: unknown): error is ParentDomainError {
  return error instanceof ParentDomainError;
}

export function toSafeParentDomainError(error: unknown): ParentDomainError {
  if (isParentDomainError(error)) {
    return error;
  }
  return new ParentDomainError('INTERNAL_ERROR');
}

export function toParentActionFailure<T>(error: unknown): ParentActionResult<T> {
  const safeError = toSafeParentDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
