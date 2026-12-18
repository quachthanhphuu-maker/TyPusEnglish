import { NotificationDomainError } from '@/modules/notifications/lib/errors';
import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import {
  uploadChatAttachment,
  type ChatUploadPurpose,
} from '@/modules/notifications/services/attachment-service';

export async function POST(request: Request) {
  return runNotificationsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireAuthenticatedActor();
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        throw new NotificationDomainError('VALIDATION_ERROR', {
          file: 'INVALID_FORM_DATA',
        });
      }

      const fileEntry = formData.get('file');
      if (!fileEntry || typeof (fileEntry as Blob).arrayBuffer !== 'function') {
        throw new NotificationDomainError('VALIDATION_ERROR', {
          file: 'FILE_REQUIRED',
        });
      }

      const rawPurpose = String(formData.get('purpose') ?? 'FILE')
        .trim()
        .toUpperCase();
      const purpose: ChatUploadPurpose =
        rawPurpose === 'VOICE_NOTE' || rawPurpose === 'IMAGE'
          ? rawPurpose
          : 'FILE';

      const fileObj = fileEntry as File;
      const arrayBuf = await fileObj.arrayBuffer();

      return uploadChatAttachment(actor, {
        purpose,
        fileBuffer: Buffer.from(arrayBuf),
        fileName: typeof fileObj.name === 'string' ? fileObj.name : 'attachment',
        declaredMimeType: fileObj.type || null,
      });
    },
  );
}
