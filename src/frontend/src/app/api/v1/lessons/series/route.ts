import type { CreateLessonSeriesInput } from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import {
  createLessonSeries,
  listTutorLessonSeries,
} from '@/modules/lessons/services/lesson-service';

export async function GET(request: Request) {
  return runLessonsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    return listTutorLessonSeries(searchParams.get('classId') ?? undefined);
  });
}

export async function POST(request: Request) {
  return runLessonsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateLessonSeriesInput;
      return createLessonSeries(body);
    },
  );
}
