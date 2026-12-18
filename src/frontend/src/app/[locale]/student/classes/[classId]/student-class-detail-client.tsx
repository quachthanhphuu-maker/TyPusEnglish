'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Flame,
  GraduationCap,
  MapPin,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import type { StudentClassDetailDTO } from '@/modules/classes/contracts/class-contract';
import type { StudentLessonItemDTO } from '@/modules/lessons/contracts/lesson-contract';
import type { StudentAssignmentListItemDTO } from '@/modules/assessments/contracts/assessment-contract';
import type {
  PublishedGradeHistoryItemDTO,
  ReportSummaryDTO,
  StudentPersonalProgressBundleDTO,
} from '@/modules/reports/contracts/report-contract';

interface ClassProgressMetrics {
  averageScorePercent: number | null;
  homeworkCompletionRatePercent: number;
  attendanceRatePercent: number;
}

interface StudentClassDetailClientProps {
  locale: 'vi' | 'en';
  detail: StudentClassDetailDTO;
  lessons: StudentLessonItemDTO[];
  assignments: StudentAssignmentListItemDTO[];
  progressBundle: StudentPersonalProgressBundleDTO | null;
  classGradeHistory: PublishedGradeHistoryItemDTO[];
  classPublishedReports: ReportSummaryDTO[];
  classMetrics: ClassProgressMetrics;
}

function formatDateTime(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatDate(iso: string, locale: 'vi' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
    dateStyle: 'medium',
  }).format(date);
}

