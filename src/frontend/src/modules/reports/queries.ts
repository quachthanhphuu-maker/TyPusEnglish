import 'server-only';

import type {
  ClassAnalyticsDetailDTO,
  ReportDetailDTO,
  ReportPeriodType,
  ReportStatus,
  ReportSummaryDTO,
  ReportVersionDTO,
  StudentAnalyticsDetailDTO,
  StudentClassProgressAndReportsDTO,
  StudentPersonalProgressBundleDTO,
  TutorAnalyticsOverviewDTO,
} from './contracts/report-contract';
import {
  requireStudentActor,
  requireTutorActor,
} from './services/actor-context';
import * as analyticsService from './services/analytics-service';
import * as reportService from './services/report-service';

export async function getTutorAnalyticsOverviewQuery(
  filters: { classId?: string } = {},
): Promise<TutorAnalyticsOverviewDTO> {
  const actor = await requireTutorActor();
  return analyticsService.getTutorAnalyticsOverview(actor, filters);
}

export async function getClassAnalyticsDetailQuery(
  classId: string,
): Promise<ClassAnalyticsDetailDTO | null> {
  const actor = await requireTutorActor();
  return analyticsService.getClassAnalyticsDetail(actor, classId);
}

export async function getTutorStudentAnalyticsDetailQuery(
  studentProfileId: string,
  classId?: string,
): Promise<StudentAnalyticsDetailDTO | null> {
  const actor = await requireTutorActor();
  return analyticsService.getTutorStudentAnalyticsDetail(
    actor,
    studentProfileId,
    classId,
  );
}

export async function listTutorPeriodicReportsQuery(
  filters: {
    classId?: string;
    studentProfileId?: string;
    periodType?: ReportPeriodType | 'ALL';
    status?: ReportStatus | 'ALL';
  } = {},
): Promise<ReportSummaryDTO[]> {
  const actor = await requireTutorActor();
  return reportService.listTutorPeriodicReports(actor, filters);
}

export async function getTutorPeriodicReportDetailQuery(
  reportId: string,
): Promise<ReportDetailDTO | null> {
  const actor = await requireTutorActor();
  return reportService.getTutorPeriodicReportDetail(actor, reportId);
}

export async function getStudentPersonalProgressBundleQuery(): Promise<StudentPersonalProgressBundleDTO> {
  const actor = await requireStudentActor();
  return analyticsService.getStudentPersonalProgressBundle(actor);
}

export async function getStudentClassProgressAndReportsQuery(
  classId: string,
): Promise<StudentClassProgressAndReportsDTO> {
  const actor = await requireStudentActor();
  return analyticsService.getStudentClassProgressAndReports(actor, classId);
}

export async function getStudentPublishedReportDetailQuery(
  reportId: string,
): Promise<ReportVersionDTO | null> {
  const actor = await requireStudentActor();
  return reportService.getStudentPublishedReportDetail(actor, reportId);
}
