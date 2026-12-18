import 'server-only';

import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { LessonDomainError } from '../lib/errors';

export async function getCurrentActor(): Promise<UserDTO | null> {
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    return null;
  }
  return status.session.user;
}

export async function requireAuthenticatedActor(): Promise<UserDTO> {
  const actor = await getCurrentActor();
  if (!actor) {
    throw new LessonDomainError('UNAUTHENTICATED');
  }
  return actor;
}

export async function requireTutorActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('tutor')) {
    throw new LessonDomainError('FORBIDDEN');
  }
  return actor;
}

/**
 * 05-022 & 05-029 Boundary: Parent role actors without ParentLink are denied direct
 * lesson/attendance reads; only actors holding the 'student' role may access student schedule.
 */
export async function requireStudentActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('student')) {
    throw new LessonDomainError('FORBIDDEN');
  }
  return actor;
}
