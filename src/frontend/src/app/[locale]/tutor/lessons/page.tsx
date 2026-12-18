import { getTutorCalendarBundleQuery } from '@/modules/lessons/queries';
import { listTutorClassesQuery } from '@/modules/classes/queries';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import { TutorLessonsClient } from './tutor-lessons-client';

export default async function TutorLessonsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [bundle, classesRes] = await Promise.all([
    getTutorCalendarBundleQuery().catch(() => ({
      lessons: [],
      holidays: [],
      stats: {
        rangeStart: null,
        rangeEnd: null,
        scheduledLessonsCount: 0,
        completedLessonsCount: 0,
        cancelledLessonsCount: 0,
        postponedLessonsCount: 0,
        makeupLessonsCount: 0,
        scheduledHours: 0,
        actualTaughtHours: 0,
        overallAttendanceRatePercent: 0,
        pendingRescheduleRequestsCount: 0,
        studentAttendanceRates: [],
      },
    })),
    listTutorClassesQuery({ status: 'ACTIVE', limit: 100 }).catch(() => ({
      items: [] as TutorClassSummaryDTO[],
      totalCount: 0,
      nextCursor: null,
    })),
  ]);

  return (
    <TutorLessonsClient
      locale={locale}
      initialLessons={bundle.lessons}
      classes={classesRes.items}
    />
  );
}
