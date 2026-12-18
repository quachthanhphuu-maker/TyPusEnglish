import {
  getTutorClassDetailQuery,
  listTutorClassesQuery,
} from '@/modules/classes/queries';
import { listTutorMaterialsQuery } from '@/modules/materials/queries';
import {
  getTutorEntitlementQuery,
  listTutorAiDraftsQuery,
  listTutorClassAiPoliciesQuery,
} from '@/modules/ai/queries';
import type { TutorEnrollmentOption } from '../parents/tutor-parents-client';
import { TutorAiStudioClient } from './tutor-ai-studio-client';

export default async function TutorAiStudioPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [entitlement, drafts, policies, materials, classesPage] =
    await Promise.all([
      getTutorEntitlementQuery(),
      listTutorAiDraftsQuery({ kind: 'ALL', reviewStatus: 'ALL' }),
      listTutorClassAiPoliciesQuery(),
      listTutorMaterialsQuery({}),
      listTutorClassesQuery(),
    ]);

  const activeClasses = classesPage.items.filter((c) => c.status === 'ACTIVE');
  const details = await Promise.all(
    activeClasses
      .slice(0, 20)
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
    <TutorAiStudioClient
      locale={locale}
      initialEntitlement={entitlement}
      initialDrafts={drafts}
      initialPolicies={policies}
      materials={materials.items.map((m) => ({ id: m.id, title: m.title }))}
      enrollments={enrollments}
    />
  );
}
