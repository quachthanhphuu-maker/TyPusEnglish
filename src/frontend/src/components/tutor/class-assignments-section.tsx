'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Send,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  createQuickClassAssignmentAction,
  listClassAssignmentsForTutorAction,
} from '@/modules/assessments/actions';
import type { TutorClassAssignmentItemDTO } from '@/modules/assessments/contracts/assessment-contract';

interface StagedUploadItem {
  id: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  previewUrl: string | null;
}

export interface ClassAssignmentsSectionProps {
  classId: string;
  locale: string;
}

function getDefaultDueAtLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(21, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ClassAssignmentsSection({
  classId,
  locale,
}: ClassAssignmentsSectionProps) {
  const isEn = locale === 'en';
  const tAssess = useTranslations('assessments');

  const tr = React.useCallback(
    (key: string, viFallback: string, enFallback: string, values?: Record<string, string | number>) => {
      const fullKey = `quickClass.${key}`;
      if (typeof tAssess.has === 'function' && tAssess.has(fullKey as never)) {
        return tAssess(fullKey as never, values as never);
      }
      let text = isEn ? enFallback : viFallback;
      if (values) {
        for (const [k, v] of Object.entries(values)) {
          text = text.replace(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [isEn, tAssess],
  );

  const [assignments, setAssignments] = React.useState<TutorClassAssignmentItemDTO[]>([]);
  const [loadingList, setLoadingList] = React.useState(true);
  const [stagedUploads, setStagedUploads] = React.useState<StagedUploadItem[]>([]);
  const [dueAtLocal, setDueAtLocal] = React.useState<string>(getDefaultDueAtLocal);
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const fetchAssignments = React.useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await listClassAssignmentsForTutorAction(classId);
      if (res.success) {
        setAssignments(res.data);
      } else {
        setErrorMsg(
          tr(
            'loadError',
            'Không thể tải danh sách bài tập của lớp.',
            'Failed to load class assignments.',
          ),
        );
      }
    } finally {
      setLoadingList(false);
    }
  }, [classId, tr]);

  React.useEffect(() => {
    void fetchAssignments();
  }, [fetchAssignments]);

  React.useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  // Cleanup object URLs on unmount
  React.useEffect(() => {
    return () => {
      for (const item of stagedUploads) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [stagedUploads]);

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setErrorMsg(null);
    setUploading(true);

    try {
      const newlyUploaded: StagedUploadItem[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('scope', 'ASSIGNMENT_DRAFT');

        const response = await fetch('/api/v1/assessments/attachments/upload', {
          method: 'POST',
          body: formData,
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.data?.id) {
          throw new Error(payload?.errorCode || 'UPLOAD_FAILED');
        }

        const data = payload.data as {
          id: string;
          fileName: string;
          detectedMimeType: string;
          sizeBytes: number;
        };

        const isImage =
          data.detectedMimeType?.startsWith('image/') ||
          file.type.startsWith('image/');

        newlyUploaded.push({
          id: data.id,
          fileName: data.fileName || file.name,
          detectedMimeType: data.detectedMimeType || file.type || 'application/octet-stream',
          sizeBytes: data.sizeBytes ?? file.size,
          previewUrl: isImage ? URL.createObjectURL(file) : null,
        });
      }

      setStagedUploads((prev) => [...prev, ...newlyUploaded]);
    } catch {
      setErrorMsg(
        tr(
          'uploadError',
          'Tải tệp lên thất bại. Vui lòng kiểm tra định dạng (PDF, DOCX, PNG, JPG, WEBP) và dung lượng.',
          'File upload failed. Please check file format (PDF, DOCX, PNG, JPG, WEBP) and size.',
        ),
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    void uploadFiles(files);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    void uploadFiles(files);
  };

  const removeStagedFile = (id: string) => {
    setStagedUploads((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setToastMsg(null);

    if (stagedUploads.length === 0) {
      setErrorMsg(
        tr(
          'fileRequiredError',
          'Vui lòng tải lên ít nhất 1 tệp hoặc hình ảnh bài tập.',
          'Please upload at least 1 assignment file or image.',
        ),
      );
      return;
    }

    if (!dueAtLocal || Number.isNaN(Date.parse(dueAtLocal))) {
      setErrorMsg(
        tr(
          'dueAtRequiredError',
          'Vui lòng chọn ngày và giờ hạn nộp.',
          'Please choose a valid due date and time.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createQuickClassAssignmentAction({
        classId,
        attachmentIds: stagedUploads.map((item) => item.id),
        dueAt: new Date(dueAtLocal).toISOString(),
      });

      if (!res.success) {
        setErrorMsg(
          tr(
            'createError',
            'Không thể giao bài tập. Vui lòng thử lại.',
            'Failed to assign homework. Please try again.',
          ),
        );
        return;
      }

      for (const item of stagedUploads) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      setStagedUploads([]);
      setDueAtLocal(getDefaultDueAtLocal());
      setToastMsg(
        tr(
          'assignSuccessToast',
          'Đã giao bài tập cho cả lớp thành công!',
          'Assignment published to the class successfully!',
        ),
      );
      await fetchAssignments();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Quick Assign Card */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <UploadCloud className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              {tr('quickAssignTitle', 'Giao bài tập nhanh', 'Quick Assign')}
            </h2>
            <p className="text-xs text-slate-400">
              {tr(
                'quickAssignSubtitle',
                'Tải lên file hoặc ảnh bài tập và chọn ngày giờ — học sinh trong lớp sẽ thấy ngay.',
                'Upload a file or image and pick a date & time — students in this class see it immediately.',
              )}
            </p>
          </div>
        </div>

        {toastMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{toastMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleQuickAssign} className="space-y-4">
          {/* Drag-and-drop / click Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
              isDragging
                ? 'border-sky-400 bg-sky-500/15'
                : 'border-[#243244] bg-[#0B131E] hover:border-sky-500/60 hover:bg-[#0F1B2B]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin text-sky-400" aria-hidden="true" />
            ) : (
              <UploadCloud className="h-7 w-7 text-sky-400" aria-hidden="true" />
            )}
            <p className="mt-2 text-sm font-semibold text-white">
              {uploading
                ? tr('uploading', 'Đang tải tệp lên...', 'Uploading files...')
                : tr('uploadDropzoneLabel', 'Upload File hoặc Ảnh', 'Upload File or Image')}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {tr(
                'uploadDropzoneHint',
                'Kéo thả hoặc nhấn để chọn (PDF, DOCX, PNG, JPG, WEBP)',
                'Drag & drop or click to browse (PDF, DOCX, PNG, JPG, WEBP)',
              )}
            </p>
          </div>

          {/* Staged Uploads Preview */}
          {stagedUploads.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {stagedUploads.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[#243244] bg-[#0B131E] p-2.5"
                >
                  {item.previewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.previewUrl}
                      alt={item.fileName}
                      className="h-12 w-12 shrink-0 rounded-lg object-cover border border-[#1E293B]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-300">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {item.fileName}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatBytes(item.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeStagedFile(item.id)}
                    aria-label={tr('removeFile', 'Xóa tệp', 'Remove file')}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Date & Time + Submit */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor={`quick-due-at-${classId}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-300"
              >
                <CalendarClock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>{tr('dateTimeLabel', 'Ngày & Giờ', 'Date & Time')}</span>
              </label>
              <input
                id={`quick-due-at-${classId}`}
                type="datetime-local"
                required
                value={dueAtLocal}
                onChange={(e) => setDueAtLocal(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-sm text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || uploading || stagedUploads.length === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{tr('assignButton', 'Giao bài tập', 'Assign')}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Class Assignments List */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <h3 className="text-base font-bold text-white">
              {tr('listTitle', 'Bài tập của lớp', 'Class Assignments')}
            </h3>
          </div>
          <span className="rounded-lg bg-[#0B131E] px-2.5 py-1 text-xs font-semibold text-slate-300">
            {assignments.length}
          </span>
        </div>

        {loadingList ? (
          <div className="space-y-2.5">
            <div className="h-20 animate-pulse rounded-xl bg-[#0B131E]" />
            <div className="h-20 animate-pulse rounded-xl bg-[#0B131E]" />
          </div>
        ) : assignments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
            {tr(
              'emptyList',
              'Chưa có bài tập nào trong lớp này. Hãy tải file hoặc ảnh ở trên để giao bài tập đầu tiên.',
              'No assignments in this class yet. Upload a file or image above to assign the first one.',
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {assignments.map((item) => {
              const formattedDue = new Date(item.dueAt).toLocaleString(
                isEn ? 'en-US' : 'vi-VN',
              );
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      <p className="flex items-center gap-1.5 text-xs text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                        <span>
                          {tr('dueLabel', 'Hạn nộp: {date}', 'Due: {date}', {
                            date: formattedDue,
                          })}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300">
                        {tr(
                          'submissionCount',
                          '{submitted}/{total} đã nộp',
                          '{submitted}/{total} submitted',
                          {
                            submitted: item.submissionCount,
                            total: item.assignedCount,
                          },
                        )}
                      </span>
                      <Link
                        href={`/${locale}/tutor/assignments/${item.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-white"
                      >
                        <span>{tr('viewSubmissions', 'Xem bài nộp', 'Submissions')}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {item.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.attachments.map((att) => {
                        const isImage = att.detectedMimeType?.startsWith('image/');
                        return (
                          <a
                            key={att.id}
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={att.fileName}
                            className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#131E2B] px-3 py-1.5 text-xs text-slate-200 hover:border-sky-500/50 hover:text-white"
                          >
                            {isImage ? (
                              <ImageIcon className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                            )}
                            <span className="max-w-[200px] truncate">{att.fileName}</span>
                            <Download className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
