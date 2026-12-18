import { runLessonsApiRoute } from '@/modules/lessons/lib/http-response';
import { deleteTutorHoliday } from '@/modules/lessons/services/lesson-service';

export async function DELETE(
  request: Request,
  { params }: { params: { holidayId: string } },
) {
  return runLessonsApiRoute(request, { mutation: true }, async () => {
    return deleteTutorHoliday(params.holidayId);
  });
}
