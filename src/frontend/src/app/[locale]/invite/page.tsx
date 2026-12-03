import { getAuthStatus } from '@/modules/accounts/auth';
import { previewDirectInvitationQuery } from '@/modules/classes/queries';
import type { DirectInvitationPreviewDTO } from '@/modules/classes/contracts/class-contract';
import { InviteClient } from './invite-client';

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { token?: string; code?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const token = typeof searchParams?.token === 'string' ? searchParams.token.trim() : '';
  const initialCode =
    typeof searchParams?.code === 'string' ? searchParams.code.trim() : '';

  const [authStatus, preview] = await Promise.all([
    getAuthStatus(),
    token
      ? previewDirectInvitationQuery(token).catch(
          (): DirectInvitationPreviewDTO => ({
            status: 'INVALID_OR_EXPIRED',
            viewerState: 'UNAUTHENTICATED',
            className: null,
            subjectCode: null,
            customSubjectLabel: null,
            gradeLevel: null,
            tutorName: null,
            recipientEmailHint: null,
            expiresAt: null,
          }),
        )
      : Promise.resolve<DirectInvitationPreviewDTO | null>(null),
  ]);

  const viewer =
    authStatus.status === 'authenticated'
      ? {
          isAuthenticated: true,
          email: authStatus.session.user.email,
          name: authStatus.session.user.name,
        }
      : {
          isAuthenticated: false,
          email: null,
          name: null,
        };

  return (
    <InviteClient
      locale={locale}
      token={token}
      initialCode={initialCode}
      preview={preview}
      viewer={viewer}
    />
  );
}
