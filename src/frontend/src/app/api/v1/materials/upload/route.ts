import { FILE_UPLOAD_LIMITS } from '@/modules/files/contracts/file-contract';
import type {
  CreateMaterialInput,
  MaterialType,
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/materials/contracts/material-contract';
import { MaterialDomainError } from '@/modules/materials/lib/errors';
import { runMaterialsApiRoute } from '@/modules/materials/lib/http-response';
import { uploadTutorMaterial } from '@/modules/materials/services/material-service';

function readOptionalString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseTagsField(formData: FormData): string[] | undefined {
  const entries = formData.getAll('tags');
  if (entries.length === 0) return undefined;

  if (entries.length > 1) {
    return entries
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  const first = entries[0];
  if (typeof first !== 'string') return undefined;
  const trimmed = first.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new MaterialDomainError('VALIDATION_ERROR', { tags: 'INVALID_TAGS_JSON' });
    }
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
      throw new MaterialDomainError('VALIDATION_ERROR', { tags: 'INVALID_TAGS' });
    }
    return parsed.map((item) => item.trim()).filter(Boolean);
  }

  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseMetadataField(formData: FormData): Record<string, unknown> | null | undefined {
  const raw = formData.get('metadata');
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    throw new MaterialDomainError('VALIDATION_ERROR', { metadata: 'INVALID_METADATA' });
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new MaterialDomainError('VALIDATION_ERROR', { metadata: 'INVALID_METADATA_JSON' });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new MaterialDomainError('VALIDATION_ERROR', { metadata: 'INVALID_METADATA' });
  }

  return parsed as Record<string, unknown>;
}

export async function POST(request: Request) {
  return runMaterialsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        throw new MaterialDomainError('VALIDATION_ERROR', { _root: 'INVALID_FORM_DATA' });
      }

      const fileEntry = formData.get('file');
      if (
        !fileEntry ||
        typeof fileEntry !== 'object' ||
        typeof (fileEntry as Blob).arrayBuffer !== 'function'
      ) {
        throw new MaterialDomainError('VALIDATION_ERROR', { file: 'FILE_REQUIRED' });
      }

      const blob = fileEntry as Blob & { name?: string };
      if (typeof blob.size === 'number' && blob.size > FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES) {
        throw new MaterialDomainError('FILE_TOO_LARGE');
      }

      const fileBuffer = Buffer.from(await blob.arrayBuffer());
      const fileName = typeof blob.name === 'string' ? blob.name : null;
      const declaredMimeType = blob.type || null;

      const title = readOptionalString(formData, 'title') ?? '';
      const materialType = (readOptionalString(formData, 'materialType') ?? '') as MaterialType;
      const descriptionRaw = formData.get('description');
      const description =
        typeof descriptionRaw === 'string'
          ? descriptionRaw.trim() || null
          : undefined;
      const subjectCode = readOptionalString(formData, 'subjectCode') as SubjectCode | undefined;
      const gradeLevel = readOptionalString(formData, 'gradeLevel');
      const proficiencyLevel = readOptionalString(formData, 'proficiencyLevel') as
        | ProficiencyLevel
        | undefined;
      const folderIdRaw = formData.get('folderId');
      const folderId =
        typeof folderIdRaw === 'string' ? folderIdRaw.trim() || null : undefined;
      const isFavoriteRaw = readOptionalString(formData, 'isFavorite');
      const isFavorite =
        isFavoriteRaw !== undefined ? isFavoriteRaw === 'true' : undefined;
      const tags = parseTagsField(formData);
      const metadata = parseMetadataField(formData);

      const metadataInput: CreateMaterialInput = {
        title,
        materialType,
        ...(description !== undefined ? { description } : {}),
        ...(subjectCode !== undefined ? { subjectCode } : {}),
        ...(gradeLevel !== undefined ? { gradeLevel } : {}),
        ...(proficiencyLevel !== undefined ? { proficiencyLevel } : {}),
        ...(tags !== undefined ? { tags } : {}),
        ...(folderId !== undefined ? { folderId } : {}),
        ...(isFavorite !== undefined ? { isFavorite } : {}),
        ...(metadata !== undefined ? { metadata } : {}),
      };

      return uploadTutorMaterial({
        fileBuffer,
        fileName,
        declaredMimeType,
        metadataInput,
      });
    },
  );
}
