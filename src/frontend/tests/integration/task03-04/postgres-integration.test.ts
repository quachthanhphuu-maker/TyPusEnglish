import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { prisma } from '@/lib/db/prisma';
import {
  downloadMaterialAttachment,
  getStudentMaterialDetail,
  shareMaterial,
  updateMaterial,
  uploadTutorMaterial,
} from '@/modules/materials/services/material-service';
import { createTutorExam, updateTutorExam } from '@/modules/assessments/services/exam-service';
import {
  createTutorAssignment,
  getStudentAssignmentDetail,
  getTutorAssignmentDetail,
  publishAssignmentGrades,
} from '@/modules/assessments/services/assignment-service';
import {
  downloadAssessmentAttachment,
  uploadAssessmentAttachment,
} from '@/modules/assessments/services/attachment-service';
import {
  getTutorSubmissionDetail,
  gradeTutorSubmission,
  submitStudentWork,
  tutorRecordOfflineSubmission,
} from '@/modules/assessments/services/submission-service';

vi.mock('server-only', () => ({}));

const RUN_PREFIX = `pgint_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

const MINIMAL_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);

const MINIMAL_MP3_BUFFER = Buffer.concat([
  Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x0a'),
  Buffer.alloc(32, 0xaa),
]);

function makeActor(id: string, email: string, name: string, roles: UserDTO['roles']): UserDTO {
  return {
    id,
    name,
    email,
    username: id,
    authMethods: ['password'],
    roles,
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? 'student',
  };
}

describe('PostgreSQL Live Integration — Task 03 & Task 04 (Schema, Constraints, Redaction, Storage, Idempotency)', () => {
  let tempStorageDir = '';
  let previousStorageDir: string | undefined;

  const tutorAId = `${RUN_PREFIX}_tutor_a`;
  const tutorBId = `${RUN_PREFIX}_tutor_b`;
  const studentAUserId = `${RUN_PREFIX}_student_a_user`;
  const studentBUserId = `${RUN_PREFIX}_student_b_user`;
  const parentUserId = `${RUN_PREFIX}_parent_user`;

  const tutorA = makeActor(tutorAId, `${tutorAId}@example.test`, 'Integration Tutor A', ['tutor']);
  const tutorB = makeActor(tutorBId, `${tutorBId}@example.test`, 'Integration Tutor B', ['tutor']);
  const studentA = makeActor(studentAUserId, `${studentAUserId}@example.test`, 'Integration Student A', ['student']);
  const parentActor = makeActor(parentUserId, `${parentUserId}@example.test`, 'Integration Parent', ['parent']);

  const classAId = `${RUN_PREFIX}_class_a`;
  const profileStudentAId = `${RUN_PREFIX}_prof_a`;
  const profileOfflineId = `${RUN_PREFIX}_prof_offline`;
  const profileOtherStudentId = `${RUN_PREFIX}_prof_other`;
  const enrollmentAId = `${RUN_PREFIX}_enr_a`;
  const enrollmentOfflineId = `${RUN_PREFIX}_enr_offline`;

  beforeAll(async () => {
    previousStorageDir = process.env.PRIVATE_STORAGE_DIR;
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), `typus-pg-${RUN_PREFIX}-`));
    process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

    // Verify PostgreSQL on DATABASE_URL is reachable
    await prisma.$queryRaw`SELECT 1`;

    // Seed isolated synthetic fixtures directly in PostgreSQL
    await prisma.user.createMany({
      data: [
        {
          id: tutorAId,
          email: tutorA.email,
          name: tutorA.name,
          username: tutorAId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: tutorBId,
          email: tutorB.email,
          name: tutorB.name,
          username: tutorBId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: studentAUserId,
          email: studentA.email,
          name: studentA.name,
          username: studentAUserId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: studentBUserId,
          email: `${studentBUserId}@example.test`,
          name: 'Integration Student B',
          username: studentBUserId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: parentUserId,
          email: parentActor.email,
          name: parentActor.name,
          username: parentUserId,
          onboardingStatus: 'COMPLETE',
        },
      ],
    });

    await prisma.userRole.createMany({
      data: [
        { userId: tutorAId, role: 'TUTOR' },
        { userId: tutorBId, role: 'TUTOR' },
        { userId: studentAUserId, role: 'STUDENT' },
        { userId: studentBUserId, role: 'STUDENT' },
        { userId: parentUserId, role: 'PARENT' },
      ],
    });

    await prisma.class.create({
      data: {
        id: classAId,
        ownerTutorId: tutorAId,
        name: 'IELTS Intensive Integration',
        subject: 'ENGLISH',
        gradeLevel: 'GRADE_11',
        proficiencyLevel: 'INTERMEDIATE',
        classType: 'SMALL_GROUP',
        maxStudents: 12,
      },
    });

    await prisma.studentProfile.createMany({
      data: [
        {
          id: profileStudentAId,
          ownerTutorId: tutorAId,
          userId: studentAUserId,
          fullName: 'Nguyen Minh A (Synthetic)',
          displayName: 'Minh A',
          proficiencyLevel: 'INTERMEDIATE',
        },
        {
          id: profileOfflineId,
          ownerTutorId: tutorAId,
          userId: null,
          fullName: 'Le Offline B (Synthetic)',
          displayName: 'Offline B',
          proficiencyLevel: 'PRE_INTERMEDIATE',
        },
        {
          id: profileOtherStudentId,
          ownerTutorId: tutorBId,
          userId: studentBUserId,
          fullName: 'Other Tutor Student (Synthetic)',
          displayName: 'Other',
          proficiencyLevel: 'BEGINNER',
        },
      ],
    });

    await prisma.enrollment.createMany({
      data: [
        {
          id: enrollmentAId,
          classId: classAId,
          studentProfileId: profileStudentAId,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
        {
          id: enrollmentOfflineId,
          classId: classAId,
          studentProfileId: profileOfflineId,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      const ownedUserIds = [tutorAId, tutorBId, studentAUserId, studentBUserId, parentUserId];
      const assignmentRows = await prisma.assignment.findMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
        select: { id: true },
      });
      const assignmentIds = assignmentRows.map((a) => a.id);

      await prisma.attachment.deleteMany({
        where: { uploadedById: { in: ownedUserIds } },
      });
      await prisma.assessmentUploadStaging.deleteMany({
        where: { uploadedById: { in: ownedUserIds } },
      });
      await prisma.idempotencyRecord.deleteMany({
        where: { actorUserId: { in: ownedUserIds } },
      });
      await prisma.auditEvent.deleteMany({
        where: { actorUserId: { in: ownedUserIds } },
      });
      if (assignmentIds.length > 0) {
        await prisma.submission.deleteMany({
          where: { assignmentId: { in: assignmentIds } },
        });
        await prisma.assignment.updateMany({
          where: { id: { in: assignmentIds } },
          data: { currentVersionId: null },
        });
        await prisma.assignment.deleteMany({
          where: { id: { in: assignmentIds } },
        });
      }
      await prisma.exam.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.material.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.materialFolder.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.enrollment.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.studentProfile.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.class.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: ownedUserIds } },
      });
    } finally {
      if (previousStorageDir === undefined) {
        delete process.env.PRIVATE_STORAGE_DIR;
      } else {
        process.env.PRIVATE_STORAGE_DIR = previousStorageDir;
      }
      if (tempStorageDir) {
        await fs.rm(tempStorageDir, { recursive: true, force: true });
      }
      await prisma.$disconnect();
    }
  });

  it('1. enforces PostgreSQL CHECK constraint (attachments_owner_scope_check) at the DB engine level', async () => {
    // 0 owners -> must fail PostgreSQL check constraint 23514
    await expect(
      prisma.attachment.create({
        data: {
          uploadedById: tutorAId,
          objectKey: `materials/${tutorAId}/orphan_${Date.now()}.pdf`,
          fileName: 'orphan.pdf',
          detectedMimeType: 'application/pdf',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
          status: 'VERIFIED',
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof Prisma.PrismaClientKnownRequestError ||
        String(err).includes('attachments_owner_scope_check') ||
        String(err).includes('23514')
      );
    });

    // Verify all Task 03 & Task 04 tables exist in public schema
    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    const names = new Set(tables.map((t) => t.tablename));
    for (const expectedTable of [
      'materials',
      'attachments',
      'exams',
      'exam_questions',
      'question_options',
      'assignments',
      'assignment_versions',
      'submissions',
      'submission_answers',
      'idempotency_records',
      'assessment_upload_stagings',
      'audit_events',
    ]) {
      expect(names.has(expectedTable)).toBe(true);
    }
  });

  it('2. runs Task 03 private upload, disk persistence outside public/, isolation & Student DTO redaction against PostgreSQL', async () => {
    const uploaded = await uploadTutorMaterial(
      {
        metadataInput: {
          title: 'Grammar PDF Live DB',
          description: 'Module 03 live Postgres test',
          materialType: 'DOCUMENT',
          subjectCode: 'ENGLISH',
          gradeLevel: 'GRADE_11',
          proficiencyLevel: 'INTERMEDIATE',
          tags: ['grammar'],
        },
        fileBuffer: MINIMAL_PDF_BUFFER,
        fileName: 'grammar-live.pdf',
        declaredMimeType: 'application/pdf',
      },
      tutorA,
    );

    expect(uploaded.attachmentId).toBeTruthy();
    expect(uploaded.downloadUrl).toContain(`/api/v1/materials/${uploaded.id}/download`);

    const dbAttachment = await prisma.attachment.findUnique({
      where: { materialId: uploaded.id },
    });
    expect(dbAttachment).not.toBeNull();
    expect(dbAttachment?.objectKey.startsWith('materials/')).toBe(true);

    // Physical file exists inside PRIVATE_STORAGE_DIR outside public/
    const physicalFile = path.join(tempStorageDir, ...dbAttachment!.objectKey.split('/'));
    const diskBytes = await fs.readFile(physicalFile);
    expect(diskBytes.equals(MINIMAL_PDF_BUFFER)).toBe(true);

    // Tutor B and unshared Student A cannot download
    await expect(downloadMaterialAttachment(uploaded.id, tutorB)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(downloadMaterialAttachment(uploaded.id, studentA)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Tutor A shares to Class A -> Student A gets redacted StudentMaterialDetailDTO + authorized download
    await shareMaterial(
      {
        materialId: uploaded.id,
        targetType: 'CLASS',
        targetId: classAId,
      },
      tutorA,
    );

    const studentView = await getStudentMaterialDetail(uploaded.id, studentA);
    expect(studentView).not.toBeNull();
    if (!studentView) throw new Error('Expected studentView to be non-null');
    expect(studentView.id).toBe(uploaded.id);
    expect(studentView.downloadUrl).toBe(`/api/v1/materials/${uploaded.id}/download`);
    expect('ownerTutorId' in (studentView as unknown as Record<string, unknown>)).toBe(false);
    expect('viewCount' in (studentView as unknown as Record<string, unknown>)).toBe(false);
    expect('isFavorite' in (studentView as unknown as Record<string, unknown>)).toBe(false);

    const downloaded = await downloadMaterialAttachment(uploaded.id, studentA);
    expect(downloaded.buffer.equals(MINIMAL_PDF_BUFFER)).toBe(true);

    // Blocked 03-017: Parent remains denied until Module 07 ParentLink exists
    await expect(getStudentMaterialDetail(uploaded.id, parentActor)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('3. enforces Task 04 composite FK isolation, Exam freeze, Pre-Publish Redaction, Real Audio/PDF Submission, Idempotency, Offline Student, Grading, Publish & AuditEvent', async () => {
    // Seed a Tutor-owned material for the Assignment Material Bridge
    const bridgeMaterial = await uploadTutorMaterial(
      {
        metadataInput: {
          title: 'Initial Bridge Worksheet',
          materialType: 'DOCUMENT',
          subjectCode: 'ENGLISH',
          gradeLevel: 'GRADE_11',
          proficiencyLevel: 'INTERMEDIATE',
        },
        fileBuffer: MINIMAL_PDF_BUFFER,
        fileName: 'bridge-worksheet.pdf',
        declaredMimeType: 'application/pdf',
      },
      tutorA,
    );

    // Cross-tutor class targeting blocked at service + composite FK layer
    await expect(
      createTutorAssignment(
        {
          classId: classAId,
          title: 'Cross Tutor Hijack Attempt',
          dueAt: new Date(Date.now() + 86_400_000).toISOString(),
          targetScope: 'CLASS',
          latePolicy: 'ALLOW_LATE',
          allowResubmission: false,
          publishNow: false,
          attachedMaterialIds: [],
          attachmentIds: [],
        },
        tutorB,
      ),
    ).rejects.toMatchObject({ code: 'CLASS_NOT_FOUND' });

    // Create Exam with auto-gradable + subjective questions
    const exam = await createTutorExam(
      {
        title: 'Midterm Diagnostic Live DB',
        description: 'Tests Exam freeze and all core graders',
        subjectCode: 'ENGLISH',
        gradeLevel: 'GRADE_11',
        proficiencyLevel: 'INTERMEDIATE',
        tags: ['midterm'],
        questions: [
          {
            position: 0,
            questionType: 'MCQ_SINGLE',
            prompt: 'Choose the correct tense: She ___ to Hanoi yesterday.',
            points: 4,
            explanation: 'Simple past with yesterday.',
            options: [
              { position: 0, text: 'went', isCorrect: true },
              { position: 1, text: 'goes', isCorrect: false },
            ],
          },
          {
            position: 1,
            questionType: 'FILL_BLANK',
            prompt: 'Complete: Look forward to [[blank1]] you.',
            points: 3,
            explanation: 'Gerund follows preposition to.',
            metadata: {
              blanks: [
                { slotId: 'blank1', acceptedAnswers: ['seeing'], caseSensitive: false },
              ],
            },
          },
          {
            position: 2,
            questionType: 'WRITING',
            prompt: 'Write a 2-sentence reflection.',
            points: 3,
            rubric: '3 pts for complete sentences.',
            metadata: { minWords: 5, maxWords: 100 },
          },
          {
            position: 3,
            questionType: 'SPEAKING',
            prompt: 'Read your reflection aloud.',
            points: 2,
            rubric: 'Clear pronunciation.',
            metadata: { maxRecordingSeconds: 60 },
          },
        ],
      },
      tutorA,
    );

    // Create & immediately publish Assignment using sourceExam + Tutor Material Bridge
    const createdAssignment = await createTutorAssignment(
      {
        classId: classAId,
        title: 'Week 1 Live Assignment',
        instructions: 'Answer carefully and attach audio/file if needed.',
        sourceExamId: exam.id,
        targetScope: 'CLASS',
        dueAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
        latePolicy: 'ALLOW_LATE',
        allowResubmission: true,
        attachedMaterialIds: [bridgeMaterial.id],
        attachmentIds: [],
        publishNow: true,
      },
      tutorA,
    );

    expect(createdAssignment.status).toBe('PUBLISHED');
    expect(createdAssignment.versionNumber).toBe(1);
    expect(createdAssignment.questions).toHaveLength(4);
    expect(createdAssignment.attachedMaterials[0]?.title).toBe('Initial Bridge Worksheet');

    // Mutate source Exam & Material AFTER assignment publish -> Version 1 snapshot stays frozen!
    await updateTutorExam(
      exam.id,
      {
        title: 'Mutated Exam Title',
        questions: [
          {
            position: 0,
            questionType: 'TRUE_FALSE',
            prompt: 'Replaced completely?',
            points: 10,
            metadata: { correctBoolean: true },
          },
        ],
      },
      tutorA,
    );
    await updateMaterial(bridgeMaterial.id, { title: 'Mutated Bridge Worksheet' }, tutorA);

    const tutorDetailAfterMutate = await getTutorAssignmentDetail(createdAssignment.id, tutorA);
    expect(tutorDetailAfterMutate).not.toBeNull();
    if (!tutorDetailAfterMutate) throw new Error('Expected tutorDetailAfterMutate');
    expect(tutorDetailAfterMutate.questions).toHaveLength(4);
    expect(tutorDetailAfterMutate.questions[0]?.questionType).toBe('MCQ_SINGLE');
    expect(tutorDetailAfterMutate.attachedMaterials[0]?.title).toBe('Initial Bridge Worksheet');

    // Student views assignment BEFORE grade publish -> strict Redaction Gate!
    const studentViewBefore = await getStudentAssignmentDetail(createdAssignment.id, studentA);
    expect(studentViewBefore).not.toBeNull();
    if (!studentViewBefore) throw new Error('Expected studentViewBefore');
    expect(studentViewBefore.gradesPublishedAt).toBeNull();
    expect(studentViewBefore.publishedScore).toBeNull();
    expect(studentViewBefore.revealedQuestions).toBeNull();
    for (const q of studentViewBefore.questions) {
      expect('explanation' in (q as unknown as Record<string, unknown>)).toBe(false);
      expect('rubric' in (q as unknown as Record<string, unknown>)).toBe(false);
      for (const opt of q.options) {
        expect('isCorrect' in (opt as unknown as Record<string, unknown>)).toBe(false);
      }
      if (q.metadata) {
        expect('acceptedAnswers' in (q.metadata as unknown as Record<string, unknown>)).toBe(false);
      }
    }

    // Student stages real Speaking MP3 + PDF attachment via Task 04 attachment service
    const speakingUpload = await uploadAssessmentAttachment(
      {
        purpose: 'SPEAKING',
        fileBuffer: MINIMAL_MP3_BUFFER,
        fileName: 'student-speaking.mp3',
        declaredMimeType: 'audio/mpeg',
      },
      studentA,
    );
    const pdfUpload = await uploadAssessmentAttachment(
      {
        purpose: 'SUBMISSION',
        fileBuffer: MINIMAL_PDF_BUFFER,
        fileName: 'student-notes.pdf',
        declaredMimeType: 'application/pdf',
      },
      studentA,
    );

    const mcqQ = studentViewBefore.questions[0]!;
    const fillQ = studentViewBefore.questions[1]!;
    const writingQ = studentViewBefore.questions[2]!;
    const speakingQ = studentViewBefore.questions[3]!;
    const correctOption = mcqQ.options.find((o) => o.text === 'went')!;

    const idemKey = `idem_${RUN_PREFIX}_attempt1`;
    const submitPayload = {
      idempotencyKey: idemKey,
      submissionNote: 'Submitted in live Postgres integration test',
      attachmentIds: [pdfUpload.id],
      answers: [
        { questionId: mcqQ.id, selectedOptionIds: [correctOption.id] },
        { questionId: fillQ.id, blankAnswers: { blank1: '  SEEING ' } },
        { questionId: writingQ.id, writtenText: 'I practiced English reading and listening carefully.' },
        { questionId: speakingQ.id, speakingAttachmentId: speakingUpload.id },
      ],
    };

    // First submit + exact replay with same idempotencyKey
    const res1 = await submitStudentWork(createdAssignment.id, submitPayload, studentA);
    const res2 = await submitStudentWork(createdAssignment.id, submitPayload, studentA);
    expect(res1.latestSubmission).not.toBeNull();
    expect(res2.latestSubmission?.submissionId).toBe(res1.latestSubmission?.submissionId);
    expect(res1.latestSubmission?.attemptNumber).toBe(1);
    // Conservative redaction: student sees UNGRADED before grades are published
    expect(res1.latestSubmission?.gradingStatus).toBe('UNGRADED');
    // Still redacted to student before grade publish!
    expect(res1.latestSubmission?.publishedScore).toBeNull();
    expect(res1.latestSubmission?.publishedOverallFeedback).toBeNull();
    for (const ans of res1.latestSubmission!.answers) {
      expect(ans.awardedScore).toBeNull();
      expect(ans.isCorrect).toBeNull();
    }

    // Mutating payload with same idempotencyKey rejects
    await expect(
      submitStudentWork(
        createdAssignment.id,
        {
          ...submitPayload,
          submissionNote: 'Different payload with same key',
        },
        studentA,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD' });

    // Confirm single Submission row in DB and Attachments bound + removed from staging
    const dbSubs = await prisma.submission.findMany({
      where: { assignmentId: createdAssignment.id, studentProfileId: profileStudentAId },
      include: { answers: true, attachments: true },
    });
    expect(dbSubs).toHaveLength(1);
    expect(dbSubs[0]!.gradingStatus).toBe('PARTIALLY_GRADED');
    expect(dbSubs[0]!.attachments).toHaveLength(2);
    const remainingStaging = await prisma.assessmentUploadStaging.count({
      where: { id: { in: [speakingUpload.id, pdfUpload.id] } },
    });
    expect(remainingStaging).toBe(0);

    // Cross-tutor isolation on assignment + submission + attachment download
    await expect(
      getTutorAssignmentDetail(createdAssignment.id, tutorB),
    ).resolves.toBeNull();
    await expect(
      getTutorSubmissionDetail(dbSubs[0]!.id, tutorB),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      downloadAssessmentAttachment(pdfUpload.id, tutorB),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Tutor A and Student A can download bound submission attachment
    const downloadedPdf = await downloadAssessmentAttachment(pdfUpload.id, tutorA);
    expect(downloadedPdf.buffer.equals(MINIMAL_PDF_BUFFER)).toBe(true);

    // Offline Student (userId === null) grading workflow
    const offlineSub = await tutorRecordOfflineSubmission(
      createdAssignment.id,
      {
        studentProfileId: profileOfflineId,
        overallScore: 8.5,
        overallFeedback: 'Great paper work in class',
        answers: [],
        attachmentIds: [],
      },
      tutorA,
    );
    expect(offlineSub.source).toBe('TUTOR');
    expect(offlineSub.totalScore).toBe(8.5);
    expect(offlineSub.gradingStatus).toBe('GRADED');

    // Tutor A grades Writing + Speaking questions for Student A -> totalScore = 4 + 3 + 2.5 + 2 = 11.5
    const gradedStudentA = await gradeTutorSubmission(
      dbSubs[0]!.id,
      {
        action: 'SAVE_GRADE',
        overallFeedback: 'Strong clear writing.',
        questionGrades: [
          { questionId: writingQ.id, awardedScore: 2.5, feedback: 'Well structured' },
          { questionId: speakingQ.id, awardedScore: 2, feedback: 'Clear pronunciation' },
        ],
      },
      tutorA,
    );
    expect(gradedStudentA.gradingStatus).toBe('GRADED');
    expect(gradedStudentA.totalScore).toBe(11.5);

    // Publish grades + answer key -> sets gradesPublishedAt and inserts AuditEvent in DB
    const published = await publishAssignmentGrades(
      createdAssignment.id,
      { publishAnswerKey: true },
      tutorA,
    );
    expect(published.gradesPublishedAt).not.toBeNull();

    const auditRow = await prisma.auditEvent.findFirst({
      where: {
        actorUserId: tutorAId,
        action: 'PUBLISH_ASSIGNMENT_GRADES',
        targetId: createdAssignment.id,
      },
    });
    expect(auditRow).not.toBeNull();

    // Student A can now view publishedScore + revealedQuestions
    const studentViewAfter = await getStudentAssignmentDetail(createdAssignment.id, studentA);
    expect(studentViewAfter).not.toBeNull();
    if (!studentViewAfter) throw new Error('Expected studentViewAfter');
    expect(studentViewAfter.gradesPublishedAt).not.toBeNull();
    expect(studentViewAfter.latestSubmission?.publishedScore).toBe(11.5);
    expect(studentViewAfter.latestSubmission?.publishedOverallFeedback).toBe('Strong clear writing.');
    expect(studentViewAfter.revealedQuestions).not.toBeNull();
    expect(studentViewAfter.revealedQuestions?.[0]?.explanation).toBe('Simple past with yesterday.');

    // Blocked 04-029: Parent still strictly denied
    await expect(
      getStudentAssignmentDetail(createdAssignment.id, parentActor),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
