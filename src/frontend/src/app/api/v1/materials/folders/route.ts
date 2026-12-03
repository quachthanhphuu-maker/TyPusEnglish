import {
  parseJsonBodyOrEmpty,
  runMaterialsApiRoute,
} from '@/modules/materials/lib/http-response';
import {
  createFolder,
  listMaterialFolders,
} from '@/modules/materials/services/material-service';
import type { CreateFolderInput } from '@/modules/materials/contracts/material-contract';

export async function GET(request: Request) {
  return runMaterialsApiRoute(request, {}, async () => {
    return listMaterialFolders();
  });
}

export async function POST(request: Request) {
  return runMaterialsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateFolderInput;
      return createFolder(body);
    },
  );
}
