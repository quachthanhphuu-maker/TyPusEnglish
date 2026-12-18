import 'server-only';

import type { UpsertExamQuestionInput } from '@/modules/assessments/contracts/assessment-contract';
import type { QuestionType } from '@/modules/assessments/contracts/assessment-contract';
import type {
  AiCreativeTextPayloadDTO,
  AiDifficultyAdjustment,
  AiExamVariantPayloadDTO,
  AiFlashcardPayloadDTO,
  AiLessonPlanPayloadDTO,
  AiPeriodicTeachingPlanPayloadDTO,
  AiProgressInsightPayloadDTO,
  AiStudentAssistMode,
  AiWorksheetPayloadDTO,
  AiWritingEvaluationPayloadDTO,
  ProficiencyLevel,
  SubjectCode,
} from '../contracts/ai-contract';

export interface AiProviderMetadata {
  providerName: 'gemini-live' | 'deterministic-structured';
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
}

export interface ExamGenPrompt {
  title: string;
  subjectCode: SubjectCode;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  ageGroup: string;
  topic: string;
  sourceContext: string;
  mistakeFocusHints: string[];
  questionTypes: QuestionType[];
  questionCount: number;
  difficulty: AiDifficultyAdjustment;
  variantCount: number;
}

export interface TeachingToolPrompt {
  kind:
    | 'FLASHCARD_DECK'
    | 'PRINTABLE_WORKSHEET'
    | 'LESSON_PLAN'
    | 'PERIODIC_TEACHING_PLAN'
    | 'DIALOGUE_OR_STORY'
    | 'SIMPLIFIED_CONTENT';
  title: string;
  subjectCode: SubjectCode;
  proficiencyLevel: ProficiencyLevel;
  ageGroup: string;
  topicOrSourceText: string;
  durationMinutes: number;
  planHorizon: 'WEEKLY' | 'MONTHLY';
  itemCount: number;
}

export interface WritingEvalPrompt {
  submissionId: string;
  questionId: string;
  questionPrompt: string;
  rubric: string | null;
  studentResponseText: string;
  maxPoints: number;
}

export interface ProgressInsightPrompt {
  enrollmentId: string;
  horizon: 'WEEKLY' | 'MONTHLY';
  attendanceRatePercent: number;
  homeworkCompletionPercent: number;
  averageScorePercent: number | null;
  scoreTrendPercentages: number[];
  weakestSkill: string | null;
}

export interface StudentTutorPrompt {
  mode: AiStudentAssistMode;
  className: string;
  scrubbedPrompt: string;
  mustUseSocraticGuardrail: boolean;
  vocabularyHints: Array<{ term: string; definition: string }>;
}

