'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type {
  FillBlankSlotKey,
  MatchingPairAuthor,
  ReadingSubItemAuthor,
  UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';
import type {
  FlashcardItemDTO,
  MaterialSummaryDTO,
} from '@/modules/materials/contracts/material-contract';

interface QuestionAuthorCardProps {
  index: number;
  totalCount: number;
  question: UpsertExamQuestionInput;
  audioMaterials: MaterialSummaryDTO[];
  onChange: (next: UpsertExamQuestionInput) => void;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
}

export function QuestionAuthorCard({
  index,
  totalCount,
  question,
  audioMaterials,
  onChange,
  onMove,
  onRemove,
}: QuestionAuthorCardProps) {
  const t = useTranslations('assessments');
  const tBuilder = useTranslations('assessments.exams.builder');
  const meta = question.metadata ?? {};

  const updateMeta = (patch: Partial<NonNullable<UpsertExamQuestionInput['metadata']>>) => {
    onChange({
      ...question,
      metadata: {
        ...meta,
        ...patch,
      },
    });
  };

  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 text-xs">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0EA5E9]/15 text-sky-300 font-bold">
            {index + 1}
          </span>
          <span className="font-bold text-white">
            {tBuilder('questionNumber', { index: index + 1 })}
          </span>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
            {t(`questionTypes.${question.questionType}`)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={index === 0}
            aria-label={t('common.up')}
            onClick={() => onMove('up')}
            className="rounded-lg border border-[#243244] bg-[#0B131E] p-1.5 text-slate-400 hover:text-white disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === totalCount - 1}
            aria-label={t('common.down')}
            onClick={() => onMove('down')}
            className="rounded-lg border border-[#243244] bg-[#0B131E] p-1.5 text-slate-400 hover:text-white disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={t('common.remove')}
            onClick={onRemove}
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Prompt + Points */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-3">
          <label className="font-semibold text-slate-300">{tBuilder('promptLabel')}</label>
          <textarea
            rows={2}
            required
            value={question.prompt}
            onChange={(e) => onChange({ ...question, prompt: e.target.value })}
            placeholder={tBuilder('promptPlaceholder')}
            className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
          />
        </div>
        <div>
          <label className="font-semibold text-slate-300">{tBuilder('pointsLabel')}</label>
          <input
            type="number"
            min={1}
            max={1000}
            value={question.points}
            onChange={(e) =>
              onChange({ ...question, points: Math.max(1, Number(e.target.value) || 1) })
            }
            className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
          />
        </div>
      </div>

      {/* Type-specific editor */}
      {(question.questionType === 'MCQ_SINGLE' ||
        question.questionType === 'MCQ_MULTIPLE') && (
        <div className="space-y-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">{tBuilder('optionsHeading')}</span>
            <button
              type="button"
              onClick={() => {
                const opts = question.options ?? [];
                onChange({
                  ...question,
                  options: [
                    ...opts,
                    { position: opts.length, text: '', isCorrect: false },
                  ],
                });
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addOption')}</span>
            </button>
          </div>
          <div className="space-y-2">
            {(question.options ?? []).map((opt, optIdx) => (
              <div key={optIdx} className="flex items-center gap-2">
                <input
                  type={question.questionType === 'MCQ_SINGLE' ? 'radio' : 'checkbox'}
                  name={`mcq-correct-${index}`}
                  checked={opt.isCorrect}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const updated = (question.options ?? []).map((o, i) => {
                      if (question.questionType === 'MCQ_SINGLE') {
                        return { ...o, isCorrect: i === optIdx };
                      }
                      return i === optIdx ? { ...o, isCorrect: checked } : o;
                    });
                    onChange({ ...question, options: updated });
                  }}
                  aria-label={tBuilder('correctToggle')}
                  className="h-4 w-4 accent-[#0EA5E9]"
                />
                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) => {
                    const updated = [...(question.options ?? [])];
                    updated[optIdx] = { ...updated[optIdx], text: e.target.value };
                    onChange({ ...question, options: updated });
                  }}
                  placeholder={tBuilder('optionPlaceholder')}
                  className="h-8 flex-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                />
                {(question.options ?? []).length > 2 && (
                  <button
                    type="button"
                    aria-label={t('common.remove')}
                    onClick={() =>
                      onChange({
                        ...question,
                        options: (question.options ?? [])
                          .filter((_, i) => i !== optIdx)
                          .map((o, pos) => ({ ...o, position: pos })),
                      })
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
      )}

      {question.questionType === 'FILL_BLANK' && (
        <div className="space-y-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">{tBuilder('blanksHeading')}</span>
            <button
              type="button"
              onClick={() => {
                const blanks: FillBlankSlotKey[] = meta.blanks ?? [];
                updateMeta({
                  blanks: [
                    ...blanks,
                    {
                      slotId: `blank_${blanks.length + 1}`,
                      acceptedAnswers: [''],
                      caseSensitive: false,
                    },
                  ],
                });
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addBlank')}</span>
            </button>
          </div>
          {(meta.blanks ?? []).map((slot, bIdx) => (
            <div key={bIdx} className="grid gap-2 sm:grid-cols-6 items-center">
              <input
                type="text"
                value={slot.slotId}
                onChange={(e) => {
                  const blanks = [...(meta.blanks ?? [])];
                  blanks[bIdx] = { ...blanks[bIdx], slotId: e.target.value };
                  updateMeta({ blanks });
                }}
                placeholder={tBuilder('slotIdLabel')}
                className="sm:col-span-2 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="text"
                value={slot.acceptedAnswers.join(', ')}
                onChange={(e) => {
                  const blanks = [...(meta.blanks ?? [])];
                  blanks[bIdx] = {
                    ...blanks[bIdx],
                    acceptedAnswers: e.target.value.split(',').map((s) => s.trim()),
                  };
                  updateMeta({ blanks });
                }}
                placeholder={tBuilder('acceptedAnswersLabel')}
                className="sm:col-span-3 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(slot.caseSensitive)}
                    onChange={(e) => {
                      const blanks = [...(meta.blanks ?? [])];
                      blanks[bIdx] = { ...blanks[bIdx], caseSensitive: e.target.checked };
                      updateMeta({ blanks });
                    }}
                  />
                  <span>Aa</span>
                </label>
                {(meta.blanks ?? []).length > 1 && (
                  <button
                    type="button"
                    aria-label={t('common.remove')}
                    onClick={() =>
                      updateMeta({
                        blanks: (meta.blanks ?? []).filter((_, i) => i !== bIdx),
                      })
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
      )}

      {question.questionType === 'MATCHING' && (
        <div className="space-y-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">{tBuilder('matchingHeading')}</span>
            <button
              type="button"
              onClick={() => {
                const pairs: MatchingPairAuthor[] = meta.matchingPairs ?? [];
                updateMeta({
                  matchingPairs: [
                    ...pairs,
                    {
                      pairId: `pair_${pairs.length + 1}`,
                      leftText: '',
                      rightText: '',
                      rightImageUrl: null,
                    },
                  ],
                });
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addPair')}</span>
            </button>
          </div>
          {(meta.matchingPairs ?? []).map((pair, pIdx) => (
            <div key={pIdx} className="grid gap-2 sm:grid-cols-7 items-center">
              <input
                type="text"
                value={pair.leftText}
                onChange={(e) => {
                  const pairs = [...(meta.matchingPairs ?? [])];
                  pairs[pIdx] = { ...pairs[pIdx], leftText: e.target.value };
                  updateMeta({ matchingPairs: pairs });
                }}
                placeholder={tBuilder('leftTextLabel')}
                className="sm:col-span-2 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="text"
                value={pair.rightText}
                onChange={(e) => {
                  const pairs = [...(meta.matchingPairs ?? [])];
                  pairs[pIdx] = { ...pairs[pIdx], rightText: e.target.value };
                  updateMeta({ matchingPairs: pairs });
                }}
                placeholder={tBuilder('rightTextLabel')}
                className="sm:col-span-2 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="url"
                value={pair.rightImageUrl ?? ''}
                onChange={(e) => {
                  const pairs = [...(meta.matchingPairs ?? [])];
                  pairs[pIdx] = {
                    ...pairs[pIdx],
                    rightImageUrl: e.target.value.trim() || null,
                  };
                  updateMeta({ matchingPairs: pairs });
                }}
                placeholder={tBuilder('rightImageUrlLabel')}
                className="sm:col-span-2 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
              />
              {(meta.matchingPairs ?? []).length > 1 && (
                <button
                  type="button"
                  aria-label={t('common.remove')}
                  onClick={() =>
                    updateMeta({
                      matchingPairs: (meta.matchingPairs ?? []).filter((_, i) => i !== pIdx),
                    })
                  }
                  className="p-1 text-slate-500 hover:text-rose-400 justify-self-end"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {question.questionType === 'ORDERING' && (
        <div className="space-y-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">{tBuilder('orderingHeading')}</span>
            <button
              type="button"
              onClick={() =>
                updateMeta({ orderedTokens: [...(meta.orderedTokens ?? []), ''] })
              }
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addToken')}</span>
            </button>
          </div>
          {(meta.orderedTokens ?? []).map((tok, tIdx) => (
            <div key={tIdx} className="flex items-center gap-2">
              <span className="w-6 text-center font-mono text-slate-400">{tIdx + 1}.</span>
              <input
                type="text"
                value={tok}
                onChange={(e) => {
                  const next = [...(meta.orderedTokens ?? [])];
                  next[tIdx] = e.target.value;
                  updateMeta({ orderedTokens: next });
                }}
                placeholder={tBuilder('tokenPlaceholder')}
                className="h-8 flex-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              {(meta.orderedTokens ?? []).length > 2 && (
                <button
                  type="button"
                  aria-label={t('common.remove')}
                  onClick={() =>
                    updateMeta({
                      orderedTokens: (meta.orderedTokens ?? []).filter((_, i) => i !== tIdx),
                    })
                  }
                  className="p-1 text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {question.questionType === 'TRUE_FALSE' && (
        <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3.5 flex items-center gap-4">
          <span className="font-semibold text-slate-300">{tBuilder('trueFalseLabel')}:</span>
          <label className="inline-flex items-center gap-1.5 text-white cursor-pointer">
            <input
              type="radio"
              name={`tf-${index}`}
              checked={meta.correctBoolean !== false}
              onChange={() => updateMeta({ correctBoolean: true })}
              className="accent-[#0EA5E9]"
            />
            <span>{tBuilder('trueValue')}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-white cursor-pointer">
            <input
              type="radio"
              name={`tf-${index}`}
              checked={meta.correctBoolean === false}
              onChange={() => updateMeta({ correctBoolean: false })}
              className="accent-[#0EA5E9]"
            />
            <span>{tBuilder('falseValue')}</span>
          </label>
        </div>
      )}

      {question.questionType === 'WRITING' && (
        <div className="space-y-3 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold text-slate-300">
                {tBuilder('minWordsLabel')}
              </label>
              <input
                type="number"
                min={0}
                value={meta.minWords ?? ''}
                onChange={(e) =>
                  updateMeta({
                    minWords: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-300">
                {tBuilder('maxWordsLabel')}
              </label>
              <input
                type="number"
                min={0}
                value={meta.maxWords ?? ''}
                onChange={(e) =>
                  updateMeta({
                    maxWords: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>
          <div>
            <label className="font-semibold text-slate-300">
              {tBuilder('sampleAnswerLabel')}
            </label>
            <textarea
              rows={2}
              value={meta.sampleAnswer ?? ''}
              onChange={(e) => updateMeta({ sampleAnswer: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
        </div>
      )}

      {question.questionType === 'LISTENING' && (
        <div className="space-y-3 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold text-slate-300">
                {tBuilder('listeningMaterialLabel')}
              </label>
              <select
                value={meta.materialId ?? ''}
                onChange={(e) =>
                  updateMeta({ materialId: e.target.value || null })
                }
                className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              >
                <option value="">{tBuilder('listeningMaterialNone')}</option>
                {audioMaterials.map((mat) => (
                  <option key={mat.id} value={mat.id}>
                    {mat.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-300">
                {tBuilder('videoEmbedLabel')}
              </label>
              <input
                type="url"
                value={meta.externalVideoEmbedUrl ?? ''}
                onChange={(e) =>
                  updateMeta({
                    externalVideoEmbedUrl: e.target.value.trim() || null,
                  })
                }
                placeholder={tBuilder('videoEmbedPlaceholder')}
                className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>
        </div>
      )}

      {question.questionType === 'SPEAKING' && (
        <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <label className="font-semibold text-slate-300">
            {tBuilder('maxRecordingSecondsLabel')}
          </label>
          <input
            type="number"
            min={10}
            max={600}
            value={meta.maxRecordingSeconds ?? 120}
            onChange={(e) =>
              updateMeta({
                maxRecordingSeconds: Math.max(10, Number(e.target.value) || 120),
              })
            }
            className="mt-1 h-8 w-44 block rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
          />
        </div>
      )}

      {question.questionType === 'READING_COMPREHENSION' && (
        <div className="space-y-3 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div>
            <label className="font-semibold text-slate-300">
              {tBuilder('passageTitleLabel')}
            </label>
            <input
              type="text"
              value={meta.passageTitle ?? ''}
              onChange={(e) => updateMeta({ passageTitle: e.target.value })}
              className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>
          <div>
            <label className="font-semibold text-slate-300">
              {tBuilder('passageTextLabel')}
            </label>
            <textarea
              rows={4}
              value={meta.passageText ?? ''}
              onChange={(e) => updateMeta({ passageText: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="font-semibold text-slate-300">
              {tBuilder('readingSubItemsHeading')}
            </span>
            <button
              type="button"
              onClick={() => {
                const subs: ReadingSubItemAuthor[] = meta.readingSubItems ?? [];
                updateMeta({
                  readingSubItems: [
                    ...subs,
                    {
                      subId: `sub_${subs.length + 1}`,
                      prompt: '',
                      points: 5,
                      options: [
                        { id: `opt_${Date.now()}_1`, text: '', isCorrect: true },
                        { id: `opt_${Date.now()}_2`, text: '', isCorrect: false },
                      ],
                    },
                  ],
                });
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addSubItem')}</span>
            </button>
          </div>

          {(meta.readingSubItems ?? []).map((sub, sIdx) => (
            <div
              key={sub.subId}
              className="rounded-lg border border-[#1E293B] bg-[#131E2B] p-3 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={sub.prompt}
                  onChange={(e) => {
                    const subs = [...(meta.readingSubItems ?? [])];
                    subs[sIdx] = { ...subs[sIdx], prompt: e.target.value };
                    updateMeta({ readingSubItems: subs });
                  }}
                  placeholder={tBuilder('subPromptLabel')}
                  className="h-8 flex-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                />
                {(meta.readingSubItems ?? []).length > 1 && (
                  <button
                    type="button"
                    aria-label={t('common.remove')}
                    onClick={() =>
                      updateMeta({
                        readingSubItems: (meta.readingSubItems ?? []).filter(
                          (_, i) => i !== sIdx,
                        ),
                      })
                    }
                    className="p-1 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-1.5 pl-2">
                {sub.options.map((opt, oIdx) => (
                  <div key={opt.id} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`reading-${index}-${sub.subId}`}
                      checked={opt.isCorrect}
                      onChange={() => {
                        const subs = [...(meta.readingSubItems ?? [])];
                        subs[sIdx] = {
                          ...subs[sIdx],
                          options: subs[sIdx].options.map((o, i) => ({
                            ...o,
                            isCorrect: i === oIdx,
                          })),
                        };
                        updateMeta({ readingSubItems: subs });
                      }}
                    />
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) => {
                        const subs = [...(meta.readingSubItems ?? [])];
                        const nextOpts = [...subs[sIdx].options];
                        nextOpts[oIdx] = { ...nextOpts[oIdx], text: e.target.value };
                        subs[sIdx] = { ...subs[sIdx], options: nextOpts };
                        updateMeta({ readingSubItems: subs });
                      }}
                      placeholder={tBuilder('optionPlaceholder')}
                      className="h-7 flex-1 rounded border border-[#243244] bg-[#0B131E] px-2 text-white outline-none focus:border-[#0EA5E9]"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {question.questionType === 'FLASHCARD' && (
        <div className="space-y-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">{tBuilder('flashcardsHeading')}</span>
            <button
              type="button"
              onClick={() => {
                const items: FlashcardItemDTO[] = meta.flashcardItems ?? [];
                updateMeta({
                  flashcardItems: [
                    ...items,
                    {
                      id: `fc_${items.length + 1}`,
                      term: '',
                      definition: '',
                      phonetic: '',
                      example: '',
                      orderIndex: items.length,
                    },
                  ],
                });
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tBuilder('addFlashcard')}</span>
            </button>
          </div>
          {(meta.flashcardItems ?? []).map((card, cIdx) => (
            <div key={card.id} className="grid gap-2 sm:grid-cols-5 items-center">
              <input
                type="text"
                value={card.term}
                onChange={(e) => {
                  const items = [...(meta.flashcardItems ?? [])];
                  items[cIdx] = { ...items[cIdx], term: e.target.value };
                  updateMeta({ flashcardItems: items });
                }}
                placeholder={tBuilder('termLabel')}
                className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="text"
                value={card.definition}
                onChange={(e) => {
                  const items = [...(meta.flashcardItems ?? [])];
                  items[cIdx] = { ...items[cIdx], definition: e.target.value };
                  updateMeta({ flashcardItems: items });
                }}
                placeholder={tBuilder('definitionLabel')}
                className="sm:col-span-2 h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="text"
                value={card.phonetic ?? ''}
                onChange={(e) => {
                  const items = [...(meta.flashcardItems ?? [])];
                  items[cIdx] = { ...items[cIdx], phonetic: e.target.value };
                  updateMeta({ flashcardItems: items });
                }}
                placeholder={tBuilder('phoneticLabel')}
                className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-slate-300 outline-none focus:border-[#0EA5E9]"
              />
              {(meta.flashcardItems ?? []).length > 1 && (
                <button
                  type="button"
                  aria-label={t('common.remove')}
                  onClick={() =>
                    updateMeta({
                      flashcardItems: (meta.flashcardItems ?? []).filter(
                        (_, i) => i !== cIdx,
                      ),
                    })
                  }
                  className="p-1 text-slate-500 hover:text-rose-400 justify-self-end"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Common Rubric & Explanation */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="font-semibold text-slate-300">{tBuilder('explanationLabel')}</label>
          <input
            type="text"
            value={question.explanation ?? ''}
            onChange={(e) =>
              onChange({ ...question, explanation: e.target.value || null })
            }
            placeholder={tBuilder('explanationPlaceholder')}
            className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-200 outline-none focus:border-[#0EA5E9]"
          />
        </div>
        <div>
          <label className="font-semibold text-slate-300">{tBuilder('rubricLabel')}</label>
          <input
            type="text"
            value={question.rubric ?? ''}
            onChange={(e) =>
              onChange({ ...question, rubric: e.target.value || null })
            }
            placeholder={tBuilder('rubricPlaceholder')}
            className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-200 outline-none focus:border-[#0EA5E9]"
          />
        </div>
      </div>
    </div>
  );
}
