import type { RecordLessonAttendanceInput } from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import { recordLessonAttendance } from '@/modules/lessons/services/attendance-service';

export async function POST(
  request: Request,
  { params }: { params: { lessonId: string } },
) {
  return runLessonsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as RecordLessonAttendanceInput;
    return recordLessonAttendance(params.lessonId, body);
  });
}
