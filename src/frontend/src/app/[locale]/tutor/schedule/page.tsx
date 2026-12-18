import {
  getTutorCalendarBundleQuery,
  listTutorLessonSeriesQuery,
  listTutorRescheduleRequestsQuery,
} from '@/modules/lessons/queries';
import type {
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  TutorCalendarBundleDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import { listTutorClassesQuery } from '@/modules/classes/queries';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import { TutorScheduleClient } from './tutor-schedule-client';

const EMPTY_BUNDLE: TutorCalendarBundleDTO = {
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
};

export default async function TutorSchedulePage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [bundle, classesRes, seriesList, rescheduleRequests] = await Promise.all([
    getTutorCalendarBundleQuery().catch(() => EMPTY_BUNDLE),
    listTutorClassesQuery({ status: 'ACTIVE', limit: 100 }).catch(() => ({
      items: [] as TutorClassSummaryDTO[],
      totalCount: 0,
      nextCursor: null,
    })),
    listTutorLessonSeriesQuery().catch(() => [] as LessonSeriesDTO[]),
    listTutorRescheduleRequestsQuery('ALL').catch(
      () => [] as LessonRescheduleRequestDTO[],
    ),
  ]);

  return (
    <TutorScheduleClient
      locale={locale}
      initialBundle={bundle}
      classes={classesRes.items}
      initialSeries={seriesList}
      initialRescheduleRequests={rescheduleRequests}
    />
  );
}
