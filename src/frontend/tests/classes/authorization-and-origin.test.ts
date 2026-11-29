import { describe, expect, it } from 'vitest';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { canClass } from '@/modules/classes/lib/authorization';
import { ClassDomainError } from '@/modules/classes/lib/errors';
import { assertSameOriginMutation } from '@/modules/classes/lib/origin-guard';
import {
  toStudentClassDetailDTO,
  toStudentClassSummaryDTO,
} from '@/modules/classes/mappers/class-dto-mapper';

function makeActor(id: string, roles: UserDTO['roles']): UserDTO {
  return {
    id,
    email: `${id}@example.test`,
    username: id,
    name: `Actor ${id}`,
    authMethods: ['password'],
    roles,
    onboardingStatus: roles.length > 0 ? 'COMPLETE' : 'NOT_STARTED',
    activeWorkspace: roles[0] ?? null,
  };
}

describe('Classes authorization policy, CSRF origin guard, and DTO redaction', () => {
  const tutorA = makeActor('tutor-a', ['tutor']);
  const tutorB = makeActor('tutor-b', ['tutor']);
  const student1 = makeActor('student-1', ['student']);
  const rolelessUser = makeActor('fresh-user', []);
  const parentUser = makeActor('parent-1', ['parent']);
  const learnerUser = makeActor('learner-1', ['independent_learner']);

  it('denies unauthenticated actors across every action', () => {
    expect(canClass(null, 'class:create')).toBe(false);
    expect(canClass(undefined, 'invitation:redeem_direct')).toBe(false);
    expect(canClass(null, 'class:read:student', {
      studentUserId: 'student-1',
      enrollmentStatus: 'ACTIVE',
    })).toBe(false);
  });

  it('enforces strict tutor ownership and blocks cross-tutor and archived mutations', () => {
    expect(canClass(tutorA, 'class:create')).toBe(true);
    expect(canClass(student1, 'class:create')).toBe(false);
    expect(canClass(parentUser, 'class:create')).toBe(false);
    expect(canClass(learnerUser, 'class:create')).toBe(false);

    expect(canClass(tutorA, 'class:read:tutor', { ownerTutorId: 'tutor-a' })).toBe(true);
    expect(canClass(tutorB, 'class:read:tutor', { ownerTutorId: 'tutor-a' })).toBe(false);

    expect(
      canClass(tutorA, 'enrollment:manage', {
        ownerTutorId: 'tutor-a',
        classStatus: 'ACTIVE',
      }),
    ).toBe(true);
    expect(
      canClass(tutorA, 'enrollment:manage', {
        ownerTutorId: 'tutor-a',
        classStatus: 'ARCHIVED',
      }),
    ).toBe(false);
    expect(
      canClass(tutorB, 'enrollment:manage', {
        ownerTutorId: 'tutor-a',
        classStatus: 'ACTIVE',
      }),
    ).toBe(false);
  });

  it('allows student class access only while Enrollment is ACTIVE and blocks REMOVED immediately', () => {
    expect(
      canClass(student1, 'class:read:student', {
        studentUserId: 'student-1',
        enrollmentStatus: 'ACTIVE',
      }),
    ).toBe(true);
    expect(
      canClass(student1, 'class:read:student', {
        studentUserId: 'student-1',
        enrollmentStatus: 'REMOVED',
      }),
    ).toBe(false);
    expect(
      canClass(student1, 'class:read:student', {
        studentUserId: 'student-2',
        enrollmentStatus: 'ACTIVE',
      }),
    ).toBe(false);
  });

  it('permits roleless newly signed-in users to redeem direct invites or submit class codes', () => {
    expect(canClass(rolelessUser, 'invitation:redeem_direct')).toBe(true);
    expect(canClass(rolelessUser, 'invitation:submit_code')).toBe(true);
    expect(canClass(rolelessUser, 'class:list:student')).toBe(false);
  });

  it('rejects cross-origin and missing-origin browser mutations while allowing same-origin and GET', () => {
    const getReq = new Request('https://app.typus.test/api/v1/tutor/classes', {
      method: 'GET',
    });
    expect(() => assertSameOriginMutation(getReq)).not.toThrow();

    const missingOriginPost = new Request('https://app.typus.test/api/v1/tutor/classes', {
      method: 'POST',
      headers: { host: 'app.typus.test' },
    });
    expect(() => assertSameOriginMutation(missingOriginPost)).toThrowError(ClassDomainError);

    const crossOriginPost = new Request('https://app.typus.test/api/v1/tutor/classes', {
      method: 'POST',
      headers: {
        host: 'app.typus.test',
        origin: 'https://attacker.example',
      },
    });
    expect(() => assertSameOriginMutation(crossOriginPost)).toThrowError(ClassDomainError);

    const sameOriginPost = new Request('https://app.typus.test/api/v1/tutor/classes', {
      method: 'POST',
      headers: {
        host: 'app.typus.test',
        origin: 'https://app.typus.test',
      },
    });
    expect(() => assertSameOriginMutation(sameOriginPost)).not.toThrow();
  });

  it('redacts private tutor notes, classmates, and contact fields from Student DTOs', () => {
    const rawSource = {
      joinedAt: new Date('2026-11-29T09:00:00.000Z'),
      class: {
        id: 'cls_english_1',
        name: 'IELTS Intensive',
        nameEn: 'IELTS Intensive',
        subject: 'ENGLISH' as const,
        customSubjectLabel: null,
        gradeLevel: 'Grade 11',
        proficiencyLevel: 'UPPER_INTERMEDIATE' as const,
        proficiencyTag: 'IELTS 6.5',
        classType: 'SMALL_GROUP' as const,
        status: 'ACTIVE' as const,
        description: 'Focus on Task 2',
        timezone: 'Asia/Ho_Chi_Minh',
        ownerTutor: {
          name: 'Tutor Minh',
          username: 'tutorminh',
        },
      },
      studentProfile: {
        fullName: 'Synthetic Learner A',
        displayName: 'Learner A',
        gradeLevel: 'Grade 11',
        proficiencyLevel: 'UPPER_INTERMEDIATE' as const,
        proficiencyTag: 'IELTS 6.0',
        learningGoals: 'Reach 7.0',
        tutorNotes: 'CONFIDENTIAL TUTOR NOTE — MUST NEVER LEAK',
        contactPhone: '0900000001',
      },
    };

    const summary = toStudentClassSummaryDTO(rawSource);
    const detail = toStudentClassDetailDTO(rawSource);

    expect(JSON.stringify(summary)).not.toContain('CONFIDENTIAL');
    expect(JSON.stringify(detail)).not.toContain('CONFIDENTIAL');
    expect(JSON.stringify(detail)).not.toContain('0900000001');
    expect(detail).not.toHaveProperty('members');
    expect(detail.tutorName).toBe('Tutor Minh');
    expect(detail.myProfile.displayName).toBe('Learner A');
  });
});
