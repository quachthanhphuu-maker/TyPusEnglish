import { getTutorClassDetailQuery } from '@/modules/classes/queries';
import {
  getTutorFinanceAnalyticsQuery,
  listTutorBankAccountsQuery,
  listTutorFeePlansQuery,
  listTutorTuitionChargesQuery,
} from '@/modules/tuition/queries';
import type { TutorEnrollmentOption } from '../../../parents/tutor-parents-client';
import { TutorTuitionClient } from '../../../tuition/tutor-tuition-client';

export default async function ClassTuitionPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [classDetail, charges, feePlans, bankAccounts, analytics] =
    await Promise.all([
      getTutorClassDetailQuery(params.classId),
      listTutorTuitionChargesQuery({ classId: params.classId }),
      listTutorFeePlansQuery(params.classId),
      listTutorBankAccountsQuery(),
      getTutorFinanceAnalyticsQuery('MONTH'),
    ]);

  const enrollments: TutorEnrollmentOption[] = (classDetail?.members ?? [])
    .filter((m) => m.status === 'ACTIVE')
    .map((m) => ({
      enrollmentId: m.enrollmentId,
      classId: params.classId,
      className: classDetail?.name ?? '',
      studentName: m.displayName ?? m.fullName,
      hasAccount: m.hasAccount,
    }));

  return (
    <TutorTuitionClient
      locale={locale}
      initialCharges={charges}
      initialFeePlans={feePlans}
      initialBankAccounts={bankAccounts}
      initialAnalytics={analytics}
      enrollments={enrollments}
      classes={
        classDetail ? [{ id: classDetail.id, name: classDetail.name }] : []
      }
      fixedClassId={params.classId}
      fixedClassName={classDetail?.name}
    />
  );
}
