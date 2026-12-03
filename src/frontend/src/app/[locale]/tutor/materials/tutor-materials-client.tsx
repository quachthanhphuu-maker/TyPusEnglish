'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  FileCode,
  FileText,
  Folder,
  FolderPlus,
  Grid,
  Image as ImageIcon,
  Layers,
  List,
  Music,
  PenTool,
  Plus,
  Search,
  Share2,
  Star,
  Trash2,
  UploadCloud,
  Wrench,
  X,
} from 'lucide-react';
import type {
  MaterialErrorCode,
  MaterialFolderDTO,
  MaterialSummaryDTO,
  MaterialType,
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/materials/contracts/material-contract';
import {
  FILE_UPLOAD_LIMITS,
  TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
} from '@/modules/files/contracts/file-contract';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
} from '@/types';
import {
  createFlashcardSetAction,
  createFolderAction,
  createMaterialAction,
  deleteMaterialAction,
  duplicateMaterialAction,
  shareMaterialAction,
  toggleMaterialFavoriteAction,
} from '@/modules/materials/actions';

const ACCEPTED_FILE_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp3',
  '.wav',
  '.m4a',
  '.webm',
  '.ogg',
] as const;

const FILE_ACCEPT_ATTR = [
  ...ACCEPTED_FILE_EXTENSIONS,
  ...TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
].join(',');

const SUBJECT_CODES: SubjectCode[] = [
  'ENGLISH',
  'MATH',
  'PHYSICS',
  'CHEMISTRY',
  'LITERATURE',
  'SCIENCE',
  'OTHER',
];

const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'UNSPECIFIED',
  'FOUNDATION',
  'BEGINNER',
  'ELEMENTARY',
  'PRE_INTERMEDIATE',
  'INTERMEDIATE',
  'UPPER_INTERMEDIATE',
  'ADVANCED',
  'EXAM_PREP',
];

interface TutorMaterialsClientProps {
  locale: 'vi' | 'en';
  initialMaterials: MaterialSummaryDTO[];
  initialFolders: MaterialFolderDTO[];
  classes: TutorClassSummaryDTO[];
  students: TutorStudentProfileDTO[];
  initialFolderId?: string | null;
  initialSearch?: string;
  initialType?: string;
  initialSubject?: string;
  initialProficiency?: string;
  initialFavorite?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAllowedMaterialFile(file: File): boolean {
  if (
    file.type &&
    (TUTOR_MATERIAL_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)
  ) {
    return true;
  }
  const lowerName = file.name.toLowerCase();
  return ACCEPTED_FILE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

function detectMaterialTypeFromFile(file: File): MaterialType {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif)$/.test(name)
  ) {
    return 'IMAGE';
  }
  if (
    mime.startsWith('audio/') ||
    /\.(mp3|wav|m4a|webm|ogg)$/.test(name)
  ) {
    return 'AUDIO';
  }
  return 'DOCUMENT';
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '');
}

function requiresPhysicalFile(materialType: MaterialType): boolean {
  return materialType === 'DOCUMENT' || materialType === 'IMAGE' || materialType === 'AUDIO';
}

