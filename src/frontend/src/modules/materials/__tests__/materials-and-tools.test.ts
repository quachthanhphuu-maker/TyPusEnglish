import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { AttachmentScanStatus } from '@/modules/files/contracts/file-contract';

vi.mock('server-only', () => ({}));

interface MemUser {
  id: string;
  name: string;
  email: string;
  roles: string[];
}

interface MemFolder {
  id: string;
  ownerTutorId: string;
  name: string;
  parentId: string | null;
  color: string | null;
  orderIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemMaterial {
  id: string;
  ownerTutorId: string;
  folderId: string | null;
  title: string;
  titleEn: string | null;
  description: string | null;
  materialType: string;
  subjectCode: string;
  gradeLevel: string;
  proficiencyLevel: string;
  tags: string[];
  fileUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  isFavorite: boolean;
  viewCount: number;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemAttachment {
  id: string;
  uploadedById: string;
  materialId: string | null;
  objectKey: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status: AttachmentScanStatus;
  createdAt: Date;
}

interface MemShare {
  id: string;
  materialId: string;
  ownerTutorId: string;
  targetType: 'CLASS' | 'STUDENT';
  targetClassId: string | null;
  targetStudentProfileId: string | null;
  sharedAt: Date;
  revokedAt: Date | null;
  createdById: string;
}

interface MemViewLog {
  id: string;
  materialId: string;
  viewerUserId: string;
  studentProfileId: string | null;
  viewedAt: Date;
  viewDurationSeconds: number | null;
}

interface MemFlashcardSet {
  id: string;
  ownerTutorId: string;
  materialId: string | null;
  title: string;
  description: string | null;
  subjectCode: string;
  gradeLevel: string;
  proficiencyLevel: string;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  cards: MemFlashcardItem[];
}

interface MemFlashcardItem {
  id: string;
  setId: string;
  term: string;
  definition: string;
  phonetic: string | null;
  example: string | null;
  audioUrl: string | null;
  imageUrl: string | null;
  orderIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemLessonPlan {
  id: string;
  ownerTutorId: string;
  classId: string | null;
  title: string;
  topic: string | null;
  subjectCode: string;
  gradeLevel: string;
  durationMinutes: number;
  objectives: string[];
  timelineStages: unknown;
  attachedMaterialIds: string[];
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemEnrollment {
  id: string;
  classId: string;
  studentProfileId: string;
  ownerTutorId: string;
  status: 'ACTIVE' | 'REMOVED';
}

interface MemProfile {
  id: string;
  ownerTutorId: string;
  userId: string | null;
  fullName: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

interface MemClass {
  id: string;
  ownerTutorId: string;
  name: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

function createInMemoryMaterialsDb() {
  let seq = 100;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, MemUser>();
  const folders = new Map<string, MemFolder>();
  const materials = new Map<string, MemMaterial>();
  const attachments = new Map<string, MemAttachment>();
  const shares = new Map<string, MemShare>();
  const viewLogs = new Map<string, MemViewLog>();
  const flashcardSets = new Map<string, MemFlashcardSet>();
  const lessonPlans = new Map<string, MemLessonPlan>();
  const enrollments = new Map<string, MemEnrollment>();
  const profiles = new Map<string, MemProfile>();
  const classes = new Map<string, MemClass>();

  const findAttachmentByMaterialId = (materialId: string): MemAttachment | null => {
    return (
      Array.from(attachments.values()).find((att) => att.materialId === materialId) ?? null
    );
  };

  const prismaMock: any = {
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(prismaMock);
    },

    materialFolder: {
      async findMany({ where }: any) {
        return Array.from(folders.values())
          .filter((f) => !where?.ownerTutorId || f.ownerTutorId === where.ownerTutorId)
          .map((f) => ({
            ...f,
            _count: {
              materials: Array.from(materials.values()).filter((m) => m.folderId === f.id).length,
            },
          }));
      },
      async findFirst({ where }: any) {
        const found =
          Array.from(folders.values()).find((f) => {
            if (where?.id && f.id !== where.id) return false;
            if (where?.ownerTutorId && f.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        if (!found) return null;
        return {
          ...found,
          _count: {
            materials: Array.from(materials.values()).filter((m) => m.folderId === found.id).length,
          },
        };
      },
      async create({ data }: any) {
        const id = nextId('fld');
        const folder: MemFolder = {
          id,
          ownerTutorId: data.ownerTutorId,
          name: data.name,
          parentId: data.parentId ?? null,
          color: data.color ?? null,
          orderIndex: data.orderIndex ?? 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        folders.set(id, folder);
        return {
          ...folder,
          _count: { materials: 0 },
        };
      },
      async update({ where, data }: any) {
        const folder = folders.get(where.id);
        if (!folder) throw new Error('Folder not found');
        if (data.name !== undefined) folder.name = data.name;
        if (data.parentId !== undefined) folder.parentId = data.parentId;
        folder.updatedAt = new Date();
        return {
          ...folder,
          _count: {
            materials: Array.from(materials.values()).filter((m) => m.folderId === folder.id).length,
          },
        };
      },
      async delete({ where }: any) {
        const folder = folders.get(where.id);
        if (folder) folders.delete(where.id);
        return folder;
      },
    },

    attachment: {
      async findMany({ where }: any) {
        return Array.from(attachments.values()).filter((att) => {
          if (where?.uploadedById && att.uploadedById !== where.uploadedById) return false;
          if (where?.materialId && att.materialId !== where.materialId) return false;
          return true;
        });
      },
      async findUnique({ where }: any) {
        if (where?.id) return attachments.get(where.id) ?? null;
        if (where?.materialId) return findAttachmentByMaterialId(where.materialId);
        return null;
      },
      async create({ data }: any) {
        const id = nextId('att');
        const att: MemAttachment = {
          id,
          uploadedById: data.uploadedById,
          materialId: data.materialId ?? null,
          objectKey: data.objectKey,
          fileName: data.fileName,
          detectedMimeType: data.detectedMimeType,
          sizeBytes: data.sizeBytes,
          checksumSha256: data.checksumSha256,
          status: data.status ?? 'VERIFIED',
          createdAt: data.createdAt ?? new Date(),
        };
        attachments.set(id, att);
        return att;
      },
    },

    material: {
      async findMany({ where, take }: any) {
        let items = Array.from(materials.values()).filter((m) => {
          if (where?.ownerTutorId && m.ownerTutorId !== where.ownerTutorId) return false;
          if (where?.id?.in && !where.id.in.includes(m.id)) return false;
          if (where?.folderId !== undefined && m.folderId !== where.folderId) return false;
          if (where?.materialType && m.materialType !== where.materialType) return false;
          if (where?.subjectCode && m.subjectCode !== where.subjectCode) return false;
          if (where?.proficiencyLevel && m.proficiencyLevel !== where.proficiencyLevel) return false;
          if (where?.isFavorite !== undefined && m.isFavorite !== where.isFavorite) return false;
          if (where?.OR) {
            const matches = where.OR.some((cond: any) => {
              if (cond.title?.contains) {
                return m.title.toLowerCase().includes(cond.title.contains.toLowerCase());
              }
              return false;
            });
            if (!matches) return false;
          }
          return true;
        });
        if (take) items = items.slice(0, take);
        return items.map((m) => ({
          ...m,
          folder: m.folderId ? folders.get(m.folderId) ?? null : null,
          attachment: findAttachmentByMaterialId(m.id),
          flashcardSet: Array.from(flashcardSets.values()).find((f) => f.materialId === m.id) ?? null,
          _count: {
            shares: Array.from(shares.values()).filter(
              (s) => s.materialId === m.id && !s.revokedAt,
            ).length,
            viewLogs: Array.from(viewLogs.values()).filter((v) => v.materialId === m.id).length,
          },
        }));
      },
      async count({ where }: any) {
        return (await prismaMock.material.findMany({ where })).length;
      },
      async findFirst({ where }: any) {
        const m = Array.from(materials.values()).find((item) => {
          if (where?.id && item.id !== where.id) return false;
          if (where?.ownerTutorId && item.ownerTutorId !== where.ownerTutorId) return false;
          return true;
        });
        if (!m) return null;
        return {
          ...m,
          folder: m.folderId ? folders.get(m.folderId) ?? null : null,
          attachment: findAttachmentByMaterialId(m.id),
          shares: Array.from(shares.values())
            .filter((s) => s.materialId === m.id && !s.revokedAt)
            .map((s) => ({
              ...s,
              targetClass: s.targetClassId ? classes.get(s.targetClassId) ?? null : null,
              targetStudentProfile: s.targetStudentProfileId
                ? profiles.get(s.targetStudentProfileId) ?? null
                : null,
            })),
          viewLogs: Array.from(viewLogs.values())
            .filter((v) => v.materialId === m.id)
            .map((v) => ({
              ...v,
              viewerUser: users.get(v.viewerUserId) ?? null,
            })),
          flashcardSet:
            Array.from(flashcardSets.values()).find((f) => f.materialId === m.id) ?? null,
          _count: {
            shares: Array.from(shares.values()).filter(
              (s) => s.materialId === m.id && !s.revokedAt,
            ).length,
            viewLogs: Array.from(viewLogs.values()).filter((v) => v.materialId === m.id).length,
          },
        };
      },
      async findUnique({ where }: any) {
        return prismaMock.material.findFirst({ where });
      },
      async create({ data }: any) {
        const id = nextId('mat');
        const mat: MemMaterial = {
          id,
          ownerTutorId: data.ownerTutorId,
          folderId: data.folderId ?? null,
          title: data.title,
          titleEn: data.titleEn ?? null,
          description: data.description ?? null,
          materialType: data.materialType,
          subjectCode: data.subjectCode ?? 'ENGLISH',
          gradeLevel: data.gradeLevel ?? 'ALL',
          proficiencyLevel: data.proficiencyLevel ?? 'UNSPECIFIED',
          tags: data.tags ?? [],
          fileUrl: data.fileUrl ?? null,
          fileName: data.fileName ?? null,
          fileSize: data.fileSize ?? null,
          mimeType: data.mimeType ?? null,
          isFavorite: data.isFavorite ?? false,
          viewCount: 0,
          metadata: data.metadata ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        materials.set(id, mat);
        return {
          ...mat,
          folder: mat.folderId ? folders.get(mat.folderId) ?? null : null,
          attachment: findAttachmentByMaterialId(id),
          _count: { shares: 0, viewLogs: 0 },
        };
      },
      async update({ where, data }: any) {
        const mat = materials.get(where.id);
        if (!mat) throw new Error('Material not found');
        if (data.title !== undefined) mat.title = data.title;
        if (data.description !== undefined) mat.description = data.description;
        if (data.isFavorite !== undefined) mat.isFavorite = data.isFavorite;
        if (data.folderId !== undefined) mat.folderId = data.folderId;
        if (data.fileUrl !== undefined) mat.fileUrl = data.fileUrl;
        if (data.viewCount?.increment) mat.viewCount += data.viewCount.increment;
        mat.updatedAt = new Date();
        return {
          ...mat,
          folder: mat.folderId ? folders.get(mat.folderId) ?? null : null,
          attachment: findAttachmentByMaterialId(mat.id),
          _count: {
            shares: Array.from(shares.values()).filter(
              (s) => s.materialId === mat.id && !s.revokedAt,
            ).length,
            viewLogs: Array.from(viewLogs.values()).filter((v) => v.materialId === mat.id).length,
          },
        };
      },
      async delete({ where }: any) {
        const mat = materials.get(where.id);
        if (mat) {
          materials.delete(where.id);
          for (const [attId, att] of Array.from(attachments.entries())) {
            if (att.materialId === where.id) {
              attachments.delete(attId);
            }
          }
        }
        return mat;
      },
    },

    materialShare: {
      async findFirst({ where }: any) {
        return (
          Array.from(shares.values()).find((s) => {
            if (where?.materialId && s.materialId !== where.materialId) return false;
            if (where?.targetType && s.targetType !== where.targetType) return false;
            if (where?.targetClassId && s.targetClassId !== where.targetClassId) return false;
            if (
              where?.targetStudentProfileId &&
              s.targetStudentProfileId !== where.targetStudentProfileId
            ) {
              return false;
            }
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            if (where?.OR) {
              const matches = where.OR.some((cond: any) => {
                if (cond.targetClassId?.in && cond.targetClassId.in.includes(s.targetClassId)) {
                  return true;
                }
                if (
                  cond.targetStudentProfileId?.in &&
                  cond.targetStudentProfileId.in.includes(s.targetStudentProfileId)
                ) {
                  return true;
                }
                return false;
              });
              if (!matches) return false;
            }
            return true;
          }) ?? null
        );
      },
      async findUnique({ where }: any) {
        const s = shares.get(where.id);
        if (!s) return null;
        const mat = materials.get(s.materialId);
        return {
          ...s,
          material: mat ? { ownerTutorId: mat.ownerTutorId } : null,
          targetClass: s.targetClassId ? classes.get(s.targetClassId) ?? null : null,
          targetStudentProfile: s.targetStudentProfileId
            ? profiles.get(s.targetStudentProfileId) ?? null
            : null,
        };
      },
      async findMany({ where }: any) {
        return Array.from(shares.values())
          .filter((s) => {
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            if (where?.materialId && s.materialId !== where.materialId) return false;
            if (where?.OR) {
              const matches = where.OR.some((cond: any) => {
                if (cond.targetClassId?.in && cond.targetClassId.in.includes(s.targetClassId)) {
                  return true;
                }
                if (
                  typeof cond.targetClassId === 'string' &&
                  cond.targetClassId === s.targetClassId
                ) {
                  return true;
                }
                if (
                  cond.targetStudentProfileId?.in &&
                  cond.targetStudentProfileId.in.includes(s.targetStudentProfileId)
                ) {
                  return true;
                }
                return false;
              });
              if (!matches) return false;
            }
            return true;
          })
          .map((s) => {
            const mat = materials.get(s.materialId);
            return {
              ...s,
              material: mat
                ? {
                    ...mat,
                    folder: mat.folderId ? folders.get(mat.folderId) ?? null : null,
                    attachment: findAttachmentByMaterialId(mat.id),
                    _count: {
                      shares: Array.from(shares.values()).filter(
                        (sh) => sh.materialId === mat.id && !sh.revokedAt,
                      ).length,
                      viewLogs: Array.from(viewLogs.values()).filter(
                        (vl) => vl.materialId === mat.id,
                      ).length,
                    },
                  }
                : null,
            };
          });
      },
      async create({ data }: any) {
        const id = nextId('shr');
        const share: MemShare = {
          id,
          materialId: data.materialId,
          ownerTutorId: data.ownerTutorId,
          targetType: data.targetType,
          targetClassId: data.targetClassId ?? null,
          targetStudentProfileId: data.targetStudentProfileId ?? null,
          sharedAt: new Date(),
          revokedAt: null,
          createdById: data.createdById,
        };
        shares.set(id, share);
        return {
          ...share,
          targetClass: share.targetClassId ? classes.get(share.targetClassId) ?? null : null,
          targetStudentProfile: share.targetStudentProfileId
            ? profiles.get(share.targetStudentProfileId) ?? null
            : null,
        };
      },
      async update({ where, data }: any) {
        const s = shares.get(where.id);
        if (!s) throw new Error('Share not found');
        if (data.revokedAt !== undefined) s.revokedAt = data.revokedAt;
        return s;
      },
    },

    materialViewLog: {
      async create({ data }: any) {
        const id = nextId('vl');
        const log: MemViewLog = {
          id,
          materialId: data.materialId,
          viewerUserId: data.viewerUserId,
          studentProfileId: data.studentProfileId ?? null,
          viewedAt: new Date(),
          viewDurationSeconds: data.viewDurationSeconds ?? null,
        };
        viewLogs.set(id, log);
        return log;
      },
    },

    flashcardSet: {
      async create({ data }: any) {
        const id = nextId('fcs');
        const cards: MemFlashcardItem[] = (data.cards?.create ?? []).map(
          (c: any, idx: number) => ({
            id: nextId('card'),
            setId: id,
            term: c.term,
            definition: c.definition,
            phonetic: c.phonetic ?? null,
            example: c.example ?? null,
            audioUrl: c.audioUrl ?? null,
            imageUrl: c.imageUrl ?? null,
            orderIndex: c.orderIndex ?? idx,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        );
        const set: MemFlashcardSet = {
          id,
          ownerTutorId: data.ownerTutorId,
          materialId: data.materialId ?? null,
          title: data.title,
          description: data.description ?? null,
          subjectCode: data.subjectCode ?? 'ENGLISH',
          gradeLevel: data.gradeLevel ?? 'ALL',
          proficiencyLevel: data.proficiencyLevel ?? 'UNSPECIFIED',
          isPublic: data.isPublic ?? false,
          createdAt: new Date(),
          updatedAt: new Date(),
          cards,
        };
        flashcardSets.set(id, set);
        return set;
      },
      async findUnique({ where }: any) {
        return (
          Array.from(flashcardSets.values()).find((f) => f.materialId === where.materialId) ?? null
        );
      },
    },

    lessonPlan: {
      async findMany({ where }: any) {
        return Array.from(lessonPlans.values()).filter(
          (lp) => !where?.ownerTutorId || lp.ownerTutorId === where.ownerTutorId,
        );
      },
      async findFirst({ where }: any) {
        return (
          Array.from(lessonPlans.values()).find((lp) => {
            if (where?.id && lp.id !== where.id) return false;
            if (where?.ownerTutorId && lp.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null
        );
      },
      async create({ data }: any) {
        const id = nextId('lp');
        const plan: MemLessonPlan = {
          id,
          ownerTutorId: data.ownerTutorId,
          classId: data.classId ?? null,
          title: data.title,
          topic: data.topic ?? null,
          subjectCode: data.subjectCode ?? 'ENGLISH',
          gradeLevel: data.gradeLevel ?? 'ALL',
          durationMinutes: data.durationMinutes ?? 60,
          objectives: data.objectives ?? [],
          timelineStages: data.timelineStages ?? [],
          attachedMaterialIds: data.attachedMaterialIds ?? [],
          notes: data.notes ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        lessonPlans.set(id, plan);
        return plan;
      },
      async update({ where, data }: any) {
        const lp = lessonPlans.get(where.id);
        if (!lp) throw new Error('Lesson plan not found');
        if (data.classId !== undefined) lp.classId = data.classId;
        if (data.title !== undefined) lp.title = data.title;
        if (data.topic !== undefined) lp.topic = data.topic;
        if (data.objectives !== undefined) lp.objectives = data.objectives;
        if (data.durationMinutes !== undefined) lp.durationMinutes = data.durationMinutes;
        if (data.attachedMaterialIds !== undefined) {
          lp.attachedMaterialIds = data.attachedMaterialIds;
        }
        lp.updatedAt = new Date();
        return lp;
      },
    },

    enrollment: {
      async findMany({ where }: any) {
        return Array.from(enrollments.values()).filter((e) => {
          if (where?.status && e.status !== where.status) return false;
          if (where?.class?.status) {
            const cls = classes.get(e.classId);
            if (!cls || cls.status !== where.class.status) return false;
          }
          if (where?.studentProfile) {
            const prof = profiles.get(e.studentProfileId);
            if (!prof) return false;
            if (where.studentProfile.userId && prof.userId !== where.studentProfile.userId) {
              return false;
            }
            if (where.studentProfile.status && prof.status !== where.studentProfile.status) {
              return false;
            }
          }
          return true;
        });
      },
    },

    studentProfile: {
      async findFirst({ where }: any) {
        return (
          Array.from(profiles.values()).find((p) => {
            if (where?.id && p.id !== where.id) return false;
            if (where?.ownerTutorId && p.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.userId && p.userId !== where.userId) return false;
            return true;
          }) ?? null
        );
      },
    },

    class: {
      async findFirst({ where }: any) {
        return (
          Array.from(classes.values()).find((c) => {
            if (where?.id && c.id !== where.id) return false;
            if (where?.ownerTutorId && c.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null
        );
      },
    },
  };

  return {
    prismaMock,
    getState: () => ({
      users,
      folders,
      materials,
      attachments,
      shares,
      viewLogs,
      flashcardSets,
      lessonPlans,
      enrollments,
      profiles,
      classes,
    }),
  };
}

let db: ReturnType<typeof createInMemoryMaterialsDb>;
let currentAuthStatus: AuthStatus;
let tempStorageDir: string;
const originalPrivateStorageEnv = process.env.PRIVATE_STORAGE_DIR;

vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return db.prismaMock;
  },
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async () => currentAuthStatus),
}));

// Valid PDF payload starting with %PDF-1.4 magic signature
function buildValidPdfBuffer(extraContent = 'TyPusEnglish Lesson Handout'): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n(${extraContent})\nendobj\n%%EOF\n`, 'utf8');
}

describe('Module 03 — Learning Materials, Private Storage & Task 04 Bridge', () => {
  const tutorA: UserDTO = {
    id: 'usr_tutor_a',
    email: 'tutor.a@example.com',
    name: 'Tutor Alpha',
    username: 'tutora',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const tutorB: UserDTO = {
    id: 'usr_tutor_b',
    email: 'tutor.b@example.com',
    name: 'Tutor Beta',
    username: 'tutorb',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const studentUser: UserDTO = {
    id: 'usr_student_01',
    email: 'student@example.com',
    name: 'Student One',
    username: 'student1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const otherStudentUser: UserDTO = {
    id: 'usr_student_02',
    email: 'student2@example.com',
    name: 'Student Two',
    username: 'student2',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const parentOnlyUser: UserDTO = {
    id: 'usr_parent_01',
    email: 'parent@example.com',
    name: 'Parent One',
    username: 'parent1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['parent'],
    activeWorkspace: 'parent',
  };

  beforeEach(async () => {
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'typus-private-storage-'));
    process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

    db = createInMemoryMaterialsDb();
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };

    const state = db.getState();
    state.users.set(tutorA.id, {
      id: tutorA.id,
      name: tutorA.name!,
      email: tutorA.email!,
      roles: ['tutor'],
    });
    state.users.set(tutorB.id, {
      id: tutorB.id,
      name: tutorB.name!,
      email: tutorB.email!,
      roles: ['tutor'],
    });
    state.users.set(studentUser.id, {
      id: studentUser.id,
      name: studentUser.name!,
      email: studentUser.email!,
      roles: ['student'],
    });
    state.users.set(otherStudentUser.id, {
      id: otherStudentUser.id,
      name: otherStudentUser.name!,
      email: otherStudentUser.email!,
      roles: ['student'],
    });
    state.users.set(parentOnlyUser.id, {
      id: parentOnlyUser.id,
      name: parentOnlyUser.name!,
      email: parentOnlyUser.email!,
      roles: ['parent'],
    });

    state.classes.set('cls_ielts', {
      id: 'cls_ielts',
      ownerTutorId: tutorA.id,
      name: 'IELTS Band 7',
      status: 'ACTIVE',
    });
    state.profiles.set('prof_s1', {
      id: 'prof_s1',
      ownerTutorId: tutorA.id,
      userId: studentUser.id,
      fullName: 'Student One',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_01', {
      id: 'enr_01',
      classId: 'cls_ielts',
      studentProfileId: 'prof_s1',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });
  });

  afterEach(async () => {
    if (originalPrivateStorageEnv === undefined) {
      delete process.env.PRIVATE_STORAGE_DIR;
    } else {
      process.env.PRIVATE_STORAGE_DIR = originalPrivateStorageEnv;
    }
    if (tempStorageDir) {
      await fs.rm(tempStorageDir, { recursive: true, force: true });
    }
    vi.restoreAllMocks();
  });

  it('enforces tutor isolation: tutor cannot view, edit, duplicate, or delete materials owned by another tutor', async () => {
    const {
      createMaterial,
      deleteMaterial,
      duplicateMaterial,
      getTutorMaterialDetail,
      listTutorMaterials,
      updateMaterial,
    } = await import('../services/material-service');

    const matA = await createMaterial(
      {
        title: 'IELTS Writing Task 1 Guide',
        materialType: 'DOCUMENT',
        subjectCode: 'ENGLISH',
        tags: ['writing', 'ielts'],
      },
      tutorA,
    );

    expect(matA.title).toBe('IELTS Writing Task 1 Guide');

    const listA = await listTutorMaterials(undefined, tutorA);
    expect(listA.items).toHaveLength(1);
    expect(listA.items[0].id).toBe(matA.id);

    const listB = await listTutorMaterials(undefined, tutorB);
    expect(listB.items).toHaveLength(0);

    const detailB = await getTutorMaterialDetail(matA.id, tutorB);
    expect(detailB).toBeNull();

    await expect(
      updateMaterial(matA.id, { title: 'Hacked Title' }, tutorB),
    ).rejects.toThrow('NOT_FOUND');

    await expect(duplicateMaterial(matA.id, tutorB)).rejects.toThrow('NOT_FOUND');
    await expect(deleteMaterial(matA.id, tutorB)).rejects.toThrow('NOT_FOUND');
  });

  it('supports duplicate material and toggle favorite while preserving metadata', async () => {
    const {
      createMaterial,
      duplicateMaterial,
      listTutorMaterials,
      toggleMaterialFavorite,
    } = await import('../services/material-service');

    const original = await createMaterial(
      {
        title: 'Phrasal Verbs Flashcard Deck',
        materialType: 'FLASHCARD_SET',
        subjectCode: 'ENGLISH',
        gradeLevel: 'GRADE_11',
        proficiencyLevel: 'INTERMEDIATE',
        tags: ['verbs', 'vocabulary'],
        isFavorite: true,
      },
      tutorA,
    );

    const duplicate = await duplicateMaterial(original.id, tutorA);
    expect(duplicate.id).not.toBe(original.id);
    expect(duplicate.title).toBe('Phrasal Verbs Flashcard Deck (Copy)');
    expect(duplicate.isFavorite).toBe(false);
    expect(duplicate.tags).toEqual(['verbs', 'vocabulary']);

    const toggled = await toggleMaterialFavorite(duplicate.id, tutorA);
    expect(toggled.isFavorite).toBe(true);

    const tutorList = await listTutorMaterials(undefined, tutorA);
    expect(tutorList.items).toHaveLength(2);
  });

  it('redacts StudentMaterialDetailDTO strictly (omits shares, shareCount, viewLogs, folderId, folderName) and blocks parent (03-017 BLOCKED)', async () => {
    const {
      createFolder,
      createMaterial,
      getStudentMaterialDetail,
      getTutorMaterialDetail,
      listStudentSharedMaterials,
      logMaterialView,
      shareMaterial,
    } = await import('../services/material-service');

    const folder = await createFolder({ name: 'Private Tutor Folder' }, tutorA);
    const mat = await createMaterial(
      {
        title: 'Confidential Listening Transcript',
        materialType: 'DOCUMENT',
        folderId: folder.id,
        fileUrl: '/api/v1/materials/temp/download',
        fileName: 'transcript.pdf',
        fileSize: 4096,
        mimeType: 'application/pdf',
        isFavorite: true,
      },
      tutorA,
    );

    await shareMaterial(
      {
        materialId: mat.id,
        targetType: 'CLASS',
        targetId: 'cls_ielts',
      },
      tutorA,
    );

    await logMaterialView(mat.id, studentUser);

    // Tutor detail contains shares, viewLogs, and folder metadata
    const tutorDetail = await getTutorMaterialDetail(mat.id, tutorA);
    expect(tutorDetail?.shares).toHaveLength(1);
    expect(tutorDetail?.viewLogs).toHaveLength(1);
    expect(tutorDetail?.folderId).toBe(folder.id);
    expect(tutorDetail?.folderName).toBe('Private Tutor Folder');

    // Student detail MUST NOT contain any tutor-private fields
    const studentDetail = await getStudentMaterialDetail(mat.id, studentUser);
    expect(studentDetail).not.toBeNull();
    expect(studentDetail?.id).toBe(mat.id);
    expect(studentDetail?.downloadUrl).toBe(`/api/v1/materials/${mat.id}/download`);
    expect(studentDetail?.previewUrl).toBe(
      `/api/v1/materials/${mat.id}/download?disposition=inline`,
    );

    const rawRecord = studentDetail as unknown as Record<string, unknown>;
    expect('shares' in rawRecord).toBe(false);
    expect('shareCount' in rawRecord).toBe(false);
    expect('viewLogs' in rawRecord).toBe(false);
    expect('viewCount' in rawRecord).toBe(false);
    expect('folderId' in rawRecord).toBe(false);
    expect('folderName' in rawRecord).toBe(false);
    expect('isFavorite' in rawRecord).toBe(false);

    // 03-017 BLOCKED: Parent-only actor without ParentLink is strictly denied
    await expect(listStudentSharedMaterials(undefined, parentOnlyUser)).rejects.toThrow(
      'FORBIDDEN',
    );
    await expect(getStudentMaterialDetail(mat.id, parentOnlyUser)).rejects.toThrow('FORBIDDEN');
  });

  it('verifies file signatures, rejects forged headers, >25MB payloads, unsupported MIME types, and path traversal', async () => {
    const { verifyUploadedFile } = await import('@/modules/files/server/file-verifier');
    const { LocalPrivateStorageProvider, sanitizeObjectKey } = await import(
      '@/modules/files/server/storage-provider'
    );
    const { FILE_UPLOAD_LIMITS } = await import('@/modules/files/contracts/file-contract');

    // 1. Valid PDF passes magic-byte check and returns SHA-256
    const validPdf = buildValidPdfBuffer('Unit 5 Grammar');
    const verified = verifyUploadedFile({
      buffer: validPdf,
      declaredMimeType: 'application/pdf',
      fileName: 'unit5.pdf',
    });
    expect(verified.detectedMimeType).toBe('application/pdf');
    expect(verified.sizeBytes).toBe(validPdf.byteLength);
    expect(verified.checksumSha256).toMatch(/^[a-f0-9]{64}$/);

    // 2. Forged signature: executable/HTML bytes claiming to be application/pdf
    const forgedExeAsPdf = Buffer.from('MZ\x90\x00<!DOCTYPE html><script>alert(1)</script>');
    expect(() =>
      verifyUploadedFile({
        buffer: forgedExeAsPdf,
        declaredMimeType: 'application/pdf',
        fileName: 'evil.pdf',
      }),
    ).toThrow('FILE_SIGNATURE_MISMATCH');

    // 3. Unsupported MIME type (e.g. text/html or application/x-msdownload)
    expect(() =>
      verifyUploadedFile({
        buffer: Buffer.from('<html></html>'),
        declaredMimeType: 'text/html',
        fileName: 'index.html',
      }),
    ).toThrow('UNSUPPORTED_FILE_TYPE');

    // 4. Oversized file (> 25 MB)
    const over25Mb = Buffer.alloc(FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES + 1, 0x25);
    expect(() =>
      verifyUploadedFile({
        buffer: over25Mb,
        declaredMimeType: 'application/pdf',
        fileName: 'huge.pdf',
      }),
    ).toThrow('FILE_TOO_LARGE');

    // 5. Path traversal rejected on private storage keys and public/ directory blocked
    expect(() => sanitizeObjectKey('../../etc/passwd')).toThrow('FORBIDDEN');
    expect(
      () => new LocalPrivateStorageProvider(path.resolve(process.cwd(), 'public', 'uploads')),
    ).toThrow(/must not point inside public/);
  });

  it('uploads via POST /api/v1/materials/upload and enforces GET download access, immediate 403 on share revocation and student removal', async () => {
    const { POST: uploadPost } = await import('@/app/api/v1/materials/upload/route');
    const { GET: downloadGet } = await import(
      '@/app/api/v1/materials/[materialId]/download/route'
    );
    const { revokeMaterialShare, shareMaterial } = await import('../services/material-service');

    const pdfBytes = buildValidPdfBuffer('Secret IELTS Reading Passage');
    const formData = new FormData();
    formData.append(
      'file',
      new File([new Uint8Array(pdfBytes)], 'reading_passage.pdf', {
        type: 'application/pdf',
      }),
    );
    formData.append('title', 'IELTS Reading Passage 1');
    formData.append('materialType', 'DOCUMENT');
    formData.append('subjectCode', 'ENGLISH');
    formData.append('tags', 'reading,ielts');

    // Tutor A uploads file with valid same-origin header
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };

    const uploadReq = new Request('http://localhost:3000/api/v1/materials/upload', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        host: 'localhost:3000',
      },
      body: formData,
    });

    const uploadRes = await uploadPost(uploadReq);
    expect(uploadRes.status).toBe(201);
    const uploadJson = await uploadRes.json();
    expect(uploadJson.success).toBe(true);
    const materialId: string = uploadJson.data.id;
    expect(uploadJson.data.attachmentId).toBeTruthy();
    expect(uploadJson.data.downloadUrl).toBe(`/api/v1/materials/${materialId}/download`);

    // Unenrolled Student 2 gets 403 before sharing
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: otherStudentUser,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };
    const deniedDownloadRes = await downloadGet(
      new Request(`http://localhost:3000/api/v1/materials/${materialId}/download`),
      { params: { materialId } },
    );
    expect(deniedDownloadRes.status).toBe(403);

    // Tutor A shares with cls_ielts (where studentUser is enrolled)
    const share = await shareMaterial(
      {
        materialId,
        targetType: 'CLASS',
        targetId: 'cls_ielts',
      },
      tutorA,
    );

    // Enrolled Student 1 downloads successfully with security headers
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: studentUser,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };

    const allowedDownloadRes = await downloadGet(
      new Request(`http://localhost:3000/api/v1/materials/${materialId}/download`),
      { params: { materialId } },
    );
    expect(allowedDownloadRes.status).toBe(200);
    expect(allowedDownloadRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(allowedDownloadRes.headers.get('Cache-Control')).toBe(
      'private, no-store, max-age=0',
    );
    expect(allowedDownloadRes.headers.get('Content-Disposition')).toContain('attachment;');
    const downloadedBuffer = Buffer.from(await allowedDownloadRes.arrayBuffer());
    expect(downloadedBuffer.equals(pdfBytes)).toBe(true);

    // Inline preview disposition works for PDF
    const inlinePreviewRes = await downloadGet(
      new Request(
        `http://localhost:3000/api/v1/materials/${materialId}/download?disposition=inline`,
      ),
      { params: { materialId } },
    );
    expect(inlinePreviewRes.status).toBe(200);
    expect(inlinePreviewRes.headers.get('Content-Disposition')).toContain('inline;');

    // Case 1: Tutor revokes share -> Student 1 immediately gets 403 on next download!
    await revokeMaterialShare(share.id, tutorA);

    const revokedDownloadRes = await downloadGet(
      new Request(`http://localhost:3000/api/v1/materials/${materialId}/download`),
      { params: { materialId } },
    );
    expect(revokedDownloadRes.status).toBe(403);

    // Re-share with cls_ielts, verify 200, then remove student from class -> immediate 403!
    await shareMaterial(
      {
        materialId,
        targetType: 'CLASS',
        targetId: 'cls_ielts',
      },
      tutorA,
    );

    const reAllowedRes = await downloadGet(
      new Request(`http://localhost:3000/api/v1/materials/${materialId}/download`),
      { params: { materialId } },
    );
    expect(reAllowedRes.status).toBe(200);

    // Case 2: Remove student from class (Enrollment.status = 'REMOVED') -> immediate 403!
    const enrollment = db.getState().enrollments.get('enr_01')!;
    enrollment.status = 'REMOVED';

    const removedStudentDownloadRes = await downloadGet(
      new Request(`http://localhost:3000/api/v1/materials/${materialId}/download`),
      { params: { materialId } },
    );
    expect(removedStudentDownloadRes.status).toBe(403);
  });

  it('rejects cross-origin POST mutations with HTTP 403 CSRF protection', async () => {
    const { POST: createMaterialPost } = await import('@/app/api/v1/materials/route');
    const { POST: createFolderPost } = await import('@/app/api/v1/materials/folders/route');

    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };

    // Cross-origin attacker site
    const crossOriginReq = new Request('http://localhost:3000/api/v1/materials', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil-attacker.example',
        host: 'localhost:3000',
      },
      body: JSON.stringify({
        title: 'CSRF Injected Material',
        materialType: 'DOCUMENT',
      }),
    });

    const csrfRes = await createMaterialPost(crossOriginReq);
    expect(csrfRes.status).toBe(403);
    const csrfJson = await csrfRes.json();
    expect(csrfJson).toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });

    // Missing Origin header on mutation also rejected with 403
    const missingOriginReq = new Request('http://localhost:3000/api/v1/materials/folders', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        host: 'localhost:3000',
      },
      body: JSON.stringify({ name: 'Forged Folder' }),
    });
    const missingOriginRes = await createFolderPost(missingOriginReq);
    expect(missingOriginRes.status).toBe(403);
  });

  it('enforces Tutor material ownership in LessonPlan attachedMaterialIds and Task 04 public bridge verifyTutorOwnedMaterials', async () => {
    const { createMaterial } = await import('../services/material-service');
    const { createLessonPlan, updateLessonPlan } = await import(
      '../services/teaching-tools-service'
    );
    const { verifyTutorOwnedMaterials } = await import('../public-api');

    const matTutorA = await createMaterial(
      {
        title: 'Tutor A Worksheet',
        materialType: 'WORKSHEET',
        subjectCode: 'ENGLISH',
      },
      tutorA,
    );

    const matTutorB = await createMaterial(
      {
        title: 'Tutor B Private Audio',
        materialType: 'AUDIO',
        subjectCode: 'ENGLISH',
      },
      tutorB,
    );

    // 1. LessonPlan rejects attaching Tutor B's material to Tutor A's plan
    await expect(
      createLessonPlan(
        {
          title: 'Speaking Plan With Foreign Material',
          objectives: ['Practice'],
          attachedMaterialIds: [matTutorA.id, matTutorB.id],
        },
        tutorA,
      ),
    ).rejects.toThrow('VALIDATION_ERROR');

    // Valid LessonPlan with Tutor A's own material succeeds
    const validPlan = await createLessonPlan(
      {
        classId: 'cls_ielts',
        title: 'IELTS Speaking Part 2 Strategies',
        topic: 'Memorable Journeys',
        subjectCode: 'ENGLISH',
        durationMinutes: 90,
        objectives: ['Master cue card structure'],
        timelineStages: [{ name: 'Warm-up', durationMinutes: 15, description: 'Rapid Q&A' }],
        attachedMaterialIds: [matTutorA.id],
      },
      tutorA,
    );
    expect(validPlan.attachedMaterialIds).toEqual([matTutorA.id]);
    expect(validPlan.topic).toBe('Memorable Journeys');

    // Updating LessonPlan with Tutor B's material also fails with VALIDATION_ERROR
    await expect(
      updateLessonPlan(
        validPlan.id,
        {
          attachedMaterialIds: [matTutorB.id],
        },
        tutorA,
      ),
    ).rejects.toThrow('VALIDATION_ERROR');

    // 2. Public bridge verifyTutorOwnedMaterials allows Tutor A's own material
    const verifiedBridgeDtos = await verifyTutorOwnedMaterials(tutorA.id, [matTutorA.id]);
    expect(verifiedBridgeDtos).toHaveLength(1);
    expect(verifiedBridgeDtos[0].id).toBe(matTutorA.id);
    expect(verifiedBridgeDtos[0].ownerTutorId).toBe(tutorA.id);

    // Public bridge blocks Tutor A from attaching Tutor B's material
    await expect(
      verifyTutorOwnedMaterials(tutorA.id, [matTutorA.id, matTutorB.id]),
    ).rejects.toThrow('FORBIDDEN');
  });

  it('creates flashcard sets with items and order indices', async () => {
    const { createFlashcardSet } = await import('../services/teaching-tools-service');

    const set = await createFlashcardSet(
      {
        title: 'Essential Phrasal Verbs',
        description: '20 most common phrasal verbs',
        cards: [
          {
            term: 'Give up',
            definition: 'To stop doing something',
            phonetic: '/ɡɪv ʌp/',
            example: 'He gave up smoking.',
          },
          {
            term: 'Look forward to',
            definition: 'To feel excited about something that is going to happen',
            phonetic: '/lʊk ˈfɔː.wəd tuː/',
            example: 'I look forward to hearing from you.',
          },
        ],
      },
      tutorA,
    );

    expect(set.id).toBeDefined();
    expect(set.cards).toHaveLength(2);
    expect(set.cards[0].term).toBe('Give up');
    expect(set.cards[1].orderIndex).toBe(1);
  });

  it('enforces user storage quotas (100MB/day, 500MB total) and blocks downloading unverified attachments', async () => {
    const { FILE_UPLOAD_LIMITS } = await import('@/modules/files/contracts/file-contract');
    const { downloadMaterialAttachment, uploadTutorMaterial } = await import(
      '../services/material-service'
    );

    // Seed an existing attachment near the 100MB daily upload quota
    db.getState().attachments.set('att_quota_seed', {
      id: 'att_quota_seed',
      uploadedById: tutorA.id,
      materialId: 'mat_quota_seed',
      objectKey: 'materials/usr_tutor_a/seed.pdf',
      fileName: 'seed.pdf',
      detectedMimeType: 'application/pdf',
      sizeBytes: FILE_UPLOAD_LIMITS.USER_DAILY_UPLOAD_QUOTA_BYTES - 10,
      checksumSha256: 'a'.repeat(64),
      status: 'VERIFIED',
      createdAt: new Date(),
    });

    const pdfBytes = buildValidPdfBuffer('Exceeds remaining 10 bytes of daily quota');
    await expect(
      uploadTutorMaterial(
        {
          fileBuffer: pdfBytes,
          fileName: 'over_quota.pdf',
          declaredMimeType: 'application/pdf',
          metadataInput: {
            title: 'Over Daily Quota',
            materialType: 'DOCUMENT',
          },
        },
        tutorA,
      ),
    ).rejects.toThrow('STORAGE_QUOTA_EXCEEDED');

    // Clear quota seed, upload a valid material, then mark attachment PENDING -> FILE_UNVERIFIED (403)
    db.getState().attachments.delete('att_quota_seed');
    const uploaded = await uploadTutorMaterial(
      {
        fileBuffer: pdfBytes,
        fileName: 'pending_scan.pdf',
        declaredMimeType: 'application/pdf',
        metadataInput: {
          title: 'Pending Scan Document',
          materialType: 'DOCUMENT',
        },
      },
      tutorA,
    );

    const createdAtt = Array.from(db.getState().attachments.values()).find(
      (a) => a.materialId === uploaded.id,
    )!;
    createdAtt.status = 'PENDING';

    await expect(downloadMaterialAttachment(uploaded.id, tutorA)).rejects.toThrow(
      'FILE_UNVERIFIED',
    );
  });
});
