'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  Eye,
  FileCode,
  FileText,
  Image as ImageIcon,
  Layers,
  Music,
  Search,
  Volume2,
} from 'lucide-react';
import type {
  MaterialSummaryDTO,
  MaterialType,
} from '@/modules/materials/contracts/material-contract';
import type { ClassSummaryDTO } from '@/types';

interface StudentMaterialsClientProps {
  locale: 'vi' | 'en';
  initialMaterials: MaterialSummaryDTO[];
  classes: ClassSummaryDTO[];
  initialClassId?: string;
  initialSearch?: string;
}

export function StudentMaterialsClient({
  locale,
  initialMaterials,
  classes,
  initialClassId,
  initialSearch = '',
}: StudentMaterialsClientProps) {
  const router = useRouter();
  const t = useTranslations('materials');
  const tClasses = useTranslations('classes');

  const [selectedClassId, setSelectedClassId] = React.useState<string>(
    initialClassId ?? 'ALL',
  );
  const [search, setSearch] = React.useState(initialSearch);
  const [selectedType, setSelectedType] = React.useState<string>('ALL');

  const [dictInput, setDictInput] = React.useState('');
  const [dictResult, setDictResult] = React.useState<string | null>(null);

  const filteredMaterials = React.useMemo(() => {
    return initialMaterials.filter((m) => {
      if (selectedType !== 'ALL' && m.materialType !== selectedType) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = m.title.toLowerCase().includes(q);
        const matchDesc = (m.description ?? '').toLowerCase().includes(q);
        const matchTag = m.tags.some((tag) => tag.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchTag) return false;
      }
      return true;
    });
  }, [initialMaterials, selectedType, search]);

  const handleClassChange = (nextClassId: string) => {
    setSelectedClassId(nextClassId);
    const params = new URLSearchParams();
    if (nextClassId !== 'ALL') {
      params.set('classId', nextClassId);
    }
    if (search.trim()) {
      params.set('search', search.trim());
    }
    const qs = params.toString();
    router.push(`/${locale}/student/materials${qs ? `?${qs}` : ''}`);
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dictInput.trim()) return;
    const word = dictInput.trim().toLowerCase();
    if (word === 'ubiquitous') {
      setDictResult(
        'ubiquitous /juːˈbɪk.wɪ.təs/ (adj): Có mặt ở khắp mọi nơi, phổ biến.',
      );
    } else if (word === 'pragmatic') {
      setDictResult(
        'pragmatic /præɡˈmæt.ɪk/ (adj): Thực tế, coi trọng hiệu quả thực hành.',
      );
    } else if (word === 'eloquent') {
      setDictResult('eloquent /ˈel.ə.kwənt/ (adj): Hùng hồn, lưu loát.');
    } else {
      setDictResult(t('student.quickDictFallback', { word }));
    }
  };

  const handlePronounce = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      window.speechSynthesis.speak(u);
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
        return <BookOpen className="h-5 w-5 text-indigo-400" />;
      case 'WORKSHEET':
        return <FileCode className="h-5 w-5 text-rose-400" />;
      default:
        return <FileText className="h-5 w-5 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131E2B] to-[#0B131E] p-6">
        <h1 className="text-xl font-bold text-white sm:text-2xl font-heading">
          {t('student.title')}
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-xl">{t('student.subtitle')}</p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('student.searchPlaceholder')}
              className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <select
            value={selectedClassId}
            onChange={(e) => handleClassChange(e.target.value)}
            aria-label={t('student.allClasses')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{t('student.allClasses')}</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            aria-label={t('filterAllTypes')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-slate-300 outline-none focus:border-[#0EA5E9]"
          >
            <option value="ALL">{t('filterAllTypes')}</option>
            <option value="DOCUMENT">{t('types.DOCUMENT')}</option>
            <option value="IMAGE">{t('types.IMAGE')}</option>
            <option value="AUDIO">{t('types.AUDIO')}</option>
            <option value="FLASHCARD_SET">{t('types.FLASHCARD_SET')}</option>
            <option value="WORKSHEET">{t('types.WORKSHEET')}</option>
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {filteredMaterials.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B] p-10 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-slate-600 mb-2" />
              <p className="text-xs text-slate-400">{t('student.emptyMaterials')}</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredMaterials.map((mat) => (
                <div
                  key={mat.id}
                  onClick={() => router.push(`/${locale}/student/materials/${mat.id}`)}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4.5 hover:border-sky-500/40 hover:shadow-xl hover:shadow-sky-500/5 transition-all cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B131E] border border-[#243244]">
                          {getTypeIcon(mat.materialType)}
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-sky-400">
                            {t(`types.${mat.materialType}`)}
                          </span>
                          <h3 className="text-xs font-bold text-white group-hover:text-sky-300 transition-colors line-clamp-1">
                            {mat.title}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {mat.description && (
                      <p className="mt-2 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {mat.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1">
                      <span className="rounded bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                        {tClasses(`subjects.${mat.subjectCode}`)}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                        {mat.gradeLevel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#1E293B] flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Eye className="h-3 w-3 text-slate-500" />
                      <span>{t('student.viewsLabel', { count: mat.viewCount })}</span>
                    </span>
                    <span className="text-sky-400 font-semibold text-[11px] group-hover:translate-x-0.5 transition-transform">
                      {t('student.openAndStudy')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar Mini Widgets */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-sky-400" />
              <span>{t('student.quickDictTitle')}</span>
            </h3>

            <form onSubmit={handleLookup} className="flex gap-1.5">
              <input
                type="text"
                value={dictInput}
                onChange={(e) => setDictInput(e.target.value)}
                placeholder={t('student.quickDictPlaceholder')}
                className="h-8 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#0EA5E9] px-3 text-xs font-semibold text-white shadow"
              >
                {t('student.quickDictBtn')}
              </button>
            </form>

            {dictResult && (
              <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs space-y-2">
                <p className="text-slate-200 font-medium">{dictResult}</p>
                <button
                  type="button"
                  onClick={() => handlePronounce(dictInput)}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-semibold"
                >
                  <Volume2 className="h-3 w-3" />
                  <span>{t('student.quickDictPronounce')}</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Music className="h-4 w-4 text-amber-400" />
              <span>{t('student.listeningTipTitle')}</span>
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('student.listeningTipBody')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
