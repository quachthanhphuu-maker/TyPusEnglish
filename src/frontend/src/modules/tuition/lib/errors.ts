import type {
  TuitionActionResult,
  TuitionErrorCode,
} from '../contracts/tuition-contract';

export const TUITION_ERROR_HTTP_STATUS: Record<TuitionErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  ENROLLMENT_NOT_FOUND: 404,
  FEE_PLAN_NOT_FOUND: 404,
  CHARGE_NOT_FOUND: 404,
  PAYMENT_NOT_FOUND: 404,
  BANK_ACCOUNT_NOT_FOUND: 404,
  INQUIRY_NOT_FOUND: 404,
  ATTACHMENT_NOT_FOUND: 404,
  OVERPAYMENT_NOT_ALLOWED: 409,
  DUPLICATE_REVERSAL: 409,
  MISMATCHED_REVERSAL: 409,
  PAYMENT_NOT_CONFIRMED: 409,
  IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD: 409,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_SIGNATURE_MISMATCH: 422,
  FILE_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

const MAPPABLE_FOREIGN_CODES = new Set<TuitionErrorCode>([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'ATTACHMENT_NOT_FOUND',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'RATE_LIMITED',
]);

export class TuitionDomainError extends Error {
  readonly code: TuitionErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: TuitionErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'TuitionDomainError';
    this.code = code;
    this.httpStatus = TUITION_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isTuitionDomainError(
  error: unknown,
): error is TuitionDomainError {
  return error instanceof TuitionDomainError;
}

export function toSafeTuitionDomainError(error: unknown): TuitionDomainError {
  if (isTuitionDomainError(error)) {
    return error;
  }
  const maybeCode = (error as { code?: unknown } | null)?.code;
  if (
    typeof maybeCode === 'string' &&
    MAPPABLE_FOREIGN_CODES.has(maybeCode as TuitionErrorCode)
  ) {
    const fieldErrors = (
      error as { fieldErrors?: Partial<Record<string, string>> }
    )?.fieldErrors;
    return new TuitionDomainError(maybeCode as TuitionErrorCode, fieldErrors);
  }
  return new TuitionDomainError('INTERNAL_ERROR');
}

export function toTuitionActionFailure<T>(
  error: unknown,
): TuitionActionResult<T> {
  const safeError = toSafeTuitionDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