export interface StudentTutorProviderResponse {
  tutorResponse: string;
  vocabularyToReview: Array<{ term: string; definition: string; example: string }>;
  personalizedMiniQuiz: Array<{
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  meta: AiProviderMetadata;
}

export interface IAiProvider {
  generateExamVariants(
    input: ExamGenPrompt,
  ): Promise<{ variants: AiExamVariantPayloadDTO[]; meta: AiProviderMetadata }>;
  generateFlashcards(
    input: TeachingToolPrompt,
  ): Promise<{ deck: AiFlashcardPayloadDTO; meta: AiProviderMetadata }>;
  generateWorksheet(
    input: TeachingToolPrompt,
  ): Promise<{ worksheet: AiWorksheetPayloadDTO; meta: AiProviderMetadata }>;
  generateLessonPlan(
    input: TeachingToolPrompt,
  ): Promise<{ lessonPlan: AiLessonPlanPayloadDTO; meta: AiProviderMetadata }>;
  generatePeriodicPlan(
    input: TeachingToolPrompt,
  ): Promise<{
    teachingPlan: AiPeriodicTeachingPlanPayloadDTO;
    meta: AiProviderMetadata;
  }>;
  generateCreativeText(
    input: TeachingToolPrompt,
  ): Promise<{ textArtifact: AiCreativeTextPayloadDTO; meta: AiProviderMetadata }>;
  evaluateWriting(
    input: WritingEvalPrompt,
  ): Promise<{
    evaluation: AiWritingEvaluationPayloadDTO;
    meta: AiProviderMetadata;
  }>;
  summarizeProgressInsight(
    input: ProgressInsightPrompt,
  ): Promise<{
    insight: AiProgressInsightPayloadDTO;
    meta: AiProviderMetadata;
  }>;
  answerStudentTutor(
    input: StudentTutorPrompt,
  ): Promise<StudentTutorProviderResponse>;
}

function estimateTokensAndCost(
  promptCharLen: number,
  completionCharLen: number,
  providerName: 'gemini-live' | 'deterministic-structured',
): AiProviderMetadata {
  const promptTokens = Math.max(40, Math.ceil(promptCharLen / 4));
  const completionTokens = Math.max(80, Math.ceil(completionCharLen / 4));
  // Realistic Gemini Flash blended rate floor: min 1 cent per generation call for budget tracking
  const rawCents = Math.ceil((promptTokens * 0.015 + completionTokens * 0.06) / 100);
  return {
    providerName,
    promptTokens,
    completionTokens,
    estimatedCostUsdCents: Math.max(1, rawCents),
  };
}

function buildQuestionItem(
  idx: number,
  qType: QuestionType,
  topic: string,
  difficulty: AiDifficultyAdjustment,
  variantIndex: number,
  mistakeHints: string[],
): UpsertExamQuestionInput {
  const focus = mistakeHints[idx % Math.max(1, mistakeHints.length)] ?? topic;
  const tag = `[${difficulty} V${variantIndex + 1}]`;

  if (qType === 'MCQ_SINGLE' || qType === 'MCQ_MULTIPLE') {
    return {
      questionType: qType,
      prompt: `${tag} Question ${idx + 1}: Choose the best usage regarding "${focus}".`,
      points: 2,
      explanation: `Review grammar pattern and contextual collocation for ${focus}.`,
      options: [
        { text: `Accurate expression applying ${focus}`, isCorrect: true },
        { text: `Common tense mismatch near ${focus}`, isCorrect: false },
        { text: `Incorrect preposition with ${focus}`, isCorrect: false },
        { text: `Literal translation error`, isCorrect: false },
      ],
    };
  }

  if (qType === 'TRUE_FALSE') {
    return {
      questionType: 'TRUE_FALSE',
      prompt: `${tag} Statement ${idx + 1}: "${focus}" conveys its main idea accurately in formal English.`,
      points: 1,
      explanation: `Evaluate tone and factual alignment with the reading context.`,
      metadata: { correctBoolean: variantIndex % 2 === 0 },
    };
  }

  if (qType === 'FILL_BLANK') {
    return {
      questionType: 'FILL_BLANK',
      prompt: `${tag} Complete the sentence about ${topic}: Learners should _____ their vocabulary daily.`,
      points: 2,
      explanation: `Contextual verb matching collocation.`,
      metadata: {
        blanks: [
          {
            slotId: 'blank_1',
            acceptedAnswers: ['practice', 'review'],
            caseSensitive: false,
          },
        ],
      },
    };
  }

  if (qType === 'WRITING') {
    return {
      questionType: 'WRITING',
      prompt: `${tag} Write a short paragraph (80-120 words) discussing "${focus}".`,
      points: 10,
      explanation: 'Evaluated by Coherence, Lexical Resource, Grammar Accuracy, and Task Response.',
      rubric: 'Coherence (2.5), Vocabulary (2.5), Grammar (2.5), Task Achievement (2.5).',
    };
  }

  return {
    questionType: qType,
    prompt: `${tag} Practice prompt ${idx + 1} focusing on "${focus}" (${topic}).`,
    points: 2,
    explanation: `Focus on accurate comprehension and response structure for ${focus}.`,
  };
}

export class DeterministicStructuredAiProvider implements IAiProvider {
  async generateExamVariants(input: ExamGenPrompt) {
    const labels = ['Version A', 'Version B', 'Version C'];
    const variants: AiExamVariantPayloadDTO[] = [];

    for (let v = 0; v < input.variantCount; v += 1) {
      const questions: UpsertExamQuestionInput[] = [];
      for (let i = 0; i < input.questionCount; i += 1) {
        const qType =
          input.questionTypes[i % input.questionTypes.length] ?? 'MCQ_SINGLE';
        questions.push(
          buildQuestionItem(
            i,
            qType,
            input.topic || input.title,
            input.difficulty,
            v,
            input.mistakeFocusHints,
          ),
        );
      }

      variants.push({
        variantLabel: labels[v] ?? `Version ${v + 1}`,
        title: `${input.title} (${labels[v] ?? `V${v + 1}`})`,
        description: `AI-drafted ${input.subjectCode} assessment (${input.proficiencyLevel}, ${input.ageGroup}) targeting ${input.topic || input.title}.`,
        difficulty: input.difficulty,
        questions,
      });
    }

    return {
      variants,
      meta: estimateTokensAndCost(
        input.sourceContext.length + input.topic.length + 120,
        JSON.stringify(variants).length,
        'deterministic-structured',
      ),
    };
  }

