import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryClassesDb } from './helpers/in-memory-classes-db';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

const memDb = vi.hoisted(() => ({ current: null as ReturnType<typeof createInMemoryClassesDb> | null }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return memDb.current!.prismaMock;
  },
}));
vi.mock('@/modules/accounts/lib/request-context', () => ({
  getAuthRequestContext: () => ({ clientIp: '203.0.113.10', locale: 'vi' }),
  createAuthRequestContext: () => ({ clientIp: '203.0.113.10', locale: 'vi' }),
  runWithAuthRequestContext: (_ctx: unknown, fn: () => unknown) => fn(),
}));

import {
  archiveTutorClass,
  createTutorClass,
  getStudentEnrolledClassDetail,
  getTutorClassDetail,
  listTutorClasses,
  restoreTutorClass,
  updateTutorClass,
} from '@/modules/classes/services/class-service';
import {
  enrollStudentInClass,
  removeStudentFromClass,
} from '@/modules/classes/services/enrollment-service';
import {
  createManualStudentProfile,
  getTutorStudentProfileDetail,
  listTutorStudentProfiles,
  updateTutorStudentProfile,
} from '@/modules/classes/services/student-profile-service';

function actorOf(id: string, roles: UserDTO['roles'], name = id): UserDTO {
  return {
    id,
    email: `${id}@example.test`,
    username: id,
    name,
    authMethods: ['password'],
    roles,
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? null,
  };
}

