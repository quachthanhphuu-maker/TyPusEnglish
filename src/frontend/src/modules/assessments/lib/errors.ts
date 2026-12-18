import type { MaterialErrorCode } from '@/modules/materials/contracts/material-contract';
import type {
  AssessmentActionResult,
  AssessmentErrorCode,
} from '../contracts/assessment-contract';

export const ASSESSMENT_ERROR_HTTP_STATUS: Record<AssessmentErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  EXAM_NOT_FOUND: 404,
  EXAM_ARCHIVED: 409,
  QUESTION_NOT_FOUND: 404,
  ASSIGNMENT_NOT_FOUND: 404,
  ASSIGNMENT_ARCHIVED: 409,
  ASSIGNMENT_NOT_OPEN: 409,
  ASSIGNMENT_ALREADY_PUBLISHED: 409,
  DEADLINE_PASSED_LATE_REJECTED: 409,
  RESUBMISSION_NOT_ALLOWED: 409,
  SUBMISSION_NOT_FOUND: 404,
  CLASS_NOT_FOUND: 404,
  CLASS_ARCHIVED: 409,
  STUDENT_PROFILE_NOT_FOUND: 404,
  ENROLLMENT_INACTIVE: 403,
  MATERIAL_NOT_FOUND: 404,
  ATTACHMENT_NOT_FOUND: 404,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_SIGNATURE_MISMATCH: 400,
  FILE_TOO_LARGE: 413,
  TOO_MANY_FILES: 400,
  STORAGE_QUOTA_EXCEEDED: 413,
  IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class AssessmentDomainError extends Error {
  readonly code: AssessmentErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: AssessmentErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
  ) {
    super(code);
    this.name = 'AssessmentDomainError';
    this.code = code;
    this.httpStatus = ASSESSMENT_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

interface MaterialDomainErrorLike {
  name: string;
  code: MaterialErrorCode;
  fieldErrors?: Partial<Record<string, string>>;
}

function isMaterialDomainError(error: unknown): error is MaterialDomainErrorLike {
  return (
    error instanceof Error &&
    (error.name === 'MaterialDomainError' ||
      error.name === 'FileStorageDomainError') &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

function mapMaterialDomainError(error: MaterialDomainErrorLike): AssessmentDomainError {
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return new AssessmentDomainError('UNAUTHENTICATED', error.fieldErrors);
    case 'FORBIDDEN':
    case 'FILE_UNVERIFIED':
      return new AssessmentDomainError('FORBIDDEN', error.fieldErrors);
    case 'NOT_FOUND':
      return new AssessmentDomainError('MATERIAL_NOT_FOUND', error.fieldErrors);
    case 'ATTACHMENT_NOT_FOUND':
      return new AssessmentDomainError('ATTACHMENT_NOT_FOUND', error.fieldErrors);
    case 'VALIDATION_ERROR':
      return new AssessmentDomainError('VALIDATION_ERROR', error.fieldErrors);
    case 'UNSUPPORTED_FILE_TYPE':
      return new AssessmentDomainError('UNSUPPORTED_FILE_TYPE', error.fieldErrors);
    case 'FILE_SIGNATURE_MISMATCH':
      return new AssessmentDomainError('FILE_SIGNATURE_MISMATCH', error.fieldErrors);
    case 'FILE_TOO_LARGE':
      return new AssessmentDomainError('FILE_TOO_LARGE', error.fieldErrors);
    case 'STORAGE_QUOTA_EXCEEDED':
      return new AssessmentDomainError('STORAGE_QUOTA_EXCEEDED', error.fieldErrors);
    case 'RATE_LIMITED':
      return new AssessmentDomainError('RATE_LIMITED', error.fieldErrors);
    default:
      return new AssessmentDomainError('INTERNAL_ERROR');
  }
}

interface PrismaLikeKnownError {
  code?: string;
  meta?: { target?: unknown };
}

function mapPrismaConflict(error: unknown): AssessmentDomainError | null {
  if (!error || typeof error !== 'object') return null;
  const prismaError = error as PrismaLikeKnownError;
  if (prismaError.code === 'P2002') {
    const target = Array.isArray(prismaError.meta?.target)
      ? prismaError.meta.target.join(',')
      : String(prismaError.meta?.target ?? '');
    if (target.includes('idempotency_key')) {
      return new AssessmentDomainError('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
    }
    return new AssessmentDomainError('VALIDATION_ERROR');
  }
  return null;
}

export function toSafeAssessmentDomainError(error: unknown): AssessmentDomainError {
  if (error instanceof AssessmentDomainError) {
    return error;
  }
  if (isMaterialDomainError(error)) {
    return mapMaterialDomainError(error);
  }
  const mappedConflict = mapPrismaConflict(error);
  if (mappedConflict) {
    return mappedConflict;
  }
  return new AssessmentDomainError('INTERNAL_ERROR');
}

export function toAssessmentActionFailure(error: unknown): AssessmentActionResult<never> {
  const safeError = toSafeAssessmentDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
