import { runLessonsApiRoute } from '@/modules/lessons/lib/http-response';
import { deactivateLessonSeries } from '@/modules/lessons/services/lesson-service';

export async function DELETE(
  request: Request,
  { params }: { params: { seriesId: string } },
) {
  return runLessonsApiRoute(request, { mutation: true }, async () => {
    return deactivateLessonSeries(params.seriesId);
  });
}