export function StudentClassDetailClient({
  locale,
  detail,
  lessons,
  assignments,
  progressBundle,
  classGradeHistory,
  classPublishedReports,
  classMetrics,
}: StudentClassDetailClientProps) {
  const t = useTranslations('student');
  const tClasses = useTranslations('classes');
  const tReports = useTranslations('reports');

  const basePath = `/${locale}/student`;
  const className = locale === 'en' && detail.nameEn ? detail.nameEn : detail.name;
  const subjectLabel =
    detail.subjectCode === 'OTHER' && detail.customSubjectLabel
      ? detail.customSubjectLabel
      : tClasses(`subjects.${detail.subjectCode}`);

  const visibleLessons = lessons.slice(0, 6);
  const visibleAssignments = assignments.slice(0, 6);
  const skills = progressBundle?.skillBreakdown ?? [];
  const streak = progressBundle?.streak ?? null;
  const activeGoals = (progressBundle?.goals ?? []).slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${basePath}/classes`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('backToClasses')}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            {subjectLabel}
          </span>
          <span className="rounded-full border border-border bg-card px-2.5 py-1 font-medium">
            {detail.gradeLevel}
          </span>
          <span className="rounded-full border border-border bg-card px-2.5 py-1 font-medium">
            {detail.classType === 'ONE_TO_ONE'
              ? t('classTypeOneToOne')
              : t('classTypeSmallGroup')}
          </span>
        </div>
      </div>

      {/* Class Header */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {className}
            </h1>
            {detail.description ? (
              <p className="max-w-3xl text-sm text-muted-foreground">
                {detail.description}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-primary" />
                {t('tutorByLabel', { name: detail.tutorName })}
              </span>
              <span>
                {t('joinedAtLabel', {
                  date: formatDate(detail.joinedAt, locale),
                })}
              </span>
              <span>
                {t('timezoneLabel')}: {detail.timezone}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs">
            <p className="font-semibold text-foreground">
              {t('myLearningProfileTitle')}
            </p>
            <div className="mt-1.5 space-y-1 text-muted-foreground">
              <p>
                {t('proficiencyLabel')}:{' '}
                <span className="font-medium text-foreground">
                  {detail.myProfile.proficiencyTag ??
                    tClasses(`proficiencies.${detail.myProfile.proficiencyLevel}`)}
                </span>
              </p>
              <p>
                {t('learningGoalsLabel')}:{' '}
                <span className="font-medium text-foreground">
                  {detail.myProfile.learningGoals || t('noLearningGoals')}
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Schedule & Assignments */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold">{t('scheduleTitle')}</h2>
            </div>
            <Link
              href={`${basePath}/schedule`}
              className="text-xs font-medium text-primary hover:underline"
            >
              {t('viewAll')}
            </Link>
          </div>

          {visibleLessons.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              {t('noLessons')}
            </p>
          ) : (
            <ul className="space-y-3">
              {visibleLessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="rounded-xl border border-border/80 bg-background/60 p-3.5 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">{lesson.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(lesson.scheduledStartAt, locale)}
                      </p>
                    </div>
                    <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium">
                      {t(`lessonStatus.${lesson.status}`)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      {lesson.deliveryMode === 'ONLINE' ? (
                        <Video className="h-3.5 w-3.5 text-sky-500" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 text-amber-500" />
                      )}
                      {lesson.deliveryMode === 'ONLINE'
                        ? lesson.meetingUrl || 'Online'
                        : lesson.locationText || 'In person'}
                    </span>

                    {lesson.myAttendance?.status ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {lesson.myAttendance.status}
                      </span>
                    ) : null}
                  </div>

                  {lesson.taughtSummary ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {lesson.taughtSummary}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold">
                {t('upcomingAssignments')}
              </h2>
            </div>
            <Link
              href={`${basePath}/assignments`}
              className="text-xs font-medium text-primary hover:underline"
            >
              {t('viewAll')}
            </Link>
          </div>

          {visibleAssignments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              {t('noAssignments')}
            </p>
          ) : (
            <ul className="space-y-3">
              {visibleAssignments.map((item) => {
                const statusLabel =
                  item.gradingStatus === 'GRADED' && item.gradesPublishedAt
                    ? t('graded')
                    : item.timingStatus === 'NOT_SUBMITTED'
                      ? t('notSubmitted')
                      : t('submitted');

                return (
                  <li
                    key={item.assignmentId}
                    className="rounded-xl border border-border/80 bg-background/60 p-3.5 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <Link
                          href={`${basePath}/assignments/${item.assignmentId}`}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {item.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {t('dueDate')}:{' '}
                          {formatDateTime(item.effectiveDueAt, locale)}
                        </p>
                      </div>
                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium">
                        {statusLabel}
                      </span>
                    </div>

                    {item.gradesPublishedAt && item.publishedScore !== null ? (
                      <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {t('scoreLabel')}: {item.publishedScore} /{' '}
                        {item.totalPoints}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Integrated Progress & Reports Section for this class */}
      <section
        id="progress-reports"
        className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {tReports('student.pageTitle')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {tReports('student.pageSubtitle')}
              </p>
            </div>
          </div>

          {progressBundle ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-medium">
              <GraduationCap className="h-3.5 w-3.5 text-primary" />
              {tReports('student.vocabTitle')}:{' '}
              {tReports('student.vocabCount', {
                count: progressBundle.vocabularyLearnedCount,
              })}
            </span>
          ) : null}
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">
              {tReports('student.avgScoreTitle')}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {classMetrics.averageScorePercent !== null
                ? `${classMetrics.averageScorePercent}%`
                : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">
              {tReports('student.homeworkRateTitle')}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {classMetrics.homeworkCompletionRatePercent}%
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">
              {tReports('student.attendanceRateTitle')}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {classMetrics.attendanceRatePercent}%
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              {tReports('student.streakTitle')}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {streak
                ? tReports('student.streakDays', {
                    count: streak.currentStreakDays,
                  })
                : '—'}
            </p>
            {streak ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {tReports('student.streakBest', {
                  count: streak.longestStreakDays,
                })}
              </p>
            ) : null}
          </div>
        </div>

        {/* Skills & Goals */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">
                {tReports('student.skillsTitle')}
              </h3>
            </div>

            {skills.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tReports('student.skillsEmpty')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {skills.map((item) => {
                  const pct = item.accuracyPercent ?? 0;
                  return (
                    <div key={item.skill} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">
                          {tReports(`skills.${item.skill}`)}
                        </span>
                        <span className="text-muted-foreground">
                          {item.accuracyPercent !== null
                            ? `${item.accuracyPercent}%`
                            : '—'}{' '}
                          ({item.questionCount})
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">
                {tReports('student.goalsTitle')}
              </h3>
            </div>

            {activeGoals.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tReports('student.goalsEmpty')}
              </p>
            ) : (
              <ul className="space-y-2">
                {activeGoals.map((goal) => (
                  <li
                    key={goal.id}
                    className="rounded-lg border border-border bg-card p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {goal.title}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
                        {tReports(`goalStatuses.${goal.status}`)}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {tReports('student.goalProgressText', {
                        current: goal.currentValue,
                        target: goal.targetValue,
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Class Published Grades & Periodic Reports */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
            <h3 className="text-sm font-semibold">
              {tReports('student.gradesTitle')}
            </h3>

            {classGradeHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tReports('student.gradesEmpty')}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {classGradeHistory.map((grade) => (
                  <li
                    key={grade.submissionId}
                    className="rounded-lg border border-border bg-card p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">
                          {grade.assignmentTitle}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t('publishedAt')}:{' '}
                          {formatDate(grade.publishedAt, locale)}
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        {grade.score} / {grade.maxPoints} ({grade.percentage}%)
                      </span>
                    </div>
                    {grade.overallFeedback ? (
                      <p className="mt-2 rounded bg-muted/60 p-2 text-muted-foreground">
                        {t('teacherFeedback')}: {grade.overallFeedback}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">
                {tReports('student.reportsTitle')}
              </h3>
            </div>

            {classPublishedReports.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {tReports('student.reportsEmpty')}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {classPublishedReports.map((report) => (
                  <li
                    key={report.id}
                    className="rounded-lg border border-border bg-card p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {tReports(`periodTypes.${report.periodType}`)}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatDate(report.periodStart, locale)} –{' '}
                        {formatDate(report.periodEnd, locale)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                      <span>
                        {tReports('student.attendanceRateTitle')}:{' '}
                        <strong className="text-foreground">
                          {report.attendanceRatePercent}%
                        </strong>
                      </span>
                      <span>
                        {tReports('student.homeworkRateTitle')}:{' '}
                        <strong className="text-foreground">
                          {report.homeworkCompletionRatePercent}%
                        </strong>
                      </span>
                      <span>
                        {tReports('student.avgScoreTitle')}:{' '}
                        <strong className="text-foreground">
                          {report.averageScorePercent !== null
                            ? `${report.averageScorePercent}%`
                            : '—'}
                        </strong>
                      </span>
                    </div>
                    {report.tutorCommentsPreview ? (
                      <p className="mt-2 text-muted-foreground">
                        {report.tutorCommentsPreview}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
