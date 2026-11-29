'use client';

import * as React from 'react';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Heart,
  Quote,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ParentChildDashboardDTO, ParentProgressSkill } from '@/types';
import { selectParentChild } from '../lib/select-parent-child';

type ParentLabels = {
  title: string;
  description: string;
  notice: string;
  selectChild: string;
  selectedChild: string;
  classLabel: string;
  gradeLabel: string;
  tutorLabel: string;
  nextLesson: string;
  scheduleTitle: string;
  learningProgress: string;
  attendance: string;
  averageScore: string;
  publishedFeedback: string;
  skillNames: Record<ParentProgressSkill, string>;
  noChildren: string;
};

export function ParentDashboardView({
  students,
  labels,
  locale,
}: {
  students: ParentChildDashboardDTO[];
  labels: ParentLabels;
  locale: 'vi' | 'en';
}) {
  const [selectedId, setSelectedId] = React.useState(students[0]?.id ?? '');
  const child = selectParentChild(students, selectedId);
  const percent = child
    ? Math.round((child.attendancePresent / Math.max(child.attendanceTotal, 1)) * 100)
    : 0;
  const isEn = locale === 'en';

  const dateTime = (value: string) => {
    if (!value) return isEn ? 'Not scheduled' : 'Chưa có lịch';
    try {
      return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(value));
    } catch {
      return value;
    }
  };

  const skillGradients = [
    'bg-gradient-to-r from-sky-500 to-sky-400',
    'bg-gradient-to-r from-violet-500 to-violet-400',
    'bg-gradient-to-r from-emerald-500 to-emerald-400',
    'bg-gradient-to-r from-amber-500 to-amber-400',
    'bg-gradient-to-r from-indigo-500 to-indigo-400',
    'bg-gradient-to-r from-teal-500 to-teal-400',
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header Banner - Matching Tutor Style */}
      <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">
              TyPusEnglish · {labels.title}
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {child ? child.name : labels.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">{labels.description}</p>
          </div>
          {students.length > 0 && (
            <div className="w-full sm:w-72">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {labels.selectChild}
              </span>
              <div className="relative">
                <select
                  aria-label={labels.selectChild}
                  value={child?.id ?? ''}
                  onChange={(event) => setSelectedId(event.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#1E293B] bg-[#131E2B] px-3.5 pr-10 text-sm font-medium text-white shadow-sm outline-none transition-all focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                >
                  {students.map((item) => (
                    <option key={item.id} value={item.id} className="bg-[#131E2B] text-white">
                      {item.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Notice Alert Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-sky-500/20 bg-sky-500/10 p-4 text-sm text-sky-200">
        <Heart aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <p className="leading-relaxed">{labels.notice}</p>
      </div>

      {!child ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B]/50 p-12 text-center text-sm text-slate-400">
          <Users aria-hidden="true" className="mx-auto mb-3 h-10 w-10 text-slate-500" />
          <p className="text-base font-semibold text-white">{labels.noChildren}</p>
        </div>
      ) : (
        <>
          {/* Quick Stats Grid - Exactly like Tutor Quick Stats */}
          <section aria-label={labels.selectedChild} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {/* Stat 1: Chuyên cần */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                    <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                    {percent}%
                  </span>
                </div>
                <p className="mt-4 text-xs font-medium text-slate-400 sm:text-sm">{labels.attendance}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white sm:text-3xl">
                  {child.attendancePresent}
                  <span className="text-base font-medium text-slate-400"> / {child.attendanceTotal}</span>
                </p>
              </div>
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-[#1E293B]"
                role="progressbar"
                aria-label={labels.attendance}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            {/* Stat 2: Điểm trung bình */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                    <Award aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                    {child.averageScore >= 8 ? (isEn ? 'Excellent' : 'Giỏi') : (isEn ? 'Good' : 'Khá')}
                  </span>
                </div>
                <p className="mt-4 text-xs font-medium text-slate-400 sm:text-sm">{labels.averageScore}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white sm:text-3xl">
                  {child.averageScore}
                  <span className="text-base font-medium text-slate-400"> / 10</span>
                </p>
              </div>
              <p className="mt-2 text-xs text-slate-400 truncate">
                {locale === 'en' ? child.classNameEn ?? child.className : child.className}
              </p>
            </div>

            {/* Stat 3: Lớp học */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/10 text-sky-300">
                    <GraduationCap aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-300">
                    {child.gradeLevel}
                  </span>
                </div>
                <p className="mt-4 text-xs font-medium text-slate-400 sm:text-sm">{labels.classLabel}</p>
                <p className="mt-1 text-lg font-bold text-white truncate sm:text-xl">
                  {locale === 'en' ? child.classNameEn ?? child.className : child.className}
                </p>
              </div>
              <p className="mt-2 text-xs text-slate-400 truncate">
                {labels.tutorLabel}: <span className="font-medium text-slate-200">{child.tutorName}</span>
              </p>
            </div>

            {/* Stat 4: Buổi học tiếp theo */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
                    <CalendarDays aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-300">
                    {child.schedule.length > 0 ? (isEn ? 'Upcoming' : 'Sắp tới') : (isEn ? 'None' : 'Chưa có')}
                  </span>
                </div>
                <p className="mt-4 text-xs font-medium text-slate-400 sm:text-sm">{labels.nextLesson}</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {child.schedule[0] ? dateTime(child.schedule[0].scheduledAt) : (isEn ? 'No upcoming lesson' : 'Chưa có lịch')}
                </p>
              </div>
              <p className="mt-2 text-xs text-slate-400 truncate">
                {child.schedule[0] ? (locale === 'en' ? child.schedule[0].topicEn ?? child.schedule[0].topic : child.schedule[0].topic) : '—'}
              </p>
            </div>
          </section>

          {/* Child Profile Overview Card */}
          <section id="parent-child-overview" aria-labelledby="parent-child-overview-heading" className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                  <GraduationCap aria-hidden="true" className="h-6 w-6" />
                </span>
                <div>
                  <p id="parent-child-overview-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {labels.selectedChild}
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-white">{child.name}</h2>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:min-w-64">
                <span className="text-slate-400">{labels.classLabel}</span>
                <span className="text-right font-medium text-white">
                  {locale === 'en' ? child.classNameEn ?? child.className : child.className}
                </span>
                <span className="text-slate-400">{labels.gradeLabel}</span>
                <span className="text-right font-medium text-white">{child.gradeLevel}</span>
                <span className="text-slate-400">{labels.tutorLabel}</span>
                <span className="text-right font-medium text-white">{child.tutorName}</span>
              </div>
            </div>
          </section>

          {/* 2-Column Main Section (Schedule and Progress) */}
          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            {/* Lịch học sắp tới */}
            <section id="schedule" aria-labelledby="parent-schedule-title" className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="parent-schedule-title" className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
                  <CalendarDays aria-hidden="true" className="h-5 w-5 text-sky-300" />
                  {labels.scheduleTitle}
                </h2>
                <span className="rounded-full bg-sky-400/10 px-2.5 py-1 text-xs font-semibold text-sky-200">
                  {child.schedule.length}
                </span>
              </div>
              {child.schedule.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#334155] p-6 text-center text-sm text-slate-400">
                  {isEn ? 'No lessons scheduled.' : 'Hiện chưa có buổi học nào trong lịch.'}
                </p>
              ) : (
                <ol className="space-y-3">
                  {child.schedule.map((lesson) => (
                    <li key={lesson.scheduledAt} className="flex gap-3 rounded-xl border border-[#243244] bg-[#0E1722] p-3 sm:gap-4 sm:p-4">
                      <span className="mt-1 h-auto w-1 shrink-0 rounded-full bg-sky-400/80" />
                      <div className="min-w-0 flex-1">
                        <time dateTime={lesson.scheduledAt} className="text-xs font-semibold text-sky-300">
                          {dateTime(lesson.scheduledAt)}
                        </time>
                        <h3 className="mt-1 text-sm font-semibold text-white">
                          {locale === 'en' ? lesson.topicEn ?? lesson.topic : lesson.topic}
                        </h3>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Tiến độ học tập & Kỹ năng */}
            <section id="progress" aria-labelledby="parent-progress-title" className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="parent-progress-title" className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
                  <Award aria-hidden="true" className="h-5 w-5 text-amber-300" />
                  {labels.learningProgress}
                </h2>
                <span className="text-xs font-medium text-slate-400">
                  {isEn ? 'Skills Breakdown' : 'Đánh giá kỹ năng'}
                </span>
              </div>
              <ul className="space-y-4">
                {child.progress.map((item, idx) => {
                  const barColor = skillGradients[idx % skillGradients.length];
                  return (
                    <li key={item.skill}>
                      <div className="mb-1.5 flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-medium text-slate-200">{labels.skillNames[item.skill]}</span>
                        <span className="font-bold tabular-nums text-sky-300">{item.percentage}%</span>
                      </div>
                      <div
                        className="h-2.5 overflow-hidden rounded-full bg-[#1E293B]"
                        role="progressbar"
                        aria-label={labels.skillNames[item.skill]}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.percentage}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Nhận xét của gia sư */}
          <section id="feedback" aria-labelledby="parent-feedback-title" className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2">
              <Quote aria-hidden="true" className="h-5 w-5 text-sky-400" />
              <h2 id="parent-feedback-title" className="text-base font-bold text-white sm:text-lg">
                {labels.publishedFeedback}
              </h2>
              <span className="ml-auto text-xs text-slate-400 font-medium">
                {labels.tutorLabel}: <span className="text-slate-200">{child.tutorName}</span>
              </span>
            </div>
            <div className="rounded-xl border border-[#243244] bg-[#0E1722] p-4 sm:p-5">
              <p className="text-sm leading-relaxed text-slate-300 italic">
                &ldquo;{locale === 'en' ? child.feedbackEn ?? child.feedback : child.feedback}&rdquo;
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
