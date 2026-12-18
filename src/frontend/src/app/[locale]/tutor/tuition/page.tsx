import {
  getTutorClassDetailQuery,
  listTutorClassesQuery,
} from '@/modules/classes/queries';
import {
  getTutorFinanceAnalyticsQuery,
  listTutorBankAccountsQuery,
  listTutorFeePlansQuery,
  listTutorTuitionChargesQuery,
} from '@/modules/tuition/queries';
import type { TutorEnrollmentOption } from '../parents/tutor-parents-client';
import { TutorTuitionClient } from './tutor-tuition-client';

export default async function TutorTuitionPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [charges, feePlans, bankAccounts, analytics, classesPage] =
    await Promise.all([
      listTutorTuitionChargesQuery(),
      listTutorFeePlansQuery(),
      listTutorBankAccountsQuery(),
      getTutorFinanceAnalyticsQuery('MONTH'),
      listTutorClassesQuery(),
    ]);

  const activeClasses = classesPage.items.filter((c) => c.status === 'ACTIVE');
  const details = await Promise.all(
    activeClasses
      .slice(0, 25)
      .map((c) => getTutorClassDetailQuery(c.id).catch(() => null)),
  );

  const enrollments: TutorEnrollmentOption[] = [];
  for (const det of details) {
    if (!det) continue;
    for (const m of det.members) {
      if (m.status !== 'ACTIVE') continue;
      enrollments.push({
        enrollmentId: m.enrollmentId,
        classId: det.id,
        className: det.name,
        studentName: m.displayName ?? m.fullName,
        hasAccount: m.hasAccount,
      });
    }
  }

  return (
    <TutorTuitionClient
      locale={locale}
      initialCharges={charges}
      initialFeePlans={feePlans}
      initialBankAccounts={bankAccounts}
      initialAnalytics={analytics}
      enrollments={enrollments}
      classes={activeClasses.map((c) => ({ id: c.id, name: c.name }))}
    />
  );
}
