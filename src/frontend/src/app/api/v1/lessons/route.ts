import type {
  CalendarViewMode,
  CreateLessonInput,
  LessonStatus,
} from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import {
  createTutorLesson,
  getTutorCalendarBundle,
} from '@/modules/lessons/services/lesson-service';

export async function GET(request: Request) {
  return runLessonsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    return getTutorCalendarBundle({
      classId: searchParams.get('classId') ?? undefined,
      status: (searchParams.get('status') as LessonStatus | 'ALL') ?? undefined,
      viewMode: (searchParams.get('viewMode') as CalendarViewMode) ?? undefined,
      rangeStart: searchParams.get('rangeStart') ?? undefined,
      rangeEnd: searchParams.get('rangeEnd') ?? undefined,
    });
  });
}

export async function POST(request: Request) {
  return runLessonsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateLessonInput;
      return createTutorLesson(body);
    },
  );
}
