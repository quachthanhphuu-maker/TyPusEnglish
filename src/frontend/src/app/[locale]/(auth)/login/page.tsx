import { redirectIfAuthenticated } from '@/modules/accounts/server/access';
import LoginForm from './login-form';

export default async function LoginPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params?.locale === 'en' ? 'en' : 'vi';
  await redirectIfAuthenticated(locale);
  return (
    <LoginForm
      googleEnabled={Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
      )}
      zaloEnabled={Boolean(
        process.env.ZALO_APP_ID && process.env.ZALO_APP_SECRET,
      )}
    />
  );
}
