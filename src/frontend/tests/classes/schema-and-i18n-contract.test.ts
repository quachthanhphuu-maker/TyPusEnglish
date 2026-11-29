import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLASS_ERROR_HTTP_STATUS } from '@/modules/classes/lib/errors';

const schema = readFileSync(resolve(process.cwd(), 'prisma/schema.prisma'), 'utf8');
const migration = readFileSync(
  resolve(
    process.cwd(),
    'prisma/migrations/20261129170000_classes_and_students_p0/migration.sql',
  ),
  'utf8',
);
const viMessages = JSON.parse(readFileSync(resolve(process.cwd(), 'messages/vi.json'), 'utf8'));
const enMessages = JSON.parse(readFileSync(resolve(process.cwd(), 'messages/en.json'), 'utf8'));

describe('Classes schema, SQL invariants, and bilingual i18n contract', () => {
  it('defines Class, StudentProfile, Enrollment, ClassInvitation, ClassJoinRequest, and AuditEvent', () => {
    expect(schema).toMatch(/model Class\s*\{/);
    expect(schema).toMatch(/model StudentProfile\s*\{/);
    expect(schema).toMatch(/model Enrollment\s*\{/);
    expect(schema).toMatch(/model ClassInvitation\s*\{/);
    expect(schema).toMatch(/model ClassJoinRequest\s*\{/);
    expect(schema).toMatch(/model AuditEvent\s*\{/);
  });

  it('enforces composite foreign keys and multi-tutor unique profile invariants in SQL', () => {
    expect(migration).toContain('classes_id_owner_tutor_id_key');
    expect(migration).toContain('student_profiles_id_owner_tutor_id_key');
    expect(migration).toContain('student_profiles_owner_tutor_id_user_id_key');
    expect(migration).toContain('enrollments_class_id_student_profile_id_key');
    expect(migration).toContain('enrollments_class_id_owner_tutor_id_fkey');
    expect(migration).toContain('enrollments_student_profile_id_owner_tutor_id_fkey');
    expect(migration).toContain('class_invitations_target_profile_owner_tutor_fkey');
    expect(migration).toContain('class_join_requests_resolved_profile_owner_tutor_fkey');
  });

  it('enforces PostgreSQL CHECK constraints and partial unique indexes', () => {
    expect(migration).toContain('classes_capacity_by_type_check');
    expect(migration).toContain('enrollments_lifecycle_state_check');
    expect(migration).toContain('class_invitations_mode_invariants_check');
    expect(migration).toContain('class_invitations_one_active_code_per_class_key');
    expect(migration).toContain('class_join_requests_one_pending_per_user_class_key');
  });

  it('keeps complete Vietnamese and English translation parity for all ClassErrorCodes and enums', () => {
    expect(viMessages.classes).toBeDefined();
    expect(enMessages.classes).toBeDefined();

    for (const group of ['subjects', 'classTypes', 'statuses', 'proficiencyLevels', 'errors']) {
      expect(Object.keys(viMessages.classes[group]).sort()).toEqual(
        Object.keys(enMessages.classes[group]).sort(),
      );
    }

    for (const errorCode of Object.keys(CLASS_ERROR_HTTP_STATUS)) {
      expect(viMessages.classes.errors[errorCode]).toEqual(expect.any(String));
      expect(enMessages.classes.errors[errorCode]).toEqual(expect.any(String));
    }
  });
});