describe('Class, StudentProfile, Enrollment, Archive, and Concurrency Lifecycle (02-001..005, 02-008..010)', () => {
  const tutorA = actorOf('tutor_alpha', ['tutor'], 'Gia sư Minh');
  const tutorB = actorOf('tutor_beta', ['tutor'], 'Gia sư Lan');
  const studentOne = actorOf('student_u1', ['student'], 'Học sinh An');

  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-secret-classes-lifecycle';
    memDb.current = createInMemoryClassesDb();
    memDb.current.seedUser({ id: tutorA.id, name: tutorA.name, roles: new Set(['TUTOR']) });
    memDb.current.seedUser({ id: tutorB.id, name: tutorB.name, roles: new Set(['TUTOR']) });
    memDb.current.seedUser({ id: studentOne.id, name: studentOne.name, roles: new Set(['STUDENT']) });
  });

  afterEach(() => {
    delete process.env.AUTH_SECRET;
  });

  it('enforces ONE_TO_ONE capacity under concurrent enrollment attempts (02-001)', async () => {
    const oneToOne = await createTutorClass(tutorA, {
      name: 'Kèm 1:1 Tiếng Anh Giao Tiếp',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      proficiencyLevel: 'INTERMEDIATE',
      classType: 'ONE_TO_ONE',
    });
    expect(oneToOne.maxStudents).toBe(1);

    const profiles = await Promise.all([
      createManualStudentProfile(tutorA, { fullName: 'Synthetic Student 1' }),
      createManualStudentProfile(tutorA, { fullName: 'Synthetic Student 2' }),
      createManualStudentProfile(tutorA, { fullName: 'Synthetic Student 3' }),
    ]);

    // Fire 3 concurrent enrollment transactions into the 1:1 class
    const outcomes = await Promise.allSettled(
      profiles.map((p) =>
        enrollStudentInClass(tutorA, oneToOne.id, { studentProfileId: p.id }),
      ),
    );

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter(
      (o): o is PromiseRejectedResult => o.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const r of rejected) {
      expect(r.reason).toMatchObject({ code: 'CLASS_CAPACITY_REACHED' });
    }

    const detail = await getTutorClassDetail(tutorA, oneToOne.id);
    expect(detail.studentCount).toBe(1);
  });

  it('manages multiple classes, proficiency filters, manual profiles, and cross-tutor isolation (02-002, 02-003, 02-004, 02-005, 02-010)', async () => {
    const clsIelts = await createTutorClass(tutorA, {
      name: 'IELTS Writing Intensive',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 12',
      proficiencyLevel: 'UPPER_INTERMEDIATE',
      proficiencyTag: 'IELTS 6.5+',
      classType: 'SMALL_GROUP',
      maxStudents: 8,
    });
    const clsFoundation = await createTutorClass(tutorA, {
      name: 'Tiếng Anh Nền Tảng',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 8',
      proficiencyLevel: 'FOUNDATION',
      classType: 'SMALL_GROUP',
      maxStudents: 10,
    });
    await createTutorClass(tutorB, {
      name: 'Toán Nâng Cao Của Tutor B',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 12',
      proficiencyLevel: 'ADVANCED',
      classType: 'SMALL_GROUP',
      maxStudents: 12,
    });

    // Tutor A sees only their own 2 classes, never Tutor B's class
    const allTutorAClasses = await listTutorClasses(tutorA, { status: 'ACTIVE' });
    expect(allTutorAClasses.totalCount).toBe(2);

    const filteredByLevel = await listTutorClasses(tutorA, {
      proficiencyLevel: 'UPPER_INTERMEDIATE',
    });
    expect(filteredByLevel.items).toHaveLength(1);
    expect(filteredByLevel.items[0].id).toBe(clsIelts.id);

    // Cross-tutor read/update/enroll must fail with 404 CLASS_NOT_FOUND
    await expect(getTutorClassDetail(tutorB, clsIelts.id)).rejects.toMatchObject({
      code: 'CLASS_NOT_FOUND',
    });
    await expect(
      updateTutorClass(tutorB, clsIelts.id, { name: 'Hijack' }),
    ).rejects.toMatchObject({ code: 'CLASS_NOT_FOUND' });

    // Tutor A creates manual student without email/account and enrolls directly via initialClassId
    const manualStudent = await createManualStudentProfile(tutorA, {
      fullName: 'Lê Minh Khôi (Synthetic)',
      gradeLevel: 'Lớp 12',
      proficiencyLevel: 'UPPER_INTERMEDIATE',
      tutorNotes: 'Cần rèn thêm mạch lạc đoạn văn Body 2',
      initialClassId: clsIelts.id,
    });
    expect(manualStudent.hasAccount).toBe(false);
    expect(manualStudent.activeClassCount).toBe(1);

    const updatedProfile = await updateTutorStudentProfile(tutorA, manualStudent.id, {
      proficiencyTag: 'Target 7.0',
    });
    expect(updatedProfile.proficiencyTag).toBe('Target 7.0');

    const profileDetail = await getTutorStudentProfileDetail(tutorA, manualStudent.id);
    expect(profileDetail.tutorNotes).toContain('Body 2');
    expect(profileDetail.enrollments).toHaveLength(1);

    // Tutor B cannot read Tutor A's student profile
    await expect(
      getTutorStudentProfileDetail(tutorB, manualStudent.id),
    ).rejects.toMatchObject({ code: 'STUDENT_PROFILE_NOT_FOUND' });

    // Exclude already-enrolled students when picking candidates for clsIelts
    const candidatesForIelts = await listTutorStudentProfiles(tutorA, {
      excludeClassId: clsIelts.id,
    });
    expect(candidatesForIelts.items).toHaveLength(0);

    const candidatesForFoundation = await listTutorStudentProfiles(tutorA, {
      excludeClassId: clsFoundation.id,
    });
    expect(candidatesForFoundation.items).toHaveLength(1);
  });

  it('removes student with +12m retention, blocks immediate student access, and reactivates same Enrollment on return (02-008)', async () => {
    const cls = await createTutorClass(tutorA, {
      name: 'Lớp Nhóm Vật Lý 11',
      subjectCode: 'PHYSICS',
      gradeLevel: 'Lớp 11',
      classType: 'SMALL_GROUP',
      maxStudents: 5,
    });

    // Seed a linked StudentProfile for studentOne under tutorA
    const profile = await createManualStudentProfile(tutorA, {
      fullName: 'Học sinh An (Synthetic)',
      tutorNotes: 'Private tutor observation',
    });
    memDb.current!.getState().profiles.get(profile.id)!.userId = studentOne.id;

    const enrolled = await enrollStudentInClass(tutorA, cls.id, {
      studentProfileId: profile.id,
    });
    expect(enrolled.status).toBe('ACTIVE');

    // Duplicate active enrollment is blocked
    await expect(
      enrollStudentInClass(tutorA, cls.id, { studentProfileId: profile.id }),
    ).rejects.toMatchObject({ code: 'ALREADY_ENROLLED' });

    // Student can view the class (without tutorNotes!)
    const studentView = await getStudentEnrolledClassDetail(studentOne, cls.id);
    expect(studentView.name).toBe('Lớp Nhóm Vật Lý 11');
    expect(JSON.stringify(studentView)).not.toContain('Private tutor observation');

    // Remove student from class
    const removed = await removeStudentFromClass(
      tutorA,
      cls.id,
      enrolled.enrollmentId,
      { reason: 'Tạm nghỉ ôn thi học kỳ' },
    );
    expect(removed.status).toBe('REMOVED');

    const storedEnrollment = memDb.current!
      .getState()
      .enrollments.get(enrolled.enrollmentId)!;
    expect(storedEnrollment.retentionExpiresAt).toBeInstanceOf(Date);
    // Approximately 12 months in the future
    const monthsDiff =
      (storedEnrollment.retentionExpiresAt!.getTime() - storedEnrollment.removedAt!.getTime()) /
      (1000 * 60 * 60 * 24 * 30);
    expect(monthsDiff).toBeGreaterThan(11.5);
    expect(monthsDiff).toBeLessThan(12.5);

    // Next request from open student session is immediately denied!
    await expect(
      getStudentEnrolledClassDetail(studentOne, cls.id),
    ).rejects.toMatchObject({ code: 'CLASS_NOT_FOUND' });

    // Returning student reactivates the EXACT same Enrollment record
    const reEnrolled = await enrollStudentInClass(tutorA, cls.id, {
      studentProfileId: profile.id,
    });
    expect(reEnrolled.enrollmentId).toBe(enrolled.enrollmentId);
    expect(reEnrolled.status).toBe('ACTIVE');
    expect(reEnrolled.rejoinedAt).not.toBeNull();
    expect(reEnrolled.removedAt).toBeNull();
  });

  it('archives finished classes, blocks mutations while archived, and supports restoring (02-009)', async () => {
    const cls = await createTutorClass(tutorA, {
      name: 'Khóa Luyện Đề Cấp Tốc',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 12',
      classType: 'SMALL_GROUP',
      maxStudents: 4,
    });
    const studentProfile = await createManualStudentProfile(tutorA, {
      fullName: 'Trần Bảo Ngọc (Synthetic)',
    });

    const archived = await archiveTutorClass(tutorA, cls.id);
    expect(archived.status).toBe('ARCHIVED');
    expect(archived.archivedAt).not.toBeNull();

    // Cannot update or enroll into an ARCHIVED class
    await expect(
      updateTutorClass(tutorA, cls.id, { name: 'Đổi tên khi đã đóng' }),
    ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });
    await expect(
      enrollStudentInClass(tutorA, cls.id, { studentProfileId: studentProfile.id }),
    ).rejects.toMatchObject({ code: 'CLASS_ARCHIVED' });

    // Restore brings it back to ACTIVE
    const restored = await restoreTutorClass(tutorA, cls.id);
    expect(restored.status).toBe('ACTIVE');
    expect(restored.archivedAt).toBeNull();

    const enrolledAfterRestore = await enrollStudentInClass(tutorA, cls.id, {
      studentProfileId: studentProfile.id,
    });
    expect(enrolledAfterRestore.status).toBe('ACTIVE');
  });
});
