import type {
  CalendarViewMode,
  LessonStatus,
} from '@/modules/lessons/contracts/lesson-contract';
import { runLessonsApiRoute } from '@/modules/lessons/lib/http-response';
import { listStudentLessons } from '@/modules/lessons/services/lesson-service';

export async function GET(request: Request) {
  return runLessonsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    return listStudentLessons({
      classId: searchParams.get('classId') ?? undefined,
      status: (searchParams.get('status') as LessonStatus | 'ALL') ?? undefined,
      viewMode: (searchParams.get('viewMode') as CalendarViewMode) ?? undefined,
      rangeStart: searchParams.get('rangeStart') ?? undefined,
      rangeEnd: searchParams.get('rangeEnd') ?? undefined,
    });
  });
}