  async generateFlashcards(input: TeachingToolPrompt) {
    const cards = Array.from({ length: input.itemCount }, (_, idx) => ({
      term: `${input.topicOrSourceText.split(/\s+/)[0] || 'Concept'} Term ${idx + 1}`,
      definition: `Contextual explanation (#${idx + 1}) for ${input.topicOrSourceText.slice(0, 60)}.`,
      phonetic: `/kənˈsep.${idx + 1}/`,
      example: `Example sentence using core vocabulary #${idx + 1} naturally.`,
      orderIndex: idx,
    }));

    const deck: AiFlashcardPayloadDTO = {
      title: input.title,
      description: `AI-curated vocabulary deck for ${input.proficiencyLevel}.`,
      cards,
    };

    return {
      deck,
      meta: estimateTokensAndCost(
        input.topicOrSourceText.length + 80,
        JSON.stringify(deck).length,
        'deterministic-structured',
      ),
    };
  }

  async generateWorksheet(input: TeachingToolPrompt) {
    const worksheet: AiWorksheetPayloadDTO = {
      title: input.title,
      instructions: `Printable worksheet for ${input.ageGroup} (${input.proficiencyLevel}) focusing on ${input.topicOrSourceText.slice(0, 100)}.`,
      printableSections: [
        {
          heading: 'Part A — Guided Practice',
          items: Array.from(
            { length: Math.min(5, input.itemCount) },
            (_, i) => `Exercise A${i + 1}: Complete the target structure in context.`,
          ),
          answerKey: Array.from(
            { length: Math.min(5, input.itemCount) },
            (_, i) => `Answer A${i + 1}: Target expression #${i + 1}`,
          ),
        },
        {
          heading: 'Part B — Production Task',
          items: [
            `Write 3 original sentences incorporating today's topic: ${input.topicOrSourceText.slice(0, 60)}.`,
          ],
          answerKey: ['Sample rubric: verify tense agreement and connector choice.'],
        },
      ],
    };

    return {
      worksheet,
      meta: estimateTokensAndCost(
        input.topicOrSourceText.length + 90,
        JSON.stringify(worksheet).length,
        'deterministic-structured',
      ),
    };
  }

