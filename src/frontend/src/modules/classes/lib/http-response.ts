import 'server-only';

import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import { ClassDomainError, toSafeClassDomainError } from './errors';
import { assertSameOriginMutation } from './origin-guard';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
} as const;

export async function parseJsonBodyOrEmpty(
  request: Request,
  allowEmpty = false,
): Promise<unknown> {
  const raw = await request.text();
  if (!raw.trim()) {
    if (allowEmpty) return {};
    throw new ClassDomainError('VALIDATION_ERROR', { _root: 'BODY_REQUIRED' });
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ClassDomainError('VALIDATION_ERROR', { _root: 'INVALID_JSON' });
  }
}

export async function runClassesApiRoute<T>(
  request: Request,
  options: { successStatus?: number; mutation?: boolean },
  handler: () => Promise<T>,
): Promise<NextResponse> {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      if (options.mutation) {
        assertSameOriginMutation(request);
      }
      const data = await handler();
      return NextResponse.json(
        { success: true, data },
        {
          status: options.successStatus ?? 200,
          headers: PRIVATE_NO_STORE_HEADERS,
        },
      );
    } catch (error) {
      const safeError = toSafeClassDomainError(error);
      return NextResponse.json(
        {
          success: false,
          errorCode: safeError.code,
          ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
        },
        {
          status: safeError.httpStatus,
          headers: PRIVATE_NO_STORE_HEADERS,
        },
      );
    }
  });
}
