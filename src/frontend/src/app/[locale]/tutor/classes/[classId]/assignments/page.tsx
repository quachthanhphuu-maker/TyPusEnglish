import {
  listTutorAssignmentsQuery,
  listTutorExamsQuery,
} from '@/modules/assessments/queries';
import type {
  ExamSummaryDTO,
  TutorAssignmentSummaryDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import { getTutorClassDetailQuery } from '@/modules/classes/queries';
import type {
  EnrollmentMemberDTO,
  TutorClassDetailDTO,
} from '@/modules/classes/contracts/class-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import { materialService } from '@/services/api-client';
import { TutorAssignmentsClient } from '../../../assignments/tutor-assignments-client';

export default async function TutorClassAssignmentsPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [classDetail, assignments, exams, materialsRes] = await Promise.all([
    getTutorClassDetailQuery(params.classId).catch(
      () => null as TutorClassDetailDTO | null,
    ),
    listTutorAssignmentsQuery({
      classId: params.classId,
      status: 'ALL',
    }).catch(() => [] as TutorAssignmentSummaryDTO[]),
    listTutorExamsQuery({ status: 'ACTIVE', limit: 100 }).catch(
      () => [] as ExamSummaryDTO[],
    ),
    materialService
      .listTutorMaterials({ limit: 100 })
      .catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
  ]);

  const classList = classDetail
    ? [
        {
          id: classDetail.id,
          name: classDetail.name,
          nameEn: classDetail.nameEn,
          subjectCode: classDetail.subjectCode,
          customSubjectLabel: classDetail.customSubjectLabel,
          gradeLevel: classDetail.gradeLevel,
          proficiencyLevel: classDetail.proficiencyLevel,
          proficiencyTag: classDetail.proficiencyTag,
          classType: classDetail.classType,
          maxStudents: classDetail.maxStudents,
          studentCount: classDetail.studentCount,
          pendingJoinRequestsCount: classDetail.pendingJoinRequestsCount,
          status: classDetail.status,
          timezone: classDetail.timezone,
          archivedAt: classDetail.archivedAt,
        },
      ]
    : [];

  const studentsByClassId = classDetail
    ? {
        [classDetail.id]: classDetail.members
          .filter((m: EnrollmentMemberDTO) => m.status === 'ACTIVE')
          .map((m: EnrollmentMemberDTO) => ({
            studentProfileId: m.studentProfileId,
            displayName: m.displayName || m.fullName,
          })),
      }
    : {};

  return (
    <TutorAssignmentsClient
      locale={locale}
      initialAssignments={assignments}
      classes={classList}
      exams={exams}
      materials={materialsRes.items}
      studentsByClassId={studentsByClassId}
      fixedClassId={params.classId}
      fixedClassName={classDetail?.name}
    />
  );
}