export function TutorMaterialsClient({
  locale,
  initialMaterials,
  initialFolders,
  classes,
  students,
  initialFolderId = null,
  initialSearch = '',
  initialType = 'ALL',
  initialSubject = 'ALL',
  initialProficiency = 'ALL',
  initialFavorite = false,
}: TutorMaterialsClientProps) {
  const router = useRouter();
  const t = useTranslations('materials');
  const tClasses = useTranslations('classes');

  const [materials, setMaterials] = React.useState<MaterialSummaryDTO[]>(initialMaterials);
  const [folders, setFolders] = React.useState<MaterialFolderDTO[]>(initialFolders);
  const [currentFolderId, setCurrentFolderId] = React.useState<string | null>(initialFolderId);

  // Filters
  const [search, setSearch] = React.useState(initialSearch);
  const [typeFilter, setTypeFilter] = React.useState<string>(initialType);
  const [subjectFilter, setSubjectFilter] = React.useState<string>(initialSubject);
  const [proficiencyFilter, setProficiencyFilter] = React.useState<string>(initialProficiency);
  const [favoriteOnly, setFavoriteOnly] = React.useState(initialFavorite);
  const [viewMode, setViewMode] = React.useState<'grid' | 'table'>('grid');

  // Create Folder Modal
  const [folderModalOpen, setFolderModalOpen] = React.useState(false);
  const [folderName, setFolderName] = React.useState('');

  // Upload Material Modal (real file upload + note-only worksheet/lesson plan)
  const [uploadModalOpen, setUploadModalOpen] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadForm, setUploadForm] = React.useState({
    title: '',
    description: '',
    materialType: 'DOCUMENT' as MaterialType,
    subjectCode: 'ENGLISH' as SubjectCode,
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE' as ProficiencyLevel,
    tags: '',
  });

  // Flashcard Set Modal
  const [flashcardModalOpen, setFlashcardModalOpen] = React.useState(false);
  const [flashcardError, setFlashcardError] = React.useState<string | null>(null);
  const [flashcardForm, setFlashcardForm] = React.useState({
    title: '',
    description: '',
    cards: [
      { term: '', definition: '', phonetic: '', example: '' },
      { term: '', definition: '', phonetic: '', example: '' },
    ],
  });

  // Sharing Drawer
  const [shareDrawerOpen, setShareDrawerOpen] = React.useState(false);
  const [selectedMaterialForShare, setSelectedMaterialForShare] =
    React.useState<MaterialSummaryDTO | null>(null);
  const [shareTargetType, setShareTargetType] = React.useState<'CLASS' | 'STUDENT'>('CLASS');
  const [selectedTargetId, setSelectedTargetId] = React.useState<string>('');
  const [shareSuccess, setShareSuccess] = React.useState(false);
  const [shareError, setShareError] = React.useState<string | null>(null);

  // Status / feedback
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);

  const translateErrorCode = React.useCallback(
    (code?: string | null): string => {
      const known: MaterialErrorCode[] = [
        'UNAUTHENTICATED',
        'FORBIDDEN',
        'NOT_FOUND',
        'VALIDATION_ERROR',
        'FOLDER_NOT_FOUND',
        'ALREADY_SHARED',
        'SHARE_NOT_FOUND',
        'ATTACHMENT_NOT_FOUND',
        'UNSUPPORTED_FILE_TYPE',
        'FILE_SIGNATURE_MISMATCH',
        'FILE_TOO_LARGE',
        'STORAGE_QUOTA_EXCEEDED',
        'FILE_UNVERIFIED',
        'RATE_LIMITED',
        'INTERNAL_ERROR',
      ];
      if (code && (known as string[]).includes(code)) {
        return t(`errors.${code as MaterialErrorCode}`);
      }
      if (code === 'FILE_REQUIRED') {
        return t('errors.FILE_REQUIRED');
      }
      return t('errors.INTERNAL_ERROR');
    },
    [t],
  );

  const currentFolder = folders.find((f) => f.id === currentFolderId);

  const filteredMaterials = React.useMemo(() => {
    return materials.filter((m) => {
      if (currentFolderId && m.folderId !== currentFolderId) return false;
      if (typeFilter !== 'ALL' && m.materialType !== typeFilter) return false;
      if (subjectFilter !== 'ALL' && m.subjectCode !== subjectFilter) return false;
      if (proficiencyFilter !== 'ALL' && m.proficiencyLevel !== proficiencyFilter) return false;
      if (favoriteOnly && !m.isFavorite) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesTitle = m.title.toLowerCase().includes(q);
        const matchesDesc = (m.description ?? '').toLowerCase().includes(q);
        const matchesTags = m.tags.some((tag) => tag.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesTags) return false;
      }
      return true;
    });
  }, [materials, currentFolderId, typeFilter, subjectFilter, proficiencyFilter, favoriteOnly, search]);

  const handleToggleFavorite = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await toggleMaterialFavoriteAction(id);
      if (res.success) {
        setMaterials((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, isFavorite: res.data.isFavorite } : item,
          ),
        );
      } else {
        setErrorBanner(translateErrorCode(res.errorCode));
      }
    } catch {
      setErrorBanner(t('errors.INTERNAL_ERROR'));
    }
  };

  const handleDuplicate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await duplicateMaterialAction(id);
      if (res.success) {
        setMaterials((prev) => [res.data, ...prev]);
        setMessage(t('library.duplicatedSuccess'));
      } else {
        setErrorBanner(translateErrorCode(res.errorCode));
      }
    } catch {
      setErrorBanner(t('errors.INTERNAL_ERROR'));
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(t('library.confirmDelete'))) {
      return;
    }
    try {
      const res = await deleteMaterialAction(id);
      if (res.success) {
        setMaterials((prev) => prev.filter((item) => item.id !== id));
        setMessage(t('library.deletedSuccess'));
      } else {
        setErrorBanner(translateErrorCode(res.errorCode));
      }
    } catch {
      setErrorBanner(t('errors.INTERNAL_ERROR'));
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim() || busy) return;
    setBusy(true);
    try {
      const res = await createFolderAction({
        name: folderName.trim(),
        parentId: currentFolderId,
      });
      if (res.success) {
        setFolders((prev) => [...prev, res.data]);
        setFolderModalOpen(false);
        setFolderName('');
        setMessage(t('library.folderCreatedSuccess'));
      } else {
        setErrorBanner(translateErrorCode(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!isAllowedMaterialFile(file)) {
      setSelectedFile(null);
      setUploadError(t('errors.UNSUPPORTED_FILE_TYPE'));
      e.target.value = '';
      return;
    }

    if (file.size > FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES) {
      setSelectedFile(null);
      setUploadError(t('errors.FILE_TOO_LARGE'));
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
    const inferredType = detectMaterialTypeFromFile(file);
    setUploadForm((prev) => ({
      ...prev,
      title: prev.title.trim() ? prev.title : stripFileExtension(file.name),
      materialType:
        prev.materialType === 'WORKSHEET' || prev.materialType === 'LESSON_PLAN'
          ? prev.materialType
          : inferredType,
    }));
  };

  const resetUploadModal = () => {
    setUploadModalOpen(false);
    setSelectedFile(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadForm({
      title: '',
      description: '',
      materialType: 'DOCUMENT',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Grade 10',
      proficiencyLevel: 'INTERMEDIATE',
      tags: '',
    });
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadForm.title.trim() || busy) return;
    setUploadError(null);

    if (requiresPhysicalFile(uploadForm.materialType) && !selectedFile) {
      setUploadError(t('errors.FILE_REQUIRED'));
      return;
    }

    setBusy(true);
    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('title', uploadForm.title.trim());
        if (uploadForm.description.trim()) {
          formData.append('description', uploadForm.description.trim());
        }
        formData.append('materialType', uploadForm.materialType);
        formData.append('subjectCode', uploadForm.subjectCode);
        formData.append('gradeLevel', uploadForm.gradeLevel.trim() || 'ALL');
        formData.append('proficiencyLevel', uploadForm.proficiencyLevel);
        formData.append('tags', uploadForm.tags);
        if (currentFolderId) {
          formData.append('folderId', currentFolderId);
        }

        const response = await fetch('/api/v1/materials/upload', {
          method: 'POST',
          body: formData,
        });

        const payload = (await response.json().catch(() => null)) as
          | {
              success?: boolean;
              errorCode?: string;
              code?: string;
              data?: MaterialSummaryDTO;
              material?: MaterialSummaryDTO;
            }
          | null;

        if (!response.ok || payload?.success === false) {
          setUploadError(translateErrorCode(payload?.errorCode ?? payload?.code));
          return;
        }

        const created = payload?.data ?? payload?.material;
        if (created && created.id) {
          setMaterials((prev) => [created, ...prev]);
        } else {
          router.refresh();
        }
        resetUploadModal();
        setMessage(t('library.uploadedSuccess'));
        return;
      }

      // Note-only creation (only for WORKSHEET / LESSON_PLAN without attached file)
      const res = await createMaterialAction({
        title: uploadForm.title.trim(),
        description: uploadForm.description.trim() || null,
        materialType: uploadForm.materialType,
        subjectCode: uploadForm.subjectCode,
        gradeLevel: uploadForm.gradeLevel.trim() || 'ALL',
        proficiencyLevel: uploadForm.proficiencyLevel,
        tags: uploadForm.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        folderId: currentFolderId,
        fileUrl: null,
        fileName: null,
        fileSize: null,
        mimeType: null,
      });

      if (res.success) {
        setMaterials((prev) => [res.data, ...prev]);
        resetUploadModal();
        setMessage(t('library.uploadedSuccess'));
      } else {
        setUploadError(translateErrorCode(res.errorCode));
      }
    } catch {
      setUploadError(t('errors.INTERNAL_ERROR'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFlashcards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flashcardForm.title.trim() || busy) return;
    setFlashcardError(null);
    const validCards = flashcardForm.cards.filter(
      (c) => c.term.trim() && c.definition.trim(),
    );
    if (validCards.length === 0) {
      setFlashcardError(t('errors.VALIDATION_ERROR'));
      return;
    }

    setBusy(true);
    try {
      const materialRes = await createMaterialAction({
        title: flashcardForm.title.trim(),
        description: flashcardForm.description.trim() || null,
        materialType: 'FLASHCARD_SET',
        subjectCode: 'ENGLISH',
        gradeLevel: 'ALL',
        proficiencyLevel: 'UNSPECIFIED',
        folderId: currentFolderId,
        fileUrl: null,
        fileName: null,
        fileSize: null,
        mimeType: null,
      });

      if (!materialRes.success) {
        setFlashcardError(translateErrorCode(materialRes.errorCode));
        return;
      }

      const setRes = await createFlashcardSetAction({
        materialId: materialRes.data.id,
        title: flashcardForm.title.trim(),
        description: flashcardForm.description.trim() || null,
        cards: validCards.map((c, idx) => ({
          term: c.term.trim(),
          definition: c.definition.trim(),
          phonetic: c.phonetic.trim() || null,
          example: c.example.trim() || null,
          orderIndex: idx,
        })),
      });

      if (!setRes.success) {
        setFlashcardError(translateErrorCode(setRes.errorCode));
        return;
      }

      setMaterials((prev) => [materialRes.data, ...prev]);
      setFlashcardModalOpen(false);
      setFlashcardForm({
        title: '',
        description: '',
        cards: [
          { term: '', definition: '', phonetic: '', example: '' },
          { term: '', definition: '', phonetic: '', example: '' },
        ],
      });
      setMessage(t('library.flashcardsCreatedSuccess'));
    } catch {
      setFlashcardError(t('errors.INTERNAL_ERROR'));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenShare = (material: MaterialSummaryDTO, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedMaterialForShare(material);
    setShareTargetType('CLASS');
    setSelectedTargetId(classes[0]?.id || '');
    setShareSuccess(false);
    setShareError(null);
    setShareDrawerOpen(true);
  };

  const handleExecuteShare = async () => {
    if (!selectedMaterialForShare || !selectedTargetId || busy) return;
    setBusy(true);
    setShareError(null);
    try {
      const res = await shareMaterialAction({
        materialId: selectedMaterialForShare.id,
        targetType: shareTargetType,
        targetId: selectedTargetId,
      });
      if (res.success) {
        setShareSuccess(true);
        setMaterials((prev) =>
          prev.map((item) =>
            item.id === selectedMaterialForShare.id
              ? { ...item, shareCount: item.shareCount + 1 }
              : item,
          ),
        );
      } else {
        setShareError(translateErrorCode(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const getTypeIcon = (type: MaterialType) => {
    switch (type) {
      case 'DOCUMENT':
        return <FileText className="h-5 w-5 text-sky-400" />;
      case 'IMAGE':
        return <ImageIcon className="h-5 w-5 text-emerald-400" />;
      case 'AUDIO':
        return <Music className="h-5 w-5 text-amber-400" />;
      case 'FLASHCARD_SET':
        return <Layers className="h-5 w-5 text-purple-400" />;
      case 'LESSON_PLAN':
        return <Calendar className="h-5 w-5 text-indigo-400" />;
      case 'WORKSHEET':
        return <FileCode className="h-5 w-5 text-rose-400" />;
      default:
        return <FileText className="h-5 w-5 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Fast Action Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {t('title')}
          </h1>
          <p className="text-xs text-slate-400 mt-1">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/${locale}/tutor/materials/whiteboard`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>{t('whiteboard')}</span>
          </Link>

          <Link
            href={`/${locale}/tutor/materials/tools`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>{t('tools')}</span>
          </Link>

          <button
            type="button"
            onClick={() => setFlashcardModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/20 transition-colors"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t('createFlashcards')}</span>
          </button>

          <button
            type="button"
            onClick={() => setFolderModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white transition-colors"
          >
            <FolderPlus className="h-3.5 w-3.5 text-slate-400" />
            <span>{t('newFolder')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setUploadModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 transition-opacity"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>{t('uploadMaterial')}</span>
          </button>
        </div>
      </div>

      {/* Notices */}
      {message && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label={t('library.dismissNotice')}
            className="text-emerald-400 hover:text-emerald-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label={t('library.dismissNotice')}
            className="text-rose-400 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Breadcrumb Navigation & Folder Tree Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 text-xs">
        <button
          type="button"
          onClick={() => setCurrentFolderId(null)}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
            currentFolderId === null
              ? 'bg-[#0EA5E9]/20 text-sky-300 font-semibold'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
          <span>{t('rootFolder')}</span>
        </button>

        {currentFolder && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
            <span className="flex items-center gap-1.5 rounded-lg bg-[#0EA5E9]/20 px-2.5 py-1.5 font-semibold text-sky-300">
              <Folder className="h-3.5 w-3.5 text-sky-400" />
              <span>{currentFolder.name}</span>
            </span>
          </>
        )}

        <div className="ml-auto flex items-center gap-2 overflow-x-auto">
          {folders
            .filter((f) => (currentFolderId ? f.parentId === currentFolderId : !f.parentId))
            .map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCurrentFolderId(f.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0E1722] px-2 py-1 text-[11px] text-slate-300 hover:border-sky-500/40 hover:text-white transition-colors"
              >
                <Folder className="h-3 w-3 text-sky-400" />
                <span>{f.name}</span>
                <span className="text-[10px] text-slate-500">({f.materialCount})</span>
              </button>
            ))}
        </div>
      </div>

      {/* Filter and View Controls Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={t('filterAllTypes')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{t('filterAllTypes')}</option>
            <option value="DOCUMENT">{t('types.DOCUMENT')}</option>
            <option value="IMAGE">{t('types.IMAGE')}</option>
            <option value="AUDIO">{t('types.AUDIO')}</option>
            <option value="FLASHCARD_SET">{t('types.FLASHCARD_SET')}</option>
            <option value="LESSON_PLAN">{t('types.LESSON_PLAN')}</option>
            <option value="WORKSHEET">{t('types.WORKSHEET')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label={t('filterAllSubjects')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{t('filterAllSubjects')}</option>
            {SUBJECT_CODES.map((code) => (
              <option key={code} value={code}>
                {tClasses(`subjects.${code}`)}
              </option>
            ))}
          </select>

          <select
            value={proficiencyFilter}
            onChange={(e) => setProficiencyFilter(e.target.value)}
            aria-label={t('filterAllLevels')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{t('filterAllLevels')}</option>
            {PROFICIENCY_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {tClasses(`proficiencyLevels.${lvl}`)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFavoriteOnly(!favoriteOnly)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              favoriteOnly
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 font-semibold'
                : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${favoriteOnly ? 'fill-amber-400 text-amber-400' : ''}`}
            />
            <span>{t('favoritesOnly')}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 border border-[#1E293B] bg-[#0B131E] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label={t('library.gridView')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'grid' ? 'bg-[#0EA5E9]/20 text-sky-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Grid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label={t('library.tableView')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'table' ? 'bg-[#0EA5E9]/20 text-sky-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Materials Content Presentation */}
      {filteredMaterials.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B]/50 p-12 text-center">
          <Folder className="h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-white">{t('library.emptyTitle')}</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            {t('library.emptyDescription')}
          </p>
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setUploadModalOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>{t('library.uploadNow')}</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMaterials.map((mat) => (
            <div
              key={mat.id}
              onClick={() => router.push(`/${locale}/tutor/materials/${mat.id}`)}
              className="group relative flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4.5 hover:border-[#38BDF8]/40 hover:shadow-xl hover:shadow-[#0EA5E9]/5 transition-all cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B131E] border border-[#243244]">
                      {getTypeIcon(mat.materialType)}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        {t(`types.${mat.materialType}`)}
                      </span>
                      <h4 className="text-xs font-bold text-white group-hover:text-sky-300 transition-colors line-clamp-1">
                        {mat.title}
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={mat.isFavorite ? t('actions.unstar') : t('actions.star')}
                    onClick={(e) => handleToggleFavorite(mat.id, e)}
                    className="p-1 text-slate-400 hover:text-amber-400 transition-colors"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        mat.isFavorite ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                  </button>
                </div>

                {mat.description && (
                  <p className="mt-2 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {mat.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-1">
                  <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                    {tClasses(`subjects.${mat.subjectCode}`)}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    {mat.gradeLevel}
                  </span>
                  {mat.tags.slice(0, 2).map((tag, idx) => (
                    <span
                      key={idx}
                      className="rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E293B] flex items-center justify-between text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  <span
                    className="flex items-center gap-1"
                    title={t('library.viewsCount', { count: mat.viewCount })}
                  >
                    <Eye className="h-3 w-3 text-slate-500" />
                    <span>{mat.viewCount}</span>
                  </span>
                  <span
                    className="flex items-center gap-1"
                    title={t('library.sharesCount', { count: mat.shareCount })}
                  >
                    <Share2 className="h-3 w-3 text-slate-500" />
                    <span>{mat.shareCount}</span>
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={t('actions.share')}
                    aria-label={t('actions.share')}
                    onClick={(e) => handleOpenShare(mat, e)}
                    className="p-1 rounded hover:bg-[#1E293B] hover:text-sky-300 transition-colors"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t('actions.duplicate')}
                    aria-label={t('actions.duplicate')}
                    onClick={(e) => handleDuplicate(mat.id, e)}
                    className="p-1 rounded hover:bg-[#1E293B] hover:text-sky-300 transition-colors"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t('actions.delete')}
                    aria-label={t('actions.delete')}
                    onClick={(e) => handleDelete(mat.id, e)}
                    className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#1E293B] bg-[#131E2B]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#0B131E] text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('library.colTitle')}</th>
                <th className="px-4 py-3 font-semibold">{t('library.colType')}</th>
                <th className="px-4 py-3 font-semibold">{t('library.colSubject')}</th>
                <th className="px-4 py-3 font-semibold">{t('library.colLevel')}</th>
                <th className="px-4 py-3 font-semibold">{t('library.colStats')}</th>
                <th className="px-4 py-3 text-right font-semibold">{t('library.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B] text-slate-300">
              {filteredMaterials.map((mat) => (
                <tr
                  key={mat.id}
                  onClick={() => router.push(`/${locale}/tutor/materials/${mat.id}`)}
                  className="hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-label={mat.isFavorite ? t('actions.unstar') : t('actions.star')}
                        onClick={(e) => handleToggleFavorite(mat.id, e)}
                        className="text-slate-500 hover:text-amber-400"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            mat.isFavorite ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                      </button>
                      <div>
                        <p className="font-semibold text-white">{mat.title}</p>
                        <p className="text-[11px] text-slate-400 line-clamp-1">{mat.description}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300">
                      {getTypeIcon(mat.materialType)}
                      <span>{t(`types.${mat.materialType}`)}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {tClasses(`subjects.${mat.subjectCode}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-[11px] text-slate-400">{mat.gradeLevel}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Eye className="h-3 w-3" /> {mat.viewCount}
                      </span>
                      <span className="flex items-center gap-1">
                        <Share2 className="h-3 w-3" /> {mat.shareCount}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        aria-label={t('actions.share')}
                        onClick={(e) => handleOpenShare(mat, e)}
                        className="p-1 rounded text-slate-400 hover:text-sky-300"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('actions.duplicate')}
                        onClick={(e) => handleDuplicate(mat.id, e)}
                        className="p-1 rounded text-slate-400 hover:text-sky-300"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('actions.delete')}
                        onClick={(e) => handleDelete(mat.id, e)}
                        className="p-1 rounded text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL 1: Create Folder Modal */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-sky-400" />
                <span>{t('folderModal.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFolder} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300">
                  {t('folderModal.nameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder={t('folderModal.namePlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-xs text-slate-400 hover:text-white"
                >
                  {t('folderModal.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95"
                >
                  {busy ? t('folderModal.submitting') : t('folderModal.submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Upload Material Modal (Real File Input + FormData POST /api/v1/materials/upload) */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-sky-400" />
                <span>{t('uploadModal.title')}</span>
              </h3>
              <button
                type="button"
                onClick={resetUploadModal}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMaterial} className="mt-4 space-y-3.5 text-xs">
              {uploadError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-300">
                  {t('uploadModal.titleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  placeholder={t('uploadModal.titlePlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300">
                  {t('uploadModal.descriptionLabel')}
                </label>
                <textarea
                  rows={2}
                  value={uploadForm.description}
                  onChange={(e) =>
                    setUploadForm({ ...uploadForm, description: e.target.value })
                  }
                  placeholder={t('uploadModal.descriptionPlaceholder')}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300">
                    {t('uploadModal.typeLabel')}
                  </label>
                  <select
                    value={uploadForm.materialType}
                    onChange={(e) => {
                      setUploadError(null);
                      setUploadForm({
                        ...uploadForm,
                        materialType: e.target.value as MaterialType,
                      });
                    }}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  >
                    <option value="DOCUMENT">{t('types.DOCUMENT')}</option>
                    <option value="IMAGE">{t('types.IMAGE')}</option>
                    <option value="AUDIO">{t('types.AUDIO')}</option>
                    <option value="WORKSHEET">{t('types.WORKSHEET')}</option>
                    <option value="LESSON_PLAN">{t('types.LESSON_PLAN')}</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-300">
                    {t('uploadModal.subjectLabel')}
                  </label>
                  <select
                    value={uploadForm.subjectCode}
                    onChange={(e) =>
                      setUploadForm({
                        ...uploadForm,
                        subjectCode: e.target.value as SubjectCode,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  >
                    {SUBJECT_CODES.map((code) => (
                      <option key={code} value={code}>
                        {tClasses(`subjects.${code}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300">
                    {t('uploadModal.gradeLabel')}
                  </label>
                  <input
                    type="text"
                    value={uploadForm.gradeLevel}
                    onChange={(e) =>
                      setUploadForm({ ...uploadForm, gradeLevel: e.target.value })
                    }
                    placeholder={t('uploadModal.gradePlaceholder')}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-300">
                    {t('uploadModal.proficiencyLabel')}
                  </label>
                  <select
                    value={uploadForm.proficiencyLevel}
                    onChange={(e) =>
                      setUploadForm({
                        ...uploadForm,
                        proficiencyLevel: e.target.value as ProficiencyLevel,
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  >
                    {PROFICIENCY_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {tClasses(`proficiencyLevels.${lvl}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-300">
                  {t('uploadModal.tagsLabel')}
                </label>
                <input
                  type="text"
                  value={uploadForm.tags}
                  onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
                  placeholder={t('uploadModal.tagsPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              {/* Real File Attachment Input */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-300">
                  {t('uploadModal.fileLabel')}
                </label>
                <label className="block cursor-pointer rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-center hover:border-sky-500/50 transition-colors">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={FILE_ACCEPT_ATTR}
                    onChange={handleFileInputChange}
                    className="sr-only"
                  />
                  <UploadCloud className="mx-auto h-6 w-6 text-sky-400 mb-1" />
                  <p className="text-xs text-slate-200 font-medium">
                    {selectedFile
                      ? t('uploadModal.fileSelectedLabel', {
                          name: selectedFile.name,
                          size: formatFileSize(selectedFile.size),
                        })
                      : t('uploadModal.fileDropPrompt')}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">{t('uploadModal.fileHint')}</p>
                </label>

                {selectedFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-medium"
                  >
                    {t('uploadModal.clearFile')}
                  </button>
                )}

                {!requiresPhysicalFile(uploadForm.materialType) && (
                  <p className="text-[11px] text-slate-400">{t('uploadModal.optionalFileHint')}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetUploadModal}
                  className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-slate-400 hover:text-white"
                >
                  {t('uploadModal.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#0EA5E9] px-4 py-2 font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
                >
                  {busy
                    ? t('uploadModal.uploading')
                    : selectedFile
                      ? t('uploadModal.submitUpload')
                      : t('uploadModal.submitSaveNote')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Create Flashcard Set Modal */}
      {flashcardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-purple-400" />
                <span>{t('flashcardModal.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFlashcardModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFlashcards} className="mt-4 space-y-4 text-xs">
              {flashcardError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{flashcardError}</span>
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-300">
                  {t('flashcardModal.setTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={flashcardForm.title}
                  onChange={(e) =>
                    setFlashcardForm({ ...flashcardForm, title: e.target.value })
                  }
                  placeholder={t('flashcardModal.setTitlePlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300">
                  {t('flashcardModal.descriptionLabel')}
                </label>
                <input
                  type="text"
                  value={flashcardForm.description}
                  onChange={(e) =>
                    setFlashcardForm({ ...flashcardForm, description: e.target.value })
                  }
                  placeholder={t('flashcardModal.descriptionPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-300">
                    {t('flashcardModal.cardsHeading', {
                      count: flashcardForm.cards.length,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFlashcardForm((prev) => ({
                        ...prev,
                        cards: [
                          ...prev.cards,
                          { term: '', definition: '', phonetic: '', example: '' },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-purple-300 hover:text-purple-200 font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('flashcardModal.addCard')}</span>
                  </button>
                </div>

                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {flashcardForm.cards.map((card, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={card.term}
                          onChange={(e) => {
                            const updated = [...flashcardForm.cards];
                            updated[idx] = { ...updated[idx], term: e.target.value };
                            setFlashcardForm({ ...flashcardForm, cards: updated });
                          }}
                          placeholder={t('flashcardModal.termPlaceholder')}
                          className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                        />
                        <input
                          type="text"
                          value={card.definition}
                          onChange={(e) => {
                            const updated = [...flashcardForm.cards];
                            updated[idx] = { ...updated[idx], definition: e.target.value };
                            setFlashcardForm({ ...flashcardForm, cards: updated });
                          }}
                          placeholder={t('flashcardModal.definitionPlaceholder')}
                          className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={card.phonetic}
                          onChange={(e) => {
                            const updated = [...flashcardForm.cards];
                            updated[idx] = { ...updated[idx], phonetic: e.target.value };
                            setFlashcardForm({ ...flashcardForm, cards: updated });
                          }}
                          placeholder={t('flashcardModal.phoneticPlaceholder')}
                          className="h-8 w-40 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
                        />
                        <input
                          type="text"
                          value={card.example}
                          onChange={(e) => {
                            const updated = [...flashcardForm.cards];
                            updated[idx] = { ...updated[idx], example: e.target.value };
                            setFlashcardForm({ ...flashcardForm, cards: updated });
                          }}
                          placeholder={t('flashcardModal.examplePlaceholder')}
                          className="h-8 flex-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
                        />
                        {flashcardForm.cards.length > 1 && (
                          <button
                            type="button"
                            aria-label={t('flashcardModal.removeCard')}
                            onClick={() =>
                              setFlashcardForm((prev) => ({
                                ...prev,
                                cards: prev.cards.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFlashcardModalOpen(false)}
                  className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-slate-400 hover:text-white"
                >
                  {t('flashcardModal.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-purple-600 px-4 py-2 font-semibold text-white shadow hover:bg-purple-500 disabled:opacity-50"
                >
                  {busy ? t('flashcardModal.submitting') : t('flashcardModal.submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHARING DRAWER */}
      {shareDrawerOpen && selectedMaterialForShare && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-md border-l border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Share2 className="h-4 w-4 text-sky-400" />
                  <span>{t('share.drawerTitle')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShareDrawerOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs">
                <span className="text-[10px] uppercase font-bold text-sky-400">
                  {t(`types.${selectedMaterialForShare.materialType}`)}
                </span>
                <h4 className="font-semibold text-white mt-0.5">
                  {selectedMaterialForShare.title}
                </h4>
              </div>

              {shareSuccess && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{t('share.sharedSuccess')}</span>
                </div>
              )}

              {shareError && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{shareError}</span>
                </div>
              )}

              <div className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-300">
                    {t('share.targetTypeLabel')}
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShareTargetType('CLASS');
                        setSelectedTargetId(classes[0]?.id || '');
                      }}
                      className={`rounded-xl border py-2 text-center font-medium transition-colors ${
                        shareTargetType === 'CLASS'
                          ? 'border-sky-500 bg-sky-500/10 text-sky-300 font-semibold'
                          : 'border-[#1E293B] bg-[#0B131E] text-slate-400'
                      }`}
                    >
                      {t('share.targetClass')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShareTargetType('STUDENT');
                        setSelectedTargetId(students[0]?.id || '');
                      }}
                      className={`rounded-xl border py-2 text-center font-medium transition-colors ${
                        shareTargetType === 'STUDENT'
                          ? 'border-sky-500 bg-sky-500/10 text-sky-300 font-semibold'
                          : 'border-[#1E293B] bg-[#0B131E] text-slate-400'
                      }`}
                    >
                      {t('share.targetStudent')}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-300">
                    {shareTargetType === 'CLASS'
                      ? t('share.selectClassLabel')
                      : t('share.selectStudentLabel')}
                  </label>
                  {(shareTargetType === 'CLASS' ? classes.length : students.length) === 0 ? (
                    <p className="mt-1.5 rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-3 text-slate-400">
                      {t('share.noTargetsAvailable')}
                    </p>
                  ) : (
                    <select
                      value={selectedTargetId}
                      onChange={(e) => setSelectedTargetId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                    >
                      {shareTargetType === 'CLASS'
                        ? classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.classType})
                            </option>
                          ))
                        : students.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName} {s.contactEmail ? `(${s.contactEmail})` : ''}
                            </option>
                          ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#1E293B] flex gap-2">
              <button
                type="button"
                onClick={() => setShareDrawerOpen(false)}
                className="flex-1 rounded-xl border border-[#1E293B] py-2 text-xs text-slate-400 hover:text-white"
              >
                {t('share.close')}
              </button>
              <button
                type="button"
                disabled={busy || !selectedTargetId}
                onClick={handleExecuteShare}
                className="flex-1 rounded-xl bg-[#0EA5E9] py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
              >
                {busy ? t('share.sharing') : t('share.confirmShare')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
