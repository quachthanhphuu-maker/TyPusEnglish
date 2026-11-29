import type {
  ClassInvitationMode,
  ClassStatus,
  ClassType,
  EnrollmentStatus,
  JoinRequestStatus,
  ProficiencyLevel,
  StudentProfileStatus,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';

export interface MemUser {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  emailVerified: Date | null;
  passwordHash: string | null;
  onboardingStatus: 'NOT_STARTED' | 'COMPLETE';
  accounts: Array<{ provider: string }>;
  roles: Set<string>;
  activeWorkspaceRole: string | null;
}

export interface MemClass {
  id: string;
  ownerTutorId: string;
  name: string;
  nameEn: string | null;
  subject: SubjectCode;
  customSubjectLabel: string | null;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  classType: ClassType;
  maxStudents: number;
  timezone: string;
  description: string | null;
  status: ClassStatus;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemProfile {
  id: string;
  ownerTutorId: string;
  userId: string | null;
  fullName: string;
  displayName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  gradeLevel: string | null;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  learningGoals: string | null;
  tutorNotes: string | null;
  status: StudentProfileStatus;
  linkedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemEnrollment {
  id: string;
  classId: string;
  studentProfileId: string;
  ownerTutorId: string;
  status: EnrollmentStatus;
  joinedAt: Date;
  rejoinedAt: Date | null;
  removedAt: Date | null;
  removedById: string | null;
  removalReason: string | null;
  retentionExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemInvitation {
  id: string;
  classId: string;
  ownerTutorId: string;
  mode: ClassInvitationMode;
  tokenHash: string;
  codeHint: string | null;
  targetProfileId: string | null;
  recipientEmail: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  redeemedAt: Date | null;
  redeemedByUserId: string | null;
  createdById: string;
  createdAt: Date;
}

export interface MemJoinRequest {
  id: string;
  classId: string;
  ownerTutorId: string;
  invitationId: string;
  studentUserId: string;
  studentNote: string | null;
  status: JoinRequestStatus;
  resolvedProfileId: string | null;
  resolvedAt: Date | null;
  resolvedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemAuditEvent {
  id: string;
  actorUserId: string | null;
  module: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: unknown;
  createdAt: Date;
}

export function createInMemoryClassesDb() {
  let seq = 1000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  let state = {
    users: new Map<string, MemUser>(),
    classes: new Map<string, MemClass>(),
    profiles: new Map<string, MemProfile>(),
    enrollments: new Map<string, MemEnrollment>(),
    invitations: new Map<string, MemInvitation>(),
    joinRequests: new Map<string, MemJoinRequest>(),
    auditEvents: [] as MemAuditEvent[],
    rateBuckets: new Map<string, number>(),
  };

  // True async mutex queue to serialize concurrent $transaction blocks just like PostgreSQL row locks!
  let txChain: Promise<unknown> = Promise.resolve();

  function cloneState(src: typeof state): typeof state {
    return {
      users: new Map(
        Array.from(src.users.entries()).map(([k, v]) => [
          k,
          { ...v, accounts: [...v.accounts], roles: new Set(v.roles) },
        ]),
      ),
      classes: new Map(Array.from(src.classes.entries()).map(([k, v]) => [k, { ...v }])),
      profiles: new Map(Array.from(src.profiles.entries()).map(([k, v]) => [k, { ...v }])),
      enrollments: new Map(Array.from(src.enrollments.entries()).map(([k, v]) => [k, { ...v }])),
      invitations: new Map(Array.from(src.invitations.entries()).map(([k, v]) => [k, { ...v }])),
      joinRequests: new Map(Array.from(src.joinRequests.entries()).map(([k, v]) => [k, { ...v }])),
      auditEvents: src.auditEvents.map((e) => ({ ...e })),
      rateBuckets: new Map(src.rateBuckets),
    };
  }

  function makeP2002(target: string[]): Error {
    return Object.assign(new Error('Unique constraint violation'), {
      code: 'P2002',
      meta: { target },
    });
  }

  function matchesText(
    actual: string | null | undefined,
    cond: { contains?: string; equals?: string } | string | undefined,
  ): boolean {
    if (cond === undefined) return true;
    if (typeof cond === 'string') return actual === cond;
    if (!actual) return false;
    const lower = actual.toLowerCase();
    if (cond.equals !== undefined) return lower === cond.equals.toLowerCase();
    if (cond.contains !== undefined) return lower.includes(cond.contains.toLowerCase());
    return true;
  }

  function buildClient() {
    return {
      async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
        const sql = strings.join('?');
        if (sql.includes('INSERT INTO "rate_limit_buckets"')) {
          // values: [uuid, identifierHash, windowStart, expiresAt, limit]
          const identifierHash = String(values[1]);
          const windowStart = (values[2] as Date).toISOString();
          const limit = Number(values[4]);
          const key = `${identifierHash}:${windowStart}`;
          const current = state.rateBuckets.get(key) ?? 0;
          if (current >= limit) {
            return [];
          }
          const next = current + 1;
          state.rateBuckets.set(key, next);
          return [{ count: next }];
        }
        if (sql.includes('FROM "classes"') && sql.includes('FOR UPDATE')) {
          const classId = String(values[0]);
          const cls = state.classes.get(classId);
          if (!cls) return [];
          return [
            {
              id: cls.id,
              owner_tutor_id: cls.ownerTutorId,
              class_type: cls.classType,
              max_students: cls.maxStudents,
              status: cls.status,
            },
          ];
        }
        throw new Error(`Unsupported raw SQL in test harness: ${sql}`);
      },

      async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
        const run = async () => {
          const snapshot = cloneState(state);
          try {
            return await fn(client);
          } catch (err) {
            state = snapshot;
            throw err;
          }
        };
        const resultPromise = txChain.then(run, run);
        txChain = resultPromise.then(
          () => undefined,
          () => undefined,
        );
        return resultPromise;
      },

      user: {
        async findUnique({ where }: any) {
          const u = state.users.get(where.id);
          if (!u) return null;
          return {
            id: u.id,
            name: u.name,
            username: u.username,
            email: u.email,
            emailVerified: u.emailVerified,
            passwordHash: u.passwordHash,
            onboardingStatus: u.onboardingStatus,
            accounts: [...u.accounts],
            roles: Array.from(u.roles).map((role) => ({ role })),
            preference: { activeWorkspaceRole: u.activeWorkspaceRole },
          };
        },
        async update({ where, data }: any) {
          const u = state.users.get(where.id);
          if (!u) throw new Error('User not found');
          if (data.onboardingStatus !== undefined) u.onboardingStatus = data.onboardingStatus;
          if (data.email !== undefined) u.email = data.email;
          if (data.emailVerified !== undefined) u.emailVerified = data.emailVerified;
          return u;
        },
      },

      userRole: {
        async upsert({ where, create }: any) {
          const { userId, role } = where.userId_role ?? create;
          const u = state.users.get(userId);
          if (!u) throw new Error('User not found');
          u.roles.add(role);
          return { id: `role_${userId}_${role}`, userId, role };
        },
      },

      userPreference: {
        async findUnique({ where }: any) {
          const u = state.users.get(where.userId);
          if (!u || u.activeWorkspaceRole === null) return null;
          return { userId: u.id, activeWorkspaceRole: u.activeWorkspaceRole };
        },
        async create({ data }: any) {
          const u = state.users.get(data.userId);
          if (u) u.activeWorkspaceRole = data.activeWorkspaceRole;
          return data;
        },
        async update({ where, data }: any) {
          const u = state.users.get(where.userId);
          if (u) u.activeWorkspaceRole = data.activeWorkspaceRole;
          return data;
        },
      },

      class: {
        async create({ data }: any) {
          const now = new Date();
          const record: MemClass = {
            id: nextId('cls'),
            ownerTutorId: data.ownerTutorId,
            name: data.name,
            nameEn: data.nameEn ?? null,
            subject: data.subject,
            customSubjectLabel: data.customSubjectLabel ?? null,
            gradeLevel: data.gradeLevel,
            proficiencyLevel: data.proficiencyLevel ?? 'UNSPECIFIED',
            proficiencyTag: data.proficiencyTag ?? null,
            classType: data.classType,
            maxStudents: data.maxStudents,
            timezone: data.timezone ?? 'Asia/Ho_Chi_Minh',
            description: data.description ?? null,
            status: 'ACTIVE',
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          state.classes.set(record.id, record);
          return { ...record };
        },

        async findUnique({ where }: any) {
          const cls = state.classes.get(where.id);
          return cls ? { ...cls } : null;
        },

        async findFirst({ where, include }: any) {
          const cls = Array.from(state.classes.values()).find(
            (c) =>
              (where.id === undefined || c.id === where.id) &&
              (where.ownerTutorId === undefined || c.ownerTutorId === where.ownerTutorId),
          );
          if (!cls) return null;
          if (!include) return { ...cls };

          const now = include.invitations?.where?.expiresAt?.gt ?? new Date();
          const enrollments = Array.from(state.enrollments.values())
            .filter((e) => e.classId === cls.id)
            .sort((a, b) => a.status.localeCompare(b.status) || a.joinedAt.getTime() - b.joinedAt.getTime())
            .map((e) => ({
              ...e,
              studentProfile: { ...state.profiles.get(e.studentProfileId)! },
            }));

          const activeCode = Array.from(state.invitations.values())
            .filter(
              (inv) =>
                inv.classId === cls.id &&
                inv.mode === 'CLASS_CODE' &&
                inv.revokedAt === null &&
                inv.expiresAt > now,
            )
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

          const pendingReqs = Array.from(state.joinRequests.values()).filter(
            (r) => r.classId === cls.id && r.status === 'PENDING',
          ).length;

          return {
            ...cls,
            enrollments,
            invitations: activeCode.slice(0, 1),
            _count: {
              enrollments: enrollments.filter((e) => e.status === 'ACTIVE').length,
              joinRequests: pendingReqs,
            },
          };
        },

        async update({ where, data }: any) {
          const cls = state.classes.get(where.id);
          if (!cls) throw new Error('Class not found');
          Object.assign(cls, data, { updatedAt: new Date() });
          return { ...cls };
        },

        async findMany({ where, take, cursor, skip }: any) {
          let list = filterClasses(where);
          list.sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
          );
          if (cursor?.id) {
            const idx = list.findIndex((c) => c.id === cursor.id);
            if (idx >= 0) list = list.slice(idx + (skip ?? 0));
          }
          if (take) list = list.slice(0, take);
          return list.map((cls) => ({
            ...cls,
            _count: {
              enrollments: Array.from(state.enrollments.values()).filter(
                (e) => e.classId === cls.id && e.status === 'ACTIVE',
              ).length,
              joinRequests: Array.from(state.joinRequests.values()).filter(
                (r) => r.classId === cls.id && r.status === 'PENDING',
              ).length,
            },
          }));
        },

        async count({ where }: any) {
          return filterClasses(where).length;
        },
      },

      studentProfile: {
        async create({ data }: any) {
          if (data.userId) {
            const dup = Array.from(state.profiles.values()).find(
              (p) => p.ownerTutorId === data.ownerTutorId && p.userId === data.userId,
            );
            if (dup) throw makeP2002(['owner_tutor_id', 'user_id']);
          }
          const now = new Date();
          const record: MemProfile = {
            id: nextId('sp'),
            ownerTutorId: data.ownerTutorId,
            userId: data.userId ?? null,
            fullName: data.fullName,
            displayName: data.displayName ?? null,
            contactEmail: data.contactEmail ?? null,
            contactPhone: data.contactPhone ?? null,
            gradeLevel: data.gradeLevel ?? null,
            proficiencyLevel: data.proficiencyLevel ?? 'UNSPECIFIED',
            proficiencyTag: data.proficiencyTag ?? null,
            learningGoals: data.learningGoals ?? null,
            tutorNotes: data.tutorNotes ?? null,
            status: 'ACTIVE',
            linkedAt: data.linkedAt ?? null,
            createdAt: now,
            updatedAt: now,
          };
          state.profiles.set(record.id, record);
          return { ...record };
        },

        async findUnique({ where }: any) {
          if (where.ownerTutorId_userId) {
            const { ownerTutorId, userId } = where.ownerTutorId_userId;
            const found = Array.from(state.profiles.values()).find(
              (p) => p.ownerTutorId === ownerTutorId && p.userId === userId,
            );
            return found ? { ...found } : null;
          }
          const p = state.profiles.get(where.id);
          return p ? { ...p } : null;
        },

        async findFirst({ where, include }: any) {
          const p = Array.from(state.profiles.values()).find(
            (item) =>
              (where.id === undefined || item.id === where.id) &&
              (where.ownerTutorId === undefined || item.ownerTutorId === where.ownerTutorId),
          );
          if (!p) return null;
          if (!include) return { ...p };

          const enrollments = Array.from(state.enrollments.values())
            .filter((e) => e.studentProfileId === p.id)
            .map((e) => ({
              ...e,
              class: { ...state.classes.get(e.classId)! },
            }));

          return {
            ...p,
            enrollments,
            _count: {
              enrollments: enrollments.filter((e) => e.status === 'ACTIVE').length,
            },
          };
        },

        async update({ where, data }: any) {
          const p = state.profiles.get(where.id);
          if (!p) throw new Error('Profile not found');
          Object.assign(p, data, { updatedAt: new Date() });
          return { ...p };
        },

        async updateMany({ where, data }: any) {
          const p = state.profiles.get(where.id);
          if (
            !p ||
            p.ownerTutorId !== where.ownerTutorId ||
            p.userId !== where.userId ||
            p.status !== where.status
          ) {
            return { count: 0 };
          }
          if (data.userId) {
            const dup = Array.from(state.profiles.values()).find(
              (other) =>
                other.id !== p.id &&
                other.ownerTutorId === p.ownerTutorId &&
                other.userId === data.userId,
            );
            if (dup) throw makeP2002(['owner_tutor_id', 'user_id']);
          }
          Object.assign(p, data, { updatedAt: new Date() });
          return { count: 1 };
        },

        async findMany({ where, take }: any) {
          let list = filterProfiles(where);
          list.sort((a, b) => a.fullName.localeCompare(b.fullName));
          if (take) list = list.slice(0, take);
          return list.map((p) => ({
            ...p,
            _count: {
              enrollments: Array.from(state.enrollments.values()).filter(
                (e) => e.studentProfileId === p.id && e.status === 'ACTIVE',
              ).length,
            },
          }));
        },

        async count({ where }: any) {
          return filterProfiles(where).length;
        },
      },

      enrollment: {
        async count({ where }: any) {
          return Array.from(state.enrollments.values()).filter(
            (e) => e.classId === where.classId && e.status === where.status,
          ).length;
        },

        async findUnique({ where }: any) {
          if (where.classId_studentProfileId) {
            const { classId, studentProfileId } = where.classId_studentProfileId;
            const found = Array.from(state.enrollments.values()).find(
              (e) => e.classId === classId && e.studentProfileId === studentProfileId,
            );
            return found ? hydrateEnrollment(found) : null;
          }
          const found = state.enrollments.get(where.id);
          return found ? hydrateEnrollment(found) : null;
        },

        async findFirst({ where }: any) {
          const found = Array.from(state.enrollments.values()).find((e) => {
            if (where.id !== undefined && e.id !== where.id) return false;
            if (where.classId !== undefined && e.classId !== where.classId) return false;
            if (where.ownerTutorId !== undefined && e.ownerTutorId !== where.ownerTutorId) {
              return false;
            }
            if (where.status !== undefined && e.status !== where.status) return false;
            if (where.studentProfile) {
              const p = state.profiles.get(e.studentProfileId);
              if (!p) return false;
              if (p.userId !== where.studentProfile.userId) return false;
              if (p.status !== where.studentProfile.status) return false;
            }
            return true;
          });
          return found ? hydrateEnrollmentWithClassAndTutor(found) : null;
        },

        async findMany({ where }: any) {
          return Array.from(state.enrollments.values())
            .filter((e) => {
              if (where.status && e.status !== where.status) return false;
              const p = state.profiles.get(e.studentProfileId);
              if (!p || p.userId !== where.studentProfile.userId || p.status !== 'ACTIVE') {
                return false;
              }
              const cls = state.classes.get(e.classId);
              if (!cls) return false;
              if (where.class?.status && cls.status !== where.class.status) return false;
              return true;
            })
            .sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())
            .map(hydrateEnrollmentWithClassAndTutor);
        },

        async create({ data }: any) {
          const cls = state.classes.get(data.classId);
          const profile = state.profiles.get(data.studentProfileId);
          // Enforce composite foreign key integrity (ownerTutorId must match both!)
          if (
            !cls ||
            !profile ||
            cls.ownerTutorId !== data.ownerTutorId ||
            profile.ownerTutorId !== data.ownerTutorId
          ) {
            throw Object.assign(new Error('Composite FK violation'), { code: 'P2003' });
          }
          const dup = Array.from(state.enrollments.values()).find(
            (e) =>
              e.classId === data.classId && e.studentProfileId === data.studentProfileId,
          );
          if (dup) throw makeP2002(['class_id', 'student_profile_id']);

          const now = new Date();
          const record: MemEnrollment = {
            id: nextId('enr'),
            classId: data.classId,
            studentProfileId: data.studentProfileId,
            ownerTutorId: data.ownerTutorId,
            status: data.status ?? 'ACTIVE',
            joinedAt: data.joinedAt ?? now,
            rejoinedAt: null,
            removedAt: null,
            removedById: null,
            removalReason: null,
            retentionExpiresAt: null,
            createdAt: now,
            updatedAt: now,
          };
          state.enrollments.set(record.id, record);
          return hydrateEnrollment(record);
        },

        async update({ where, data }: any) {
          const record = state.enrollments.get(where.id);
          if (!record) throw new Error('Enrollment not found');
          Object.assign(record, data, { updatedAt: new Date() });
          return hydrateEnrollment(record);
        },
      },

      classInvitation: {
        async create({ data }: any) {
          const record: MemInvitation = {
            id: nextId('inv'),
            classId: data.classId,
            ownerTutorId: data.ownerTutorId,
            mode: data.mode,
            tokenHash: data.tokenHash,
            codeHint: data.codeHint ?? null,
            targetProfileId: data.targetProfileId ?? null,
            recipientEmail: data.recipientEmail ?? null,
            maxUses: data.maxUses,
            usedCount: 0,
            expiresAt: data.expiresAt,
            revokedAt: null,
            redeemedAt: null,
            redeemedByUserId: null,
            createdById: data.createdById,
            createdAt: new Date(),
          };
          state.invitations.set(record.id, record);
          return { ...record };
        },

        async findUnique({ where }: any) {
          const inv = Array.from(state.invitations.values()).find(
            (i) => i.tokenHash === where.tokenHash,
          );
          if (!inv) return null;
          return {
            ...inv,
            class: { ...state.classes.get(inv.classId)! },
            targetProfile: inv.targetProfileId
              ? { ...state.profiles.get(inv.targetProfileId)! }
              : null,
          };
        },

        async findFirst({ where }: any) {
          const inv = Array.from(state.invitations.values()).find(
            (i) =>
              i.id === where.id &&
              i.classId === where.classId &&
              i.ownerTutorId === where.ownerTutorId,
          );
          return inv ? { ...inv } : null;
        },

        async update({ where, data }: any) {
          const inv = state.invitations.get(where.id);
          if (!inv) throw new Error('Invitation not found');
          Object.assign(inv, data);
          return { ...inv };
        },

        async updateMany({ where, data }: any) {
          let count = 0;
          for (const inv of Array.from(state.invitations.values())) {
            if (where.id !== undefined && inv.id !== where.id) continue;
            if (where.classId !== undefined && inv.classId !== where.classId) continue;
            if (where.mode !== undefined && inv.mode !== where.mode) continue;
            if (where.targetProfileId !== undefined && inv.targetProfileId !== where.targetProfileId) {
              continue;
            }
            if (where.revokedAt === null && inv.revokedAt !== null) continue;
            if (where.redeemedAt === null && inv.redeemedAt !== null) continue;
            if (where.expiresAt?.gt && !(inv.expiresAt > where.expiresAt.gt)) continue;
            if (where.usedCount !== undefined) {
              if (typeof where.usedCount === 'number' && inv.usedCount !== where.usedCount) continue;
              if (where.usedCount.lt !== undefined && !(inv.usedCount < where.usedCount.lt)) {
                continue;
              }
            }
            if (where.OR) {
              const matchedOr = where.OR.some(
                (cond: any) =>
                  (cond.recipientEmail && inv.recipientEmail === cond.recipientEmail) ||
                  (cond.targetProfileId && inv.targetProfileId === cond.targetProfileId),
              );
              if (!matchedOr) continue;
            }

            if (data.revokedAt !== undefined) inv.revokedAt = data.revokedAt;
            if (data.redeemedAt !== undefined) inv.redeemedAt = data.redeemedAt;
            if (data.redeemedByUserId !== undefined) {
              inv.redeemedByUserId = data.redeemedByUserId;
            }
            if (data.usedCount?.increment) inv.usedCount += data.usedCount.increment;
            count += 1;
          }
          return { count };
        },
      },

      classJoinRequest: {
        async findFirst({ where }: any) {
          const req = Array.from(state.joinRequests.values()).find((r) => {
            if (where.id !== undefined && r.id !== where.id) return false;
            if (where.classId !== undefined && r.classId !== where.classId) return false;
            if (where.ownerTutorId !== undefined && r.ownerTutorId !== where.ownerTutorId) {
              return false;
            }
            if (where.studentUserId !== undefined && r.studentUserId !== where.studentUserId) {
              return false;
            }
            if (where.status !== undefined && r.status !== where.status) return false;
            return true;
          });
          if (!req) return null;
          return {
            ...req,
            studentUser: { ...state.users.get(req.studentUserId)! },
          };
        },

        async create({ data }: any) {
          const now = new Date();
          const req: MemJoinRequest = {
            id: nextId('jreq'),
            classId: data.classId,
            ownerTutorId: data.ownerTutorId,
            invitationId: data.invitationId,
            studentUserId: data.studentUserId,
            studentNote: data.studentNote ?? null,
            status: 'PENDING',
            resolvedProfileId: null,
            resolvedAt: null,
            resolvedById: null,
            createdAt: now,
            updatedAt: now,
          };
          state.joinRequests.set(req.id, req);
          return { ...req };
        },

        async findMany({ where }: any) {
          return Array.from(state.joinRequests.values())
            .filter(
              (r) =>
                r.classId === where.classId &&
                r.ownerTutorId === where.ownerTutorId &&
                (where.status === undefined || r.status === where.status),
            )
            .map((r) => ({
              ...r,
              studentUser: { ...state.users.get(r.studentUserId)! },
            }));
        },

        async updateMany({ where, data }: any) {
          let count = 0;
          for (const req of Array.from(state.joinRequests.values())) {
            if (where.id !== undefined && req.id !== where.id) continue;
            if (where.classId !== undefined && req.classId !== where.classId) continue;
            if (where.status !== undefined && req.status !== where.status) continue;
            Object.assign(req, data, { updatedAt: new Date() });
            count += 1;
          }
          return { count };
        },
      },

      auditEvent: {
        async create({ data }: any) {
          const event: MemAuditEvent = {
            id: nextId('aud'),
            actorUserId: data.actorUserId ?? null,
            module: data.module,
            action: data.action,
            targetType: data.targetType,
            targetId: data.targetId,
            metadata: data.metadata ?? null,
            createdAt: new Date(),
          };
          state.auditEvents.push(event);
          return event;
        },
      },
    };
  }

  function filterClasses(where: any): MemClass[] {
    return Array.from(state.classes.values()).filter((cls) => {
      if (where.ownerTutorId && cls.ownerTutorId !== where.ownerTutorId) return false;
      if (where.status && cls.status !== where.status) return false;
      if (where.classType && cls.classType !== where.classType) return false;
      if (where.subject && cls.subject !== where.subject) return false;
      if (where.proficiencyLevel && cls.proficiencyLevel !== where.proficiencyLevel) {
        return false;
      }
      if (where.gradeLevel && !matchesText(cls.gradeLevel, where.gradeLevel)) return false;
      if (where.OR) {
        const matched = where.OR.some(
          (cond: any) =>
            (cond.name && matchesText(cls.name, cond.name)) ||
            (cond.nameEn && matchesText(cls.nameEn, cond.nameEn)) ||
            (cond.proficiencyTag && matchesText(cls.proficiencyTag, cond.proficiencyTag)),
        );
        if (!matched) return false;
      }
      return true;
    });
  }

  function filterProfiles(where: any): MemProfile[] {
    return Array.from(state.profiles.values()).filter((p) => {
      if (where.ownerTutorId && p.ownerTutorId !== where.ownerTutorId) return false;
      if (where.status && p.status !== where.status) return false;
      if (where.userId === null && p.userId !== null) return false;
      if (where.userId?.not === null && p.userId === null) return false;
      if (where.proficiencyLevel && p.proficiencyLevel !== where.proficiencyLevel) return false;
      if (where.gradeLevel && !matchesText(p.gradeLevel, where.gradeLevel)) return false;
      if (where.enrollments?.some) {
        const { classId, status } = where.enrollments.some;
        const has = Array.from(state.enrollments.values()).some(
          (e) => e.studentProfileId === p.id && e.classId === classId && e.status === status,
        );
        if (!has) return false;
      }
      if (where.enrollments?.none) {
        const { classId, status } = where.enrollments.none;
        const has = Array.from(state.enrollments.values()).some(
          (e) => e.studentProfileId === p.id && e.classId === classId && e.status === status,
        );
        if (has) return false;
      }
      if (where.OR) {
        const matched = where.OR.some(
          (cond: any) =>
            (cond.fullName && matchesText(p.fullName, cond.fullName)) ||
            (cond.displayName && matchesText(p.displayName, cond.displayName)) ||
            (cond.contactEmail && matchesText(p.contactEmail, cond.contactEmail)) ||
            (cond.contactPhone && matchesText(p.contactPhone, cond.contactPhone)),
        );
        if (!matched) return false;
      }
      return true;
    });
  }

  function hydrateEnrollment(e: MemEnrollment) {
    return {
      ...e,
      studentProfile: { ...state.profiles.get(e.studentProfileId)! },
    };
  }

  function hydrateEnrollmentWithClassAndTutor(e: MemEnrollment) {
    const cls = state.classes.get(e.classId)!;
    const tutor = state.users.get(cls.ownerTutorId)!;
    return {
      ...e,
      class: {
        ...cls,
        ownerTutor: { name: tutor.name, username: tutor.username },
      },
      studentProfile: { ...state.profiles.get(e.studentProfileId)! },
    };
  }

  const client = buildClient();

  return {
    prismaMock: client,
    getState: () => state,
    seedUser(user: Partial<MemUser> & { id: string }) {
      state.users.set(user.id, {
        id: user.id,
        name: user.name ?? user.id,
        username: user.username ?? user.id,
        email: user.email ?? `${user.id}@example.test`,
        emailVerified:
          user.emailVerified === undefined ? new Date('2026-11-01T00:00:00Z') : user.emailVerified,
        passwordHash: user.passwordHash === undefined ? '$argon2id$hash' : user.passwordHash,
        onboardingStatus: user.onboardingStatus ?? 'COMPLETE',
        accounts: user.accounts ?? [],
        roles: user.roles ?? new Set(),
        activeWorkspaceRole: user.activeWorkspaceRole ?? null,
      });
    },
    reset() {
      state = {
        users: new Map(),
        classes: new Map(),
        profiles: new Map(),
        enrollments: new Map(),
        invitations: new Map(),
        joinRequests: new Map(),
        auditEvents: [],
        rateBuckets: new Map(),
      };
    },
  };
}
