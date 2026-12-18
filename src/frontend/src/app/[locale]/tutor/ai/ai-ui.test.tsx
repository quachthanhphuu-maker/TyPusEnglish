import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  AiDraftRecordDTO,
  ClassAiPolicyDTO,
  StudentAiWorkspaceBundleDTO,
  TutorEntitlementDTO,
} from '@/modules/ai/contracts/ai-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/ai',
}));

vi.mock('@/modules/ai/actions', () => ({
  updateTutorEntitlementCapAction: vi.fn(),
  generateAiExamDraftAction: vi.fn(),
  generateAiTeachingToolDraftAction: vi.fn(),
  generateAiWritingEvaluationAction: vi.fn(),
  generateAiProgressInsightAction: vi.fn(),
  commitReviewedAiDraftAction: vi.fn(),
  discardAiDraftAction: vi.fn(),
  upsertClassAiPolicyAction: vi.fn(),
  askStudentAiTutorAction: vi.fn(),
}));

import { TutorAiStudioClient } from './tutor-ai-studio-client';
import { StudentAiTutorClient } from '../../student/ai-tutor/student-ai-tutor-client';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const SAMPLE_ENTITLEMENT: TutorEntitlementDTO = {
  userId: 'usr_tutor',
  planTier: 'PRO',
  status: 'ACTIVE',
  isProActive: true,
  monthlyTokenLimit: 500000,
  usedTokensThisMonth: 12400,
  monthlyBudgetUsdCents: 2000,
  usedCostUsdCentsThisMonth: 185,
  remainingBudgetUsdCents: 1815,
  piiRedactionEnforced: true,
  expiresAt: null,
  updatedAt: '2026-12-07T00:00:00.000Z',
};

const SAMPLE_DRAFTS: AiDraftRecordDTO[] = [
  {
    id: 'dr_01',
    ownerTutorId: 'usr_tutor',
    kind: 'WRITING_EVALUATION',
    title: 'IELTS Task 2 Essay Review',
    subjectCode: 'ENGLISH',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    reviewStatus: 'DRAFT_PENDING_REVIEW',
    providerName: 'gemini-live',
    promptTokens: 450,
    completionTokens: 320,
    estimatedCostUsdCents: 4,
    piiScrubbedCount: 2,
    payload: {
      kind: 'WRITING_EVALUATION',
      evaluation: {
        submissionId: 'sub_01',
        questionId: 'q_01',
        suggestedScore: 7.5,
        maxPoints: 9,
        rubricBreakdown: [],
        issues: [
          {
            originalSnippet: 'peoples thinks',
            correctedSnippet: 'people think',
            category: 'GRAMMAR',
            explanationVi: 'Danh từ tập hợp people đi với động từ số nhiều.',
            explanationEn: 'People is plural and takes a plural verb.',
          },
        ],
        suggestedQuestionFeedback: 'Strong thesis statement.',
        suggestedOverallFeedback: 'Watch subject-verb agreement.',
      },
    },
    committedTargetType: null,
    committedTargetId: null,
    reviewedAt: null,
    createdAt: '2026-12-07T06:00:00.000Z',
  },
];

const SAMPLE_POLICIES: ClassAiPolicyDTO[] = [
  {
    id: 'pol_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    studentAiEnabled: true,
    allowGrammarVocabExplain: true,
    allowStepByStepHints: true,
    allowPersonalizedDrills: true,
    blockDirectAnswersOnOpenAssignments: true,
    dailyStudentQueryLimit: 20,
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
];

const SAMPLE_STUDENT_BUNDLE: StudentAiWorkspaceBundleDTO = {
  enabledClasses: SAMPLE_POLICIES,
  hasActiveOpenAssignments: true,
  wordsNeedingReview: [
    {
      term: 'ubiquitous',
      definition: 'present, appearing, or found everywhere',
      sourceTitle: 'Reading Passage 2',
    },
  ],
  recentTurns: [
    {
      id: 'turn_01',
      mode: 'STEP_BY_STEP_HINT',
      studentPrompt: 'How do I solve question 3?',
      tutorResponse: 'Start by locating the topic sentence in paragraph 2.',
      guardrailApplied: 'SOCRATIC_HINT_ACTIVE_ASSIGNMENT',
      vocabularyToReview: [],
      personalizedMiniQuiz: [
        {
          prompt: 'Which word is a synonym of ubiquitous?',
          options: ['rare', 'omnipresent', 'fragile', 'silent'],
          correctIndex: 1,
          explanation: 'Omnipresent means existing everywhere.',
        },
      ],
      createdAt: '2026-12-07T06:00:00.000Z',
    },
  ],
  remainingQueriesToday: 18,
};

describe('Task 10 AI Learning Assistant & Entitlements UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for ai namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(enMessages.ai as Record<string, unknown>);
    const viKeys = collectKeys(viMessages.ai as Record<string, unknown>);
    expect(enKeys.sort()).toEqual(viKeys.sort());
  });

  it('renders TutorAiStudioClient in EN & VI with Pro badge, PII scrubbing, budget meter, and review queue badge', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorAiStudioClient
          locale="en"
          initialEntitlement={SAMPLE_ENTITLEMENT}
          initialDrafts={SAMPLE_DRAFTS}
          initialPolicies={SAMPLE_POLICIES}
          materials={[]}
          enrollments={[]}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('AI Teaching Studio &amp; Entitlements');
    expect(enHtml).toContain('PRO Plan');
    expect(enHtml).toContain('PII Scrubbing Active (10-040)');
    expect(enHtml).toContain('$1.85 / $20.00');
    expect(enHtml).toContain('Review Queue (1)');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorAiStudioClient
          locale="vi"
          initialEntitlement={SAMPLE_ENTITLEMENT}
          initialDrafts={SAMPLE_DRAFTS}
          initialPolicies={SAMPLE_POLICIES}
          materials={[]}
          enrollments={[]}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('AI Studio Giảng dạy &amp; Hạn mức');
    expect(viHtml).toContain('Đã bật ẩn danh PII (10-040)');
  });

  it('renders StudentAiTutorClient with disabled-by-tutor state and active-exam Socratic anti-cheat banner', () => {
    const disabledHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <StudentAiTutorClient
          locale="en"
          initialBundle={{
            ...SAMPLE_STUDENT_BUNDLE,
            enabledClasses: [],
          }}
        />
      </NextIntlClientProvider>,
    );
    expect(disabledHtml).toContain(
      'AI Assistant is currently turned off by your tutor',
    );

    const activeHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <StudentAiTutorClient
          locale="en"
          initialBundle={SAMPLE_STUDENT_BUNDLE}
        />
      </NextIntlClientProvider>,
    );
    expect(activeHtml).toContain('Active Assignment Guardrail (10-041)');
    expect(activeHtml).toContain('ubiquitous');
    expect(activeHtml).toContain('Personalized Mini-Quiz (10-028)');
    expect(activeHtml).toContain('omnipresent');
  });
});
