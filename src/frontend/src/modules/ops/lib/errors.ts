import type { OpsActionResult, OpsErrorCode } from '../contracts/ops-contract';

export const OPS_ERROR_HTTP_STATUS: Record<OpsErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  BACKUP_NOT_FOUND: 404,
  FEEDBACK_NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class OpsDomainError extends Error {
  readonly code: OpsErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: OpsErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'OpsDomainError';
    this.code = code;
    this.httpStatus = OPS_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isOpsDomainError(error: unknown): error is OpsDomainError {
  return error instanceof OpsDomainError;
}

export function toSafeOpsDomainError(error: unknown): OpsDomainError {
  if (isOpsDomainError(error)) {
    return error;
  }
  return new OpsDomainError('INTERNAL_ERROR');
}

export function toOpsActionFailure<T>(error: unknown): OpsActionResult<T> {
  const safeError = toSafeOpsDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
