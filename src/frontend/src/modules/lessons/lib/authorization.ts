import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { LessonStatus } from '../contracts/lesson-contract';

export type LessonPolicyAction =
  | 'holiday:create'
  | 'holiday:list'
  | 'holiday:delete'
  | 'series:create'
  | 'series:list'
  | 'series:deactivate'
  | 'lesson:create'
  | 'lesson:list:tutor'
  | 'lesson:read:tutor'
  | 'lesson:update'
  | 'lesson:record_attendance'
  | 'reschedule:list:tutor'
  | 'reschedule:resolve'
  | 'lesson:list:student'
  | 'lesson:read:student'
  | 'reschedule:create:student'
  | 'lesson:export:tutor';

export interface LessonPolicyResource {
  ownerTutorId?: string;
  hasActiveEnrollment?: boolean;
  lessonStatus?: LessonStatus;
}

/**
 * Deny-by-default authorization policy for Module 05 (Scheduling & Attendance).
 * Note on 05-022 & 05-029: Parent actors are strictly denied direct access here
 * until Module 07 (Reports & ParentLink) ships; this module never duplicates ParentLink.
 */
export function canLesson(
  actor: UserDTO | null | undefined,
  action: LessonPolicyAction,
  resource: LessonPolicyResource = {},
): boolean {
  if (!actor || !actor.id) return false;

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const ownsRecord = Boolean(resource.ownerTutorId && resource.ownerTutorId === actor.id);

  switch (action) {
    case 'holiday:create':
    case 'holiday:list':
    case 'series:create':
    case 'series:list':
    case 'lesson:create':
    case 'lesson:list:tutor':
    case 'reschedule:list:tutor':
    case 'lesson:export:tutor':
      return isTutor;

    case 'holiday:delete':
    case 'series:deactivate':
    case 'lesson:read:tutor':
    case 'lesson:update':
    case 'lesson:record_attendance':
    case 'reschedule:resolve':
      return isTutor && ownsRecord;

    case 'lesson:list:student':
      return isStudent;

    case 'lesson:read:student':
      return Boolean(isStudent && resource.hasActiveEnrollment);

    case 'reschedule:create:student':
      return Boolean(
        isStudent &&
          resource.hasActiveEnrollment &&
          resource.lessonStatus === 'SCHEDULED',
      );

    default:
      return false;
  }
}
