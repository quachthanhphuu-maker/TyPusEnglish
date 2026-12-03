import {
  parseJsonBodyOrEmpty,
  runMaterialsApiRoute,
} from '@/modules/materials/lib/http-response';
import {
  revokeMaterialShare,
  shareMaterial,
} from '@/modules/materials/services/material-service';
import type { MaterialShareTargetType } from '@/modules/materials/contracts/material-contract';
import { MaterialDomainError } from '@/modules/materials/lib/errors';

export async function POST(
  request: Request,
  { params }: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as {
        targetType: MaterialShareTargetType;
        targetId: string;
      };
      return shareMaterial({
        materialId: params.materialId,
        targetType: body.targetType,
        targetId: body.targetId,
      });
    },
  );
}

export async function DELETE(
  request: Request,
  _context: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(request, { mutation: true }, async () => {
    const { searchParams } = new URL(request.url);
    const queryShareId = searchParams.get('shareId');
    let shareId = queryShareId;

    if (!shareId) {
      try {
        const body = (await parseJsonBodyOrEmpty(request, true)) as { shareId?: string };
        shareId = body.shareId ?? null;
      } catch {
        // query param fallback
      }
    }

    if (!shareId) {
      throw new MaterialDomainError('VALIDATION_ERROR', { shareId: 'SHARE_ID_REQUIRED' });
    }

    return revokeMaterialShare(shareId);
  });
}
