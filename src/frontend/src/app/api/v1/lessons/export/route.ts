import { NextResponse } from 'next/server';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/modules/accounts/lib/request-context';
import type { LessonStatus } from '@/modules/lessons/contracts/lesson-contract';
import { toSafeLessonDomainError } from '@/modules/lessons/lib/errors';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/lessons/lib/http-response';
import { getTutorCalendarBundle } from '@/modules/lessons/services/lesson-service';

const FORMULA_INJECTION_RE = /^[=+\-@\t\r]/;

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = FORMULA_INJECTION_RE.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export async function GET(request: Request): Promise<NextResponse> {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const { searchParams } = new URL(request.url);
      const bundle = await getTutorCalendarBundle({
        classId: searchParams.get('classId') ?? undefined,
        status: (searchParams.get('status') as LessonStatus | 'ALL') ?? undefined,
        rangeStart: searchParams.get('rangeStart') ?? undefined,
        rangeEnd: searchParams.get('rangeEnd') ?? undefined,
      });

      const header = [
        'Lesson ID',
        'Title',
        'Class',
        'Subject',
        'Status',
        'Occurrence Type',
        'Delivery Mode',
        'Scheduled Start (UTC)',
        'Scheduled End (UTC)',
        'Timezone',
        'Present',
        'Late',
        'Absent',
        'Excused',
        'Total Students',
      ];

      const lines = [header.map(sanitizeCsvCell).join(',')];
      for (const lesson of bundle.lessons) {
        lines.push(
          [
            lesson.id,
            lesson.title,
            lesson.className,
            lesson.subjectCode,
            lesson.status,
            lesson.occurrenceType,
            lesson.deliveryMode,
            lesson.scheduledStartAt,
            lesson.scheduledEndAt,
            lesson.timezone,
            lesson.presentCount,
            lesson.lateCount,
            lesson.absentCount,
            lesson.excusedCount,
            lesson.totalStudents,
          ]
            .map(sanitizeCsvCell)
            .join(','),
        );
      }

      const csvPayload = Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from(lines.join('\r\n'), 'utf8'),
      ]);
      return new NextResponse(new Uint8Array(csvPayload), {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="lessons-attendance-export.csv"',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (error) {
      const safeError = toSafeLessonDomainError(error);
      return NextResponse.json(
        {
          success: false,
          errorCode: safeError.code,
          ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
        },
        {
          status: safeError.httpStatus,
          headers: {
            ...PRIVATE_NO_STORE_HEADERS,
            'X-Content-Type-Options': 'nosniff',
          },
        },
      );
    }
  });
}
