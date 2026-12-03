import { runMaterialsApiRoute } from '@/modules/materials/lib/http-response';
import { logMaterialView } from '@/modules/materials/services/material-service';

export async function POST(
  request: Request,
  { params }: { params: { materialId: string } },
) {
  return runMaterialsApiRoute(request, { mutation: true }, async () => {
    return logMaterialView(params.materialId);
  });
}
