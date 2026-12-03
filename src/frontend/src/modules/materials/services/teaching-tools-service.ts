import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  CreateFlashcardSetInput,
  CreateLessonPlanInput,
  FlashcardSetDTO,
  LessonPlanDTO,
  TimelineStageDTO,
  UpdateLessonPlanInput,
} from '../contracts/material-contract';
import { canMaterial } from '../lib/authorization';
import { MaterialDomainError } from '../lib/errors';
import * as repo from '../repositories/material-repository';
import {
  CreateFlashcardSetSchema,
  CreateLessonPlanSchema,
  parseOrThrow,
  UpdateLessonPlanSchema,
} from '../validators/material-validators';
import { requireTutorActor } from './actor-context';

function toLessonPlanDTO(plan: any): LessonPlanDTO {
  return {
    id: plan.id,
    classId: plan.classId ?? null,
    title: plan.title,
    topic: plan.topic ?? null,
    subjectCode: plan.subjectCode,
    gradeLevel: plan.gradeLevel,
    durationMinutes: plan.durationMinutes,
    objectives: plan.objectives ?? [],
    timelineStages: Array.isArray(plan.timelineStages)
      ? (plan.timelineStages as TimelineStageDTO[])
      : [],
    attachedMaterialIds: plan.attachedMaterialIds ?? [],
    notes: plan.notes ?? null,
    createdAt: plan.createdAt instanceof Date ? plan.createdAt.toISOString() : String(plan.createdAt),
    updatedAt: plan.updatedAt instanceof Date ? plan.updatedAt.toISOString() : String(plan.updatedAt),
  };
}

async function assertLessonPlanReferencesOwned(
  tutorId: string,
  classId: string | null | undefined,
  attachedMaterialIds: string[] | undefined,
): Promise<string[] | undefined> {
  if (classId) {
    const ownedClass = await prisma.class.findFirst({
      where: { id: classId, ownerTutorId: tutorId },
    });
    if (!ownedClass) {
      throw new MaterialDomainError('VALIDATION_ERROR', {
        classId: 'CLASS_NOT_FOUND',
      });
    }
  }

  if (attachedMaterialIds === undefined) {
    return undefined;
  }

  const uniqueMaterialIds = Array.from(new Set(attachedMaterialIds));
  if (uniqueMaterialIds.length === 0) {
    return [];
  }

  const ownedCount = await repo.countTutorOwnedMaterials(tutorId, uniqueMaterialIds);
  if (ownedCount !== uniqueMaterialIds.length) {
    throw new MaterialDomainError('VALIDATION_ERROR', {
      attachedMaterialIds: 'INVALID_OR_UNOWNED_MATERIALS',
    });
  }

  return uniqueMaterialIds;
}

export async function createFlashcardSet(
  input: CreateFlashcardSetInput,
  actorOverride?: UserDTO,
): Promise<FlashcardSetDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'flashcard:create')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(CreateFlashcardSetSchema, input);

  if (validated.materialId) {
    const material = await repo.findMaterialById(validated.materialId, actor.id);
    if (!material) {
      throw new MaterialDomainError('NOT_FOUND');
    }
  }

  const set = await repo.createFlashcardSet(actor.id, validated as CreateFlashcardSetInput);
  return {
    id: set.id,
    materialId: set.materialId ?? '',
    title: set.title,
    description: set.description ?? null,
    cards: set.cards.map((c) => ({
      id: c.id,
      term: c.term,
      definition: c.definition,
      phonetic: c.phonetic ?? null,
      example: c.example ?? null,
      audioUrl: c.audioUrl ?? null,
      orderIndex: c.orderIndex,
    })),
  };
}

export async function listLessonPlans(
  actorOverride?: UserDTO,
): Promise<LessonPlanDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'lesson_plan:list')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const plans = await repo.findLessonPlansByTutor(actor.id);
  return plans.map(toLessonPlanDTO);
}

export async function getLessonPlanDetail(
  planId: string,
  actorOverride?: UserDTO,
): Promise<LessonPlanDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  const plan = await repo.findLessonPlanById(planId, actor.id);
  if (!plan) {
    return null;
  }

  if (!canMaterial(actor, 'lesson_plan:read', { ownerTutorId: plan.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  return toLessonPlanDTO(plan);
}

export async function createLessonPlan(
  input: CreateLessonPlanInput,
  actorOverride?: UserDTO,
): Promise<LessonPlanDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'lesson_plan:create')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(CreateLessonPlanSchema, input);
  const verifiedMaterialIds = await assertLessonPlanReferencesOwned(
    actor.id,
    validated.classId,
    validated.attachedMaterialIds,
  );

  const created = await repo.createLessonPlan(actor.id, {
    ...(validated as CreateLessonPlanInput),
    attachedMaterialIds: verifiedMaterialIds ?? [],
  });
  return toLessonPlanDTO(created);
}

export async function updateLessonPlan(
  planId: string,
  input: UpdateLessonPlanInput,
  actorOverride?: UserDTO,
): Promise<LessonPlanDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findLessonPlanById(planId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'lesson_plan:update', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(UpdateLessonPlanSchema, input);
  const verifiedMaterialIds = await assertLessonPlanReferencesOwned(
    actor.id,
    validated.classId,
    validated.attachedMaterialIds,
  );

  const updated = await repo.updateLessonPlan(planId, actor.id, {
    ...(validated as UpdateLessonPlanInput),
    ...(verifiedMaterialIds !== undefined ? { attachedMaterialIds: verifiedMaterialIds } : {}),
  });
  return toLessonPlanDTO(updated);
}
