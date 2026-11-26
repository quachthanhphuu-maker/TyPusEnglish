import { getTranslations } from 'next-intl/server';
import { requireWorkspaceAccess } from '@/modules/accounts/server/access';
import { SelfStudyShell } from '@/modules/dashboards/components/self-study-shell';
import { getStudentDisplayName } from '@/modules/dashboards/lib/student-helpers';

export default async function SelfStudyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const user = await requireWorkspaceAccess('independent_learner', locale);
  const t = await getTranslations('selfStudy');

  return (
    <SelfStudyShell
      locale={locale}
      user={{
        displayName: getStudentDisplayName(user, t('userMenu.role')),
        email: user.email,
        hasMultipleRoles: user.roles.length > 1,
      }}
    >
      {children}
    </SelfStudyShell>
  );
}
