import {
  parseJsonBodyOrEmpty,
  runMaterialsApiRoute,
} from '@/modules/materials/lib/http-response';
import {
  deleteMaterial,
  getTutorMaterialDetail,
  updateMaterial,
} from '@/modules/materials/services/material-service';
import type { UpdateMaterialInput } from '@/modules/materials/contracts/material-contract';
import { MaterialDomainError } from '@/modules/materials/lib/errors';

export async function GET(
  request: Request,
  { params }: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(request, {}, async () => {
    const detail = await getTutorMaterialDetail(params.materialId);
    if (!detail) {
      throw new MaterialDomainError('NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as UpdateMaterialInput;
    return updateMaterial(params.materialId, body);
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(request, { mutation: true }, async () => {
    return deleteMaterial(params.materialId);
  });
}
