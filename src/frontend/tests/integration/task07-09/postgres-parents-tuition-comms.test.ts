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
  shareMaterial,
  uploadTutorMaterial,
} from '@/modules/materials/services/material-service';
import { createTutorLesson } from '@/modules/lessons/services/lesson-service';
import { recordLessonAttendance } from '@/modules/lessons/services/attendance-service';
import {
  createPeriodicReport,
  publishPeriodicReport,
} from '@/modules/reports/services/report-service';
import {
  issueParentInvitation,
  redeemParentInvitation,
  revokeParentLink,
} from '@/modules/parents/services/link-service';
import {
  acknowledgeParentReport,
  getParentChildOverviewBundle,
  getParentReportDetail,
} from '@/modules/parents/services/portal-service';
import {
  confirmParentPayment,
  generateCompletedLessonCharges,
  getParentChildTuitionBundle,
  recordTutorPayment,
  reverseTuitionPayment,
  submitParentPaymentProof,
  upsertFeePlan,
  upsertTutorBankAccount,
} from '@/modules/tuition/services/tuition-service';
import { uploadTuitionProofAttachment } from '@/modules/tuition/services/attachment-service';
import {
  createOrGetChatThread,
  getChatThreadDetail,
  revokeChatMessage,
  sendChatMessage,
} from '@/modules/notifications/services/chat-service';
import { uploadChatAttachment } from '@/modules/notifications/services/attachment-service';
import {
  createAnnouncement,
  markAnnouncementRead,
} from '@/modules/notifications/services/announcement-service';
import {
  getNotificationInboxBundle,
  syncNotificationEvents,
  updateNotificationPreferences,
} from '@/modules/notifications/services/dispatcher-service';

vi.mock('server-only', () => ({}));

