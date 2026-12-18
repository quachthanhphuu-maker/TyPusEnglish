import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { AttachmentScanStatus } from '@/modules/files/contracts/file-contract';

vi.mock('server-only', () => ({}));

function createInMemoryAssessmentsDb() {
  let seq = 1000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();
  const materials = new Map<string, any>();
  const materialShares = new Map<string, any>();

  const attachments = new Map<string, any>();
  const uploadStagings = new Map<string, any>();
  const idempotencyRecords = new Map<string, any>();
  const auditEvents: any[] = [];

  const exams = new Map<string, any>();
  const examQuestions = new Map<string, any>();
  const questionOptions = new Map<string, any>();

  const assignments = new Map<string, any>();
  const assignmentVersions = new Map<string, any>();
  const assignmentTargets = new Map<string, any>();
  const assignmentExtensions = new Map<string, any>();
  const submissions = new Map<string, any>();
  const submissionAnswers = new Map<string, any>();

  const hydrateExam = (exam: any) => {
    const qs = Array.from(examQuestions.values())
      .filter((q) => q.examId === exam.id)
      .sort((a, b) => a.position - b.position)
      .map((q) => ({
        ...q,
        options: Array.from(questionOptions.values())
          .filter((o) => o.questionId === q.id)
          .sort((a, b) => a.position - b.position),
      }));
    return { ...exam, questions: qs };
  };

  const hydrateClass = (cls: any) => {
    if (!cls) return null;
    const ownerTutor = users.get(cls.ownerTutorId) ?? null;
    const enrs = Array.from(enrollments.values())
      .filter((e) => e.classId === cls.id && e.status === 'ACTIVE')
      .map((e) => ({
        ...e,
        studentProfile: profiles.get(e.studentProfileId) ?? null,
      }));
    return {
      ...cls,
      ownerTutor: ownerTutor
        ? { id: ownerTutor.id, name: ownerTutor.name, username: ownerTutor.username }
        : null,
      enrollments: enrs,
    };
  };

  const hydrateVersion = (ver: any) => {
    if (!ver) return null;
    return {
      ...ver,
      attachments: Array.from(attachments.values()).filter(
        (a) => a.assignmentVersionId === ver.id,
      ),
    };
  };

  const hydrateSubmission = (sub: any) => {
    if (!sub) return null;
    const enr = enrollments.get(sub.enrollmentId) ?? null;
    const asg = assignments.get(sub.assignmentId) ?? null;
    return {
      ...sub,
      assignment: asg
        ? {
            ...asg,
            class: classes.get(asg.classId) ?? null,
          }
        : null,
      version: assignmentVersions.get(sub.versionId) ?? null,
      enrollment: enr
        ? {
            ...enr,
            class: classes.get(enr.classId) ?? null,
            studentProfile: profiles.get(enr.studentProfileId) ?? null,
          }
        : null,
      studentProfile: profiles.get(sub.studentProfileId) ?? null,
      answers: Array.from(submissionAnswers.values()).filter(
        (ans) => ans.submissionId === sub.id,
      ),
      attachments: Array.from(attachments.values()).filter(
        (att) => att.submissionId === sub.id,
      ),
    };
  };

  const hydrateAssignmentFull = (asg: any) => {
    if (!asg) return null;
    const cls = hydrateClass(classes.get(asg.classId));
    const currentVersion = asg.currentVersionId
      ? hydrateVersion(assignmentVersions.get(asg.currentVersionId))
      : null;
    const versions = Array.from(assignmentVersions.values())
      .filter((v) => v.assignmentId === asg.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)
      .slice(0, 1);
    const targets = Array.from(assignmentTargets.values()).filter(
      (t) => t.assignmentId === asg.id,
    );
    const extensions = Array.from(assignmentExtensions.values())
      .filter((ext) => ext.assignmentId === asg.id)
      .map((ext) => ({
        ...ext,
        studentProfile: profiles.get(ext.studentProfileId) ?? null,
      }));
    const subs = Array.from(submissions.values())
      .filter((s) => s.assignmentId === asg.id)
      .sort((a, b) => b.attemptNumber - a.attemptNumber)
      .map(hydrateSubmission);

    return {
      ...asg,
      class: cls,
      currentVersion,
      versions,
      targets,
      extensions,
      submissions: subs,
    };
  };

  const prismaMock: any = {
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(prismaMock);
    },

    auditEvent: {
      async create({ data }: any) {
        const ev = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditEvents.push(ev);
        return ev;
      },
    },

    material: {
      async findMany({ where }: any) {
        return Array.from(materials.values())
          .filter((m) => {
            if (where?.id?.in && !where.id.in.includes(m.id)) return false;
            if (where?.ownerTutorId && m.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          })
          .map((m) => ({
            ...m,
            attachment:
              Array.from(attachments.values()).find((a) => a.materialId === m.id) ?? null,
            flashcardSet: null,
          }));
      },
    },

    materialShare: {
      async findFirst({ where }: any) {
        return (
          Array.from(materialShares.values()).find((s) => {
            if (where?.materialId && s.materialId !== where.materialId) return false;
            if (where?.targetType && s.targetType !== where.targetType) return false;
            if (where?.targetClassId !== undefined && s.targetClassId !== where.targetClassId) {
              return false;
            }
            if (
              where?.targetStudentProfileId !== undefined &&
              s.targetStudentProfileId !== where.targetStudentProfileId
            ) {
              return false;
            }
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            return true;
          }) ?? null
        );
      },
      async create({ data }: any) {
        const id = nextId('mshr');
        const row = {
          id,
          ...data,
          sharedAt: new Date(),
          revokedAt: null,
        };
        materialShares.set(id, row);
        return row;
      },
    },

    class: {
      async findFirst({ where }: any) {
        const found =
          Array.from(classes.values()).find((c) => {
            if (where?.id && c.id !== where.id) return false;
            if (where?.ownerTutorId && c.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return hydrateClass(found);
      },
    },

    enrollment: {
      async findMany({ where }: any) {
        return Array.from(enrollments.values())
          .filter((e) => {
            if (where?.status && e.status !== where.status) return false;
            const cls = classes.get(e.classId);
            const prof = profiles.get(e.studentProfileId);
            if (where?.class?.status && (!cls || cls.status !== where.class.status)) {
              return false;
            }
            if (where?.studentProfile) {
              if (!prof) return false;
              if (
                where.studentProfile.userId !== undefined &&
                prof.userId !== where.studentProfile.userId
              ) {
                return false;
              }
              if (
                where.studentProfile.status &&
                prof.status !== where.studentProfile.status
              ) {
                return false;
              }
            }
            return true;
          })
          .map((e) => {
            const cls = classes.get(e.classId);
            const tutor = cls ? users.get(cls.ownerTutorId) : null;
            return {
              ...e,
              class: cls
                ? {
                    ...cls,
                    ownerTutor: tutor
                      ? { id: tutor.id, name: tutor.name, username: tutor.username }
                      : null,
                  }
                : null,
              studentProfile: profiles.get(e.studentProfileId) ?? null,
            };
          });
      },
      async findFirst({ where }: any) {
        const list = await prismaMock.enrollment.findMany({ where });
        return (
          list.find((e: any) => {
            if (where?.classId && e.classId !== where.classId) return false;
            if (where?.studentProfileId && e.studentProfileId !== where.studentProfileId) {
              return false;
            }
            return true;
          }) ?? null
        );
      },
    },

    attachment: {
      async findMany({ where }: any) {
        return Array.from(attachments.values()).filter((a) => {
          if (where?.uploadedById && a.uploadedById !== where.uploadedById) return false;
          if (where?.id?.in && !where.id.in.includes(a.id)) return false;
          return true;
        });
      },
      async findUnique({ where }: any) {
        const att = attachments.get(where.id);
        if (!att) return null;
        const ver = att.assignmentVersionId
          ? assignmentVersions.get(att.assignmentVersionId) ?? null
          : null;
        const verAsg = ver ? assignments.get(ver.assignmentId) ?? null : null;
        const sub = att.submissionId ? hydrateSubmission(submissions.get(att.submissionId)) : null;

        return {
          ...att,
          assignmentVersion: ver
            ? {
                ...ver,
                assignment: verAsg
                  ? {
                      ...verAsg,
                      targets: Array.from(assignmentTargets.values()).filter(
                        (t) => t.assignmentId === verAsg.id,
                      ),
                      class: classes.get(verAsg.classId) ?? null,
                    }
                  : null,
              }
            : null,
          submission: sub,
        };
      },
      async create({ data }: any) {
        // Enforce single-owner invariant in mock DB just like PostgreSQL CHECK!
        const nonNullCount = [
          data.materialId,
          data.assignmentVersionId,
          data.submissionId,
        ].filter((v) => v !== null && v !== undefined).length;
        if (nonNullCount !== 1) {
          throw new Error('CHECK violation: attachments_owner_scope_check (num_nonnulls != 1)');
        }
        const id = data.id ?? nextId('att');
        const row = {
          id,
          uploadedById: data.uploadedById,
          materialId: data.materialId ?? null,
          assignmentVersionId: data.assignmentVersionId ?? null,
          submissionId: data.submissionId ?? null,
          objectKey: data.objectKey,
          fileName: data.fileName,
          detectedMimeType: data.detectedMimeType,
          sizeBytes: data.sizeBytes,
          checksumSha256: data.checksumSha256,
          status: (data.status ?? 'VERIFIED') as AttachmentScanStatus,
          createdAt: data.createdAt ?? new Date(),
        };
        attachments.set(id, row);
        return row;
      },
    },

    assessmentUploadStaging: {
      async findMany({ where }: any) {
        return Array.from(uploadStagings.values()).filter((s) => {
          if (where?.uploadedById && s.uploadedById !== where.uploadedById) return false;
          if (where?.id?.in && !where.id.in.includes(s.id)) return false;
          return true;
        });
      },
      async findUnique({ where }: any) {
        return uploadStagings.get(where.id) ?? null;
      },
      async create({ data }: any) {
        const id = nextId('stg');
        const row = {
          id,
          ...data,
          createdAt: new Date(),
        };
        uploadStagings.set(id, row);
        return row;
      },
      async delete({ where }: any) {
        const row = uploadStagings.get(where.id);
        uploadStagings.delete(where.id);
        return row;
      },
    },

    idempotencyRecord: {
      async findUnique({ where }: any) {
        const comp = where?.actorUserId_operation_idempotencyKey;
        if (!comp) return null;
        const key = `${comp.actorUserId}::${comp.operation}::${comp.idempotencyKey}`;
        return idempotencyRecords.get(key) ?? null;
      },
      async create({ data }: any) {
        const key = `${data.actorUserId}::${data.operation}::${data.idempotencyKey}`;
        if (idempotencyRecords.has(key)) {
          const err: any = new Error('Unique constraint failed');
          err.code = 'P2002';
          err.meta = { target: ['actor_user_id', 'operation', 'idempotency_key'] };
          throw err;
        }
        const row = {
          id: nextId('idem'),
          ...data,
          createdAt: new Date(),
        };
        idempotencyRecords.set(key, row);
        return row;
      },
    },

    exam: {
      async findMany({ where, take }: any) {
        let rows = Array.from(exams.values()).filter((ex) => {
          if (where?.ownerTutorId && ex.ownerTutorId !== where.ownerTutorId) return false;
          if (where?.status && ex.status !== where.status) return false;
          if (where?.subjectCode && ex.subjectCode !== where.subjectCode) return false;
          if (where?.proficiencyLevel && ex.proficiencyLevel !== where.proficiencyLevel) {
            return false;
          }
          return true;
        });
        if (take) rows = rows.slice(0, take);
        return rows.map(hydrateExam);
      },
      async findFirst({ where }: any) {
        const found =
          Array.from(exams.values()).find((ex) => {
            if (where?.id && ex.id !== where.id) return false;
            if (where?.ownerTutorId && ex.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return found ? hydrateExam(found) : null;
      },
      async create({ data }: any) {
        const id = nextId('exm');
        const now = new Date();
        const exam = {
          id,
          ownerTutorId: data.ownerTutorId,
          title: data.title,
          description: data.description ?? null,
          subjectCode: data.subjectCode ?? 'ENGLISH',
          gradeLevel: data.gradeLevel ?? 'ALL',
          proficiencyLevel: data.proficiencyLevel ?? 'UNSPECIFIED',
          tags: data.tags ?? [],
          status: data.status ?? 'ACTIVE',
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        exams.set(id, exam);

        for (const qInput of data.questions?.create ?? []) {
          const qId = nextId('eq');
          examQuestions.set(qId, {
            id: qId,
            examId: id,
            position: qInput.position,
            questionType: qInput.questionType,
            prompt: qInput.prompt,
            points: qInput.points,
            explanation: qInput.explanation ?? null,
            rubric: qInput.rubric ?? null,
            metadata: qInput.metadata ?? null,
            createdAt: now,
            updatedAt: now,
          });
          for (const optInput of qInput.options?.create ?? []) {
            const optId = nextId('eopt');
            questionOptions.set(optId, {
              id: optId,
              questionId: qId,
              position: optInput.position,
              text: optInput.text,
              imageUrl: optInput.imageUrl ?? null,
              isCorrect: Boolean(optInput.isCorrect),
            });
          }
        }

        return hydrateExam(exam);
      },
      async update({ where, data }: any) {
        const exam = exams.get(where.id);
        if (!exam) throw new Error('Exam not found');
        if (data.title !== undefined) exam.title = data.title;
        if (data.description !== undefined) exam.description = data.description;
        if (data.subjectCode !== undefined) exam.subjectCode = data.subjectCode;
        if (data.gradeLevel !== undefined) exam.gradeLevel = data.gradeLevel;
        if (data.proficiencyLevel !== undefined) exam.proficiencyLevel = data.proficiencyLevel;
        if (data.tags !== undefined) exam.tags = data.tags;
        if (data.status !== undefined) exam.status = data.status;
        if (data.archivedAt !== undefined) exam.archivedAt = data.archivedAt;
        exam.updatedAt = new Date();

        if (data.questions?.create) {
          for (const qInput of data.questions.create) {
            const qId = nextId('eq');
            examQuestions.set(qId, {
              id: qId,
              examId: exam.id,
              position: qInput.position,
              questionType: qInput.questionType,
              prompt: qInput.prompt,
              points: qInput.points,
              explanation: qInput.explanation ?? null,
              rubric: qInput.rubric ?? null,
              metadata: qInput.metadata ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            for (const optInput of qInput.options?.create ?? []) {
              const optId = nextId('eopt');
              questionOptions.set(optId, {
                id: optId,
                questionId: qId,
                position: optInput.position,
                text: optInput.text,
                imageUrl: optInput.imageUrl ?? null,
                isCorrect: Boolean(optInput.isCorrect),
              });
            }
          }
        }

        return hydrateExam(exam);
      },
    },

    examQuestion: {
      async deleteMany({ where }: any) {
        for (const [qId, q] of Array.from(examQuestions.entries())) {
          if (q.examId === where.examId) {
            examQuestions.delete(qId);
            for (const [optId, opt] of Array.from(questionOptions.entries())) {
              if (opt.questionId === qId) {
                questionOptions.delete(optId);
              }
            }
          }
        }
      },
    },

    assignment: {
      async findMany({ where }: any) {
        return Array.from(assignments.values())
          .filter((asg) => {
            if (where?.id && asg.id !== where.id) return false;
            if (where?.ownerTutorId && asg.ownerTutorId !== where.ownerTutorId) return false;
            if (typeof where?.classId === 'string' && asg.classId !== where.classId) return false;
            if (where?.classId?.in && !where.classId.in.includes(asg.classId)) return false;
            if (typeof where?.status === 'string' && asg.status !== where.status) return false;
            if (where?.status?.not && asg.status === where.status.not) return false;
            if (where?.scheduledPublishAt?.lte) {
              if (!asg.scheduledPublishAt || !(asg.scheduledPublishAt <= where.scheduledPublishAt.lte)) {
                return false;
              }
            }
            return true;
          })
          .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
          .map(hydrateAssignmentFull);
      },
      async findFirst({ where }: any) {
        const found =
          Array.from(assignments.values()).find((asg) => {
            if (where?.id && asg.id !== where.id) return false;
            if (where?.ownerTutorId && asg.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return hydrateAssignmentFull(found);
      },
      async create({ data }: any) {
        const id = nextId('asg');
        const now = new Date();
        const row = {
          id,
          ownerTutorId: data.ownerTutorId,
          classId: data.classId,
          sourceExamId: data.sourceExamId ?? null,
          currentVersionId: null,
          title: data.title,
          instructions: data.instructions ?? null,
          subjectCode: data.subjectCode ?? 'ENGLISH',
          status: data.status ?? 'DRAFT',
          targetScope: data.targetScope ?? 'CLASS',
          openAt: data.openAt ?? null,
          dueAt: data.dueAt,
          scheduledPublishAt: data.scheduledPublishAt ?? null,
          publishedAt: data.publishedAt ?? null,
          latePolicy: data.latePolicy ?? 'ALLOW_LATE',
          allowResubmission: Boolean(data.allowResubmission),
          maxPointsOverride: data.maxPointsOverride ?? null,
          draftQuestions: data.draftQuestions ?? [],
          draftAttachmentIds: data.draftAttachmentIds ?? [],
          draftMaterialIds: data.draftMaterialIds ?? [],
          gradesPublishedAt: null,
          publishAnswerKey: false,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        assignments.set(id, row);

        for (const t of data.targets?.create ?? []) {
          const tId = nextId('atgt');
          assignmentTargets.set(tId, {
            id: tId,
            assignmentId: id,
            studentProfileId: t.studentProfileId,
            createdAt: now,
          });
        }

        return row;
      },
      async update({ where, data }: any) {
        const asg = assignments.get(where.id);
        if (!asg) throw new Error('Assignment not found');
        Object.assign(asg, {
          ...Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined),
          ),
          updatedAt: new Date(),
        });
        return asg;
      },
    },

    assignmentVersion: {
      async create({ data }: any) {
        const id = nextId('ver');
        const row = {
          id,
          assignmentId: data.assignmentId,
          versionNumber: data.versionNumber,
          title: data.title,
          instructions: data.instructions ?? null,
          questionsSnapshot: structuredClone(data.questionsSnapshot),
          attachedMaterialSnapshots: structuredClone(data.attachedMaterialSnapshots),
          totalPoints: data.totalPoints,
          publishedAt: data.publishedAt ?? new Date(),
        };
        assignmentVersions.set(id, row);
        return row;
      },
    },

    assignmentTarget: {
      async deleteMany({ where }: any) {
        for (const [id, row] of Array.from(assignmentTargets.entries())) {
          if (row.assignmentId === where.assignmentId) {
            assignmentTargets.delete(id);
          }
        }
      },
      async createMany({ data }: any) {
        for (const item of data) {
          const id = nextId('atgt');
          assignmentTargets.set(id, {
            id,
            assignmentId: item.assignmentId,
            studentProfileId: item.studentProfileId,
            createdAt: new Date(),
          });
        }
      },
    },

    assignmentExtension: {
      async upsert({ where, create, update }: any) {
        const comp = where.assignmentId_studentProfileId;
        const existing = Array.from(assignmentExtensions.values()).find(
          (e) =>
            e.assignmentId === comp.assignmentId &&
            e.studentProfileId === comp.studentProfileId,
        );
        if (existing) {
          existing.extendedDueAt = update.extendedDueAt;
          existing.reason = update.reason;
          existing.grantedById = update.grantedById;
          existing.updatedAt = new Date();
          return {
            ...existing,
            studentProfile: profiles.get(existing.studentProfileId) ?? null,
          };
        }
        const id = nextId('aext');
        const row = {
          id,
          ...create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        assignmentExtensions.set(id, row);
        return {
          ...row,
          studentProfile: profiles.get(row.studentProfileId) ?? null,
        };
      },
    },

    submission: {
      async findUnique({ where }: any) {
        return hydrateSubmission(submissions.get(where.id) ?? null);
      },
      async findMany({ where }: any) {
        return Array.from(submissions.values())
          .filter((sub) => {
            if (where?.assignmentId && sub.assignmentId !== where.assignmentId) return false;
            if (where?.enrollmentId && sub.enrollmentId !== where.enrollmentId) return false;
            if (where?.isLatest !== undefined && sub.isLatest !== where.isLatest) return false;
            if (where?.gradingStatus?.in && !where.gradingStatus.in.includes(sub.gradingStatus)) {
              return false;
            }
            if (where?.gradePublishedAt?.not === null && sub.gradePublishedAt === null) {
              return false;
            }
            if (where?.totalScore?.not === null && sub.totalScore === null) {
              return false;
            }
            if (where?.assignment) {
              const asg = assignments.get(sub.assignmentId);
              if (!asg) return false;
              if (where.assignment.ownerTutorId && asg.ownerTutorId !== where.assignment.ownerTutorId) {
                return false;
              }
              if (where.assignment.status && asg.status !== where.assignment.status) {
                return false;
              }
              if (
                where.assignment.gradesPublishedAt?.not === null &&
                asg.gradesPublishedAt === null
              ) {
                return false;
              }
            }
            if (where?.enrollment) {
              const enr = enrollments.get(sub.enrollmentId);
              if (!enr) return false;
              if (where.enrollment.status && enr.status !== where.enrollment.status) return false;
              const cls = classes.get(enr.classId);
              if (where.enrollment.class?.status && (!cls || cls.status !== where.enrollment.class.status)) {
                return false;
              }
              const prof = profiles.get(enr.studentProfileId);
              if (where.enrollment.studentProfile) {
                if (!prof) return false;
                if (
                  where.enrollment.studentProfile.userId &&
                  prof.userId !== where.enrollment.studentProfile.userId
                ) {
                  return false;
                }
                if (
                  where.enrollment.studentProfile.status &&
                  prof.status !== where.enrollment.studentProfile.status
                ) {
                  return false;
                }
              }
            }
            return true;
          })
          .sort((a, b) => b.attemptNumber - a.attemptNumber)
          .map(hydrateSubmission);
      },
      async updateMany({ where, data }: any) {
        let count = 0;
        for (const sub of Array.from(submissions.values())) {
          if (where?.id?.in && !where.id.in.includes(sub.id)) continue;
          if (where?.assignmentId && sub.assignmentId !== where.assignmentId) continue;
          if (where?.enrollmentId && sub.enrollmentId !== where.enrollmentId) continue;
          if (where?.isLatest !== undefined && sub.isLatest !== where.isLatest) continue;

          Object.assign(sub, data, { updatedAt: new Date() });
          count += 1;
        }
        return { count };
      },
      async create({ data }: any) {
        const id = nextId('sub');
        const now = new Date();
        const row = {
          id,
          assignmentId: data.assignmentId,
          versionId: data.versionId,
          enrollmentId: data.enrollmentId,
          studentProfileId: data.studentProfileId,
          attemptNumber: data.attemptNumber,
          isLatest: Boolean(data.isLatest),
          source: data.source,
          enteredByUserId: data.enteredByUserId,
          timingStatus: data.timingStatus,
          gradingStatus: data.gradingStatus,
          submittedAt: data.submittedAt ?? now,
          submissionNote: data.submissionNote ?? null,
          totalScore: data.totalScore ?? null,
          maxPoints: data.maxPoints,
          overallFeedback: data.overallFeedback ?? null,
          gradedAt: data.gradedAt ?? null,
          gradedById: data.gradedById ?? null,
          gradePublishedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        submissions.set(id, row);

        for (const ansInput of data.answers?.create ?? []) {
          const ansId = nextId('sans');
          submissionAnswers.set(ansId, {
            id: ansId,
            submissionId: id,
            questionId: ansInput.questionId,
            answerPayload: structuredClone(ansInput.answerPayload),
            isCorrect: ansInput.isCorrect ?? null,
            autoGraded: Boolean(ansInput.autoGraded),
            awardedScore: ansInput.awardedScore ?? null,
            maxPoints: ansInput.maxPoints,
            feedback: ansInput.feedback ?? null,
            createdAt: now,
            updatedAt: now,
          });
        }

        return hydrateSubmission(row);
      },
      async update({ where, data }: any) {
        const sub = submissions.get(where.id);
        if (!sub) throw new Error('Submission not found');
        Object.assign(sub, {
          ...Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined),
          ),
          updatedAt: new Date(),
        });
        return hydrateSubmission(sub);
      },
    },

    submissionAnswer: {
      async findMany({ where }: any) {
        return Array.from(submissionAnswers.values()).filter(
          (a) => a.submissionId === where.submissionId,
        );
      },
      async update({ where, data }: any) {
        const ans = submissionAnswers.get(where.id);
        if (!ans) throw new Error('SubmissionAnswer not found');
        Object.assign(ans, {
          ...Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined),
          ),
          updatedAt: new Date(),
        });
        return ans;
      },
      async create({ data }: any) {
        const id = nextId('sans');
        const row = {
          id,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        submissionAnswers.set(id, row);
        return row;
      },
    },
  };

  return {
    prismaMock,
    getState: () => ({
      users,
      classes,
      profiles,
      enrollments,
      materials,
      materialShares,
      attachments,
      uploadStagings,
      idempotencyRecords,
      auditEvents,
      exams,
      assignments,
      assignmentVersions,
      submissions,
      submissionAnswers,
    }),
  };
}

let db: ReturnType<typeof createInMemoryAssessmentsDb>;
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

function buildValidPdfBuffer(label = 'Assignment Sheet'): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n(${label})\nendobj\n%%EOF\n`, 'utf8');
}

describe('Module 04 — Assessments, Question Bank, Auto-Grading, Submissions & Redaction', () => {
  const tutorA: UserDTO = {
    id: 'usr_tutor_a',
    email: 'tutor.a@example.test',
    name: 'Tutor Alpha',
    username: 'tutora',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const tutorB: UserDTO = {
    id: 'usr_tutor_b',
    email: 'tutor.b@example.test',
    name: 'Tutor Beta',
    username: 'tutorb',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const student1: UserDTO = {
    id: 'usr_student_1',
    email: 'student1@example.test',
    name: 'Minh Anh',
    username: 'student1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const student2: UserDTO = {
    id: 'usr_student_2',
    email: 'student2@example.test',
    name: 'Hoàng Nam',
    username: 'student2',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const outsiderStudent: UserDTO = {
    id: 'usr_student_outsider',
    email: 'outsider@example.test',
    name: 'Outsider',
    username: 'outsider',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const parentOnlyUser: UserDTO = {
    id: 'usr_parent_1',
    email: 'parent@example.test',
    name: 'Parent User',
    username: 'parent1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['parent'],
    activeWorkspace: 'parent',
  };

  beforeEach(async () => {
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'typus-assessments-storage-'));
    process.env.PRIVATE_STORAGE_DIR = tempStorageDir;

    db = createInMemoryAssessmentsDb();
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
    };

    const state = db.getState();
    for (const u of [tutorA, tutorB, student1, student2, outsiderStudent, parentOnlyUser]) {
      state.users.set(u.id, { id: u.id, name: u.name, username: u.username, email: u.email });
    }

    state.classes.set('cls_a1', {
      id: 'cls_a1',
      ownerTutorId: tutorA.id,
      name: 'IELTS Intensive 7.0',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });

    // Student 1: has account
    state.profiles.set('prof_s1', {
      id: 'prof_s1',
      ownerTutorId: tutorA.id,
      userId: student1.id,
      fullName: 'Minh Anh',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_s1', {
      id: 'enr_s1',
      classId: 'cls_a1',
      studentProfileId: 'prof_s1',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });

    // Student 2: has account (same class)
    state.profiles.set('prof_s2', {
      id: 'prof_s2',
      ownerTutorId: tutorA.id,
      userId: student2.id,
      fullName: 'Hoàng Nam',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_s2', {
      id: 'enr_s2',
      classId: 'cls_a1',
      studentProfileId: 'prof_s2',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });

    // Manual Student 3: NO account (userId: null) for 04-032 offline grading
    state.profiles.set('prof_manual_s3', {
      id: 'prof_manual_s3',
      ownerTutorId: tutorA.id,
      userId: null,
      fullName: 'Gia Bảo (Chưa có tài khoản)',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_s3', {
      id: 'enr_s3',
      classId: 'cls_a1',
      studentProfileId: 'prof_manual_s3',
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

  it('1. auto-grades all objective question types accurately and preserves null !== 0 for WRITING/SPEAKING', async () => {
    const { autoGradeSubmission, deriveMatchingChoiceId } = await import('../lib/auto-grader');
    const typeQuestions = [
      {
        id: 'q_mcq_1',
        position: 0,
        questionType: 'MCQ_SINGLE' as const,
        prompt: 'Single choice',
        points: 10,
        explanation: null,
        rubric: null,
        options: [
          { id: 'o1', position: 0, text: 'Correct', isCorrect: true },
          { id: 'o2', position: 1, text: 'Wrong', isCorrect: false },
        ],
        metadata: {},
      },
      {
        id: 'q_mcq_m',
        position: 1,
        questionType: 'MCQ_MULTIPLE' as const,
        prompt: 'Multiple choice',
        points: 10,
        explanation: null,
        rubric: null,
        options: [
          { id: 'm1', position: 0, text: 'A', isCorrect: true },
          { id: 'm2', position: 1, text: 'B', isCorrect: true },
          { id: 'm3', position: 2, text: 'C', isCorrect: false },
        ],
        metadata: {},
      },
      {
        id: 'q_fill',
        position: 2,
        questionType: 'FILL_BLANK' as const,
        prompt: 'Fill blanks',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: {
          blanks: [
            { slotId: 'b1', acceptedAnswers: ['went', 'walked'], caseSensitive: false },
            { slotId: 'b2', acceptedAnswers: ['London'], caseSensitive: true },
          ],
        },
      },
      {
        id: 'q_match',
        position: 3,
        questionType: 'MATCHING' as const,
        prompt: 'Match vocab',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: {
          matchingPairs: [
            { pairId: 'p1', leftText: 'Ubiquitous', rightText: 'Everywhere' },
            { pairId: 'p2', leftText: 'Ephemeral', rightText: 'Short-lived' },
          ],
        },
      },
      {
        id: 'q_order',
        position: 4,
        questionType: 'ORDERING' as const,
        prompt: 'Order words',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: {
          orderedTokens: ['She', 'has', 'been', 'studying'],
        },
      },
      {
        id: 'q_tf',
        position: 5,
        questionType: 'TRUE_FALSE' as const,
        prompt: 'Water boils at 100C',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: { correctBoolean: true },
      },
      {
        id: 'q_read',
        position: 6,
        questionType: 'READING_COMPREHENSION' as const,
        prompt: 'Read passage',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: {
          passageText: 'Passage body...',
          readingSubItems: [
            {
              subId: 's1',
              prompt: 'Main idea?',
              points: 5,
              options: [
                { id: 'rs1_a', text: 'Yes', isCorrect: true },
                { id: 'rs1_b', text: 'No', isCorrect: false },
              ],
            },
            {
              subId: 's2',
              prompt: 'Tone?',
              points: 5,
              options: [
                { id: 'rs2_a', text: 'Neutral', isCorrect: true },
                { id: 'rs2_b', text: 'Angry', isCorrect: false },
              ],
            },
          ],
        },
      },
      {
        id: 'q_flash',
        position: 7,
        questionType: 'FLASHCARD' as const,
        prompt: 'Review cards',
        points: 10,
        explanation: null,
        rubric: null,
        options: [],
        metadata: {
          flashcardItems: [
            { id: 'fc1', term: 'Resilient', definition: 'Strong', orderIndex: 0 },
            { id: 'fc2', term: 'Meticulous', definition: 'Careful', orderIndex: 1 },
          ],
        },
      },
    ];

    // Pure objective exam: all correct except 1 of 2 blanks (5/10) and 1 of 2 matching pairs (5/10) -> 70/80
    const objectiveSummary = autoGradeSubmission(
      typeQuestions,
      [
        { questionId: 'q_mcq_1', selectedOptionIds: ['o1'] },
        { questionId: 'q_mcq_m', selectedOptionIds: ['m2', 'm1'] },
        { questionId: 'q_fill', blankAnswers: { b1: 'WENT', b2: 'london' } }, // b2 is case-sensitive ('London'), so 1/2 = 5 pts
        {
          questionId: 'q_match',
          matchingAnswers: {
            p1: deriveMatchingChoiceId('q_match', 'p1'),
            p2: 'wrong_choice',
          },
        }, // 1/2 = 5 pts
        { questionId: 'q_order', orderedTokens: ['She', 'has', 'been', 'studying'] },
        { questionId: 'q_tf', booleanAnswer: true },
        { questionId: 'q_read', readingSubAnswers: { s1: 'rs1_a', s2: 'rs2_a' } },
        { questionId: 'q_flash', flashcardCompletedIds: ['fc1', 'fc2'] },
      ],
      80,
    );

    expect(objectiveSummary.gradingStatus).toBe('AUTO_GRADED');
    expect(objectiveSummary.totalScore).toBe(70);

    // Pure objective exam with ALL wrong answers -> explicit 0 (NOT null!)
    const allWrongSummary = autoGradeSubmission(typeQuestions, [], 80);
    expect(allWrongSummary.gradingStatus).toBe('AUTO_GRADED');
    expect(allWrongSummary.totalScore).toBe(0);

    // Mixed objective + WRITING + SPEAKING -> PARTIALLY_GRADED, totalScore = null, manual awardedScore = null
    const mixedSummary = autoGradeSubmission(
      [
        ...typeQuestions.slice(0, 1),
        {
          id: 'q_write',
          position: 8,
          questionType: 'WRITING',
          prompt: 'Write essay',
          points: 20,
          explanation: null,
          rubric: 'Task response',
          options: [],
          metadata: {},
        },
        {
          id: 'q_speak',
          position: 9,
          questionType: 'SPEAKING',
          prompt: 'Record 2 min monologue',
          points: 20,
          explanation: null,
          rubric: 'Fluency',
          options: [],
          metadata: { maxRecordingSeconds: 120 },
        },
      ],
      [
        { questionId: 'q_mcq_1', selectedOptionIds: ['o1'] },
        { questionId: 'q_write', writtenText: 'My essay draft...' },
      ],
      50,
    );

    expect(mixedSummary.gradingStatus).toBe('PARTIALLY_GRADED');
    expect(mixedSummary.totalScore).toBeNull();
    const writeRes = mixedSummary.questionResults.find((r) => r.questionId === 'q_write')!;
    const speakRes = mixedSummary.questionResults.find((r) => r.questionId === 'q_speak')!;
    expect(writeRes.autoGraded).toBe(false);
    expect(writeRes.awardedScore).toBeNull();
    expect(speakRes.autoGraded).toBe(false);
    expect(speakRes.awardedScore).toBeNull();
  });

  it('2. freezes immutable AssignmentVersion snapshot on publish even when source Exam is later edited or archived (EXM-01)', async () => {
    const { archiveTutorExam, createTutorExam, updateTutorExam } = await import(
      '../services/exam-service'
    );
    const { createTutorAssignment, getStudentAssignmentDetail, getTutorAssignmentDetail } =
      await import('../services/assignment-service');

    const exam = await createTutorExam(
      {
        title: 'Original Vocabulary Quiz',
        questions: [
          {
            questionType: 'MCQ_SINGLE',
            prompt: 'Original Question V1?',
            points: 15,
            explanation: 'Original explanation',
            options: [
              { text: 'Answer A', isCorrect: true },
              { text: 'Answer B', isCorrect: false },
            ],
          },
        ],
      },
      tutorA,
    );

    const publishedAsg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Week 1 Quiz',
        sourceExamId: exam.id,
        dueAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        publishNow: true,
      },
      tutorA,
    );

    expect(publishedAsg.status).toBe('PUBLISHED');
    expect(publishedAsg.totalPoints).toBe(15);
    expect(publishedAsg.questions[0]?.prompt).toBe('Original Question V1?');

    // Tutor edits the source Exam completely (new prompt, 50 points) and then archives it
    await updateTutorExam(
      exam.id,
      {
        title: 'Mutated Exam V2',
        questions: [
          {
            questionType: 'MCQ_SINGLE',
            prompt: 'Mutated Question V2?',
            points: 50,
            options: [
              { text: 'New X', isCorrect: false },
              { text: 'New Y', isCorrect: true },
            ],
          },
        ],
      },
      tutorA,
    );

    await archiveTutorExam(exam.id, tutorA);

    // Archived Exam blocks further edits
    await expect(
      updateTutorExam(exam.id, { title: 'Should Fail' }, tutorA),
    ).rejects.toThrow('EXAM_ARCHIVED');

    // Existing published assignment retains exact V1 snapshot!
    const tutorViewAfterEdit = await getTutorAssignmentDetail(publishedAsg.id, tutorA);
    expect(tutorViewAfterEdit?.totalPoints).toBe(15);
    expect(tutorViewAfterEdit?.questions[0]?.prompt).toBe('Original Question V1?');

    const studentViewAfterEdit = await getStudentAssignmentDetail(publishedAsg.id, student1);
    expect(studentViewAfterEdit?.totalPoints).toBe(15);
    expect(studentViewAfterEdit?.questions[0]?.prompt).toBe('Original Question V1?');
  });

  it('3. enforces strict Student Redaction Gate before grade publication and reveals scores/answer keys only per publishAnswerKey', async () => {
    const {
      createTutorAssignment,
      getStudentAssignmentDetail,
      publishAssignmentGrades,
    } = await import('../services/assignment-service');
    const { submitStudentWork } = await import('../services/submission-service');

    const assignment = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Redaction Security Exam',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        publishNow: true,
        customQuestions: [
          {
            questionType: 'MCQ_SINGLE',
            prompt: 'Which word means "brief"?',
            points: 10,
            explanation: 'Concise means brief and clear.',
            rubric: 'Secret tutor note',
            options: [
              { text: 'Concise', isCorrect: true },
              { text: 'Verbose', isCorrect: false },
            ],
          },
          {
            questionType: 'FILL_BLANK',
            prompt: 'Fill blank',
            points: 10,
            metadata: {
              blanks: [{ slotId: 'slot_1', acceptedAnswers: ['secret_answer'] }],
            },
          },
          {
            questionType: 'MATCHING',
            prompt: 'Match pairs',
            points: 10,
            metadata: {
              matchingPairs: [
                { pairId: 'pair_secret_1', leftText: 'Fast', rightText: 'Quick' },
                { pairId: 'pair_secret_2', leftText: 'Calm', rightText: 'Peaceful' },
              ],
            },
          },
          {
            questionType: 'ORDERING',
            prompt: 'Arrange words',
            points: 10,
            metadata: {
              orderedTokens: ['I', 'love', 'learning', 'English'],
            },
          },
          {
            questionType: 'TRUE_FALSE',
            prompt: 'True or false?',
            points: 10,
            metadata: { correctBoolean: false },
          },
        ],
      },
      tutorA,
    );

    const preSubmitStudentView = await getStudentAssignmentDetail(assignment.id, student1);
    expect(preSubmitStudentView).not.toBeNull();
    expect(preSubmitStudentView?.revealedQuestions).toBeNull();

    // Serialize student view to JSON and verify ZERO secret keys or secret values leak!
    const serializedPreSubmit = JSON.stringify(preSubmitStudentView);
    expect(serializedPreSubmit).not.toContain('"isCorrect":true');
    expect(serializedPreSubmit).not.toContain('"isCorrect":false');
    expect(serializedPreSubmit).not.toContain('secret_answer');
    expect(serializedPreSubmit).not.toContain('Concise means brief');
    expect(serializedPreSubmit).not.toContain('Secret tutor note');
    expect(serializedPreSubmit).not.toContain('matchingPairs');
    expect(serializedPreSubmit).not.toContain('orderedTokens');
    expect(serializedPreSubmit).not.toContain('correctBoolean');

    // Student 1 submits work (gets auto-graded internally on server)
    const correctOptId = assignment.questions[0]!.options[0]!.id;
    const afterSubmitView = await submitStudentWork(
      assignment.id,
      {
        idempotencyKey: 'idem_redaction_s1_01',
        answers: [{ questionId: assignment.questions[0]!.id, selectedOptionIds: [correctOptId] }],
      },
      student1,
    );

    // BEFORE publishAssignmentGrades: score, per-question awardedScore/isCorrect, and revealedQuestions MUST STILL BE NULL!
    expect(afterSubmitView.publishedScore).toBeNull();
    expect(afterSubmitView.latestSubmission?.publishedScore).toBeNull();
    expect(afterSubmitView.latestSubmission?.answers[0]?.awardedScore).toBeNull();
    expect(afterSubmitView.latestSubmission?.answers[0]?.isCorrect).toBeNull();
    expect(afterSubmitView.attemptHistory[0]?.totalScore).toBeNull();
    expect(afterSubmitView.revealedQuestions).toBeNull();

    // Step A: Tutor publishes grades WITHOUT answer key (publishAnswerKey: false)
    await publishAssignmentGrades(
      assignment.id,
      { publishAnswerKey: false },
      tutorA,
    );

    const scoreOnlyView = await getStudentAssignmentDetail(assignment.id, student1);
    expect(scoreOnlyView?.publishedScore).toBe(10);
    expect(scoreOnlyView?.latestSubmission?.publishedScore).toBe(10);
    expect(scoreOnlyView?.latestSubmission?.answers[0]?.awardedScore).toBe(10);
    expect(scoreOnlyView?.revealedQuestions).toBeNull(); // Answer key still hidden!

    // Step B: Tutor publishes WITH answer key (publishAnswerKey: true)
    await publishAssignmentGrades(
      assignment.id,
      { publishAnswerKey: true },
      tutorA,
    );

    const fullRevealedView = await getStudentAssignmentDetail(assignment.id, student1);
    expect(fullRevealedView?.publishedScore).toBe(10);
    expect(fullRevealedView?.revealedQuestions).toHaveLength(5);
    expect(fullRevealedView?.revealedQuestions?.[0]?.explanation).toBe(
      'Concise means brief and clear.',
    );
  });

  it('4. enforces openAt, REJECT_LATE vs ALLOW_LATE, individual AssignmentExtension, and RETURN_FOR_REVISION multi-attempt history', async () => {
    const {
      createTutorAssignment,
      getStudentAssignmentDetail,
      grantStudentAssignmentExtension,
      listStudentAssignments,
    } = await import('../services/assignment-service');
    const { gradeTutorSubmission, listTutorSubmissionsForAssignment, submitStudentWork } =
      await import('../services/submission-service');

    // 4a. Future openAt blocks student detail and submission (ASSIGNMENT_NOT_OPEN)
    const futureOpenAsg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Future Opening Exam',
        openAt: new Date(Date.now() + 3600_000).toISOString(),
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
        publishNow: true,
      },
      tutorA,
    );

    const listItems = await listStudentAssignments(undefined, student1);
    expect(listItems.find((i) => i.assignmentId === futureOpenAsg.id)?.canSubmitNow).toBe(false);
    await expect(getStudentAssignmentDetail(futureOpenAsg.id, student1)).rejects.toThrow(
      'ASSIGNMENT_NOT_OPEN',
    );

    // 4b. Past dueAt with REJECT_LATE blocks Student 1 & Student 2 until Student 1 gets personal extension
    const pastDueRejectAsg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Strict Deadline Essay',
        dueAt: new Date(Date.now() - 3600_000).toISOString(),
        latePolicy: 'REJECT_LATE',
        allowResubmission: false,
        publishNow: true,
        customQuestions: [
          {
            questionType: 'WRITING',
            prompt: 'Write 100 words about climate change.',
            points: 20,
          },
        ],
      },
      tutorA,
    );

    await expect(
      submitStudentWork(
        pastDueRejectAsg.id,
        { idempotencyKey: 'idem_late_blocked_1', submissionNote: 'Late attempt' },
        student1,
      ),
    ).rejects.toThrow('DEADLINE_PASSED_LATE_REJECTED');

    // Tutor grants personal extension ONLY to Student 1 (prof_s1)
    await grantStudentAssignmentExtension(
      pastDueRejectAsg.id,
      'prof_s1',
      {
        extendedDueAt: new Date(Date.now() + 7200_000).toISOString(),
        reason: 'Medical excuse',
      },
      tutorA,
    );

    // Student 2 (no extension) is STILL rejected!
    await expect(
      submitStudentWork(
        pastDueRejectAsg.id,
        { idempotencyKey: 'idem_s2_still_blocked', submissionNote: 'Me too' },
        student2,
      ),
    ).rejects.toThrow('DEADLINE_PASSED_LATE_REJECTED');

    // Student 1 (extended) submits ON_TIME (attempt 1)
    const writeQId = pastDueRejectAsg.questions[0]!.id;
    const attempt1View = await submitStudentWork(
      pastDueRejectAsg.id,
      {
        idempotencyKey: 'idem_s1_attempt_1',
        answers: [{ questionId: writeQId, writtenText: 'First draft essay.' }],
      },
      student1,
    );
    expect(attempt1View.timingStatus).toBe('ON_TIME');
    expect(attempt1View.attemptHistory).toHaveLength(1);

    // Resubmission is blocked when allowResubmission === false
    await expect(
      submitStudentWork(
        pastDueRejectAsg.id,
        {
          idempotencyKey: 'idem_s1_unpermitted_resubmit',
          answers: [{ questionId: writeQId, writtenText: 'Second unpermitted draft.' }],
        },
        student1,
      ),
    ).rejects.toThrow('RESUBMISSION_NOT_ALLOWED');

    // Tutor returns Attempt 1 for revision (04-026)
    const tutorSubs = await listTutorSubmissionsForAssignment(pastDueRejectAsg.id, tutorA);
    expect(tutorSubs).toHaveLength(1);
    const returnedDto = await gradeTutorSubmission(
      tutorSubs[0]!.submissionId,
      {
        action: 'RETURN_FOR_REVISION',
        overallFeedback: 'Please expand paragraph 2 with concrete examples.',
      },
      tutorA,
    );
    expect(returnedDto.gradingStatus).toBe('RETURNED_FOR_REVISION');

    // Student 1 can now submit Attempt 2, preserving Attempt 1 in history!
    const attempt2View = await submitStudentWork(
      pastDueRejectAsg.id,
      {
        idempotencyKey: 'idem_s1_attempt_2',
        answers: [{ questionId: writeQId, writtenText: 'Revised essay with examples.' }],
      },
      student1,
    );
    expect(attempt2View.latestSubmission?.attemptNumber).toBe(2);
    expect(attempt2View.attemptHistory).toHaveLength(2);
    expect(attempt2View.attemptHistory.map((h) => h.attemptNumber)).toEqual([2, 1]);
  });

  it('5. enforces Idempotency: exact replay returns original submission without duplicating; payload mismatch throws 409', async () => {
    const { createTutorAssignment } = await import('../services/assignment-service');
    const { submitStudentWork } = await import('../services/submission-service');

    const asg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Idempotency Check Homework',
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
        allowResubmission: true,
        publishNow: true,
      },
      tutorA,
    );

    const first = await submitStudentWork(
      asg.id,
      {
        idempotencyKey: 'client_retry_key_001',
        submissionNote: 'Exact payload v1',
      },
      student1,
    );
    expect(first.attemptHistory).toHaveLength(1);
    const firstSubmissionId = first.latestSubmission?.submissionId;

    // Exact retry with same idempotencyKey + identical payload -> returns same submission, NO attempt 2 created!
    const replayed = await submitStudentWork(
      asg.id,
      {
        idempotencyKey: 'client_retry_key_001',
        submissionNote: 'Exact payload v1',
      },
      student1,
    );
    expect(replayed.attemptHistory).toHaveLength(1);
    expect(replayed.latestSubmission?.submissionId).toBe(firstSubmissionId);

    // Reusing same idempotencyKey with different payload -> HTTP 409 IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD
    await expect(
      submitStudentWork(
        asg.id,
        {
          idempotencyKey: 'client_retry_key_001',
          submissionNote: 'Mutated payload v2',
        },
        student1,
      ),
    ).rejects.toThrow('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
  });

  it('6. supports tutorRecordOfflineSubmission for manual accountless StudentProfile (userId: null) and distinguishes 0 !== null in roster stats', async () => {
    const {
      createTutorAssignment,
      getTutorAssignmentDetail,
      publishAssignmentGrades,
    } = await import('../services/assignment-service');
    const { tutorRecordOfflineSubmission } = await import('../services/submission-service');

    const asg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'In-Person Paper Test',
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
        maxPointsOverride: 10,
        publishNow: true,
      },
      tutorA,
    );

    // Record explicit 0 score for accountless student prof_manual_s3 (userId: null)
    const offlineSub = await tutorRecordOfflineSubmission(
      asg.id,
      {
        studentProfileId: 'prof_manual_s3',
        overallScore: 0,
        overallFeedback: 'Submitted blank paper in class.',
      },
      tutorA,
    );

    expect(offlineSub.hasAccount).toBe(false);
    expect(offlineSub.source).toBe('TUTOR');
    expect(offlineSub.totalScore).toBe(0);
    expect(offlineSub.gradingStatus).toBe('GRADED');

    await publishAssignmentGrades(asg.id, { publishAnswerKey: false }, tutorA);

    const detail = await getTutorAssignmentDetail(asg.id, tutorA);
    expect(detail).not.toBeNull();

    // prof_s1 & prof_s2 are NOT_SUBMITTED (totalScore === null), prof_manual_s3 has explicit totalScore === 0!
    const manualRow = detail!.rosterStatuses.find(
      (r) => r.studentProfileId === 'prof_manual_s3',
    )!;
    const unsubmittedRow = detail!.rosterStatuses.find(
      (r) => r.studentProfileId === 'prof_s1',
    )!;

    expect(manualRow.totalScore).toBe(0);
    expect(manualRow.isGradePublished).toBe(true);
    expect(unsubmittedRow.totalScore).toBeNull();
    expect(unsubmittedRow.timingStatus).toBe('NOT_SUBMITTED');

    expect(detail!.stats.assignedCount).toBe(3);
    expect(detail!.stats.notSubmittedCount).toBe(2);
    expect(detail!.stats.gradedCount).toBe(1);
    expect(detail!.stats.gradesPublishedCount).toBe(1);
    expect(detail!.stats.averagePublishedScore).toBe(0);
    expect(db.getState().auditEvents.length).toBeGreaterThanOrEqual(2);
  });

  it('7. enforces cross-tutor/cross-class/target isolation, removed-student revocation, 04-029 parent block, CSRF 403, attachment 10MB/5-file/signature checks, and Task 03 bridge', async () => {
    const { FILE_UPLOAD_LIMITS } = await import('@/modules/files/contracts/file-contract');
    const { POST: createExamPost } = await import('@/app/api/v1/assessments/exams/route');
    const { POST: uploadAttachmentPost } = await import(
      '@/app/api/v1/assessments/attachments/upload/route'
    );
    const { GET: downloadAttachmentGet } = await import(
      '@/app/api/v1/assessments/attachments/[attachmentId]/download/route'
    );
    const { createTutorAssignment, getStudentAssignmentDetail, listStudentAssignments } =
      await import('../services/assignment-service');
    const { uploadAssessmentAttachment } = await import('../services/attachment-service');
    const { submitStudentWork } = await import('../services/submission-service');

    // Seed 1 material for Tutor A and 1 material for Tutor B to test verifyTutorOwnedMaterials bridge
    db.getState().materials.set('mat_tutor_a', {
      id: 'mat_tutor_a',
      ownerTutorId: tutorA.id,
      title: 'Tutor A Grammar Sheet',
      description: null,
      materialType: 'DOCUMENT',
      mimeType: 'application/pdf',
      fileName: 'grammar.pdf',
      fileSize: 1024,
      metadata: null,
    });
    db.getState().materials.set('mat_tutor_b', {
      id: 'mat_tutor_b',
      ownerTutorId: tutorB.id,
      title: 'Tutor B Secret Sheet',
      description: null,
      materialType: 'DOCUMENT',
      mimeType: 'application/pdf',
      fileName: 'secret.pdf',
      fileSize: 1024,
      metadata: null,
    });

    // 7a. Cross-tutor material attachment via bridge is rejected with FORBIDDEN
    await expect(
      createTutorAssignment(
        {
          classId: 'cls_a1',
          title: 'Stolen Material Assignment',
          dueAt: new Date(Date.now() + 86400_000).toISOString(),
          attachedMaterialIds: ['mat_tutor_b'],
        },
        tutorA,
      ),
    ).rejects.toThrow('FORBIDDEN');

    // 7b. Unsafe LISTENING video embed URL rejected by validator
    await expect(
      createTutorAssignment(
        {
          classId: 'cls_a1',
          title: 'Unsafe Embed Assignment',
          dueAt: new Date(Date.now() + 86400_000).toISOString(),
          customQuestions: [
            {
              questionType: 'LISTENING',
              prompt: 'Watch video',
              points: 10,
              metadata: {
                externalVideoEmbedUrl: 'https://evil-phishing.example/embed/123',
              },
            },
          ],
        },
        tutorA,
      ),
    ).rejects.toThrow('VALIDATION_ERROR');

    // 7c. CSRF check rejects cross-origin POST on Route Handlers with 403
    const csrfRes = await createExamPost(
      new Request('http://localhost:3000/api/v1/assessments/exams', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://attacker.example',
          host: 'localhost:3000',
        },
        body: JSON.stringify({ title: 'CSRF Exam', questions: [] }),
      }),
    );
    expect(csrfRes.status).toBe(403);

    // 7d. Student attachment checks: >10MB rejected (413), forged signature rejected (400), >5 files rejected (400)
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: student1,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    };

    const over10MbForm = new FormData();
    over10MbForm.append(
      'file',
      new File(
        [new Uint8Array(Buffer.alloc(FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES + 1, 0x25))],
        'too_big.pdf',
        { type: 'application/pdf' },
      ),
    );
    over10MbForm.append('purpose', 'SUBMISSION');
    const over10MbRes = await uploadAttachmentPost(
      new Request('http://localhost:3000/api/v1/assessments/attachments/upload', {
        method: 'POST',
        headers: { origin: 'http://localhost:3000', host: 'localhost:3000' },
        body: over10MbForm,
      }),
    );
    expect(over10MbRes.status).toBe(413);

    const forgedForm = new FormData();
    forgedForm.append(
      'file',
      new File([new Uint8Array(Buffer.from('NOT_A_PDF_HEADER'))], 'forged.pdf', {
        type: 'application/pdf',
      }),
    );
    forgedForm.append('purpose', 'SUBMISSION');
    const forgedRes = await uploadAttachmentPost(
      new Request('http://localhost:3000/api/v1/assessments/attachments/upload', {
        method: 'POST',
        headers: { origin: 'http://localhost:3000', host: 'localhost:3000' },
        body: forgedForm,
      }),
    );
    expect(forgedRes.status).toBe(400);

    // Tutor creates INDIVIDUAL_STUDENTS assignment targeting ONLY prof_s1 (Student 1), with Tutor A's valid material & worksheet attachment
    const tutorSheetAtt = await uploadAssessmentAttachment(
      {
        purpose: 'ASSIGNMENT',
        fileBuffer: buildValidPdfBuffer('Tutor Worksheet PDF'),
        fileName: 'worksheet.pdf',
        declaredMimeType: 'application/pdf',
      },
      tutorA,
    );

    const targetedAsg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Individual Remedial Homework',
        targetScope: 'INDIVIDUAL_STUDENTS',
        targetStudentProfileIds: ['prof_s1'],
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
        attachmentIds: [tutorSheetAtt.id],
        attachedMaterialIds: ['mat_tutor_a'],
        publishNow: true,
      },
      tutorA,
    );

    // Student 2 (enrolled in cls_a1, NOT targeted!) and Outsider Student are both denied!
    await expect(getStudentAssignmentDetail(targetedAsg.id, student2)).rejects.toThrow(
      'FORBIDDEN',
    );
    await expect(getStudentAssignmentDetail(targetedAsg.id, outsiderStudent)).rejects.toThrow(
      'FORBIDDEN',
    );

    // 04-029 BLOCKED: Parent-only user is strictly denied!
    await expect(listStudentAssignments(undefined, parentOnlyUser)).rejects.toThrow('FORBIDDEN');

    // > 5 files on submission rejected with TOO_MANY_FILES
    await expect(
      submitStudentWork(
        targetedAsg.id,
        {
          idempotencyKey: 'idem_too_many_files',
          attachmentIds: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'],
        },
        student1,
      ),
    ).rejects.toThrow('TOO_MANY_FILES');

    // Student 1 uploads valid PDF and submits -> both Student 1 and Tutor A can download, Student 2 gets 403!
    const validStudentPdf = buildValidPdfBuffer('Minh Anh Homework Solution');
    const studentUploadedAtt = await uploadAssessmentAttachment(
      {
        purpose: 'SUBMISSION',
        fileBuffer: validStudentPdf,
        fileName: 'solution.pdf',
        declaredMimeType: 'application/pdf',
      },
      student1,
    );

    await submitStudentWork(
      targetedAsg.id,
      {
        idempotencyKey: 'idem_valid_file_submit',
        attachmentIds: [studentUploadedAtt.id],
      },
      student1,
    );

    const s1DownloadRes = await downloadAttachmentGet(
      new Request(
        `http://localhost:3000/api/v1/assessments/attachments/${studentUploadedAtt.id}/download`,
      ),
      { params: { attachmentId: studentUploadedAtt.id } },
    );
    expect(s1DownloadRes.status).toBe(200);
    expect(s1DownloadRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    // Student 2 in same class CANNOT download Student 1's submission attachment (403)!
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: student2,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    };
    const s2PeerDownloadRes = await downloadAttachmentGet(
      new Request(
        `http://localhost:3000/api/v1/assessments/attachments/${studentUploadedAtt.id}/download`,
      ),
      { params: { attachmentId: studentUploadedAtt.id } },
    );
    expect(s2PeerDownloadRes.status).toBe(403);

    // Remove Student 1 from class (Enrollment.status = 'REMOVED') -> Student 1 immediately loses access (403)!
    db.getState().enrollments.get('enr_s1')!.status = 'REMOVED';
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: student1,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    };

    await expect(getStudentAssignmentDetail(targetedAsg.id, student1)).rejects.toThrow(
      'FORBIDDEN',
    );
    const removedDownloadRes = await downloadAttachmentGet(
      new Request(
        `http://localhost:3000/api/v1/assessments/attachments/${studentUploadedAtt.id}/download`,
      ),
      { params: { attachmentId: studentUploadedAtt.id } },
    );
    expect(removedDownloadRes.status).toBe(403);
  });

  it('8. activates SCHEDULED assignments automatically when scheduledPublishAt <= now and supports SPEAKING WebM audio submission (04-006, 04-015)', async () => {
    const { createTutorAssignment, listStudentAssignments } = await import(
      '../services/assignment-service'
    );
    const { uploadAssessmentAttachment } = await import('../services/attachment-service');
    const { submitStudentWork } = await import('../services/submission-service');

    // Create SCHEDULED assignment in the future -> hidden from students
    const scheduledAsg = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Scheduled Speaking Practice',
        scheduledPublishAt: new Date(Date.now() + 60_000).toISOString(),
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
        customQuestions: [
          {
            questionType: 'SPEAKING',
            prompt: 'Introduce your hometown in 1 minute.',
            points: 20,
            metadata: { maxRecordingSeconds: 90 },
          },
        ],
      },
      tutorA,
    );

    expect(scheduledAsg.status).toBe('SCHEDULED');
    expect(await listStudentAssignments(undefined, student1)).toHaveLength(0);

    // Simulate wall-clock reaching scheduledPublishAt -> auto-activates to PUBLISHED on student list!
    db.getState().assignments.get(scheduledAsg.id)!.scheduledPublishAt = new Date(
      Date.now() - 1000,
    );

    const activeStudentList = await listStudentAssignments(undefined, student1);
    expect(activeStudentList.map((i) => i.assignmentId)).toContain(scheduledAsg.id);

    // Valid WebM EBML magic header (1A 45 DF A3) for SPEAKING recording
    const validWebmAudio = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]),
      Buffer.from('webm-opus-audio-frames'),
    ]);

    const speakingAtt = await uploadAssessmentAttachment(
      {
        purpose: 'SPEAKING',
        fileBuffer: validWebmAudio,
        fileName: 'hometown_monologue.webm',
        declaredMimeType: 'audio/webm',
      },
      student1,
    );

    const speakQId = scheduledAsg.questions[0]!.id;
    const submittedSpeaking = await submitStudentWork(
      scheduledAsg.id,
      {
        idempotencyKey: 'idem_speaking_webm_01',
        answers: [{ questionId: speakQId, speakingAttachmentId: speakingAtt.id }],
      },
      student1,
    );

    expect(submittedSpeaking.timingStatus).toBe('ON_TIME');
    expect(submittedSpeaking.latestSubmission?.attachments).toHaveLength(1);
    expect(submittedSpeaking.latestSubmission?.attachments[0]?.id).toBe(speakingAtt.id);
    // Speaking requires manual grading -> publishedScore remains null
    expect(submittedSpeaking.publishedScore).toBeNull();
  });

  it('9. creates quick class file/image assignment without title, denies non-owner tutor, and exposes attachments to enrolled students', async () => {
    const {
      createQuickClassAssignment,
      getStudentAssignmentDetail,
      listClassAssignmentsForTutor,
      listStudentAssignments,
    } = await import('../services/assignment-service');
    const { uploadAssessmentAttachment } = await import('../services/attachment-service');

    // Upload a valid PNG image with PNG magic bytes (89 50 4E 47 0D 0A 1A 0A)
    const validPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('fake-png-payload-for-quick-assignment'),
    ]);

    const stagedImg = await uploadAssessmentAttachment(
      {
        purpose: 'ASSIGNMENT',
        fileBuffer: validPng,
        fileName: 'homework_sheet.png',
        declaredMimeType: 'image/png',
      },
      tutorA,
    );

    const dueAtIso = new Date('2026-12-11T21:30:00.000Z').toISOString();

    // Non-owner tutor (tutorB) must be denied with FORBIDDEN (403)
    await expect(
      createQuickClassAssignment(
        {
          classId: 'cls_a1',
          attachmentIds: [stagedImg.id],
          dueAt: dueAtIso,
        },
        tutorB,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Owner tutor (tutorA) creates quick class assignment WITHOUT title
    const created = await createQuickClassAssignment(
      {
        classId: 'cls_a1',
        attachmentIds: [stagedImg.id],
        dueAt: dueAtIso,
      },
      tutorA,
    );

    expect(created.status).toBe('PUBLISHED');
    expect(created.targetScope).toBe('CLASS');
    expect(created.title).toMatch(/^Bài tập \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    expect(created.questions).toHaveLength(0);
    expect(created.attachments).toHaveLength(1);
    expect(created.attachments[0]?.fileName).toBe('homework_sheet.png');
    expect(created.attachments[0]?.detectedMimeType).toBe('image/png');

    // Tutor lists class assignments with attachments & submissionCount
    const classList = await listClassAssignmentsForTutor('cls_a1', tutorA);
    const found = classList.find((item) => item.id === created.id);
    expect(found).toBeDefined();
    expect(found?.submissionCount).toBe(0);
    expect(found?.attachments).toHaveLength(1);
    expect(found?.attachments[0]?.downloadUrl).toBe(
      `/api/v1/assessments/attachments/${created.attachments[0]!.id}/download`,
    );

    // Non-owner tutor cannot list class assignments
    await expect(
      listClassAssignmentsForTutor('cls_a1', tutorB),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Enrolled student (student1) immediately sees the published assignment and its attachment
    const studentList = await listStudentAssignments(undefined, student1);
    expect(studentList.some((item) => item.assignmentId === created.id)).toBe(true);

    const studentDetail = await getStudentAssignmentDetail(created.id, student1);
    expect(studentDetail).not.toBeNull();
    expect(studentDetail?.questions).toHaveLength(0);
    expect(studentDetail?.attachments).toHaveLength(1);
    expect(studentDetail?.attachments[0]?.fileName).toBe('homework_sheet.png');
    expect(studentDetail?.attachments[0]?.detectedMimeType).toBe('image/png');
  });

  it('10. returns newly created & published CLASS-wide assignments immediately to enrolled students and excludes unenrolled outsiders', async () => {
    const {
      createTutorAssignment,
      listStudentAssignments,
      publishTutorAssignment,
    } = await import('../services/assignment-service');
    const dueAtIso = new Date(Date.now() + 3 * 86_400_000).toISOString();

    const draftAssignment = await createTutorAssignment(
      {
        classId: 'cls_a1',
        title: 'Unit 5 Reading Comprehension',
        instructions: 'Read the passage carefully and answer all questions.',
        targetScope: 'CLASS',
        dueAt: dueAtIso,
        latePolicy: 'ALLOW_LATE',
        allowResubmission: true,
        publishNow: false,
        customQuestions: [
          {
            questionType: 'TRUE_FALSE',
            prompt: 'The author supports renewable energy.',
            points: 5,
            metadata: { correctBoolean: true },
          },
        ],
      },
      tutorA,
    );

    // Draft assignment is not visible to enrolled student yet
    const beforePublish = await listStudentAssignments({ classId: 'cls_a1' }, student1);
    expect(beforePublish.some((item) => item.assignmentId === draftAssignment.id)).toBe(false);

    // Once tutor publishes the CLASS-wide assignment, enrolled student sees it immediately
    const published = await publishTutorAssignment(draftAssignment.id, tutorA);
    expect(published.status).toBe('PUBLISHED');

    const afterPublish = await listStudentAssignments({ classId: 'cls_a1' }, student1);
    const matched = afterPublish.find((item) => item.assignmentId === draftAssignment.id);
    expect(matched).toBeDefined();
    expect(matched?.title).toBe('Unit 5 Reading Comprehension');
    expect(matched?.classId).toBe('cls_a1');
    expect(matched?.timingStatus).toBe('NOT_SUBMITTED');

    // Unenrolled outsider student never sees the class assignment
    const outsiderList = await listStudentAssignments(undefined, outsiderStudent);
    expect(outsiderList.some((item) => item.assignmentId === draftAssignment.id)).toBe(false);
  });
});
