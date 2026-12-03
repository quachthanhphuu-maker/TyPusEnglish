import 'server-only';

import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { AssessmentDomainError } from '../lib/errors';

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
    throw new AssessmentDomainError('UNAUTHENTICATED');
  }
  return actor;
}

export async function requireTutorActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('tutor')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }
  return actor;
}

/**
 * 04-029 BLOCKED: Parent access to published assessment results is strictly denied
 * until ParentLink & guardian verification contracts are approved and implemented.
 */
export async function requireStudentActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('student')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }
  return actor;
}
