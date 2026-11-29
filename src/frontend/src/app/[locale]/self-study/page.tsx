import { getTranslations } from 'next-intl/server';
import { getAuthStatus } from '@/modules/accounts/auth';
import { SelfStudyDashboardView } from '@/modules/dashboards/components/self-study-dashboard-view';
import { getStudentDisplayName } from '@/modules/dashboards/lib/student-helpers';
import { selfStudyService } from '@/services/api-client';

export default async function SelfStudyDashboard({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const t = await getTranslations('selfStudy');

  const [authStatus, sets, streak] = await Promise.all([
    getAuthStatus(),
    selfStudyService.getVocabularySets().catch(() => []),
    selfStudyService.getStreak().catch(() => ({
      currentStreak: 0,
      longestStreak: 0,
      dailyGoalProgress: 0,
      dailyGoalTarget: 20,
    })),
  ]);

  const learnerName =
    authStatus.status === 'authenticated'
      ? getStudentDisplayName(authStatus.session.user, t('userMenu.role'))
      : t('userMenu.role');

  return (
    <SelfStudyDashboardView
      locale={locale}
      learnerName={learnerName}
      sets={sets}
      streak={streak}
    />
  );
}
