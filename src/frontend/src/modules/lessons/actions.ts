'use server';

import { revalidatePath } from 'next/cache';
import type {
  CreateLessonInput,
  CreateLessonSeriesInput,
  CreateRescheduleRequestInput,
  CreateTutorHolidayInput,
  LessonActionResult,
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  RecordLessonAttendanceInput,
  ResolveRescheduleRequestInput,
  TutorHolidayDTO,
  TutorLessonDetailDTO,
  UpdateLessonInput,
} from './contracts/lesson-contract';
import { toLessonActionFailure } from './lib/errors';
import { recordLessonAttendance } from './services/attendance-service';
import {
  createLessonSeries,
  createTutorHoliday,
  createTutorLesson,
  deactivateLessonSeries,
  deleteTutorHoliday,
  updateTutorLesson,
} from './services/lesson-service';
import {
  createStudentRescheduleRequest,
  resolveTutorRescheduleRequest,
} from './services/reschedule-service';

export async function createLessonAction(
  input: CreateLessonInput,
): Promise<LessonActionResult<TutorLessonDetailDTO>> {
  try {
    const data = await createTutorLesson(input);
    revalidatePath('/tutor/schedule');
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function createLessonSeriesAction(
  input: CreateLessonSeriesInput,
): Promise<LessonActionResult<{ series: LessonSeriesDTO; lessonsCreated: number }>> {
  try {
    const data = await createLessonSeries(input);
    revalidatePath('/tutor/schedule');
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function deactivateLessonSeriesAction(
  seriesId: string,
): Promise<LessonActionResult<{ id: string }>> {
  try {
    const data = await deactivateLessonSeries(seriesId);
    revalidatePath('/tutor/schedule');
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function updateLessonAction(
  lessonId: string,
  input: UpdateLessonInput,
): Promise<LessonActionResult<TutorLessonDetailDTO>> {
  try {
    const data = await updateTutorLesson(lessonId, input);
    revalidatePath('/tutor/schedule');
    revalidatePath(`/tutor/schedule/${lessonId}`);
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function recordLessonAttendanceAction(
  lessonId: string,
  input: RecordLessonAttendanceInput,
): Promise<LessonActionResult<TutorLessonDetailDTO>> {
  try {
    const data = await recordLessonAttendance(lessonId, input);
    revalidatePath('/tutor/schedule');
    revalidatePath(`/tutor/schedule/${lessonId}`);
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function createTutorHolidayAction(
  input: CreateTutorHolidayInput,
): Promise<LessonActionResult<TutorHolidayDTO>> {
  try {
    const data = await createTutorHoliday(input);
    revalidatePath('/tutor/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function deleteTutorHolidayAction(
  holidayId: string,
): Promise<LessonActionResult<{ id: string }>> {
  try {
    const data = await deleteTutorHoliday(holidayId);
    revalidatePath('/tutor/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function createRescheduleRequestAction(
  lessonId: string,
  input: CreateRescheduleRequestInput,
): Promise<LessonActionResult<LessonRescheduleRequestDTO>> {
  try {
    const data = await createStudentRescheduleRequest(lessonId, input);
    revalidatePath('/student/schedule');
    revalidatePath('/tutor/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}

export async function resolveRescheduleRequestAction(
  requestId: string,
  input: ResolveRescheduleRequestInput,
): Promise<LessonActionResult<LessonRescheduleRequestDTO>> {
  try {
    const data = await resolveTutorRescheduleRequest(requestId, input);
    revalidatePath('/tutor/schedule');
    revalidatePath('/student/schedule');
    return { success: true, data };
  } catch (error) {
    return toLessonActionFailure(error);
  }
}
