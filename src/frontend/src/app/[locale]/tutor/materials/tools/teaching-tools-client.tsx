'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  FileCode,
  Music,
  Paperclip,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AudioMetadataDTO,
  DictionaryEntryDTO,
  LessonPlanDTO,
  MaterialDetailDTO,
  MaterialErrorCode,
  MaterialSummaryDTO,
  SubjectCode,
  TimelineStageDTO,
} from '@/modules/materials/contracts/material-contract';
import {
  createLessonPlanAction,
  updateLessonPlanAction,
} from '@/modules/materials/actions';
import { AudioDrillPlayer } from '../_components/audio-drill-player';

interface TeachingToolsClientProps {
  locale: 'vi' | 'en';
  initialLessonPlans: LessonPlanDTO[];
  materials: MaterialSummaryDTO[];
}

const SUBJECT_CODES: SubjectCode[] = [
  'ENGLISH',
  'MATH',
  'PHYSICS',
  'CHEMISTRY',
  'LITERATURE',
  'SCIENCE',
  'OTHER',
];

const SAMPLE_DICTIONARY: Record<string, DictionaryEntryDTO> = {
  ubiquitous: {
    word: 'ubiquitous',
    phonetic: '/juːˈbɪk.wɪ.təs/',
    partOfSpeech: 'adjective',
    definitionVi: 'Có mặt ở khắp mọi nơi, phổ biến cùng lúc.',
    definitionEn: 'Present, appearing, or found everywhere.',
    examples: [
      'Smartphones are now ubiquitous in modern urban life.',
      'Coffee shops seem to be ubiquitous in this city.',
    ],
  },
  pragmatic: {
    word: 'pragmatic',
    phonetic: '/præɡˈmæt.ɪk/',
    partOfSpeech: 'adjective',
    definitionVi: 'Thực tế, coi trọng hiệu quả hơn lý thuyết suông.',
    definitionEn:
      'Dealing with things sensibly and realistically in a way that is based on practical rather than theoretical considerations.',
    examples: [
      'She takes a pragmatic approach to language coaching.',
      'We made a pragmatic decision based on available time.',
    ],
  },
  eloquent: {
    word: 'eloquent',
    phonetic: '/ˈel.ə.kwənt/',
    partOfSpeech: 'adjective',
    definitionVi: 'Hùng hồn, lưu loát, có tài hùng biện.',
    definitionEn:
      'Fluent or persuasive in speaking or writing; clearly expressing or indicating something.',
    examples: [
      'The student gave an eloquent presentation about climate solutions.',
      'His silence was an eloquent statement in itself.',
    ],
  },
  meticulous: {
    word: 'meticulous',
    phonetic: '/məˈtɪk.jə.ləs/',
    partOfSpeech: 'adjective',
    definitionVi: 'Tỉ mỉ, cẩn thận từng chi tiết nhỏ.',
    definitionEn: 'Showing great attention to detail; very careful and precise.',
    examples: [
      'The tutor was meticulous in grading students essays.',
      'She keeps meticulous study notes for each IELTS topic.',
    ],
  },
};

