import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import { toSafeMaterialDomainError } from '@/modules/materials/lib/errors';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/materials/lib/http-response';
import { downloadMaterialAttachment } from '@/modules/materials/services/material-service';

function isInlinePreviewSafeMime(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase();
  return (
    normalized === 'application/pdf' ||
    normalized.startsWith('image/') ||
    normalized.startsWith('audio/')
  );
}

function buildContentDisposition(
  dispositionType: 'inline' | 'attachment',
  fileName: string,
): string {
  const asciiFallback =
    fileName.replace(/[^\x20-\x7E]|["\\;]/g, '_').trim() || 'attachment';
  const encoded = encodeURIComponent(fileName).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function GET(
  request: Request,
  { params }: { params: { materialId: string } },
): Promise<NextResponse> {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const payload = await downloadMaterialAttachment(params.materialId);
      const { searchParams } = new URL(request.url);
      const requestedDisposition = searchParams.get('disposition');
      const dispositionType: 'inline' | 'attachment' =
        requestedDisposition === 'inline' && isInlinePreviewSafeMime(payload.detectedMimeType)
          ? 'inline'
          : 'attachment';

      return new NextResponse(new Uint8Array(payload.buffer), {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type': payload.detectedMimeType,
          'Content-Length': String(payload.sizeBytes),
          'Content-Disposition': buildContentDisposition(dispositionType, payload.fileName),
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (error) {
      const safeError = toSafeMaterialDomainError(error);
      return NextResponse.json(
        {
          success: false,
          errorCode: safeError.code,
          ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
        },
        {
          status: safeError.httpStatus,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            'X-Content-Type-Options': 'nosniff',
          },
        },
      );
    }
  });
}
