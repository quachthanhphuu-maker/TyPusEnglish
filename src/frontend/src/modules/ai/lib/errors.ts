import type { AiActionResult, AiErrorCode } from '../contracts/ai-contract';

export const AI_ERROR_HTTP_STATUS: Record<AiErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  PRO_ENTITLEMENT_REQUIRED: 403,
  COST_BUDGET_EXCEEDED: 429,
  DAILY_QUERY_LIMIT_EXCEEDED: 429,
  STUDENT_AI_DISABLED_BY_TUTOR: 403,
  DIRECT_ANSWER_BLOCKED_ACTIVE_EXAM: 403,
  HUMAN_REVIEW_REQUIRED: 409,
  DRAFT_NOT_FOUND: 404,
  DRAFT_ALREADY_COMMITTED: 409,
  CLASS_NOT_FOUND: 404,
  MATERIAL_NOT_FOUND: 404,
  SUBMISSION_NOT_FOUND: 404,
  ENROLLMENT_NOT_FOUND: 404,
  PROVIDER_UNAVAILABLE: 503,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class AiDomainError extends Error {
  readonly code: AiErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: AiErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'AiDomainError';
    this.code = code;
    this.httpStatus = AI_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

export function isAiDomainError(error: unknown): error is AiDomainError {
  return error instanceof AiDomainError;
}

export function toSafeAiDomainError(error: unknown): AiDomainError {
  if (isAiDomainError(error)) {
    return error;
  }
  return new AiDomainError('INTERNAL_ERROR');
}

export function toAiActionFailure<T>(error: unknown): AiActionResult<T> {
  const safeError = toSafeAiDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
