import type {
  ReportActionResult,
  ReportErrorCode,
} from '../contracts/report-contract';

export const REPORT_ERROR_HTTP_STATUS: Record<ReportErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  STUDENT_PROFILE_NOT_FOUND: 404,
  ENROLLMENT_NOT_FOUND: 404,
  GOAL_NOT_FOUND: 404,
  REPORT_NOT_FOUND: 404,
  REPORT_ARCHIVED: 409,
  REPORT_ALREADY_EXISTS_FOR_PERIOD: 409,
  PARENT_LINK_BLOCKED: 403,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class ReportDomainError extends Error {
  readonly code: ReportErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: ReportErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ReportDomainError';
    this.code = code;
    this.httpStatus = REPORT_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isReportDomainError(error: unknown): error is ReportDomainError {
  return error instanceof ReportDomainError;
}

export function toSafeReportDomainError(error: unknown): ReportDomainError {
  if (isReportDomainError(error)) {
    return error;
  }
  return new ReportDomainError('INTERNAL_ERROR');
}

export function toReportActionFailure<T>(error: unknown): ReportActionResult<T> {
  const safeError = toSafeReportDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
