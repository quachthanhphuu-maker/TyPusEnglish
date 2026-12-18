import type { AssessmentErrorCode } from '@/modules/assessments/contracts/assessment-contract';
import type { MaterialErrorCode } from '@/modules/materials/contracts/material-contract';
import type {
  LessonActionResult,
  LessonErrorCode,
  ScheduleConflictDTO,
} from '../contracts/lesson-contract';

export const LESSON_ERROR_HTTP_STATUS: Record<LessonErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  CLASS_ARCHIVED: 409,
  LESSON_NOT_FOUND: 404,
  SERIES_NOT_FOUND: 404,
  HOLIDAY_NOT_FOUND: 404,
  RESCHEDULE_REQUEST_NOT_FOUND: 404,
  RESCHEDULE_ALREADY_RESOLVED: 409,
  STUDENT_PROFILE_NOT_FOUND: 404,
  ENROLLMENT_INACTIVE: 403,
  MATERIAL_NOT_FOUND: 404,
  LESSON_PLAN_NOT_FOUND: 404,
  ASSIGNMENT_NOT_FOUND: 404,
  SCHEDULE_CONFLICT: 409,
  UNSAFE_MEETING_URL: 400,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class LessonDomainError extends Error {
  readonly code: LessonErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;
  readonly conflicts?: ScheduleConflictDTO[];

  constructor(
    code: LessonErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
    conflicts?: ScheduleConflictDTO[],
  ) {
    super(code);
    this.name = 'LessonDomainError';
    this.code = code;
    this.httpStatus = LESSON_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
    this.conflicts = conflicts;
  }
}

interface MaterialDomainErrorLike {
  name: string;
  code: MaterialErrorCode;
  fieldErrors?: Partial<Record<string, string>>;
}

interface AssessmentDomainErrorLike {
  name: string;
  code: AssessmentErrorCode;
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

function isAssessmentDomainError(error: unknown): error is AssessmentDomainErrorLike {
  return (
    error instanceof Error &&
    error.name === 'AssessmentDomainError' &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

function mapMaterialDomainError(error: MaterialDomainErrorLike): LessonDomainError {
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return new LessonDomainError('UNAUTHENTICATED', error.fieldErrors);
    case 'FORBIDDEN':
    case 'FILE_UNVERIFIED':
      return new LessonDomainError('FORBIDDEN', error.fieldErrors);
    case 'NOT_FOUND': {
      if (error.fieldErrors && 'lessonPlanId' in error.fieldErrors) {
        return new LessonDomainError('LESSON_PLAN_NOT_FOUND', error.fieldErrors);
      }
      return new LessonDomainError('MATERIAL_NOT_FOUND', error.fieldErrors);
    }
    case 'VALIDATION_ERROR':
      return new LessonDomainError('VALIDATION_ERROR', error.fieldErrors);
    case 'RATE_LIMITED':
      return new LessonDomainError('RATE_LIMITED', error.fieldErrors);
    default:
      return new LessonDomainError('INTERNAL_ERROR');
  }
}

function mapAssessmentDomainError(error: AssessmentDomainErrorLike): LessonDomainError {
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return new LessonDomainError('UNAUTHENTICATED', error.fieldErrors);
    case 'FORBIDDEN':
      return new LessonDomainError('FORBIDDEN', error.fieldErrors);
    case 'ASSIGNMENT_NOT_FOUND':
      return new LessonDomainError('ASSIGNMENT_NOT_FOUND', error.fieldErrors);
    case 'ASSIGNMENT_ARCHIVED':
    case 'VALIDATION_ERROR':
      return new LessonDomainError('VALIDATION_ERROR', error.fieldErrors);
    case 'RATE_LIMITED':
      return new LessonDomainError('RATE_LIMITED', error.fieldErrors);
    default:
      return new LessonDomainError('INTERNAL_ERROR');
  }
}

export function toSafeLessonDomainError(error: unknown): LessonDomainError {
  if (error instanceof LessonDomainError) {
    return error;
  }
  if (isMaterialDomainError(error)) {
    return mapMaterialDomainError(error);
  }
  if (isAssessmentDomainError(error)) {
    return mapAssessmentDomainError(error);
  }
  return new LessonDomainError('INTERNAL_ERROR');
}

export function toLessonActionFailure(error: unknown): LessonActionResult<never> {
  const safeError = toSafeLessonDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
    ...(safeError.conflicts ? { conflicts: safeError.conflicts } : {}),
  };
}