export function TeachingToolsClient({
  locale,
  initialLessonPlans,
  materials,
}: TeachingToolsClientProps) {
  const t = useTranslations('teachingTools');
  const tLp = useTranslations('lessonPlans');
  const tClasses = useTranslations('classes');
  const tMaterials = useTranslations('materials');

  const [activeTool, setActiveTool] = React.useState<
    'audio' | 'dictionary' | 'worksheet' | 'lessonPlan'
  >('audio');

  // 1. Audio Player State (Library Audio + Local Audio File)
  const audioMaterials = React.useMemo(
    () => materials.filter((m) => m.materialType === 'AUDIO'),
    [materials],
  );
  const [selectedAudioId, setSelectedAudioId] = React.useState<string>(
    audioMaterials[0]?.id ?? '',
  );
  const [loadedAudioDetail, setLoadedAudioDetail] = React.useState<MaterialDetailDTO | null>(
    null,
  );
  const [localAudioUrl, setLocalAudioUrl] = React.useState<string | null>(null);
  const [localAudioName, setLocalAudioName] = React.useState<string | null>(null);

  React.useEffect(() => {
    return () => {
      if (localAudioUrl) {
        URL.revokeObjectURL(localAudioUrl);
      }
    };
  }, [localAudioUrl]);

  React.useEffect(() => {
    if (!selectedAudioId) {
      setLoadedAudioDetail(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/v1/materials/${selectedAudioId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: MaterialDetailDTO } | MaterialDetailDTO | null) => {
        if (cancelled || !payload) return;
        const detail =
          'data' in payload && payload.data
            ? payload.data
            : ('id' in payload ? payload : null);
        if (detail) {
          setLoadedAudioDetail(detail);
        }
      })
      .catch(() => {
        // Offline / unit-test fallback: keep summary metadata if present
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAudioId]);

  const selectedAudioSummary = audioMaterials.find((m) => m.id === selectedAudioId) ?? null;
  const activeAudioMetadata: AudioMetadataDTO | null =
    loadedAudioDetail?.id === selectedAudioId
      ? loadedAudioDetail.audioMetadata ?? null
      : null;

  const activeAudioSrc = localAudioUrl
    ? localAudioUrl
    : selectedAudioSummary
      ? (selectedAudioSummary.previewUrl ??
        `/api/v1/materials/${selectedAudioSummary.id}/download?disposition=inline`)
      : null;

  const activeTrackLabel = localAudioName
    ? localAudioName
    : selectedAudioSummary?.title ?? null;

  const handleLocalAudioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localAudioUrl) {
      URL.revokeObjectURL(localAudioUrl);
    }
    setLocalAudioUrl(URL.createObjectURL(file));
    setLocalAudioName(file.name);
  };

  // 2. Bilingual Dictionary State
  const [dictQuery, setDictQuery] = React.useState('');
  const [dictResult, setDictResult] = React.useState<DictionaryEntryDTO | null>(
    SAMPLE_DICTIONARY.ubiquitous,
  );
  const [ttsSpeaking, setTtsSpeaking] = React.useState(false);

  const handleSearchDictionary = (e: React.FormEvent) => {
    e.preventDefault();
    const q = dictQuery.trim().toLowerCase();
    if (!q) return;
    if (SAMPLE_DICTIONARY[q]) {
      setDictResult(SAMPLE_DICTIONARY[q]);
    } else {
      setDictResult({
        word: q,
        phonetic: `/${q}/`,
        partOfSpeech: t('dictionary.fallbackPos'),
        definitionVi: t('dictionary.fallbackVi', { word: q }),
        definitionEn: t('dictionary.fallbackEn', { word: q }),
        examples: [t('dictionary.fallbackExample', { word: q })],
      });
    }
  };

  const handlePronounce = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      utterance.onstart = () => setTtsSpeaking(true);
      utterance.onend = () => setTtsSpeaking(false);
      utterance.onerror = () => setTtsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  // 3. Printable Worksheet State
  const [worksheetTitle, setWorksheetTitle] = React.useState(
    'Unit 4 Academic English Worksheet',
  );
  const [worksheetGrade, setWorksheetGrade] = React.useState('Grade 10 / B2');
  const [questions, setQuestions] = React.useState<string[]>([
    '1. Define the difference between simple past and present perfect with two illustrative examples.',
    '2. Rewrite the following sentence into the passive voice: "The students completed the final assignment yesterday."',
    '3. Fill in the blank with the correct preposition: "She is passionate ______ studying international relations."',
    '4. Write a 3-sentence summary of the main argument presented in the listening drill.',
  ]);

  const handlePrintWorksheet = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  // 4. Lesson Plan Builder State (Create + Edit + Attach Materials)
  const [lessonPlans, setLessonPlans] = React.useState<LessonPlanDTO[]>(initialLessonPlans);
  const [editingPlanId, setEditingPlanId] = React.useState<string | null>(null);
  const [lpTitle, setLpTitle] = React.useState(
    'IELTS Speaking Part 2 - Storytelling Framework',
  );
  const [lpSubject, setLpSubject] = React.useState<SubjectCode>('ENGLISH');
  const [lpGrade, setLpGrade] = React.useState('IELTS Foundation');
  const [lpDuration, setLpDuration] = React.useState(60);
  const [lpObjectives, setLpObjectives] = React.useState<string[]>([
    'Apply the PAST-PRESENT-FUTURE framework for Part 2 cue cards',
    'Expand vocabulary range with sensory adjectives and discourse markers',
  ]);
  const [lpStages, setLpStages] = React.useState<TimelineStageDTO[]>([
    {
      name: 'Warm-up & Fluency Drill',
      durationMinutes: 10,
      description: 'Quick 1-minute impromptu speaking round.',
    },
    {
      name: 'Core Strategy & Note-taking',
      durationMinutes: 20,
      description: 'Analyze cue card and practice 1-minute preparation notes.',
    },
    {
      name: 'Guided Practice & Feedback',
      durationMinutes: 20,
      description: 'Pair practice with rubric scoring.',
    },
    {
      name: 'Action Plan & Assignment',
      durationMinutes: 10,
      description: 'Assign voice note recording homework.',
    },
  ]);
  const [lpAttachedIds, setLpAttachedIds] = React.useState<string[]>([]);
  const [lpNotes, setLpNotes] = React.useState('');
  const [busyLp, setBusyLp] = React.useState(false);
  const [lpNotice, setLpNotice] = React.useState<string | null>(null);
  const [lpError, setLpError] = React.useState<string | null>(null);

  const handleLoadPlanForEdit = (plan: LessonPlanDTO) => {
    setEditingPlanId(plan.id);
    setLpTitle(plan.title);
    setLpSubject(plan.subjectCode);
    setLpGrade(plan.gradeLevel);
    setLpDuration(plan.durationMinutes);
    setLpObjectives(plan.objectives.length > 0 ? plan.objectives : ['']);
    setLpStages(plan.timelineStages);
    setLpAttachedIds(plan.attachedMaterialIds ?? []);
    setLpNotes(plan.notes ?? '');
    setLpNotice(null);
    setLpError(null);
  };

  const handleStartNewPlan = () => {
    setEditingPlanId(null);
    setLpTitle('');
    setLpSubject('ENGLISH');
    setLpGrade('Grade 10');
    setLpDuration(60);
    setLpObjectives(['']);
    setLpStages([
      {
        name: tLp('newStageDefaultName'),
        durationMinutes: 20,
        description: tLp('newStageDefaultDesc'),
      },
    ]);
    setLpAttachedIds([]);
    setLpNotes('');
    setLpNotice(null);
    setLpError(null);
  };

  const toggleAttachedMaterial = (materialId: string) => {
    setLpAttachedIds((prev) =>
      prev.includes(materialId)
        ? prev.filter((id) => id !== materialId)
        : [...prev, materialId],
    );
  };

  const handleSaveLessonPlan = async () => {
    const cleanTitle = lpTitle.trim();
    const cleanObjectives = lpObjectives.map((o) => o.trim()).filter(Boolean);
    if (!cleanTitle || cleanObjectives.length === 0 || busyLp) {
      setLpError(tMaterials('errors.VALIDATION_ERROR'));
      return;
    }

    setBusyLp(true);
    setLpError(null);
    setLpNotice(null);
    try {
      if (editingPlanId) {
        const res = await updateLessonPlanAction(editingPlanId, {
          title: cleanTitle,
          subjectCode: lpSubject,
          gradeLevel: lpGrade.trim() || 'ALL',
          durationMinutes: lpDuration,
          objectives: cleanObjectives,
          timelineStages: lpStages,
          attachedMaterialIds: lpAttachedIds,
          notes: lpNotes.trim() || null,
        });
        if (res.success) {
          setLessonPlans((prev) =>
            prev.map((p) => (p.id === editingPlanId ? res.data : p)),
          );
          setLpNotice(tLp('updatedSuccess'));
        } else {
          setLpError(tMaterials(`errors.${res.errorCode as MaterialErrorCode}`));
        }
      } else {
        const res = await createLessonPlanAction({
          title: cleanTitle,
          subjectCode: lpSubject,
          gradeLevel: lpGrade.trim() || 'ALL',
          durationMinutes: lpDuration,
          objectives: cleanObjectives,
          timelineStages: lpStages,
          attachedMaterialIds: lpAttachedIds,
          notes: lpNotes.trim() || null,
        });
        if (res.success) {
          setLessonPlans((prev) => [res.data, ...prev]);
          setEditingPlanId(res.data.id);
          setLpNotice(tLp('savedSuccess'));
        } else {
          setLpError(tMaterials(`errors.${res.errorCode as MaterialErrorCode}`));
        }
      }
    } finally {
      setBusyLp(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header (hidden during print) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href={`/${locale}/tutor/materials`}
            aria-label={t('backToMaterials')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:border-[#334155] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-white font-heading">{t('title')}</h1>
            <p className="text-xs text-slate-400 mt-0.5">{t('subtitle')}</p>
          </div>
        </div>

        <Link
          href={`/${locale}/tutor/materials/whiteboard`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{t('openWhiteboard')}</span>
        </Link>
      </div>

      {/* Tool Selector Tabs (hidden during print) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2 text-xs font-semibold print:hidden">
        <button
          type="button"
          onClick={() => setActiveTool('audio')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors ${
            activeTool === 'audio'
              ? 'bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/20 font-bold'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Music className="h-4 w-4" />
          <span>{t('tabs.audio')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('dictionary')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors ${
            activeTool === 'dictionary'
              ? 'bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/20 font-bold'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>{t('tabs.dictionary')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('worksheet')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors ${
            activeTool === 'worksheet'
              ? 'bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/20 font-bold'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileCode className="h-4 w-4" />
          <span>{t('tabs.worksheet')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('lessonPlan')}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 transition-colors ${
            activeTool === 'lessonPlan'
              ? 'bg-[#0EA5E9] text-white shadow-lg shadow-[#0EA5E9]/20 font-bold'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>{t('tabs.lessonPlan')}</span>
        </button>
      </div>

      {/* TOOL 1: REAL HTML5 AUDIO PLAYER WITH 0.5x–2x, A-B LOOP & TRANSCRIPT */}
      {activeTool === 'audio' && (
        <div className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 rounded-2xl border border-[#243244] bg-[#0B131E] p-4 text-xs">
            <div>
              <label className="font-semibold text-slate-300">
                {t('audioPlayer.sourceLibraryLabel')}
              </label>
              {audioMaterials.length === 0 ? (
                <p className="mt-1.5 text-slate-400">{t('audioPlayer.noLibraryAudio')}</p>
              ) : (
                <select
                  value={selectedAudioId}
                  onChange={(e) => {
                    if (localAudioUrl) {
                      URL.revokeObjectURL(localAudioUrl);
                      setLocalAudioUrl(null);
                      setLocalAudioName(null);
                    }
                    setSelectedAudioId(e.target.value);
                  }}
                  className="mt-1.5 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
                >
                  {audioMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-300">
                {t('audioPlayer.localFileLabel')}
              </label>
              <label className="mt-1.5 flex h-9 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/10 px-3 font-semibold text-sky-300 hover:bg-sky-500/20">
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg"
                  onChange={handleLocalAudioChange}
                  className="sr-only"
                />
                <Upload className="h-3.5 w-3.5" />
                <span>{t('audioPlayer.chooseLocalAudio')}</span>
              </label>
              {activeTrackLabel && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {t('audioPlayer.activeTrackLabel', { name: activeTrackLabel })}
                </p>
              )}
            </div>
          </div>

          <AudioDrillPlayer
            audioSrc={activeAudioSrc}
            initialDurationSeconds={activeAudioMetadata?.durationSeconds}
            initialLoopPoints={activeAudioMetadata?.loopPoints}
            transcripts={activeAudioMetadata?.transcripts ?? []}
            labels={{
              title: activeTrackLabel || t('audioPlayer.title'),
              subtitle: t('audioPlayer.subtitle'),
              setA: t('audioPlayer.setA'),
              setB: t('audioPlayer.setB'),
              pointA: (seconds) => t('audioPlayer.pointA', { seconds }),
              pointB: (seconds) => t('audioPlayer.pointB', { seconds }),
              clearLoop: t('audioPlayer.clearLoop'),
              transcriptHeading: t('audioPlayer.transcriptHint'),
              emptyTranscript: t('audioPlayer.emptyTranscript'),
              noSourceHint: t('audioPlayer.noAudioSourceHint'),
            }}
          />
        </div>
      )}

      {/* TOOL 2: ENGLISH-VIETNAMESE DICTIONARY WITH TTS */}
      {activeTool === 'dictionary' && (
        <div className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
          <div className="border-b border-[#1E293B] pb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-sky-400" />
              <span>{t('dictionary.title')}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{t('dictionary.subtitle')}</p>
          </div>

          <form onSubmit={handleSearchDictionary} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                placeholder={t('dictionary.searchPlaceholder')}
                className="h-11 w-full rounded-2xl border border-[#1E293B] bg-[#0B131E] pl-10 pr-4 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>
            <button
              type="submit"
              className="rounded-2xl bg-[#0EA5E9] px-5 text-xs font-semibold text-white shadow hover:opacity-95"
            >
              {t('dictionary.lookupBtn')}
            </button>
          </form>

          {dictResult && (
            <div className="rounded-2xl border border-[#243244] bg-[#0B131E] p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-2xl font-black text-white">{dictResult.word}</h2>
                  <div className="mt-1 flex items-center gap-2">
                    {dictResult.phonetic && (
                      <span className="font-mono text-xs font-semibold text-sky-400">
                        {dictResult.phonetic}
                      </span>
                    )}
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400 uppercase">
                      {dictResult.partOfSpeech}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handlePronounce(dictResult.word)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                    ttsSpeaking
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300 ring-2 ring-sky-400'
                      : 'border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                  }`}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>
                    {ttsSpeaking ? t('dictionary.speaking') : t('dictionary.pronounce')}
                  </span>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-[#1E293B]">
                <div className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-4">
                  <span className="text-[10px] uppercase font-bold text-sky-400">
                    {t('dictionary.vietnameseMeaning')}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {dictResult.definitionVi}
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-4">
                  <span className="text-[10px] uppercase font-bold text-amber-400">
                    {t('dictionary.englishExplanation')}
                  </span>
                  <p className="mt-1 text-sm text-slate-200">{dictResult.definitionEn}</p>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <span className="text-[10px] uppercase font-bold text-slate-400">
                  {t('dictionary.exampleSentences')}
                </span>
                {dictResult.examples.map((ex, idx) => (
                  <p
                    key={idx}
                    className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-3 text-xs italic text-slate-300 border-l-4 border-l-sky-500"
                  >
                    &quot;{ex}&quot;
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 3: PRINTABLE WORKSHEET GENERATOR (print-optimized CSS) */}
      {activeTool === 'worksheet' && (
        <div className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6 print:border-0 print:bg-white print:p-0 print:rounded-none">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1E293B] pb-4 print:hidden">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileCode className="h-5 w-5 text-rose-400" />
                <span>{t('worksheet.title')}</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{t('worksheet.subtitle')}</p>
            </div>

            <button
              type="button"
              onClick={handlePrintWorksheet}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95"
            >
              <Printer className="h-4 w-4" />
              <span>{t('worksheet.print')}</span>
            </button>
          </div>

          <div className="space-y-4 print:hidden text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold text-slate-300">
                  {t('worksheet.worksheetTitleLabel')}
                </label>
                <input
                  type="text"
                  value={worksheetTitle}
                  onChange={(e) => setWorksheetTitle(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">
                  {t('worksheet.gradeTargetLabel')}
                </label>
                <input
                  type="text"
                  value={worksheetGrade}
                  onChange={(e) => setWorksheetGrade(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">
                  {t('worksheet.questionsHeading')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuestions((prev) => [
                      ...prev,
                      `${prev.length + 1}. ...`,
                    ])
                  }
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('worksheet.addQuestion')}</span>
                </button>
              </div>
              {questions.map((q, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => {
                      const updated = [...questions];
                      updated[idx] = e.target.value;
                      setQuestions(updated);
                    }}
                    className="h-8 flex-1 rounded-lg border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                  />
                  {questions.length > 1 && (
                    <button
                      type="button"
                      aria-label={t('worksheet.removeQuestion')}
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Printable Paper Sheet */}
          <div className="rounded-2xl bg-white p-8 text-black shadow-2xl space-y-6 font-sans print:shadow-none print:rounded-none print:p-0">
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
              <div>
                <h2 className="text-xl font-bold uppercase tracking-wide">
                  {worksheetTitle}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {t('worksheet.centerSubtitle', { grade: worksheetGrade })}
                </p>
              </div>
              <div className="text-right text-xs space-y-1">
                <p className="font-semibold">{t('worksheet.scoreHeader')}</p>
                <p className="text-slate-500">{t('worksheet.dateHeader')}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-slate-300 pb-3 text-xs">
              <p>
                <span className="font-semibold">{t('worksheet.fullNameHeader')}</span>{' '}
                ____________________________________
              </p>
              <p>
                <span className="font-semibold">{t('worksheet.classCodeHeader')}</span>{' '}
                ____________________________________
              </p>
            </div>

            <div className="space-y-6 pt-2 text-xs leading-relaxed">
              {questions.map((q, idx) => (
                <div key={idx} className="space-y-4 break-inside-avoid">
                  <p className="font-bold">{q}</p>
                  <div className="border-b border-dashed border-slate-400 pt-7" />
                  <div className="border-b border-dashed border-slate-400 pt-7" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TOOL 4: LESSON PLAN BUILDER WITH ATTACHED LIBRARY MATERIALS */}
      {activeTool === 'lessonPlan' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Saved Plans Sidebar */}
          <div className="rounded-3xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {tLp('savedPlansHeading', { count: lessonPlans.length })}
              </h3>
              <button
                type="button"
                onClick={handleStartNewPlan}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0EA5E9]/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-[#0EA5E9]/25"
              >
                <Plus className="h-3 w-3" />
                <span>{tLp('newPlanBtn')}</span>
              </button>
            </div>

            {lessonPlans.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#243244] p-6 text-center text-xs text-slate-400">
                {tLp('emptySavedPlans')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {lessonPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-3.5 text-xs transition-colors ${
                      editingPlanId === plan.id
                        ? 'border-sky-500/60 bg-sky-500/10'
                        : 'border-[#243244] bg-[#0B131E]'
                    }`}
                  >
                    <h4 className="font-bold text-white line-clamp-1">{plan.title}</h4>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5">
                        {tClasses(`subjects.${plan.subjectCode}`)}
                      </span>
                      <span>{plan.durationMinutes}m</span>
                      <span>•</span>
                      <span>
                        {tLp('attachedCountBadge', {
                          count: plan.attachedMaterialIds.length,
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLoadPlanForEdit(plan)}
                      className="mt-2.5 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                    >
                      {tLp('editPlanBtn')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Main Editor */}
          <div className="lg:col-span-2 rounded-3xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1E293B] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-indigo-400" />
                  <h3 className="text-base font-bold text-white">{tLp('title')}</h3>
                  <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                    {editingPlanId ? tLp('editingBadge') : tLp('creatingBadge')}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{tLp('subtitle')}</p>
              </div>

              <button
                type="button"
                disabled={busyLp}
                onClick={handleSaveLessonPlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{busyLp ? tLp('saving') : tLp('save')}</span>
              </button>
            </div>

            {lpNotice && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{lpNotice}</span>
              </div>
            )}

            {lpError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{lpError}</span>
              </div>
            )}

            {/* Plan Metadata */}
            <div className="grid gap-3 sm:grid-cols-4 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-300">{tLp('topicLabel')}</label>
                <input
                  type="text"
                  value={lpTitle}
                  onChange={(e) => setLpTitle(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">{tLp('subjectLabel')}</label>
                <select
                  value={lpSubject}
                  onChange={(e) => setLpSubject(e.target.value as SubjectCode)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                >
                  {SUBJECT_CODES.map((code) => (
                    <option key={code} value={code}>
                      {tClasses(`subjects.${code}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-300">{tLp('durationLabel')}</label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={lpDuration}
                  onChange={(e) => setLpDuration(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-semibold text-slate-300">{tLp('gradeLabel')}</label>
                <input
                  type="text"
                  value={lpGrade}
                  onChange={(e) => setLpGrade(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">{tLp('notesLabel')}</label>
                <input
                  type="text"
                  value={lpNotes}
                  onChange={(e) => setLpNotes(e.target.value)}
                  placeholder={tLp('notesPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>

            {/* Learning Objectives */}
            <div className="space-y-2.5 pt-2 border-t border-[#1E293B]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {tLp('objectives')}
                </h4>
                <button
                  type="button"
                  onClick={() => setLpObjectives((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{tLp('addObjective')}</span>
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {lpObjectives.map((obj, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={obj}
                      onChange={(e) => {
                        const updated = [...lpObjectives];
                        updated[idx] = e.target.value;
                        setLpObjectives(updated);
                      }}
                      placeholder={tLp('objectivePlaceholder')}
                      className="h-8 flex-1 rounded-lg border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                    />
                    {lpObjectives.length > 1 && (
                      <button
                        type="button"
                        aria-label={tLp('removeObjective')}
                        onClick={() =>
                          setLpObjectives((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Attached Library Materials Selector */}
            <div className="space-y-2.5 pt-2 border-t border-[#1E293B]">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    {tLp('attachedMaterialsHeading', { count: lpAttachedIds.length })}
                  </span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {tLp('attachedMaterialsHint')}
                </p>
              </div>

              {materials.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-xs text-slate-400">
                  {tLp('emptyLibraryMaterials')}
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto pr-1">
                  {materials.map((mat) => {
                    const checked = lpAttachedIds.includes(mat.id);
                    return (
                      <label
                        key={mat.id}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-sky-500/50 bg-sky-500/10 text-white'
                            : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAttachedMaterial(mat.id)}
                          className="h-4 w-4 rounded accent-[#0EA5E9]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold truncate">{mat.title}</p>
                          <p className="text-[10px] text-slate-400">
                            {tMaterials(`types.${mat.materialType}`)}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Timeline Stages Builder */}
            <div className="space-y-3 pt-2 border-t border-[#1E293B]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {tLp('timeline')}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setLpStages([
                      ...lpStages,
                      {
                        name: tLp('newStageDefaultName'),
                        durationMinutes: 15,
                        description: tLp('newStageDefaultDesc'),
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{tLp('addStage')}</span>
                </button>
              </div>

              <div className="space-y-3">
                {lpStages.map((st, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-2xl border border-[#243244] bg-[#0B131E] p-4 text-xs"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 font-bold text-xs shrink-0 mt-1">
                      {idx + 1}
                    </div>
                    <div className="flex-1 grid gap-2 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label className="text-[10px] font-bold text-slate-500 uppercase">
                          {tLp('activityNameLabel')}
                        </label>
                        <input
                          type="text"
                          value={st.name}
                          onChange={(e) => {
                            const updated = [...lpStages];
                            updated[idx] = { ...updated[idx], name: e.target.value };
                            setLpStages(updated);
                          }}
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">
                          {tLp('minutesLabel')}
                        </label>
                        <input
                          type="number"
                          value={st.durationMinutes}
                          onChange={(e) => {
                            const updated = [...lpStages];
                            updated[idx] = {
                              ...updated[idx],
                              durationMinutes: Number(e.target.value),
                            };
                            setLpStages(updated);
                          }}
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="text-[10px] font-bold text-slate-500 uppercase">
                          {tLp('stageDescriptionLabel')}
                        </label>
                        <input
                          type="text"
                          value={st.description}
                          onChange={(e) => {
                            const updated = [...lpStages];
                            updated[idx] = {
                              ...updated[idx],
                              description: e.target.value,
                            };
                            setLpStages(updated);
                          }}
                          className="mt-0.5 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tLp('removeStage')}
                      onClick={() => setLpStages(lpStages.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-500 hover:text-rose-400 mt-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