const RUN_PREFIX = `pg79_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

const MINIMAL_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);

const MINIMAL_MP3_BUFFER = Buffer.concat([
  Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x0a'),
  Buffer.alloc(32, 0xbb),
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
    activeWorkspace: roles[0] ?? null,
  };
}

describe('PostgreSQL Live Integration — Task 07 (Parents), Task 08 (Tuition) & Task 09 (Messaging/Notifications)', () => {
  let tempStorageDir = '';
  let previousStorageDir: string | undefined;

  const tutorAId = `${RUN_PREFIX}_tutor_a`;
  const studentAUserId = `${RUN_PREFIX}_student_a`;
  const parentAUserId = `${RUN_PREFIX}_parent_a`;

  const tutorA = makeActor(tutorAId, `${tutorAId}@example.test`, 'PG79 Tutor A', ['tutor']);
  const studentA = makeActor(studentAUserId, `${studentAUserId}@example.test`, 'PG79 Student A', ['student']);
  // Before invitation redemption, parentCandidate has NO parent role yet!
  const parentCandidate = makeActor(parentAUserId, `${parentAUserId}@example.test`, 'PG79 Parent A', []);
  const parentActive = makeActor(parentAUserId, `${parentAUserId}@example.test`, 'PG79 Parent A', ['parent']);

  const classAId = `${RUN_PREFIX}_class_a`;
  const profileChild1Id = `${RUN_PREFIX}_child1`;
  const profileOfflineChild2Id = `${RUN_PREFIX}_child2_offline`;
  const enrollmentChild1Id = `${RUN_PREFIX}_enr1`;
  const enrollmentChild2Id = `${RUN_PREFIX}_enr2`;
  const SECRET_NOTE = `SECRET_NOTE_${RUN_PREFIX}`;

  beforeAll(async () => {
    previousStorageDir = process.env.PRIVATE_STORAGE_DIR;
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), `typus-pg79-${RUN_PREFIX}-`));
    process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

    await prisma.$queryRaw`SELECT 1`;

    const now = new Date();
    await prisma.user.createMany({
      data: [
        {
          id: tutorAId,
          email: tutorA.email,
          name: tutorA.name,
          username: tutorAId,
          emailVerified: now,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: studentAUserId,
          email: studentA.email,
          name: studentA.name,
          username: studentAUserId,
          emailVerified: now,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: parentAUserId,
          email: parentCandidate.email,
          name: parentCandidate.name,
          username: parentAUserId,
          emailVerified: now,
          onboardingStatus: 'NOT_STARTED',
        },
      ],
    });

    await prisma.userRole.createMany({
      data: [
        { userId: tutorAId, role: 'TUTOR' },
        { userId: studentAUserId, role: 'STUDENT' },
      ],
    });

    await prisma.class.create({
      data: {
        id: classAId,
        ownerTutorId: tutorAId,
        name: 'IELTS Family & Finance Live DB',
        subject: 'ENGLISH',
        gradeLevel: 'GRADE_10',
        proficiencyLevel: 'INTERMEDIATE',
        classType: 'SMALL_GROUP',
        maxStudents: 10,
      },
    });

    await prisma.studentProfile.createMany({
      data: [
        {
          id: profileChild1Id,
          ownerTutorId: tutorAId,
          userId: studentAUserId,
          fullName: 'Nguyen Child One (Synthetic)',
          displayName: 'Child One',
          proficiencyLevel: 'INTERMEDIATE',
        },
        {
          id: profileOfflineChild2Id,
          ownerTutorId: tutorAId,
          userId: null,
          fullName: 'Nguyen Offline Child Two (Synthetic)',
          displayName: 'Child Two',
          proficiencyLevel: 'BEGINNER',
        },
      ],
    });

    await prisma.enrollment.createMany({
      data: [
        {
          id: enrollmentChild1Id,
          classId: classAId,
          studentProfileId: profileChild1Id,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
        {
          id: enrollmentChild2Id,
          classId: classAId,
          studentProfileId: profileOfflineChild2Id,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      const ownedUsers = [tutorAId, studentAUserId, parentAUserId];

      await prisma.notification.deleteMany({ where: { recipientUserId: { in: ownedUsers } } });
      await prisma.notificationPreference.deleteMany({ where: { userId: { in: ownedUsers } } });
      await prisma.announcement.deleteMany({ where: { ownerTutorId: tutorAId } });

      await prisma.attachment.deleteMany({ where: { uploadedById: { in: ownedUsers } } });
      await prisma.chatUploadStaging.deleteMany({ where: { uploadedById: { in: ownedUsers } } });
      await prisma.tuitionUploadStaging.deleteMany({ where: { uploadedById: { in: ownedUsers } } });
      await prisma.chatThread.deleteMany({ where: { ownerTutorId: tutorAId } });

      await prisma.tuitionInquiry.deleteMany({ where: { parentUserId: { in: ownedUsers } } });
      await prisma.tuitionPayment.deleteMany({
        where: { charge: { ownerTutorId: tutorAId } },
      });
      await prisma.tuitionCharge.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.feePlan.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.tutorBankAccount.deleteMany({ where: { ownerTutorId: tutorAId } });

      await prisma.parentPedagogicalNote.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.parentLeaveRequest.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.parentLinkRequest.deleteMany({ where: { parentUserId: { in: ownedUsers } } });
      await prisma.parentLink.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.parentInvitation.deleteMany({ where: { ownerTutorId: tutorAId } });

      await prisma.report.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.lesson.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.material.deleteMany({ where: { ownerTutorId: tutorAId } });

      await prisma.idempotencyRecord.deleteMany({ where: { actorUserId: { in: ownedUsers } } });
      await prisma.auditEvent.deleteMany({ where: { actorUserId: { in: ownedUsers } } });

      await prisma.enrollment.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.studentProfile.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.class.deleteMany({ where: { ownerTutorId: tutorAId } });
      await prisma.user.deleteMany({ where: { id: { in: ownedUsers } } });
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

  it('1. verifies Task 07, 08, 09 PostgreSQL tables & updated 5-owner attachments_owner_scope_check', async () => {
    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    const names = new Set(tables.map((t) => t.tablename));
    for (const expected of [
      'parent_invitations',
      'parent_links',
      'parent_link_requests',
      'parent_leave_requests',
      'parent_pedagogical_notes',
      'fee_plans',
      'fee_plan_histories',
      'tutor_bank_accounts',
      'tuition_charges',
      'tuition_charge_adjustments',
      'tuition_payments',
      'tuition_inquiries',
      'chat_threads',
      'chat_participants',
      'chat_messages',
      'announcements',
      'announcement_recipients',
      'notifications',
      'notification_preferences',
    ]) {
      expect(names.has(expected)).toBe(true);
    }

    await expect(
      prisma.attachment.create({
        data: {
          uploadedById: tutorAId,
          objectKey: `chat/${tutorAId}/orphan_${Date.now()}.pdf`,
          fileName: 'orphan.pdf',
          detectedMimeType: 'application/pdf',
          sizeBytes: 64,
          checksumSha256: 'c'.repeat(64),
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
  });

  it('2. runs end-to-end ParentLink activation, unlocked Materials/Attendance/Reports, Tuition ledger/reversal/proof, Triad Chat/Notifications, and immediate Revocation lockout', async () => {
    // Prepare Material (03-017), Completed Lesson with PrivateNote (05-022/029, 08-010), and Periodic Report
    const sharedMat = await uploadTutorMaterial(
      {
        metadataInput: {
          title: 'Parent Shared Syllabus PDF',
          materialType: 'DOCUMENT',
          subjectCode: 'ENGLISH',
        },
        fileBuffer: MINIMAL_PDF_BUFFER,
        fileName: 'parent-syllabus.pdf',
        declaredMimeType: 'application/pdf',
      },
      tutorA,
    );
    await shareMaterial({ materialId: sharedMat.id, targetType: 'CLASS', targetId: classAId }, tutorA);

    const lesson1 = await createTutorLesson(
      {
        classId: classAId,
        title: 'December Billing & Attendance Session',
        scheduledStartAt: '2026-12-05T10:00:00.000Z',
        scheduledEndAt: '2026-12-05T11:30:00.000Z',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://meet.google.com/pqr-stuv-wxy',
        privateNote: SECRET_NOTE,
      },
      tutorA,
    );
    await recordLessonAttendance(
      lesson1.id,
      {
        markLessonCompleted: true,
        taughtSummary: 'Conditionals & Pronunciation',
        items: [
          {
            enrollmentId: enrollmentChild1Id,
            status: 'PRESENT',
            comprehensionRating: 5,
            participationRating: 5,
            parentSummaryNote: 'Very active in class today.',
            publishFeedback: true,
          },
          {
            enrollmentId: enrollmentChild2Id,
            status: 'PRESENT',
            publishFeedback: false,
          },
        ],
      },
      tutorA,
    );

    // Issue single-use DIRECT_INVITE for Child 1 & Child 2 (offline profile 07-007!)
    const invite1 = await issueParentInvitation(tutorA, {
      enrollmentId: enrollmentChild1Id,
      mode: 'DIRECT_INVITE',
      recipientEmail: parentCandidate.email,
      relationshipLabel: 'Mother',
    });
    const link1 = await redeemParentInvitation(parentCandidate, {
      tokenOrCode: invite1.rawTokenOrCode,
      relationshipLabel: 'Mother',
    });
    expect(link1.status).toBe('ACTIVE');

    // Verify grantVerifiedInvitationRole granted PARENT role in PostgreSQL user_roles!
    const parentRoleRow = await prisma.userRole.findUnique({
      where: { userId_role: { userId: parentAUserId, role: 'PARENT' } },
    });
    expect(parentRoleRow).not.toBeNull();

    // Link second (accountless) child -> multi-child switcher (07-001, 07-007)!
    const invite2 = await issueParentInvitation(tutorA, {
      enrollmentId: enrollmentChild2Id,
      mode: 'DIRECT_INVITE',
      recipientEmail: parentCandidate.email,
      relationshipLabel: 'Mother',
    });
    const link2 = await redeemParentInvitation(parentActive, {
      tokenOrCode: invite2.rawTokenOrCode,
    });
    expect(link2.hasStudentAccount).toBe(false);

    // 03-017 Unlocked: Linked parent downloads shared class material!
    const parentMatDownload = await downloadMaterialAttachment(sharedMat.id, parentActive);
    expect(parentMatDownload.buffer.equals(MINIMAL_PDF_BUFFER)).toBe(true);

    // 06-023 Unlocked: Publish periodic report AFTER ParentLink active -> Parent gets ReportRecipient!
    const reportDraft = await createPeriodicReport(tutorA, {
      enrollmentId: enrollmentChild1Id,
      periodType: 'MONTHLY',
      periodStart: '2026-12-01T00:00:00.000Z',
      periodEnd: '2026-12-31T23:59:59.000Z',
      tutorComments: 'Great December progress!',
      publishNow: false,
    });
    const publishedReport = await publishPeriodicReport(tutorA, reportDraft.id, {
      shareWithLinkedStudent: true,
    });
    const parentRecipient = publishedReport.versions[0]?.recipients.find(
      (r) => r.recipientRole === 'PARENT' && r.recipientUserId === parentAUserId,
    );
    expect(parentRecipient).toBeDefined();

    // Parent overview bundle + Report Read Acknowledgment (07-008..018, 07-023)
    const overview = await getParentChildOverviewBundle(parentActive, link1.id);
    expect(overview).not.toBeNull();
    expect(overview?.allLinkedChildren).toHaveLength(2);
    expect(JSON.stringify(overview)).not.toContain(SECRET_NOTE);
    expect(overview?.lessons[0]?.childAttendance?.publishedSummaryNote).toBe(
      'Very active in class today.',
    );

    const parentReportView = await getParentReportDetail(parentActive, link1.id, reportDraft.id);
    expect(parentReportView).not.toBeNull();
    const ack = await acknowledgeParentReport(
      parentActive,
      link1.id,
      parentReportView!.version.id,
      'Thank you teacher!',
    );
    expect(ack.acknowledgedAt).toBeTruthy();

    // ================= TASK 08: TUITION & FINANCE =================
    await upsertTutorBankAccount(tutorA, {
      bankBin: '970436',
      bankShortName: 'Vietcombank',
      accountNumber: '0123456789',
      accountHolderName: 'NGUYEN TUTOR A',
      isDefault: true,
    });

    await upsertFeePlan(tutorA, {
      classId: classAId,
      billingModel: 'PER_SESSION',
      currencyCode: 'VND',
      unitRateMinor: 300000,
      discountPercent: 10, // 270,000 VND per session
      absencePolicy: 'CHARGE_UNEXCUSED_ONLY',
    });

    const generatedCharges = await generateCompletedLessonCharges(tutorA, {
      classId: classAId,
      billingMonth: '2026-12',
      dueDate: '2026-12-25',
      enrollmentIds: [enrollmentChild1Id],
    });
    expect(generatedCharges.createdCount).toBe(1);
    const charge1 = generatedCharges.charges[0]!;
    expect(charge1.amountDueMinor).toBe(270000);
    expect(charge1.currencyExponent).toBe(0);

    // Partial Cash payment + Idempotent replay + Linked Reversal + Duplicate Reversal Rejection
    const payIdem = `pay_${RUN_PREFIX}_1`;
    const afterPartial = await recordTutorPayment(tutorA, charge1.id, {
      idempotencyKey: payIdem,
      amountMinor: 100000,
      method: 'CASH',
      referenceNote: 'Cash deposit',
    });
    const afterReplay = await recordTutorPayment(tutorA, charge1.id, {
      idempotencyKey: payIdem,
      amountMinor: 100000,
      method: 'CASH',
      referenceNote: 'Cash deposit',
    });
    expect(afterPartial.status).toBe('PARTIALLY_PAID');
    expect(afterReplay.payments).toHaveLength(1);
    expect(afterPartial.vietQr?.qrImageUrl).toContain('970436-0123456789');

    const firstPaymentId = afterPartial.payments[0]!.id;
    const afterReversal = await reverseTuitionPayment(tutorA, firstPaymentId, {
      idempotencyKey: `rev_${RUN_PREFIX}_1`,
      reason: 'Cash count correction',
    });
    expect(afterReversal.outstandingBalanceMinor).toBe(270000);
    await expect(
      reverseTuitionPayment(tutorA, firstPaymentId, {
        idempotencyKey: `rev_${RUN_PREFIX}_dup`,
        reason: 'Duplicate reversal test',
      }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_REVERSAL' });

    // Parent uploads Bank Transfer Proof -> Tutor confirms -> PAID!
    const proofAtt = await uploadTuitionProofAttachment(parentActive, {
      fileBuffer: MINIMAL_PDF_BUFFER,
      fileName: 'bank-receipt.pdf',
      declaredMimeType: 'application/pdf',
    });
    const afterProof = await submitParentPaymentProof(parentActive, charge1.id, {
      idempotencyKey: `pproof_${RUN_PREFIX}_1`,
      parentLinkId: link1.id,
      amountMinor: 270000,
      proofAttachmentId: proofAtt.id,
      referenceNote: 'VCB transfer full',
    });
    const pendingPayment = afterProof.payments.find(
      (p) => p.confirmationStatus === 'PENDING_CONFIRMATION',
    )!;
    expect(pendingPayment).toBeDefined();

    const afterConfirm = await confirmParentPayment(tutorA, pendingPayment.id, {
      action: 'CONFIRM',
    });
    expect(afterConfirm.status).toBe('PAID');
    expect(afterConfirm.outstandingBalanceMinor).toBe(0);

    const parentTuition = await getParentChildTuitionBundle(parentActive, link1.id);
    expect(parentTuition?.outstandingBalanceMinor).toBe(0);

    // ================= TASK 09: MESSAGING, ANNOUNCEMENTS & NOTIFICATIONS =================
    const triadThread = await createOrGetChatThread(tutorA, {
      threadType: 'TRIAD_GROUP',
      enrollmentId: enrollmentChild1Id,
    });
    expect(triadThread.participants.length).toBe(3); // Tutor + Student + Parent

    const voiceAtt = await uploadChatAttachment(studentA, {
      purpose: 'VOICE_NOTE',
      fileBuffer: MINIMAL_MP3_BUFFER,
      fileName: 'hello-teacher.mp3',
      declaredMimeType: 'audio/mpeg',
    });
    const msg1 = await sendChatMessage(studentA, triadThread.id, {
      messageType: 'VOICE_NOTE',
      attachmentId: voiceAtt.id,
      durationSeconds: 12,
      body: 'My pronunciation recording',
    });
    expect(msg1.attachment?.id).toBe(voiceAtt.id);

    const msg2 = await sendChatMessage(parentActive, triadThread.id, {
      messageType: 'TEXT',
      body: 'Thank you for supporting our child!',
      replyToMessageId: msg1.id,
    });
    expect(msg2.replyTo?.id).toBe(msg1.id);

    // Revoking msg1 redacts body & attachment completely!
    const revokedMsg1 = await revokeChatMessage(studentA, msg1.id);
    expect(revokedMsg1.isRevoked).toBe(true);
    expect(revokedMsg1.body).toBeNull();
    expect(revokedMsg1.attachment).toBeNull();

    // Class + Parent Announcement & Read Tracking (09-016..019)
    const announcement = await createAnnouncement(tutorA, {
      classId: classAId,
      scope: 'CLASS_PARENTS',
      title: 'December Parent Meeting',
      content: 'Online Q&A this Sunday at 20:00.',
      isPinned: true,
    });
    expect(announcement.recipientCount).toBe(1);
    await markAnnouncementRead(parentActive, announcement.id);

    // Outbox Fan-Out & Deduplication + Notification Preferences (09-020..029, 07-024..030)
    await syncNotificationEvents();
    const inbox1 = await getNotificationInboxBundle(parentActive);
    const countBeforeReplay = inbox1.items.length;
    expect(countBeforeReplay).toBeGreaterThan(0);

    // Re-running syncNotificationEvents produces 0 duplicate notifications!
    await syncNotificationEvents();
    const inbox2 = await getNotificationInboxBundle(parentActive);
    expect(inbox2.items.length).toBe(countBeforeReplay);

    const prefs = await updateNotificationPreferences(parentActive, {
      mutedCategories: ['ANNOUNCEMENT'],
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    });
    expect(prefs.mutedCategories).toContain('ANNOUNCEMENT');

    // ================= IMMEDIATE REVOCATION LOCKOUT (SECURITY.md line 96) =================
    await revokeParentLink(tutorA, link1.id);
    await revokeParentLink(tutorA, link2.id);

    await expect(downloadMaterialAttachment(sharedMat.id, parentActive)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(getParentChildTuitionBundle(parentActive, link1.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(getChatThreadDetail(parentActive, triadThread.id)).rejects.toMatchObject({
      code: 'PARENT_LINK_INACTIVE',
    });
  });
});