  async generateLessonPlan(input: TeachingToolPrompt) {
    const q1 = Math.max(5, Math.round(input.durationMinutes * 0.15));
    const q2 = Math.max(10, Math.round(input.durationMinutes * 0.3));
    const q3 = Math.max(10, Math.round(input.durationMinutes * 0.35));
    const q4 = Math.max(5, input.durationMinutes - q1 - q2 - q3);

    const lessonPlan: AiLessonPlanPayloadDTO = {
      title: input.title,
      durationMinutes: input.durationMinutes,
      ageGroup: input.ageGroup,
      objectives: [
        `Master key forms and vocabulary in ${input.topicOrSourceText.slice(0, 80)}`,
        `Communicate confidently in ${input.ageGroup}-appropriate tasks`,
      ],
      timelineStages: [
        {
          name: 'Warm-up',
          durationMinutes: q1,
          description: `Interactive icebreaker activating prior knowledge (${input.ageGroup})`,
        },
        {
          name: 'Presentation',
          durationMinutes: q2,
          description: 'Guided discovery and modeling of core structures — highlight common learner mistakes',
        },
        {
          name: 'Practice',
          durationMinutes: q3,
          description: `Pair & role-play drills tailored for ${input.proficiencyLevel}`,
        },
        {
          name: 'Wrap-up & Homework',
          durationMinutes: q4,
          description: 'Exit ticket check and homework briefing',
        },
      ],
      ageAppropriateActivities: [
        `${input.ageGroup} context role-play dialogue`,
        'Timed pair-check recall sprint',
      ],
    };

    return {
      lessonPlan,
      meta: estimateTokensAndCost(
        input.topicOrSourceText.length + 100,
        JSON.stringify(lessonPlan).length,
        'deterministic-structured',
      ),
    };
  }

  async generatePeriodicPlan(input: TeachingToolPrompt) {
    const unitCount = input.planHorizon === 'MONTHLY' ? 4 : 3;
    const teachingPlan: AiPeriodicTeachingPlanPayloadDTO = {
      horizon: input.planHorizon,
      title: input.title,
      milestones: Array.from({ length: unitCount }, (_, idx) => ({
        unitLabel:
          input.planHorizon === 'MONTHLY' ? `Week ${idx + 1}` : `Session ${idx + 1}`,
        focusTopics: [
          `${input.topicOrSourceText.slice(0, 50)} — Module ${idx + 1}`,
        ],
        activities: ['Guided input', 'Interactive speaking & feedback'],
        assessmentCheck: `Checkpoint quiz & fluency reflection #${idx + 1}`,
      })),
    };

    return {
      teachingPlan,
      meta: estimateTokensAndCost(
        input.topicOrSourceText.length + 90,
        JSON.stringify(teachingPlan).length,
        'deterministic-structured',
      ),
    };
  }

  async generateCreativeText(input: TeachingToolPrompt) {
    const isSimplified = input.kind === 'SIMPLIFIED_CONTENT';
    const textArtifact: AiCreativeTextPayloadDTO = {
      mode: isSimplified ? 'SIMPLIFIED_CONTENT' : 'DIALOGUE_OR_STORY',
      title: input.title,
      targetLevel: input.proficiencyLevel,
      content: isSimplified
        ? `[Adapted for ${input.proficiencyLevel}] Clear, level-matched version of: ${input.topicOrSourceText}`
        : `[Dialogue / Story for ${input.ageGroup}] Speaker A: "Have you practiced ${input.topicOrSourceText.slice(0, 50)} today?" Speaker B: "Yes, focusing on clarity and natural rhythm!"`,
      keyVocabulary: [
        { term: 'clarity', meaningVi: 'sự rõ ràng, mạch lạc' },
        { term: 'consistent', meaningVi: 'đều đặn, nhất quán' },
      ],
      comprehensionPrompts: [
        'What is the main takeaway from the passage?',
        'Use two key vocabulary words to summarize.',
      ],
    };

    return {
      textArtifact,
      meta: estimateTokensAndCost(
        input.topicOrSourceText.length + 80,
        JSON.stringify(textArtifact).length,
        'deterministic-structured',
      ),
    };
  }

