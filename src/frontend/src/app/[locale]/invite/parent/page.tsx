import { getAuthStatus } from '@/modules/accounts/auth';
import { ParentInviteClient } from './parent-invite-client';

export default async function ParentInvitePage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { token?: string; code?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const initialToken =
    typeof searchParams?.token === 'string' ? searchParams.token.trim() : '';
  const initialCode =
    typeof searchParams?.code === 'string' ? searchParams.code.trim() : '';

  const authStatus = await getAuthStatus();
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
    <ParentInviteClient
      locale={locale}
      initialToken={initialToken}
      initialCode={initialCode}
      viewer={viewer}
    />
  );
}
