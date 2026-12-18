import {
  FEEDBACK_STATUSES,
  type FeedbackStatus,
  type SubmitUserFeedbackInput,
} from '@/modules/ops/contracts/ops-contract';
import {
  parseJsonBodyOrEmpty,
  runOpsApiRoute,
} from '@/modules/ops/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/ops/services/actor-context';
import {
  listUserFeedbackReports,
  submitUserFeedbackReport,
} from '@/modules/ops/services/ops-service';

export async function GET(request: Request) {
  return runOpsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status');
    const status: FeedbackStatus | 'ALL' =
      statusParam &&
      FEEDBACK_STATUSES.includes(statusParam as FeedbackStatus)
        ? (statusParam as FeedbackStatus)
        : 'ALL';
    return listUserFeedbackReports(actor, status);
  });
}

export async function POST(request: Request) {
  return runOpsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const actor = await requireAuthenticatedActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as SubmitUserFeedbackInput;
      return submitUserFeedbackReport(actor, body);
    },
  );
}
