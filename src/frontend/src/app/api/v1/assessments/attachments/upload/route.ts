import { FILE_UPLOAD_LIMITS } from '@/modules/files/contracts/file-contract';
import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import {
  uploadAssessmentAttachment,
  type AssessmentUploadPurpose,
} from '@/modules/assessments/services/attachment-service';

function normalizeUploadPurpose(rawValue: string | null): AssessmentUploadPurpose | null {
  if (!rawValue || !rawValue.trim()) {
    return 'SUBMISSION';
  }
  const normalized = rawValue.trim().toUpperCase();
  switch (normalized) {
    case 'ASSIGNMENT':
    case 'ASSIGNMENT_DRAFT':
    case 'ASSIGNMENT_VERSION':
      return 'ASSIGNMENT';
    case 'SPEAKING':
    case 'SPEAKING_AUDIO':
      return 'SPEAKING';
    case 'SUBMISSION':
      return 'SUBMISSION';
    default:
      return null;
  }
}

export async function POST(request: Request) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        throw new AssessmentDomainError('VALIDATION_ERROR', { _root: 'INVALID_FORM_DATA' });
      }

      const fileEntry = formData.get('file');
      if (
        !fileEntry ||
        typeof fileEntry !== 'object' ||
        typeof (fileEntry as Blob).arrayBuffer !== 'function'
      ) {
        throw new AssessmentDomainError('VALIDATION_ERROR', { file: 'FILE_REQUIRED' });
      }

      const rawPurposeOrScope = formData.get('purpose') ?? formData.get('scope');
      const purpose = normalizeUploadPurpose(
        typeof rawPurposeOrScope === 'string' ? rawPurposeOrScope : null,
      );

      if (!purpose) {
        throw new AssessmentDomainError('VALIDATION_ERROR', {
          purpose: 'INVALID_UPLOAD_PURPOSE',
        });
      }

      const maxLimit =
        purpose === 'ASSIGNMENT'
          ? FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES
          : purpose === 'SPEAKING'
            ? FILE_UPLOAD_LIMITS.SPEAKING_AUDIO_MAX_BYTES
            : FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES;

      const blob = fileEntry as Blob & { name?: string };
      if (typeof blob.size === 'number' && blob.size > maxLimit) {
        throw new AssessmentDomainError('FILE_TOO_LARGE');
      }

      const fileBuffer = Buffer.from(await blob.arrayBuffer());
      const fileName = typeof blob.name === 'string' ? blob.name : null;
      const declaredMimeType = blob.type || null;

      return uploadAssessmentAttachment({
        purpose,
        fileBuffer,
        fileName,
        declaredMimeType,
      });
    },
  );
}
