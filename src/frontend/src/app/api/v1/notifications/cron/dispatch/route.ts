import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import {
  NotificationDomainError,
  toSafeNotificationDomainError,
} from '@/modules/notifications/lib/errors';
import {
  assertSameOriginMutation,
  PRIVATE_NO_STORE_HEADERS,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { syncNotificationEvents } from '@/modules/notifications/services/dispatcher-service';

export async function POST(request: Request) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const configuredSecret = process.env.CRON_SECRET?.trim();
      if (configuredSecret) {
        const authHeader = request.headers.get('authorization') ?? '';
        const expected = `Bearer ${configuredSecret}`;
        const providedBuf = Buffer.from(authHeader, 'utf8');
        const expectedBuf = Buffer.from(expected, 'utf8');
        const matched =
          providedBuf.length === expectedBuf.length &&
          crypto.timingSafeEqual(providedBuf, expectedBuf);
        if (!matched) {
          throw new NotificationDomainError('FORBIDDEN');
        }
      } else {
        assertSameOriginMutation(request);
        await requireAuthenticatedActor();
      }

      const data = await syncNotificationEvents();
      return NextResponse.json(
        { success: true, data },
        { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
      );
    } catch (error) {
      const safeError = toSafeNotificationDomainError(error);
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
