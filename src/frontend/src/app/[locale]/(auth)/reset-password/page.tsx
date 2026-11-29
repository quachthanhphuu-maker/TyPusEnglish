import { redirectIfAuthenticated } from '@/modules/accounts/server/access';
import ResetPasswordForm from './reset-password-form';

export default async function ResetPasswordPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params?.locale === 'en' ? 'en' : 'vi';
  await redirectIfAuthenticated(locale);
  return <ResetPasswordForm />;
}
