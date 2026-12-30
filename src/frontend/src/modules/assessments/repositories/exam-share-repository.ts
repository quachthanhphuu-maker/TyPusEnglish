import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';

export async function findExamHeaderById(examId: string) {
  return prisma.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      ownerTutorId: true,
      title: true,
      status: true,
    },
  });
}

export async function createExamShareLinkRecord(data: {
  examId: string;
  ownerTutorId: string;
  token: string;
  examCode: string;
  durationMinutes: number;
  showScoreImmediately: boolean;
  expiresAt: Date | null;
}) {
  return prisma.examShareLink.create({
    data: {
      examId: data.examId,
      ownerTutorId: data.ownerTutorId,
      token: data.token,
      examCode: data.examCode,
      durationMinutes: data.durationMinutes,
      showScoreImmediately: data.showScoreImmediately,
      isActive: true,
      expiresAt: data.expiresAt,
    },
    include: {
      exam: {
        select: { id: true, title: true },
      },
      attempts: {
        orderBy: { submittedAt: 'desc' },
      },
    },
  });
}

export async function findExamShareLinksByExam(examId: string) {
  return prisma.examShareLink.findMany({
    where: { examId },
    orderBy: { createdAt: 'desc' },
    include: {
      exam: {
        select: { id: true, title: true },
      },
      attempts: {
        orderBy: { submittedAt: 'desc' },
      },
    },
  });
}

export async function findExamShareLinkById(shareLinkId: string) {
  return prisma.examShareLink.findUnique({
    where: { id: shareLinkId },
    select: {
      id: true,
      examId: true,
      ownerTutorId: true,
      isActive: true,
    },
  });
}

export async function revokeExamShareLinkRecord(shareLinkId: string) {
  return prisma.examShareLink.update({
    where: { id: shareLinkId },
    data: { isActive: false },
    select: { id: true, isActive: true, examId: true },
  });
}

export async function findExamShareLinkByTokenWithExam(token: string) {
  return prisma.examShareLink.findUnique({
    where: { token },
    include: {
      exam: {
        include: {
          questions: {
            orderBy: { position: 'asc' },
            include: {
              options: {
                orderBy: { position: 'asc' },
              },
            },
          },
        },
      },
    },
  });
}

export async function createExamShareAttemptRecord(data: {
  shareLinkId: string;
  studentName: string;
  studentNote: string | null;
  answersJson: Prisma.InputJsonValue;
  autoScore: number;
  maxPoints: number;
  ipHash: string | null;
}) {
  return prisma.examShareAttempt.create({
    data: {
      shareLinkId: data.shareLinkId,
      studentName: data.studentName,
      studentNote: data.studentNote,
      answersJson: data.answersJson,
      autoScore: new Prisma.Decimal(data.autoScore),
      maxPoints: new Prisma.Decimal(data.maxPoints),
      ipHash: data.ipHash,
    },
  });
}
