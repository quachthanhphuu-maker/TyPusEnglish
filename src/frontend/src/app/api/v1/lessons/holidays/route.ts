import type { CreateTutorHolidayInput } from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import {
  createTutorHoliday,
  listTutorHolidays,
} from '@/modules/lessons/services/lesson-service';

export async function GET(request: Request) {
  return runLessonsApiRoute(request, {}, async () => {
    return listTutorHolidays();
  });
}

export async function POST(request: Request) {
  return runLessonsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateTutorHolidayInput;
      return createTutorHoliday(body);
    },
  );
}
