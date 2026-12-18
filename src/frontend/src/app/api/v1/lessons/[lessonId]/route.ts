import type { UpdateLessonInput } from '@/modules/lessons/contracts/lesson-contract';
import { LessonDomainError } from '@/modules/lessons/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import {
  getTutorLessonDetail,
  updateTutorLesson,
} from '@/modules/lessons/services/lesson-service';

export async function GET(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(request, {}, async () => {
    const detail = await getTutorLessonDetail(params.lessonId);
    if (!detail) {
      throw new LessonDomainError('LESSON_NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as UpdateLessonInput;
    return updateTutorLesson(params.lessonId, body);
  });
}
