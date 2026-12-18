import 'server-only';

import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/lib/request-context';
import { AiDomainError, toSafeAiDomainError } from './errors';

export const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
} as const;

export function assertSameOriginMutation(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    throw new AiDomainError('FORBIDDEN');
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new AiDomainError('FORBIDDEN');
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = forwardedHost || request.headers.get('host')?.trim();
  if (hostHeader) {
    if (originUrl.host.toLowerCase() !== hostHeader.toLowerCase()) {
      throw new AiDomainError('FORBIDDEN');
    }
    return;
  }

  try {
    const requestUrl = new URL(request.url);
    if (originUrl.origin !== requestUrl.origin) {
      throw new AiDomainError('FORBIDDEN');
    }
  } catch {
    throw new AiDomainError('FORBIDDEN');
  }
}

export async function parseJsonBodyOrEmpty(
  request: Request,
  allowEmpty = false,
): Promise<unknown> {
  const raw = await request.text();
  if (!raw.trim()) {
    if (allowEmpty) return {};
    throw new AiDomainError('VALIDATION_ERROR', { _root: 'BODY_REQUIRED' });
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new AiDomainError('VALIDATION_ERROR', { _root: 'INVALID_JSON' });
  }
}

export async function runAiApiRoute<T>(
  request: Request,
  options: { successStatus?: number; mutation?: boolean } = {},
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
      const safeError = toSafeAiDomainError(error);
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
