import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/lib/request-context';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/assessments/lib/http-response';
import {
  getPublicQuizByToken,
  toSafePublicQuizError,
} from '@/modules/assessments/services/exam-share-service';

export async function GET(
  request: Request,
  { params }: { params: { token: string } },
) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const data = await getPublicQuizByToken(params.token, context.clientIp);
      return NextResponse.json(
        { success: true, data },
        {
          status: 200,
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
