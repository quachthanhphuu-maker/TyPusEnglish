import { materialService } from '@/services/api-client';
import type { StudentMaterialDetailDTO } from '@/modules/materials/contracts/material-contract';
import {
  StudentMaterialDetailClient,
  StudentMaterialNotFound,
} from './student-material-detail-client';

function toStudentMaterialDetailDTO(
  raw: Record<string, unknown>,
): StudentMaterialDetailDTO {
  const id = String(raw.id);
  const hasAttachment = Boolean(
    raw.previewUrl || raw.downloadUrl || raw.fileName || raw.attachmentId || raw.fileUrl,
  );
  return {
    id,
    title: String(raw.title ?? ''),
    description: typeof raw.description === 'string' ? raw.description : null,
    materialType: raw.materialType as StudentMaterialDetailDTO['materialType'],
    subjectCode: raw.subjectCode as StudentMaterialDetailDTO['subjectCode'],
    gradeLevel: String(raw.gradeLevel ?? ''),
    proficiencyLevel:
      raw.proficiencyLevel as StudentMaterialDetailDTO['proficiencyLevel'],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    fileName: typeof raw.fileName === 'string' ? raw.fileName : null,
    fileSize: typeof raw.fileSize === 'number' ? raw.fileSize : null,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : null,
    downloadUrl:
      typeof raw.downloadUrl === 'string'
        ? raw.downloadUrl
        : hasAttachment
          ? `/api/v1/materials/${id}/download`
          : null,
    previewUrl:
      typeof raw.previewUrl === 'string'
        ? raw.previewUrl
        : hasAttachment
          ? `/api/v1/materials/${id}/download?disposition=inline`
          : null,
    flashcardSet:
      (raw.flashcardSet as StudentMaterialDetailDTO['flashcardSet']) ?? null,
    audioMetadata:
      (raw.audioMetadata as StudentMaterialDetailDTO['audioMetadata']) ?? null,
    createdAt: String(raw.createdAt ?? ''),
    updatedAt: String(raw.updatedAt ?? ''),
  };
}

export default async function StudentMaterialDetailPage({
  params,
}: {
  params: { locale: string; materialId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const rawDetail = await materialService
    .getStudentMaterialDetail(params.materialId)
    .catch(() => null);

  if (!rawDetail) {
    return <StudentMaterialNotFound locale={locale} />;
  }

  const studentDetail: StudentMaterialDetailDTO = toStudentMaterialDetailDTO(
    rawDetail as unknown as Record<string, unknown>,
  );

  return <StudentMaterialDetailClient locale={locale} detail={studentDetail} />;
}
