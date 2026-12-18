import 'server-only';

import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { canReport } from '../lib/authorization';
import { ReportDomainError } from '../lib/errors';
import { getTutorAnalyticsOverview } from './analytics-service';

const FORMULA_TRIGGER_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(rawValue: unknown): string {
  const str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  const neutralized = FORMULA_TRIGGER_PREFIX.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  if (/[",\r\n]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

export function buildUtf8BomCsvBytes(csvBody: string): Uint8Array {
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const content = Buffer.from(csvBody, 'utf8');
  return new Uint8Array(Buffer.concat([bom, content]));
}

export async function exportTutorAnalyticsCsv(
  actor: UserDTO,
  filters: { classId?: string } = {},
): Promise<{ filename: string; bytes: Uint8Array }> {
  if (!canReport(actor, 'REPORT_EXPORT')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const overview = await getTutorAnalyticsOverview(actor, filters);

  const headers = [
    'Class ID',
    'Class Name',
    'Student Profile ID',
    'Student Name',
    'Assigned Homework',
    'Submitted On Time',
    'Submitted Late',
    'Missing Homework',
    'Homework Completion (%)',
    'Average Published Score (%)',
    'Present',
    'Late',
    'Absent',
    'Excused',
    'Attendance Rate (%)',
    'Vocabulary Learned',
    'At Risk',
  ];

  const rows = overview.students.map((student) => [
    student.classId,
    student.className,
    student.studentProfileId,
    student.studentName,
    student.assignedCount,
    student.submittedOnTimeCount,
    student.submittedLateCount,
    student.missingHomeworkCount,
    student.homeworkCompletionRatePercent,
    student.averagePublishedScorePercent ?? '',
    student.presentCount,
    student.lateCount,
    student.absentCount,
    student.excusedCount,
    student.attendanceRatePercent,
    student.vocabularyLearnedCount,
    student.isAtRisk ? 'YES' : 'NO',
  ]);

  const csvLines = [headers, ...rows].map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(','),
  );
  const csvBody = csvLines.join('\r\n');
  const bytes = buildUtf8BomCsvBytes(csvBody);
  const scopeLabel = filters.classId ? `class-${filters.classId}` : 'overview';

  return {
    filename: `learning-analytics-${scopeLabel}.csv`,
    bytes,
  };
}
