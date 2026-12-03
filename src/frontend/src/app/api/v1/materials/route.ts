import {
  parseJsonBodyOrEmpty,
  runMaterialsApiRoute,
} from '@/modules/materials/lib/http-response';
import {
  createMaterial,
  listTutorMaterials,
} from '@/modules/materials/services/material-service';
import type {
  CreateMaterialInput,
  MaterialType,
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/materials/contracts/material-contract';

export async function GET(request: Request) {
  return runMaterialsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    const folderId = searchParams.get('folderId');
    const isFavoriteParam = searchParams.get('isFavorite');
    const limitParam = searchParams.get('limit');

    return listTutorMaterials({
      folderId: folderId ?? undefined,
      materialType: (searchParams.get('materialType') as MaterialType) ?? undefined,
      subjectCode: (searchParams.get('subjectCode') as SubjectCode) ?? undefined,
      proficiencyLevel: (searchParams.get('proficiencyLevel') as ProficiencyLevel) ?? undefined,
      gradeLevel: searchParams.get('gradeLevel') ?? undefined,
      isFavorite: isFavoriteParam !== null ? isFavoriteParam === 'true' : undefined,
      search: searchParams.get('search') ?? undefined,
      tag: searchParams.get('tag') ?? undefined,
      limit: limitParam ? parseInt(limitParam, 10) : undefined,
    });
  });
}

export async function POST(request: Request) {
  return runMaterialsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateMaterialInput;
      return createMaterial(body);
    },
  );
}
