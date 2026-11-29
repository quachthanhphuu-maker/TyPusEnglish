import { redirectIfAuthenticated } from '@/modules/accounts/server/access';
import ForgotPasswordForm from './forgot-password-form';

export default async function ForgotPasswordPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params?.locale === 'en' ? 'en' : 'vi';
  await redirectIfAuthenticated(locale);
  return <ForgotPasswordForm />;
}
