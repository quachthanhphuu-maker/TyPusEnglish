import { ParentDomainError } from '@/modules/parents/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireParentActor } from '@/modules/parents/services/actor-context';
import {
  acknowledgeParentReport,
  getParentReportDetail,
} from '@/modules/parents/services/portal-service';
import {
  AcknowledgeParentReportSchema,
  assertParentZod,
} from '@/modules/parents/validators/parent-validators';

export async function GET(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireParentActor();
    const { searchParams } = new URL(request.url);
    const parentLinkId = searchParams.get('parentLinkId')?.trim();
    if (!parentLinkId) {
      throw new ParentDomainError('VALIDATION_ERROR', {
        parentLinkId: 'PARENT_LINK_ID_REQUIRED',
      });
    }
    const detail = await getParentReportDetail(actor, parentLinkId, params.reportId);
    if (!detail) {
      throw new ParentDomainError('REPORT_NOT_FOUND');
    }
    return detail;
  });
}

export async function POST(request: Request) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireParentActor();
    const raw = await parseJsonBodyOrEmpty(request);
    const input = assertParentZod(AcknowledgeParentReportSchema, raw);
    return acknowledgeParentReport(
      actor,
      input.parentLinkId,
      input.reportVersionId,
      input.comment ?? null,
    );
  });
}
