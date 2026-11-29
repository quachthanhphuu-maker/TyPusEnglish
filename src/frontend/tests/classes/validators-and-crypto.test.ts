import { describe, expect, it } from 'vitest';
import { ClassDomainError } from '@/modules/classes/lib/errors';
import {
  CLASS_CODE_LENGTH,
  buildClassCodeHint,
  generateClassJoinCode,
  generateDirectInviteToken,
  hashInvitationSecret,
  normalizeClassJoinCode,
} from '@/modules/classes/lib/invitation-crypto';
import {
  CreateClassSchema,
  EnrollStudentSchema,
  IssueDirectInviteSchema,
  SubmitClassCodeJoinSchema,
  parseClassInput,
} from '@/modules/classes/validators/class-validators';

describe('Classes input validators and invitation cryptography', () => {
  it('enforces maxStudents = 1 for ONE_TO_ONE classes and 2..50 for SMALL_GROUP', () => {
    const oneToOne = parseClassInput(CreateClassSchema, {
      name: 'Kèm 1:1 Tiếng Anh',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      classType: 'ONE_TO_ONE',
    });
    expect(oneToOne.maxStudents).toBe(1);

    expect(() =>
      parseClassInput(CreateClassSchema, {
        name: 'Kèm 1:1 sai sĩ số',
        subjectCode: 'ENGLISH',
        gradeLevel: 'Lớp 10',
        classType: 'ONE_TO_ONE',
        maxStudents: 3,
      }),
    ).toThrowError(ClassDomainError);

    const groupDefault = parseClassInput(CreateClassSchema, {
      name: 'Nhóm Toán 11',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 11',
      proficiencyLevel: 'ADVANCED',
      proficiencyTag: 'Đội tuyển',
      classType: 'SMALL_GROUP',
    });
    expect(groupDefault.maxStudents).toBe(15);
    expect(groupDefault.proficiencyLevel).toBe('ADVANCED');

    expect(() =>
      parseClassInput(CreateClassSchema, {
        name: 'Nhóm quá nhỏ',
        subjectCode: 'MATH',
        gradeLevel: 'Lớp 11',
        classType: 'SMALL_GROUP',
        maxStudents: 1,
      }),
    ).toThrowError(ClassDomainError);
  });

  it('requires customSubjectLabel when subjectCode is OTHER and clears it otherwise', () => {
    expect(() =>
      parseClassInput(CreateClassSchema, {
        name: 'Lớp Tin Học',
        subjectCode: 'OTHER',
        gradeLevel: 'Lớp 12',
        classType: 'ONE_TO_ONE',
      }),
    ).toThrowError(ClassDomainError);

    const validOther = parseClassInput(CreateClassSchema, {
      name: 'Lớp Tin Học',
      subjectCode: 'OTHER',
      customSubjectLabel: 'Tin học trẻ',
      gradeLevel: 'Lớp 12',
      classType: 'ONE_TO_ONE',
    });
    expect(validOther.customSubjectLabel).toBe('Tin học trẻ');

    const englishWithExtraLabel = parseClassInput(CreateClassSchema, {
      name: 'IELTS',
      subjectCode: 'ENGLISH',
      customSubjectLabel: 'Should be ignored',
      gradeLevel: 'Lớp 12',
      classType: 'ONE_TO_ONE',
    });
    expect(englishWithExtraLabel.customSubjectLabel).toBeNull();
  });

  it('rejects invalid IANA timezones, control characters, and ambiguous enrollment payloads', () => {
    expect(() =>
      parseClassInput(CreateClassSchema, {
        name: 'Bad TZ',
        subjectCode: 'ENGLISH',
        gradeLevel: 'Grade 9',
        classType: 'ONE_TO_ONE',
        timezone: 'Mars/Olympus_Mons',
      }),
    ).toThrowError(ClassDomainError);

    expect(() =>
      parseClassInput(CreateClassSchema, {
        name: 'Null\u0000Byte',
        subjectCode: 'ENGLISH',
        gradeLevel: 'Grade 9',
        classType: 'ONE_TO_ONE',
      }),
    ).toThrowError(ClassDomainError);

    expect(() => parseClassInput(EnrollStudentSchema, {})).toThrowError(ClassDomainError);
    expect(() =>
      parseClassInput(EnrollStudentSchema, {
        studentProfileId: 'profile_12345',
        newStudent: { fullName: 'Synthetic Student', proficiencyLevel: 'BEGINNER' },
      }),
    ).toThrowError(ClassDomainError);
  });

  it('generates unambiguous 8-char class codes, 256-bit direct tokens, and SHA-256 digests', () => {
    for (let i = 0; i < 40; i += 1) {
      const code = generateClassJoinCode();
      expect(code).toHaveLength(CLASS_CODE_LENGTH);
      expect(code).not.toMatch(/[0O1I]/);
      expect(normalizeClassJoinCode(` ${code.slice(0, 4)}-${code.slice(4).toLowerCase()} `)).toBe(
        code,
      );
    }

    expect(normalizeClassJoinCode('ABCD0123')).toBeNull(); // contains 0 and 1
    const parsedJoin = parseClassInput(SubmitClassCodeJoinSchema, {
      code: 'k7m9-p2x4',
      studentNote: 'Em là học sinh mới ạ',
    });
    expect(parsedJoin.code).toBe('K7M9P2X4');
    expect(buildClassCodeHint(parsedJoin.code)).toBe('K7M9••••');

    const token = generateDirectInviteToken();
    expect(token.length).toBeGreaterThanOrEqual(42);
    expect(hashInvitationSecret(token)).toHaveLength(64);
    expect(hashInvitationSecret(token)).not.toBe(token);

    const inviteInput = parseClassInput(IssueDirectInviteSchema, {
      recipientEmail: '  Student.One@Example.TEST ',
    });
    expect(inviteInput.recipientEmail).toBe('student.one@example.test');
  });
});
