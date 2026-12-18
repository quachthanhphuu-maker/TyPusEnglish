import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import { toSafeTuitionDomainError } from '@/modules/tuition/lib/errors';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/tuition/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/tuition/services/actor-context';
import { downloadTuitionProofAttachment } from '@/modules/tuition/services/attachment-service';

export async function GET(
  request: Request,
  { params }: { params: { attachmentId: string } },
) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const actor = await requireAuthenticatedActor();
      const payload = await downloadTuitionProofAttachment(
        actor,
        params.attachmentId,
      );
      const { searchParams } = new URL(request.url);
      const disposition =
        searchParams.get('disposition') === 'inline' ? 'inline' : 'attachment';
      const safeName = payload.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

      return new NextResponse(new Uint8Array(payload.buffer), {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type': payload.detectedMimeType,
          'Content-Length': String(payload.sizeBytes),
          'Content-Disposition': `${disposition}; filename="${safeName}"`,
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
