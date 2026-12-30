import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/lib/request-context';
import {
  assertSameOriginMutation,
  parseJsonBodyOrEmpty,
  PRIVATE_NO_STORE_HEADERS,
} from '@/modules/assessments/lib/http-response';
import {
  submitPublicQuizAttempt,
  toSafePublicQuizError,
} from '@/modules/assessments/services/exam-share-service';

export async function POST(
  request: Request,
  { params }: { params: { token: string } },
) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      assertSameOriginMutation(request);
      const body = await parseJsonBodyOrEmpty(request);
      const data = await submitPublicQuizAttempt(
        params.token,
        body,
        context.clientIp,
      );
      return NextResponse.json(
        { success: true, data },
        {
          status: 201,
          headers: PRIVATE_NO_STORE_HEADERS,
        },
      );
    } catch (error) {
      const safeError = toSafePublicQuizError(error);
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
