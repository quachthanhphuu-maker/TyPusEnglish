import { TuitionDomainError } from '@/modules/tuition/lib/errors';
import { runTuitionApiRoute } from '@/modules/tuition/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/tuition/services/actor-context';
import { uploadTuitionProofAttachment } from '@/modules/tuition/services/attachment-service';

export async function POST(request: Request) {
  return runTuitionApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireAuthenticatedActor();
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        throw new TuitionDomainError('VALIDATION_ERROR', {
          file: 'INVALID_FORM_DATA',
        });
      }

      const fileEntry = formData.get('file');
      if (!fileEntry || typeof (fileEntry as Blob).arrayBuffer !== 'function') {
        throw new TuitionDomainError('VALIDATION_ERROR', {
          file: 'FILE_REQUIRED',
        });
      }

      const fileObj = fileEntry as File;
      const arrayBuf = await fileObj.arrayBuffer();

      return uploadTuitionProofAttachment(actor, {
        fileBuffer: Buffer.from(arrayBuf),
        fileName: typeof fileObj.name === 'string' ? fileObj.name : 'proof',
        declaredMimeType: fileObj.type || null,
      });
    },
  );
}
