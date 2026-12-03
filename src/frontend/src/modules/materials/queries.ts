import 'server-only';

import type {
  LessonPlanDTO,
  ListMaterialsFilter,
  MaterialDetailDTO,
  MaterialFolderDTO,
  MaterialSummaryDTO,
  StudentMaterialDetailDTO,
} from './contracts/material-contract';
import {
  getStudentMaterialDetail,
  getTutorMaterialDetail,
  listMaterialFolders,
  listStudentSharedMaterials,
  listTutorMaterials,
} from './services/material-service';
import {
  getLessonPlanDetail,
  listLessonPlans,
} from './services/teaching-tools-service';

export async function listTutorMaterialsQuery(
  filters?: ListMaterialsFilter,
): Promise<{ items: MaterialSummaryDTO[]; totalCount: number }> {
  return listTutorMaterials(filters);
}

export async function getTutorMaterialDetailQuery(
  materialId: string,
): Promise<MaterialDetailDTO | null> {
  return getTutorMaterialDetail(materialId);
}

export async function listMaterialFoldersQuery(): Promise<MaterialFolderDTO[]> {
  return listMaterialFolders();
}

export async function listStudentSharedMaterialsQuery(
  filters?: { classId?: string; search?: string },
): Promise<MaterialSummaryDTO[]> {
  return listStudentSharedMaterials(filters);
}

export async function getStudentMaterialDetailQuery(
  materialId: string,
): Promise<StudentMaterialDetailDTO | null> {
  return getStudentMaterialDetail(materialId);
}

export async function listLessonPlansQuery(): Promise<LessonPlanDTO[]> {
  return listLessonPlans();
}

export async function getLessonPlanDetailQuery(
  planId: string,
): Promise<LessonPlanDTO | null> {
  return getLessonPlanDetail(planId);
}