  async evaluateWriting(input: WritingEvalPrompt) {
    const words = input.studentResponseText.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const ratio = wordCount >= 40 ? 0.85 : wordCount >= 15 ? 0.72 : 0.55;
    const suggestedScore = Math.min(
      input.maxPoints,
      Math.max(1, Math.round(input.maxPoints * ratio * 10) / 10),
    );

    const evaluation: AiWritingEvaluationPayloadDTO = {
      submissionId: input.submissionId,
      questionId: input.questionId,
      suggestedScore,
      maxPoints: input.maxPoints,
      rubricBreakdown: [
        {
          criterion: 'Task Response & Ideas',
          comment:
            wordCount >= 30
              ? 'Addresses the prompt with clear supporting ideas.'
              : 'Expand supporting details to strengthen response depth.',
        },
        {
          criterion: 'Grammar & Vocabulary',
          comment: 'Good control of basic clauses; refine connector variety.',
        },
      ],
      issues: [
        {
          originalSnippet: words.slice(0, 4).join(' ') || 'Sentence opening',
          correctedSnippet:
            'Furthermore, ' + (words.slice(0, 4).join(' ') || 'the main point'),
          category: 'COHERENCE',
          explanationVi:
            'Thêm từ nối học thuật để tăng tính liên kết giữa các ý.',
          explanationEn:
            'Add a formal linking transition to improve paragraph flow.',
        },
      ],
      suggestedQuestionFeedback:
        'Bài viết có bố cục rõ; hãy chú ý đa dạng hóa từ nối và kiểm tra chia động từ trước khi nộp.',
      suggestedOverallFeedback:
        'Solid writing attempt — review highlighted transitions and grammar suggestions.',
    };

    return {
      evaluation,
      meta: estimateTokensAndCost(
        input.studentResponseText.length + input.questionPrompt.length + 100,
        JSON.stringify(evaluation).length,
        'deterministic-structured',
      ),
    };
  }

  async summarizeProgressInsight(input: ProgressInsightPrompt) {
    const scores = input.scoreTrendPercentages;
    const droppedRecently =
      scores.length >= 2 &&
      scores[scores.length - 1]! < scores[scores.length - 2]! - 12;
    const lowAttendance = input.attendanceRatePercent < 75;
    const lowCompletion = input.homeworkCompletionPercent < 65;
    const isDeclining = droppedRecently || lowAttendance || lowCompletion;

    const reasonParts: string[] = [];
    if (droppedRecently) {
      reasonParts.push('Recent published score dropped by more than 12%.');
    }
    if (lowAttendance) {
      reasonParts.push(`Attendance rate is ${input.attendanceRatePercent}%.`);
    }
    if (lowCompletion) {
      reasonParts.push(
        `Homework completion is ${input.homeworkCompletionPercent}%.`,
      );
    }

    const avgLabel =
      input.averageScorePercent !== null
        ? `${input.averageScorePercent}%`
        : 'N/A (no published grades yet)';

    const insight: AiProgressInsightPayloadDTO = {
      enrollmentId: input.enrollmentId,
      horizon: input.horizon,
      executiveSummary: `[${input.horizon}] Attendance ${input.attendanceRatePercent}%, homework completion ${input.homeworkCompletionPercent}%, published average ${avgLabel}.`,
      strengths: [
        input.attendanceRatePercent >= 85
          ? 'Consistent class attendance'
          : 'Active participation during attended sessions',
      ],
      weaknesses: [
        input.weakestSkill
          ? `Needs extra practice in ${input.weakestSkill}`
          : 'Continue consolidating vocabulary retention',
      ],
      recommendedNextGoals: [
        'Complete 100% of assigned homework on time this week',
        'Review key flashcards 10 minutes daily',
      ],
      parentReportDraftNarrative: `Trong kỳ học ${input.horizon === 'WEEKLY' ? 'tuần' : 'tháng'} này, học viên đạt chuyên cần ${input.attendanceRatePercent}% và hoàn thành ${input.homeworkCompletionPercent}% bài tập. Giáo viên khuyến nghị duy trì ôn tập từ vựng hằng ngày.`,
      declineWarning: {
        isDeclining,
        reason: isDeclining ? reasonParts.join(' ') : null,
        suggestedIntervention: isDeclining
          ? 'Schedule a 15-minute diagnostic check-in and assign targeted foundational drills.'
          : null,
      },
    };

    return {
      insight,
      meta: estimateTokensAndCost(240, JSON.stringify(insight).length, 'deterministic-structured'),
    };
  }

