import type { AiErrorCode } from '@/modules/ai/contracts/ai-contract';

export const KNOWN_AI_ERRORS: readonly AiErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'PRO_ENTITLEMENT_REQUIRED',
  'COST_BUDGET_EXCEEDED',
  'DAILY_QUERY_LIMIT_EXCEEDED',
  'STUDENT_AI_DISABLED_BY_TUTOR',
  'DIRECT_ANSWER_BLOCKED_ACTIVE_EXAM',
  'HUMAN_REVIEW_REQUIRED',
  'DRAFT_NOT_FOUND',
  'DRAFT_ALREADY_COMMITTED',
  'CLASS_NOT_FOUND',
  'MATERIAL_NOT_FOUND',
  'SUBMISSION_NOT_FOUND',
  'ENROLLMENT_NOT_FOUND',
  'PROVIDER_UNAVAILABLE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function formatUsdCents(cents: number): string {
  return (cents / 100).toFixed(2);
}
