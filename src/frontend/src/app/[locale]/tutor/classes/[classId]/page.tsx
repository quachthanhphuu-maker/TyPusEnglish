import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import {
  getTutorClassDetailQuery,
  listClassDirectInvitationsQuery,
  listClassJoinRequestsQuery,
  listTutorStudentsQuery,
} from '@/modules/classes/queries';
import type {
  ActiveDirectInviteSummaryDTO,
  ClassJoinRequestTutorDTO,
  TutorClassDetailDTO,
  TutorStudentProfileDTO,
} from '@/modules/classes/contracts/class-contract';
import { isMockMode } from '@/services/api-client';
import {
  SYNTHETIC_TUTOR_STUDENTS,
  getSyntheticClassJoinRequests,
  getSyntheticDirectInvites,
  getSyntheticTutorClassDetail,
} from '@/modules/dashboards/lib/classes-ui-helpers';
import { TutorClassDetailClient } from './tutor-class-detail-client';

export default async function TutorClassDetailPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const tDetail = await getTranslations('classes.tutorDetail');

  let classDetail: TutorClassDetailDTO | null = null;
  let joinRequests: ClassJoinRequestTutorDTO[] = [];
  let directInvitations: ActiveDirectInviteSummaryDTO[] = [];
  let availableStudents: TutorStudentProfileDTO[] = [];

  if (isMockMode()) {
    classDetail = getSyntheticTutorClassDetail(params.classId);
    if (classDetail) {
      joinRequests = getSyntheticClassJoinRequests(params.classId);
      directInvitations = getSyntheticDirectInvites(params.classId);
      const activeMemberProfileIds = new Set(
        classDetail.members
          .filter((m) => m.status === 'ACTIVE')
          .map((m) => m.studentProfileId),
      );
      availableStudents = SYNTHETIC_TUTOR_STUDENTS.filter(
        (stu) => stu.status === 'ACTIVE' && !activeMemberProfileIds.has(stu.id),
      );
    }
  } else {
    try {
      const [detail, requests, invites, studentsPage] = await Promise.all([
        getTutorClassDetailQuery(params.classId),
        listClassJoinRequestsQuery(params.classId).catch(() => []),
        listClassDirectInvitationsQuery(params.classId).catch(() => []),
        listTutorStudentsQuery({
          status: 'ACTIVE',
          excludeClassId: params.classId,
          limit: 100,
        }).catch(() => ({ items: [] as TutorStudentProfileDTO[], nextCursor: null, totalCount: 0 })),
      ]);
      classDetail = detail;
      joinRequests = requests;
      directInvitations = invites;
      availableStudents = studentsPage.items;
    } catch {
      classDetail = null;
    }
  }

  if (!classDetail) {
    return (
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
        <h1 className="mt-4 text-lg font-bold text-white">{tDetail('notFoundTitle')}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {tDetail('notFoundDescription')}
        </p>
        <Link
          href={`/${locale}/tutor/classes`}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{tDetail('backToClasses')}</span>
        </Link>
      </div>
    );
  }

  return (
    <TutorClassDetailClient
      locale={locale}
      initialDetail={classDetail}
      initialJoinRequests={joinRequests}
      initialDirectInvitations={directInvitations}
      initialAvailableStudents={availableStudents}
    />
  );
}