  async answerStudentTutor(
    input: StudentTutorPrompt,
  ): Promise<StudentTutorProviderResponse> {
    if (input.mustUseSocraticGuardrail) {
      const tutorResponse =
        `[Socratic Tutor — ${input.className}] Because you have active open assignments, I will guide your thinking step-by-step instead of giving the direct answer:\n` +
        `1) Identify the key grammar signal or time marker in the sentence.\n` +
        `2) Check subject-verb agreement and tense consistency.\n` +
        `3) Try forming a draft answer first and tell me which step feels unclear!`;

      return {
        tutorResponse,
        vocabularyToReview: input.vocabularyHints.slice(0, 3).map((v) => ({
          term: v.term,
          definition: v.definition,
          example: `Try using "${v.term}" in your own practice sentence.`,
        })),
        personalizedMiniQuiz: [],
        meta: estimateTokensAndCost(
          input.scrubbedPrompt.length + 100,
          tutorResponse.length + 120,
          'deterministic-structured',
        ),
      };
    }

    const tutorResponse =
      input.mode === 'EXPLAIN_VOCAB_GRAMMAR'
        ? `Grammar & Vocabulary Breakdown (${input.className}): Focus on collocation and tense accuracy for "${input.scrubbedPrompt.slice(0, 80)}". Break the clause into subject, finite verb, and modifier before choosing the connector.`
        : input.mode === 'CONVERSATION_PRACTICE'
          ? `Conversation Coach: Great question! Let's practice this topic naturally — reply in 2-3 full sentences using varied transition words.`
          : `Step-by-step Coaching: Look at the context clues first, test each option against the main clause meaning, and verify singular/plural agreement.`;

    return {
      tutorResponse,
      vocabularyToReview: input.vocabularyHints.slice(0, 3).map((v) => ({
        term: v.term,
        definition: v.definition,
        example: `Context example for "${v.term}".`,
      })),
      personalizedMiniQuiz:
        input.mode === 'PERSONALIZED_PRACTICE'
          ? [
              {
                prompt: 'Which option demonstrates accurate formal connector usage?',
                options: [
                  'Nevertheless, consistent practice improves fluency.',
                  'Nevertheless, practice improve fluency.',
                ],
                correctIndex: 0,
                explanation: 'Singular uncountable subject "practice" takes singular verb "improves".',
              },
            ]
          : [],
      meta: estimateTokensAndCost(
        input.scrubbedPrompt.length + 100,
        tutorResponse.length + 160,
        'deterministic-structured',
      ),
    };
  }
}

class LiveGeminiAiProvider extends DeterministicStructuredAiProvider {
  constructor(private readonly apiKey: string) {
    super();
  }

  private async tryLiveJson<T>(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<{ parsed: T; promptTokens: number; completionTokens: number } | null> {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.3,
            },
          }),
        },
      );
      if (!resp.ok) return null;
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;
      const parsed = JSON.parse(rawText) as T;
      return {
        parsed,
        promptTokens: json.usageMetadata?.promptTokenCount ?? 150,
        completionTokens: json.usageMetadata?.candidatesTokenCount ?? 250,
      };
    } catch {
      return null;
    }
  }

  override async generateExamVariants(input: ExamGenPrompt) {
    const live = await this.tryLiveJson<{ variants: AiExamVariantPayloadDTO[] }>(
      'You are an expert English curriculum designer. Return valid JSON matching { variants: AiExamVariantPayloadDTO[] }.',
      `Generate ${input.variantCount} variant(s) of ${input.questionCount} questions for "${input.title}" (${input.proficiencyLevel}, ${input.ageGroup}). Topic: ${input.topic}. Context: ${input.sourceContext}`,
    );
    if (live && Array.isArray(live.parsed?.variants) && live.parsed.variants.length > 0) {
      return {
        variants: live.parsed.variants,
        meta: {
          providerName: 'gemini-live' as const,
          promptTokens: live.promptTokens,
          completionTokens: live.completionTokens,
          estimatedCostUsdCents: Math.max(
            1,
            Math.ceil((live.promptTokens * 0.015 + live.completionTokens * 0.06) / 100),
          ),
        },
      };
    }
    return super.generateExamVariants(input);
  }
}

export function getAiProvider(): IAiProvider {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    return new LiveGeminiAiProvider(apiKey);
  }
  return new DeterministicStructuredAiProvider();
}
