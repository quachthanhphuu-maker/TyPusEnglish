import 'server-only';

import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { TuitionDomainError } from '../lib/errors';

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
    throw new TuitionDomainError('UNAUTHENTICATED');
  }
  return actor;
}

export async function requireTutorActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('tutor')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  return actor;
}

export async function requireParentActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('parent')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  return actor;
}
