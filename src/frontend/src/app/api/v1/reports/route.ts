import type {
  CreatePeriodicReportInput,
  ReportPeriodType,
  ReportStatus,
} from '@/modules/reports/contracts/report-contract';
import {
  parseJsonBodyOrEmpty,
  runReportsApiRoute,
} from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import {
  createPeriodicReport,
  listTutorPeriodicReports,
} from '@/modules/reports/services/report-service';

export async function GET(request: Request) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    const studentProfileId =
      searchParams.get('studentProfileId')?.trim() || undefined;
    const periodType = (searchParams.get('periodType')?.trim() || undefined) as
      | ReportPeriodType
      | 'ALL'
      | undefined;
    const status = (searchParams.get('status')?.trim() || undefined) as
      | ReportStatus
      | 'ALL'
      | undefined;
    return listTutorPeriodicReports(actor, {
      classId,
      studentProfileId,
      periodType,
      status,
    });
  });
}

export async function POST(request: Request) {
  return runReportsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(request)) as CreatePeriodicReportInput;
      return createPeriodicReport(actor, body);
    },
  );
}
