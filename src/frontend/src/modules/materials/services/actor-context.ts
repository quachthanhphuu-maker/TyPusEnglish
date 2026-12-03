import 'server-only';

import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { MaterialDomainError } from '../lib/errors';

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
    throw new MaterialDomainError('UNAUTHENTICATED');
  }
  return actor;
}

export async function requireTutorActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('tutor')) {
    throw new MaterialDomainError('FORBIDDEN');
  }
  return actor;
}

/**
 * 03-017 BLOCKED: Parent access is intentionally denied until ParentLink exists.
 * Only actors holding the 'student' role may access student-facing shared material views.
 */
export async function requireStudentActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('student')) {
    throw new MaterialDomainError('FORBIDDEN');
  }
  return actor;
}
