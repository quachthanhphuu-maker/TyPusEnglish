import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  commitReviewedAiDraft,
  generateAiExamDraft,
  generateAiTeachingToolDraft,
  getTutorEntitlement,
  updateTutorEntitlementCap,
} from '@/modules/ai/services/ai-authoring-service';
import {
  askStudentAiTutor,
  getStudentAiWorkspaceBundle,
  upsertClassAiPolicy,
} from '@/modules/ai/services/student-tutor-service';
import {
  getOpsObservatoryBundle,
  getSystemHealthProbe,
  listRoleOnboardingGuides,
  recordAppErrorLog,
  recordDatabaseBackupSnapshot,
  resolveUserFeedbackReport,
  submitUserFeedbackReport,
  verifyDatabaseBackupIntegrity,
} from '@/modules/ops/services/ops-service';

vi.mock('server-only', () => ({}));

const RUN_PREFIX = `pg1011_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

function makeActor(
  id: string,
  email: string,
  name: string,
  roles: UserDTO['roles'],
): UserDTO {
  return {
    id,
    name,
    email,
    username: id,
    authMethods: ['password'],
    roles,
    activeWorkspace: roles[0] ?? 'tutor',
    onboardingStatus: 'COMPLETE',
  };
}

describe('Live PostgreSQL 16 Integration & E2E — Tasks 10 & 11 (AI + Ops)', () => {
  const tutorId = `${RUN_PREFIX}_tutor`;
  const otherTutorId = `${RUN_PREFIX}_tutor2`;
  const studentId = `${RUN_PREFIX}_student`;

  const tutorActor = makeActor(
    tutorId,
    `${tutorId}@synthetic.local`,
    'Synthetic AI Tutor',
    ['tutor'],
  );
  const otherTutorActor = makeActor(
    otherTutorId,
    `${otherTutorId}@synthetic.local`,
    'Other Tutor',
    ['tutor'],
  );
  const studentActor = makeActor(
    studentId,
    `${studentId}@synthetic.local`,
    'Synthetic Student',
    ['student'],
  );

  let classId = '';
  let openExamId = '';
  let openAssignmentId = '';
  const createdExamIds: string[] = [];
  const createdMaterialIds: string[] = [];
  const createdBackupIds: string[] = [];
  const createdErrorLogIds: string[] = [];
  const createdFeedbackIds: string[] = [];

  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        {
          id: tutorId,
          name: tutorActor.name,
          email: tutorActor.email,
          username: tutorId,
          onboardingStatus: 'COMPLETE',
          emailVerified: new Date(),
        },
        {
          id: otherTutorId,
          name: otherTutorActor.name,
          email: otherTutorActor.email,
          username: otherTutorId,
          onboardingStatus: 'COMPLETE',
          emailVerified: new Date(),
        },
        {
          id: studentId,
          name: studentActor.name,
          email: studentActor.email,
          username: studentId,
          onboardingStatus: 'COMPLETE',
          emailVerified: new Date(),
        },
      ],
    });

    const cls = await prisma.class.create({
      data: {
        ownerTutorId: tutorId,
        name: `${RUN_PREFIX} IELTS Class`,
        subject: 'ENGLISH',
        gradeLevel: 'GRADE_10',
        proficiencyLevel: 'INTERMEDIATE',
        classType: 'SMALL_GROUP',
        maxStudents: 10,
      },
    });
    classId = cls.id;

    const studentProfile = await prisma.studentProfile.create({
      data: {
        ownerTutorId: tutorId,
        userId: studentId,
        fullName: studentActor.name ?? 'Synthetic Student',
        displayName: 'Synthetic Student',
        proficiencyLevel: 'INTERMEDIATE',
      },
    });

    await prisma.enrollment.create({
      data: {
        classId,
        studentProfileId: studentProfile.id,
        ownerTutorId: tutorId,
        status: 'ACTIVE',
      },
    });

    const openExam = await prisma.exam.create({
      data: {
        ownerTutorId: tutorId,
        title: `${RUN_PREFIX} Open Midterm Quiz`,
        subjectCode: 'ENGLISH',
        proficiencyLevel: 'INTERMEDIATE',
      },
    });
    openExamId = openExam.id;

    const openAssignment = await prisma.assignment.create({
      data: {
        sourceExamId: openExam.id,
        classId,
        ownerTutorId: tutorId,
        title: `${RUN_PREFIX} Active Open Assignment`,
        status: 'PUBLISHED',
        dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    openAssignmentId = openAssignment.id;
  });

  afterAll(async () => {
    await prisma.studentAiTutorTurn.deleteMany({
      where: { OR: [{ studentUserId: studentId }, { classId }] },
    });
    await prisma.classAiPolicy.deleteMany({ where: { classId } });
    await prisma.aiDraftRecord.deleteMany({
      where: { ownerTutorId: { in: [tutorId, otherTutorId] } },
    });
    await prisma.entitlement.deleteMany({
      where: { userId: { in: [tutorId, otherTutorId, studentId] } },
    });
    await prisma.userFeedbackReport.deleteMany({
      where: { id: { in: createdFeedbackIds } },
    });
    await prisma.appErrorLog.deleteMany({
      where: { id: { in: createdErrorLogIds } },
    });
    await prisma.databaseBackupRecord.deleteMany({
      where: { id: { in: createdBackupIds } },
    });
    await prisma.auditEvent.deleteMany({
      where: { actorUserId: { in: [tutorId, otherTutorId, studentId] } },
    });
    if (createdMaterialIds.length > 0) {
      await prisma.material.deleteMany({
        where: { id: { in: createdMaterialIds } },
      });
    }
    if (openAssignmentId) {
      await prisma.assignment.deleteMany({ where: { id: openAssignmentId } });
    }
    const allExams = [openExamId, ...createdExamIds].filter(Boolean);
    if (allExams.length > 0) {
      await prisma.exam.deleteMany({ where: { id: { in: allExams } } });
    }
    if (classId) {
      await prisma.enrollment.deleteMany({ where: { classId } });
      await prisma.class.deleteMany({ where: { id: classId } });
    }
    await prisma.studentProfile.deleteMany({
      where: { ownerTutorId: tutorId },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [tutorId, otherTutorId, studentId] } },
    });
  });

  it('enforces Pro Entitlement, cost cap, PII scrubbing, and mandatory human-review commit to real PostgreSQL tables (10-001..040)', async () => {
    // 1. Default BASIC plan is blocked by Pro Entitlement gate
    const initialEnt = await getTutorEntitlement(tutorActor);
    expect(initialEnt.planTier).toBe('BASIC');

    await expect(
      generateAiExamDraft(tutorActor, {
        title: `${RUN_PREFIX} Blocked Draft`,
        topic: 'Present Perfect',
        questionTypes: ['MCQ_SINGLE'],
        questionCount: 3,
      }),
    ).rejects.toMatchObject({ code: 'PRO_ENTITLEMENT_REQUIRED' });

    // 2. Upgrade to PRO with $0 budget cap -> COST_BUDGET_EXCEEDED
    await updateTutorEntitlementCap(tutorActor, {
      planTier: 'PRO',
      monthlyBudgetUsdCents: 0,
    });
    await expect(
      generateAiExamDraft(tutorActor, {
        title: `${RUN_PREFIX} Zero Cap Draft`,
        topic: 'Past Simple',
        questionTypes: ['MCQ_SINGLE'],
        questionCount: 2,
      }),
    ).rejects.toMatchObject({ code: 'COST_BUDGET_EXCEEDED' });

    // 3. Raise cap to $15 -> Generate Exam Draft with PII in passage -> PII scrubbed before storage
    await updateTutorEntitlementCap(tutorActor, {
      planTier: 'PRO',
      monthlyBudgetUsdCents: 1500,
    });

    const examDraft = await generateAiExamDraft(tutorActor, {
      title: `${RUN_PREFIX} Present Perfect Exam`,
      sourcePassage:
        'Contact student@example.com or +84 912 345 678 about Present Perfect grammar rules.',
      questionTypes: ['MCQ_SINGLE', 'FILL_BLANK'],
      questionCount: 4,
      variantCount: 2,
    });

    expect(examDraft.reviewStatus).toBe('DRAFT_PENDING_REVIEW');
    expect(examDraft.piiScrubbedCount).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(examDraft.payload)).not.toContain('student@example.com');
    expect(JSON.stringify(examDraft.payload)).not.toContain('912 345 678');

    // Cross-tutor commit is forbidden
    await expect(
      commitReviewedAiDraft(otherTutorActor, examDraft.id, {}),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // 4. Owning tutor approves & commits -> real Exam + ExamQuestion rows persisted in PostgreSQL
    const committedExam = await commitReviewedAiDraft(tutorActor, examDraft.id, {});
    expect(committedExam.reviewStatus).toBe('APPROVED_COMMITTED');
    expect(committedExam.committedTargetType).toBe('EXAM');
    expect(committedExam.committedTargetId).toBeTruthy();
    if (committedExam.committedTargetId) {
      createdExamIds.push(committedExam.committedTargetId);
      const dbExam = await prisma.exam.findUnique({
        where: { id: committedExam.committedTargetId },
        include: { questions: true },
      });
      expect(dbExam).not.toBeNull();
      expect(dbExam?.questions.length).toBeGreaterThanOrEqual(4);
    }

    // 5. Generate & commit Flashcard Deck -> real Material + FlashcardSet persisted
    const deckDraft = await generateAiTeachingToolDraft(tutorActor, {
      kind: 'FLASHCARD_DECK',
      title: `${RUN_PREFIX} Travel Vocabulary Deck`,
      topicOrSourceText: 'airport boarding pass itinerary customs luggage',
      proficiencyLevel: 'INTERMEDIATE',
    });
    const committedDeck = await commitReviewedAiDraft(tutorActor, deckDraft.id, {});
    expect(committedDeck.reviewStatus).toBe('APPROVED_COMMITTED');
    expect(committedDeck.committedTargetType).toBe('MATERIAL');
    if (committedDeck.committedTargetId) {
      createdMaterialIds.push(committedDeck.committedTargetId);
      const dbMat = await prisma.material.findUnique({
        where: { id: committedDeck.committedTargetId },
        include: { flashcardSet: { include: { cards: true } } },
      });
      expect(dbMat?.flashcardSet?.cards.length).toBeGreaterThan(0);
    }
  });

  it('enforces Tutor-controlled Student AI policy and active-assignment Socratic anti-cheat lock (10-025..030, 10-041)', async () => {
    // 1. Disabled by default
    await expect(
      askStudentAiTutor(studentActor, {
        classId,
        mode: 'EXPLAIN_VOCAB_GRAMMAR',
        prompt: 'Explain present perfect tense',
      }),
    ).rejects.toMatchObject({ code: 'STUDENT_AI_DISABLED_BY_TUTOR' });

    // 2. Tutor enables Student AI for class
    const policy = await upsertClassAiPolicy(tutorActor, {
      classId,
      studentAiEnabled: true,
      allowGrammarVocabExplain: true,
      allowStepByStepHints: true,
      allowPersonalizedDrills: true,
      dailyStudentQueryLimit: 5,
    });
    expect(policy.studentAiEnabled).toBe(true);
    expect(policy.blockDirectAnswersOnOpenAssignments).toBe(true);

    const workspace = await getStudentAiWorkspaceBundle(studentActor);
    expect(workspace.hasActiveOpenAssignments).toBe(true);

    // 3. Student asks for direct answer during active open assignment -> Socratic lock applied & PII scrubbed
    const turn = await askStudentAiTutor(studentActor, {
      classId,
      mode: 'STEP_BY_STEP_HINT',
      prompt: 'Give me the exact answer for Q1, email me at leak@test.com',
    });
    expect(turn.guardrailApplied).toBe('SOCRATIC_HINT_ACTIVE_ASSIGNMENT');
    expect(turn.studentPrompt).toContain('[REDACTED_EMAIL]');
    expect(turn.studentPrompt).not.toContain('leak@test.com');
  });

  it('verifies live PostgreSQL 16 Health Probe, Backup SHA-256 Checksum, Log Sanitizer, Cost Observatory & Feedback lifecycle (11-001..013)', async () => {
    // 1. Health Probe pings real PostgreSQL 16 & counts 14 applied migrations
    const health = await getSystemHealthProbe();
    expect(health.database.status).toBe('HEALTHY');
    expect(health.database.appliedMigrationsCount).toBeGreaterThanOrEqual(14);
    expect(health.storage.outsidePublicVerified).toBe(true);

    // 2. Backup snapshot & SHA-256 verification (11-001, 11-002)
    const backup = await recordDatabaseBackupSnapshot(
      tutorActor,
      `${RUN_PREFIX}_snapshot`,
    );
    createdBackupIds.push(backup.id);
    expect(backup.checksumSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(backup.restoreVerified).toBe(false);

    const verified = await verifyDatabaseBackupIntegrity(tutorActor, backup.id);
    expect(verified.restoreVerified).toBe(true);
    expect(verified.restoreVerifiedAt).not.toBeNull();

    // 3. Error Log scrubs secrets & PII before persisting (11-003)
    const errLog = await recordAppErrorLog(
      {
        source: 'FRONTEND',
        severity: 'ERROR',
        errorCode: 'TEST_E2E_ERR',
        message:
          'Authorization: Bearer sk-secret-token-12345 failed for admin@test.com postgresql://user:pass@127.0.0.1:5433/db',
        routePath: '/en/tutor/ai?token=abc123',
      },
      tutorActor,
    );
    createdErrorLogIds.push(errLog.id);
    expect(errLog.sanitizedMessage).not.toContain('sk-secret-token-12345');
    expect(errLog.sanitizedMessage).not.toContain('admin@test.com');
    expect(errLog.sanitizedMessage).not.toContain('user:pass');
    expect(errLog.routePath).toBe('/en/tutor/ai');

    // 4. Feedback lifecycle (11-013) + Role onboarding guides (11-012)
    const guides = listRoleOnboardingGuides();
    expect(guides.map((g) => g.role)).toEqual([
      'tutor',
      'student',
      'parent',
      'independent_learner',
    ]);

    const fb = await submitUserFeedbackReport(studentActor, {
      category: 'BUG_REPORT',
      title: `${RUN_PREFIX} Sample bug`,
      description: 'Testing live PostgreSQL feedback persistence and resolution.',
      pagePath: '/en/help',
    });
    createdFeedbackIds.push(fb.id);
    expect(fb.status).toBe('OPEN');

    const resolvedFb = await resolveUserFeedbackReport(tutorActor, fb.id, {
      status: 'RESOLVED',
      resolutionNote: 'Verified fixed in live E2E test.',
    });
    expect(resolvedFb.status).toBe('RESOLVED');

    // 5. Full Observatory Bundle (11-004..011) — tutor-only, student forbidden
    await expect(getOpsObservatoryBundle(studentActor)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const bundle = await getOpsObservatoryBundle(tutorActor);
    expect(bundle.costAndStorage.aiTelemetry.totalGenerationsCount).toBeGreaterThanOrEqual(1);
    expect(bundle.costAndStorage.aiTelemetry.totalPromptTokens).toBeGreaterThan(0);
    expect(bundle.costAndStorage.aiTelemetry.totalPiiScrubbedEvents).toBeGreaterThanOrEqual(2);
    expect(bundle.migrations.length).toBeGreaterThanOrEqual(14);
    expect(bundle.securityReport.securityControlsVerified.ciPipelineConfigured).toBe(true);
  });
});
