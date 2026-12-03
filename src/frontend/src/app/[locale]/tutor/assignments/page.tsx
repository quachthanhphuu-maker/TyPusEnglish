import {
  listTutorAssignmentsQuery,
  listTutorExamsQuery,
} from '@/modules/assessments/queries';
import type {
  ExamSummaryDTO,
  TutorAssignmentSummaryDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import { materialService, tutorService } from '@/services/api-client';
import { TutorAssignmentsClient } from './tutor-assignments-client';

export default async function TutorAssignmentsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { classId?: string; newFromExam?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [assignments, classesRes, exams, materialsRes] = await Promise.all([
    listTutorAssignmentsQuery({
      classId: searchParams?.classId,
      status: 'ALL',
    }).catch(() => [] as TutorAssignmentSummaryDTO[]),
    tutorService
      .listTutorClasses({ status: 'ACTIVE', limit: 100 })
      .catch(() => ({
        items: [] as TutorClassSummaryDTO[],
        totalCount: 0,
        nextCursor: null,
      })),
    listTutorExamsQuery({ status: 'ACTIVE', limit: 100 }).catch(
      () => [] as ExamSummaryDTO[],
    ),
    materialService
      .listTutorMaterials({ limit: 100 })
      .catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
  ]);

  return (
    <TutorAssignmentsClient
      locale={locale}
      initialAssignments={assignments}
      classes={classesRes.items}
      exams={exams}
      materials={materialsRes.items}
      fixedClassId={searchParams?.classId}
      initialOpenExamId={searchParams?.newFromExam}
    />
  );
}
