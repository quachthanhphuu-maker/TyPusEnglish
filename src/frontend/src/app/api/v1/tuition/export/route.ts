import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import { toSafeTuitionDomainError } from '@/modules/tuition/lib/errors';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { exportTutorTuitionCsv } from '@/modules/tuition/services/finance-analytics-service';

export async function GET(request: Request) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const actor = await requireTutorActor();
      const { searchParams } = new URL(request.url);
      const classId = searchParams.get('classId')?.trim() || undefined;
      const billingMonth = searchParams.get('billingMonth')?.trim() || undefined;
      const { filename, bytes } = await exportTutorTuitionCsv(actor, {
        classId,
        billingMonth,
      });
      const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeFilename}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (error) {
      const safeError = toSafeTuitionDomainError(error);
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
