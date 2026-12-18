import type { CreateRescheduleRequestInput } from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import {
  createStudentRescheduleRequest,
  listLessonRescheduleRequests,
} from '@/modules/lessons/services/reschedule-service';

export async function GET(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(request, {}, async () => {
    return listLessonRescheduleRequests(params.lessonId);
  });
}

export async function POST(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateRescheduleRequestInput;
      return createStudentRescheduleRequest(params.lessonId, body);
    },
  );
}
