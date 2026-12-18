import 'server-only';

import type {
  CalendarLessonsFilter,
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  RescheduleRequestStatus,
  StudentLessonItemDTO,
  TutorCalendarBundleDTO,
  TutorLessonDetailDTO,
} from './contracts/lesson-contract';
import {
  getStudentLessonDetail,
  getTutorCalendarBundle,
  getTutorLessonDetail,
  listStudentLessons,
  listTutorLessonSeries,
} from './services/lesson-service';
import { listTutorRescheduleRequests } from './services/reschedule-service';

export async function getTutorCalendarBundleQuery(
  filters?: CalendarLessonsFilter,
): Promise<TutorCalendarBundleDTO> {
  return getTutorCalendarBundle(filters);
}

export async function listTutorLessonSeriesQuery(
  classId?: string,
): Promise<LessonSeriesDTO[]> {
  return listTutorLessonSeries(classId);
}

export async function getTutorLessonDetailQuery(
  lessonId: string,
): Promise<TutorLessonDetailDTO | null> {
  return getTutorLessonDetail(lessonId);
}

export async function listTutorRescheduleRequestsQuery(
  status?: RescheduleRequestStatus | 'ALL',
): Promise<LessonRescheduleRequestDTO[]> {
  return listTutorRescheduleRequests(status);
}

export async function listStudentLessonsQuery(
  filters?: CalendarLessonsFilter,
): Promise<StudentLessonItemDTO[]> {
  return listStudentLessons(filters);
}

export async function getStudentLessonDetailQuery(
  lessonId: string,
): Promise<StudentLessonItemDTO | null> {
  return getStudentLessonDetail(lessonId);
}
