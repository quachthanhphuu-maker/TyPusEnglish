import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/lib/request-context';
import { canAssessment } from '@/modules/assessments/lib/authorization';
import {
  AssessmentDomainError,
  toSafeAssessmentDomainError,
} from '@/modules/assessments/lib/errors';
import {
  buildExamDocxBuffer,
  buildExamDocxFilename,
} from '@/modules/assessments/lib/exam-docx-builder';
import type { PrintableExamCode } from '@/modules/assessments/lib/exam-print-utils';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/assessments/lib/http-response';
import { requireTutorActor } from '@/modules/assessments/services/actor-context';
import { getTutorExamDetail } from '@/modules/assessments/services/exam-service';

const VALID_EXAM_CODES = new Set<PrintableExamCode>(['ORIGINAL', '101', '102']);

function parseBooleanFlag(value: string | null): boolean {
  if (!value) return false;
  const lower = value.trim().toLowerCase();
  return lower === 'true' || lower === '1';
}

export async function GET(
  request: Request,
  { params }: { params: { examId: string } },
) {
  const context = createAuthRequestContext(request.headers);

  return runWithAuthRequestContext(context, async () => {
    try {
      const actor = await requireTutorActor();
      const examId = params.examId?.trim();
      if (!examId) {
        throw new AssessmentDomainError('VALIDATION_ERROR', {
          examId: 'EXAM_ID_REQUIRED',
        });
      }

      const url = new URL(request.url);
      const rawCode = (url.searchParams.get('examCode') ?? 'ORIGINAL')
        .trim()
        .toUpperCase();
      if (!VALID_EXAM_CODES.has(rawCode as PrintableExamCode)) {
        throw new AssessmentDomainError('VALIDATION_ERROR', {
          examCode: 'INVALID_EXAM_CODE',
        });
      }
      const examCode = rawCode as PrintableExamCode;

      const includeAnswers = parseBooleanFlag(
        url.searchParams.get('includeAnswers'),
      );
      const includeExplanations = parseBooleanFlag(
        url.searchParams.get('includeExplanations'),
      );
      const rawCenterName = url.searchParams.get('centerName');
      const centerName =
        rawCenterName && rawCenterName.trim().length > 0
          ? rawCenterName.trim().slice(0, 160)
          : null;
      const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'vi';

      const examHeader = await prisma.exam.findUnique({
        where: { id: examId },
        select: { id: true, ownerTutorId: true },
      });
      if (!examHeader) {
        throw new AssessmentDomainError('EXAM_NOT_FOUND');
      }
      if (
        examHeader.ownerTutorId !== actor.id ||
        !canAssessment(actor, 'exam:read', {
          ownerTutorId: examHeader.ownerTutorId,
        })
      ) {
        throw new AssessmentDomainError('FORBIDDEN');
      }

      const examDetail = await getTutorExamDetail(examId, actor);
      if (!examDetail) {
        throw new AssessmentDomainError('EXAM_NOT_FOUND');
      }

      const docxBuffer = await buildExamDocxBuffer(examDetail, {
        examCode,
        includeAnswers,
        includeExplanations,
        centerName,
        locale,
      });

      const { asciiFilename, utf8Filename } = buildExamDocxFilename(
        examDetail.title,
        examCode,
      );

      return new NextResponse(new Uint8Array(docxBuffer), {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(utf8Filename)}`,
          'Content-Length': String(docxBuffer.byteLength),
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (error) {
      const safeError = toSafeAssessmentDomainError(error);
      return NextResponse.json(
        {
          success: false,
          errorCode: safeError.code,
          ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
        },
        {
          status: safeError.httpStatus,
          headers: PRIVATE_NO_STORE_HEADERS,
        },
      );
    }
  });
}
