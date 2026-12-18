import { LessonDomainError } from '@/modules/lessons/lib/errors';
import { runLessonsApiRoute } from '@/modules/lessons/lib/http-response';
import { getStudentLessonDetail } from '@/modules/lessons/services/lesson-service';

export async function GET(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(request, {}, async () => {
    const detail = await getStudentLessonDetail(params.lessonId);
    if (!detail) {
      throw new LessonDomainError('LESSON_NOT_FOUND');
    }
    return detail;
  });
}
