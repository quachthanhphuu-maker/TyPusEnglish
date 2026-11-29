import 'server-only';

import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { consumePersistentRateLimit } from '@/modules/accounts/lib/rate-limit';
import { getAuthRequestContext } from '@/modules/accounts/lib/request-context';
import { prisma } from '@/lib/db/prisma';
import { ClassDomainError } from '../lib/errors';

export async function requireAuthenticatedActor(): Promise<UserDTO> {
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    throw new ClassDomainError('UNAUTHENTICATED');
  }
  return status.session.user;
}

export async function requireTutorActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  return actor;
}

export async function requireStudentActor(): Promise<UserDTO> {
  const actor = await requireAuthenticatedActor();
  if (!actor.roles.includes('student')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  return actor;
}

export function getClientIpFromContext(): string {
  return getAuthRequestContext()?.clientIp ?? 'unknown';
}

export async function enforceClassesRateLimit(
  checks: Array<{ key: string; limit: number; windowMs: number }>,
  now: Date = new Date(),
): Promise<void> {
  const limitSecret = process.env.AUTH_SECRET ?? '';
  if (!limitSecret) {
    throw new ClassDomainError('INTERNAL_ERROR');
  }

  const results = await Promise.all(
    checks.map((check) =>
      consumePersistentRateLimit(
        prisma,
        check.key,
        limitSecret,
        check.limit,
        check.windowMs,
        now,
      ),
    ),
  );

  if (results.some((allowed) => !allowed)) {
    throw new ClassDomainError('RATE_LIMITED');
  }
}
