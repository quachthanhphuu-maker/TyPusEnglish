'use server';

import { revalidatePath } from 'next/cache';
import type {
  CreateFlashcardSetInput,
  CreateFolderInput,
  CreateLessonPlanInput,
  CreateMaterialInput,
  FlashcardSetDTO,
  LessonPlanDTO,
  MaterialActionResult,
  MaterialFolderDTO,
  MaterialShareDTO,
  MaterialSummaryDTO,
  ShareMaterialInput,
  UpdateFolderInput,
  UpdateLessonPlanInput,
  UpdateMaterialInput,
} from './contracts/material-contract';
import { toMaterialActionFailure } from './lib/errors';
import {
  createFolder,
  createMaterial,
  deleteFolder,
  deleteMaterial,
  duplicateMaterial,
  logMaterialView,
  revokeMaterialShare,
  shareMaterial,
  toggleMaterialFavorite,
  updateFolder,
  updateMaterial,
} from './services/material-service';
import {
  createFlashcardSet,
  createLessonPlan,
  updateLessonPlan,
} from './services/teaching-tools-service';

export async function createMaterialAction(
  input: CreateMaterialInput,
): Promise<MaterialActionResult<MaterialSummaryDTO>> {
  try {
    const data = await createMaterial(input);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function updateMaterialAction(
  materialId: string,
  input: UpdateMaterialInput,
): Promise<MaterialActionResult<MaterialSummaryDTO>> {
  try {
    const data = await updateMaterial(materialId, input);
    revalidatePath('/tutor/materials');
    revalidatePath(`/tutor/materials/${materialId}`);
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function deleteMaterialAction(
  materialId: string,
): Promise<MaterialActionResult<{ id: string }>> {
  try {
    const data = await deleteMaterial(materialId);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function duplicateMaterialAction(
  materialId: string,
): Promise<MaterialActionResult<MaterialSummaryDTO>> {
  try {
    const data = await duplicateMaterial(materialId);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function toggleMaterialFavoriteAction(
  materialId: string,
): Promise<MaterialActionResult<{ id: string; isFavorite: boolean }>> {
  try {
    const data = await toggleMaterialFavorite(materialId);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function createFolderAction(
  input: CreateFolderInput,
): Promise<MaterialActionResult<MaterialFolderDTO>> {
  try {
    const data = await createFolder(input);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function updateFolderAction(
  folderId: string,
  input: UpdateFolderInput,
): Promise<MaterialActionResult<MaterialFolderDTO>> {
  try {
    const data = await updateFolder(folderId, input);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function deleteFolderAction(
  folderId: string,
): Promise<MaterialActionResult<{ id: string }>> {
  try {
    const data = await deleteFolder(folderId);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function shareMaterialAction(
  input: ShareMaterialInput,
): Promise<MaterialActionResult<MaterialShareDTO>> {
  try {
    const data = await shareMaterial(input);
    revalidatePath(`/tutor/materials/${input.materialId}`);
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function revokeMaterialShareAction(
  shareId: string,
): Promise<MaterialActionResult<{ id: string }>> {
  try {
    const data = await revokeMaterialShare(shareId);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function logMaterialViewAction(
  materialId: string,
): Promise<MaterialActionResult<{ logged: boolean }>> {
  try {
    const data = await logMaterialView(materialId);
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function createFlashcardSetAction(
  input: CreateFlashcardSetInput,
): Promise<MaterialActionResult<FlashcardSetDTO>> {
  try {
    const data = await createFlashcardSet(input);
    revalidatePath('/tutor/materials');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function createLessonPlanAction(
  input: CreateLessonPlanInput,
): Promise<MaterialActionResult<LessonPlanDTO>> {
  try {
    const data = await createLessonPlan(input);
    revalidatePath('/tutor/materials/lesson-plans');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}

export async function updateLessonPlanAction(
  planId: string,
  input: UpdateLessonPlanInput,
): Promise<MaterialActionResult<LessonPlanDTO>> {
  try {
    const data = await updateLessonPlan(planId, input);
    revalidatePath('/tutor/materials/lesson-plans');
    return { success: true, data };
  } catch (error) {
    return toMaterialActionFailure(error);
  }
}
