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
import {
  distributeExamPoints,
  ExamPaperQuestionSchema,
  ExamPaperSchema,
  type ExamFallbackReason,
  type ExamPaperDifficulty,
  type ExamPaperDTO,
  type ExamPaperGenerationMetaDTO,
  type ExamPaperHeaderDTO,
  type ExamPaperQuestionDTO,
  type ExamPaperQuestionType,
  type ExamPaperSectionDTO,
} from '../contracts/exam-paper-schema';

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
  locale?: 'vi' | 'en';
  completedSessionsCount?: number;
  subjectCode?: string;
  periodLabel?: string;
  publishedFeedbackSummaries?: string[];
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
  generateStructuredExamPaper(
    input: StructuredExamPaperPrompt,
  ): Promise<{ examPaper: ExamPaperDTO; meta: AiProviderMetadata }>;
  regenerateSingleQuestion(
    input: RegenerateSingleQuestionPrompt,
  ): Promise<{
    question: ExamPaperQuestionDTO;
    meta: AiProviderMetadata;
    generationMeta: ExamPaperGenerationMetaDTO;
  }>;
}

export interface StructuredExamPaperPrompt {
  title: string;
  subjectCode: SubjectCode;
  gradeLevel: string;
  topic: string;
  scrubbedSourceText: string;
  durationMinutes: number;
  mcqCount: number;
  essayCount: number;
  difficultyDistribution: { easy: number; medium: number; hard: number };
  totalScore: number;
  scrubbedCustomInstructions: string;
  centerName: string | null;
  language: 'vi' | 'en';
  inlineImage?: {
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    data: string;
  } | null;
}

export interface RegenerateSingleQuestionPrompt {
  header: ExamPaperHeaderDTO;
  section: ExamPaperSectionDTO;
  targetQuestion: ExamPaperQuestionDTO;
  siblingPrompts: string[];
  scrubbedCustomHint: string;
}

function extractFocusTerms(topic: string, sourceText: string): string[] {
  const combined = `${topic} ${sourceText}`
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const word of combined) {
    const lower = word.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(word);
      if (unique.length >= 12) break;
    }
  }
  return unique.length > 0 ? unique : [topic];
}

function allocateDifficulties(
  count: number,
  dist: { easy: number; medium: number; hard: number },
): ExamPaperDifficulty[] {
  if (count <= 0) return [];
  const rawEasy = Math.round((count * dist.easy) / 100);
  const rawHard = Math.round((count * dist.hard) / 100);
  const easyCount = Math.min(count, Math.max(0, rawEasy));
  const hardCount = Math.min(count - easyCount, Math.max(0, rawHard));
  const mediumCount = Math.max(0, count - easyCount - hardCount);
  return [
    ...Array<ExamPaperDifficulty>(easyCount).fill('EASY'),
    ...Array<ExamPaperDifficulty>(mediumCount).fill('MEDIUM'),
    ...Array<ExamPaperDifficulty>(hardCount).fill('HARD'),
  ];
}

interface SubjectStemPack {
  prompt: string;
  latexExpression: string | null;
  correctText: string;
  distractors: [string, string, string];
  explanation: string;
}

type GradeBand = 'PRIMARY' | 'MIDDLE' | 'HIGH';

function detectGradeNumber(gradeLevel?: string): number {
  if (!gradeLevel) return 10;
  const normalized = gradeLevel.toLowerCase();
  const numMatch = normalized.match(/\b(1[0-2]|[1-9])\b/);
  if (numMatch) {
    return Number(numMatch[1]);
  }
  if (
    normalized.includes('tiểu học') ||
    normalized.includes('primary') ||
    normalized.includes('elementary')
  ) {
    return 5;
  }
  if (
    normalized.includes('thcs') ||
    normalized.includes('cấp 2') ||
    normalized.includes('middle')
  ) {
    return 8;
  }
  return 10;
}

function detectGradeBand(gradeLevel?: string): GradeBand {
  const num = detectGradeNumber(gradeLevel);
  if (num <= 5) return 'PRIMARY';
  if (num <= 9) return 'MIDDLE';
  return 'HIGH';
}

function buildPrimaryMathMcq(
  gradeNum: number,
  difficulty: ExamPaperDifficulty,
  isEn: boolean,
  variantSeed: number,
): SubjectStemPack {
  const k = (variantSeed % 5) + 2;

  if (gradeNum === 1) {
    if (difficulty === 'EASY') {
      const a = 21 + variantSeed * 4;
      const b = 13 + variantSeed * 3;
      const sum = a + b;
      return {
        prompt: isEn
          ? `Calculate: $${a} + ${b} = \\ ?$`
          : `Kết quả của phép tính $${a} + ${b}$ là:`,
        latexExpression: null,
        correctText: `$${sum}$`,
        distractors: [`$${sum - 1}$`, `$${sum + 2}$`, `$${sum + 10}$`],
        explanation: isEn
          ? `$${a} + ${b} = ${sum}$.`
          : `Cộng đơn vị với đơn vị, chục với chục: $${a} + ${b} = ${sum}$.`,
      };
    }
    if (difficulty === 'MEDIUM') {
      const a = 58 + variantSeed * 3;
      const b = 24 + variantSeed * 2;
      const diff = a - b;
      return {
        prompt: isEn
          ? `Calculate: $${a} - ${b} = \\ ?$`
          : `Kết quả của phép tính $${a} - ${b}$ là:`,
        latexExpression: null,
        correctText: `$${diff}$`,
        distractors: [`$${diff + 2}$`, `$${Math.max(1, diff - 3)}$`, `$${diff + 10}$`],
        explanation: isEn
          ? `$${a} - ${b} = ${diff}$.`
          : `Trừ đơn vị với đơn vị, chục với chục: $${a} - ${b} = ${diff}$.`,
      };
    }
    const start = 14 + k;
    const added = 5 + (variantSeed % 4);
    const total = start + added;
    return {
      prompt: isEn
        ? `Lan has $${start}$ pencils. Her mother buys her $${added}$ more pencils. How many pencils does Lan have in total?`
        : `Lan có $${start}$ chiếc bút chì, mẹ mua thêm cho Lan $${added}$ chiếc nữa. Hỏi Lan có tất cả bao nhiêu chiếc bút chì?`,
      latexExpression: null,
      correctText: isEn ? `${total} pencils` : `${total} chiếc`,
      distractors: [
        isEn ? `${start - added} pencils` : `${start - added} chiếc`,
        isEn ? `${total + 2} pencils` : `${total + 2} chiếc`,
        isEn ? `${total - 1} pencils` : `${total - 1} chiếc`,
      ],
      explanation: isEn
        ? `$${start} + ${added} = ${total}$ pencils.`
        : `Số bút chì Lan có tất cả là: $${start} + ${added} = ${total}$ (chiếc).`,
    };
  }

  if (gradeNum === 2) {
    if (difficulty === 'EASY') {
      const factor = (variantSeed % 4) + 2; // 2..5
      const times = (variantSeed % 5) + 4;
      const prod = factor * times;
      return {
        prompt: isEn
          ? `Find the product: $${factor} \\times ${times} = \\ ?$`
          : `Kết quả của phép nhân $${factor} \\times ${times}$ là:`,
        latexExpression: null,
        correctText: `$${prod}$`,
        distractors: [
          `$${prod + factor}$`,
          `$${prod - factor}$`,
          `$${factor + times}$`,
        ],
        explanation: isEn
          ? `$${factor} \\times ${times} = ${prod}$.`
          : `Theo bảng nhân ${factor}: $${factor} \\times ${times} = ${prod}$.`,
      };
    }
    if (difficulty === 'MEDIUM') {
      const dm = k + 2;
      const cm = dm * 10;
      return {
        prompt: isEn
          ? `Convert to centimeters: $${dm}\\text{ dm} = \\ ?\\text{ cm}$`
          : `Đổi đơn vị đo độ dài: $${dm}\\text{ dm} = \\ \\dots\\text{ cm}$. Số thích hợp điền vào chỗ chấm là:`,
        latexExpression: null,
        correctText: `$${cm}$`,
        distractors: [`$${dm * 100}$`, `$${dm + 10}$`, `$${cm + 10}$`],
        explanation: isEn
          ? `Since $1\\text{ dm} = 10\\text{ cm}$, $${dm}\\text{ dm} = ${cm}\\text{ cm}$.`
          : `Vì $1\\text{ dm} = 10\\text{ cm}$ nên $${dm}\\text{ dm} = ${cm}\\text{ cm}$.`,
      };
    }
    const a = 245 + variantSeed * 18;
    const b = 138 + variantSeed * 12;
    const sum = a + b;
    return {
      prompt: isEn
        ? `Calculate: $${a} + ${b} = \\ ?$`
        : `Giá trị của phép tính $${a} + ${b}$ là:`,
      latexExpression: null,
      correctText: `$${sum}$`,
      distractors: [`$${sum - 10}$`, `$${sum + 10}$`, `$${sum - 2}$`],
      explanation: isEn
        ? `$${a} + ${b} = ${sum}$.`
        : `Đặt tính cộng có nhớ: $${a} + ${b} = ${sum}$.`,
    };
  }

  if (gradeNum === 3) {
    if (difficulty === 'EASY') {
      const a = 120 + variantSeed * 15;
      const mul = (variantSeed % 3) + 3;
      const res = a * mul;
      return {
        prompt: isEn
          ? `Calculate: $${a} \\times ${mul} = \\ ?$`
          : `Kết quả của phép tính $${a} \\times ${mul}$ là:`,
        latexExpression: null,
        correctText: `$${res}$`,
        distractors: [`$${res + 10}$`, `$${res - 20}$`, `$${a + mul}$`],
        explanation: isEn
          ? `$${a} \\times ${mul} = ${res}$.`
          : `Thực hiện phép nhân: $${a} \\times ${mul} = ${res}$.`,
      };
    }
    if (difficulty === 'MEDIUM') {
      const w = k + 4;
      const l = w + 5;
      const perim = (l + w) * 2;
      return {
        prompt: isEn
          ? `A rectangle has length $${l}\\text{ cm}$ and width $${w}\\text{ cm}$. What is its perimeter?`
          : `Một hình chữ nhật có chiều dài $${l}\\text{ cm}$ và chiều rộng $${w}\\text{ cm}$. Chu vi hình chữ nhật đó là:`,
        latexExpression: null,
        correctText: `$${perim}\\text{ cm}$`,
        distractors: [
          `$${l + w}\\text{ cm}$`,
          `$${l * w}\\text{ cm}$`,
          `$${perim + 4}\\text{ cm}$`,
        ],
        explanation: isEn
          ? `Perimeter $= (${l} + ${w}) \\times 2 = ${perim}\\text{ cm}$.`
          : `Chu vi hình chữ nhật là: $(${l} + ${w}) \\times 2 = ${perim}\\text{ cm}$.`,
      };
    }
    const perPack = k + 4;
    const packs = 5;
    const total = perPack * packs;
    const askPacks = 3;
    const ans = perPack * askPacks;
    return {
      prompt: isEn
        ? `There are $${total}$ notebooks packed evenly into $${packs}$ boxes. How many notebooks are in $${askPacks}$ such boxes?`
        : `Có $${total}$ quyển vở xếp đều vào $${packs}$ thùng. Hỏi $${askPacks}$ thùng như thế có bao nhiêu quyển vở?`,
      latexExpression: null,
      correctText: isEn ? `${ans} notebooks` : `${ans} quyển`,
      distractors: [
        isEn ? `${perPack} notebooks` : `${perPack} quyển`,
        isEn ? `${ans + perPack} notebooks` : `${ans + perPack} quyển`,
        isEn ? `${ans - 2} notebooks` : `${ans - 2} quyển`,
      ],
      explanation: isEn
        ? `Each box has $${total} : ${packs} = ${perPack}$ notebooks. $${askPacks}$ boxes have $${perPack} \\times ${askPacks} = ${ans}$.`
        : `Mỗi thùng có $${total} : ${packs} = ${perPack}$ (quyển). Vậy $${askPacks}$ thùng có $${perPack} \\times ${askPacks} = ${ans}$ (quyển).`,
    };
  }

  if (gradeNum === 4) {
    if (difficulty === 'EASY') {
      const num = k + 1;
      const den = k + 3;
      const factor = 3;
      return {
        prompt: isEn
          ? `Which fraction is equivalent to $\\frac{${num * factor}}{${den * factor}}$?`
          : `Phân số $\\frac{${num * factor}}{${den * factor}}$ rút gọn thành phân số tối giản là:`,
        latexExpression: null,
        correctText: `$\\frac{${num}}{${den}}$`,
        distractors: [
          `$\\frac{${num + 1}}{${den}}$`,
          `$\\frac{${num}}{${den + 1}}$`,
          `$\\frac{${den}}{${num}}$`,
        ],
        explanation: isEn
          ? `Divide numerator and denominator by $${factor}$ to obtain $\\frac{${num}}{${den}}$.`
          : `Chia cả tử số và mẫu số cho $${factor}$, ta được $\\frac{${num}}{${den}}$.`,
      };
    }
    if (difficulty === 'MEDIUM') {
      const n1 = 18 + variantSeed * 2;
      const n2 = 24 + variantSeed * 2;
      const n3 = 30 + variantSeed * 2;
      const avg = (n1 + n2 + n3) / 3;
      return {
        prompt: isEn
          ? `Find the average of the three numbers: $${n1}$, $${n2}$, and $${n3}$.`
          : `Trung bình cộng của ba số $${n1}$; $${n2}$ và $${n3}$ là:`,
        latexExpression: null,
        correctText: `$${avg}$`,
        distractors: [`$${avg + 2}$`, `$${avg - 2}$`, `$${n1 + n2 + n3}$`],
        explanation: isEn
          ? `$(${n1} + ${n2} + ${n3}) : 3 = ${avg}$.`
          : `Trung bình cộng là $(${n1} + ${n2} + ${n3}) : 3 = ${avg}$.`,
      };
    }
    const big = 35 + k * 2;
    const small = 15 + k * 2;
    const sum = big + small;
    const diff = big - small;
    return {
      prompt: isEn
        ? `The sum of two numbers is $${sum}$ and their difference is $${diff}$. Find the larger number.`
        : `Tổng của hai số là $${sum}$, hiệu của hai số đó là $${diff}$. Số lớn là:`,
      latexExpression: null,
      correctText: `$${big}$`,
      distractors: [`$${small}$`, `$${big + 5}$`, `$${Math.round(sum / 2)}$`],
      explanation: isEn
        ? `Larger number $= (${sum} + ${diff}) : 2 = ${big}$.`
        : `Số lớn là: $(${sum} + ${diff}) : 2 = ${big}$.`,
    };
  }

  // Grade 5 (MOET Circular 27 — Decimals, Percentages, Triangles/Trapezoids, Motion)
  if (difficulty === 'EASY') {
    const whole = 14 + variantSeed * 3;
    const tenths = (variantSeed % 7) + 2;
    const hundredths = (variantSeed % 5) + 1;
    const decimalStr = isEn
      ? `${whole}.${tenths}${hundredths}`
      : `${whole},${tenths}${hundredths}`;
    return {
      prompt: isEn
        ? `In the decimal number $${decimalStr}$, what is the place value of digit $${tenths}$?`
        : `Trong số thập phân $${decimalStr}$, chữ số $${tenths}$ có giá trị là:`,
      latexExpression: null,
      correctText: `$\\frac{${tenths}}{10}$`,
      distractors: [
        `$\\frac{${tenths}}{100}$`,
        `$\\frac{${tenths}}{1000}$`,
        `$${tenths}$`,
      ],
      explanation: isEn
        ? `Digit $${tenths}$ is in the tenths place, so its value is $\\frac{${tenths}}{10}$.`
        : `Chữ số $${tenths}$ đứng ở hàng phần mười nên có giá trị là $\\frac{${tenths}}{10}$.`,
    };
  }
  if (difficulty === 'MEDIUM') {
    const base = 8 + (variantSeed % 4) * 2;
    const height = 6 + (variantSeed % 3) * 2;
    const area = (base * height) / 2;
    return {
      prompt: isEn
        ? `A triangle has a base of $${base}\\text{ cm}$ and a height of $${height}\\text{ cm}$. What is its area?`
        : `Một hình tam giác có độ dài đáy $${base}\\text{ cm}$ và chiều cao $${height}\\text{ cm}$. Diện tích hình tam giác đó là:`,
      latexExpression: null,
      correctText: `$${area}\\text{ cm}^2$`,
      distractors: [
        `$${base * height}\\text{ cm}^2$`,
        `$${area + 4}\\text{ cm}^2$`,
        `$${base + height}\\text{ cm}^2$`,
      ],
      explanation: isEn
        ? `Area $= \\frac{${base} \\times ${height}}{2} = ${area}\\text{ cm}^2$.`
        : `Diện tích hình tam giác là: $\\frac{${base} \\times ${height}}{2} = ${area}\\text{ cm}^2$.`,
    };
  }
  const totalStudents = (k + 2) * 10;
  const percent = 25;
  const part = (totalStudents * percent) / 100;
  return {
    prompt: isEn
      ? `Class 5A has $${totalStudents}$ students, of whom $${percent}\\%$ achieved Excellence in Mathematics. How many students achieved Excellence?`
      : `Lớp 5A có $${totalStudents}$ học sinh, trong đó có $${percent}\\%$ số học sinh đạt giải Toán. Số học sinh đạt giải Toán của lớp 5A là:`,
    latexExpression: null,
    correctText: isEn ? `${part} students` : `${part} học sinh`,
    distractors: [
      isEn ? `${part + 4} students` : `${part + 4} học sinh`,
      isEn ? `${Math.max(1, part - 3)} students` : `${Math.max(1, part - 3)} học sinh`,
      isEn ? `${totalStudents - part} students` : `${totalStudents - part} học sinh`,
    ],
    explanation: isEn
      ? `$${totalStudents} \\times ${percent} : 100 = ${part}$ students.`
      : `Số học sinh đạt giải Toán là: $${totalStudents} \\times ${percent} : 100 = ${part}$ (học sinh).`,
  };
}

function buildSubjectMcqPack(params: {
  subjectCode: SubjectCode;
  language: 'vi' | 'en';
  difficulty: ExamPaperDifficulty;
  gradeNumber: number;
  gradeBand: GradeBand;
  topic: string;
  focusTerm: string;
  variantSeed: number;
}): SubjectStemPack {
  const {
    subjectCode,
    language,
    difficulty,
    gradeNumber,
    gradeBand,
    topic,
    focusTerm,
    variantSeed,
  } = params;
  const isEn = language === 'en';
  const k = (variantSeed % 5) + 2;
  const m = k + 3;

  switch (subjectCode) {
    case 'MATH': {
      if (gradeBand === 'PRIMARY') {
        return buildPrimaryMathMcq(gradeNumber, difficulty, isEn, variantSeed);
      }

      if (gradeBand === 'MIDDLE') {
        const prod = k * m;
        const sum = k + m;
        if (difficulty === 'EASY') {
          const rhs = 2 * k + 5;
          return {
            prompt: isEn
              ? `Find the value of $x$ satisfying the equation:`
              : `Tìm giá trị của $x$ thỏa mãn phương trình:`,
            latexExpression: `2x + 5 = ${rhs}`,
            correctText: `$x = ${k}$`,
            distractors: [
              `$x = ${k + 2}$`,
              `$x = -${k}$`,
              `$x = ${rhs - 5}$`,
            ],
            explanation: isEn
              ? `$2x = ${rhs} - 5 = ${2 * k} \\Rightarrow x = ${k}$.`
              : `Ta có $2x = ${rhs} - 5 = ${2 * k} \\Rightarrow x = ${k}$.`,
          };
        }
        if (difficulty === 'MEDIUM') {
          return {
            prompt: isEn
              ? `Find the solution set of the quadratic equation below:`
              : `Tìm tập nghiệm của phương trình bậc hai sau:`,
            latexExpression: `x^2 - ${sum}x + ${prod} = 0`,
            correctText: `$S = \\{${k};\\, ${m}\\}$`,
            distractors: [
              `$S = \\{-${k};\\, -${m}\\}$`,
              `$S = \\{${k};\\, -${m}\\}$`,
              `$S = \\{${sum};\\, ${prod}\\}$`,
            ],
            explanation: isEn
              ? `Factoring $(x - ${k})(x - ${m}) = 0$ yields roots $x = ${k}$ and $x = ${m}$.`
              : `Phân tích $(x - ${k})(x - ${m}) = 0$ thu được hai nghiệm $x = ${k}$ và $x = ${m}$.`,
          };
        }
        const sideA = 3 * k;
        const sideB = 4 * k;
        const hyp = 5 * k;
        return {
          prompt: isEn
            ? `A right triangle has two legs of lengths $${sideA}\\text{ cm}$ and $${sideB}\\text{ cm}$. Find the length of its hypotenuse:`
            : `Một tam giác vuông có hai cạnh góc vuông dài $${sideA}\\text{ cm}$ và $${sideB}\\text{ cm}$. Độ dài cạnh huyền của tam giác đó là:`,
          latexExpression: `c = \\sqrt{a^2 + b^2}`,
          correctText: `$${hyp}\\text{ cm}$`,
          distractors: [
            `$${sideA + sideB}\\text{ cm}$`,
            `$${hyp + k}\\text{ cm}$`,
            `$${sideB + 2}\\text{ cm}$`,
          ],
          explanation: isEn
            ? `By Pythagoras: $c = \\sqrt{${sideA}^2 + ${sideB}^2} = ${hyp}\\text{ cm}$.`
            : `Áp dụng định lí Pythagore: $c = \\sqrt{${sideA}^2 + ${sideB}^2} = ${hyp}\\text{ cm}$.`,
        };
      }

      const prod = k * m;
      const sum = k + m;
      if (difficulty === 'EASY') {
        return {
          prompt: isEn
            ? `Find the solution set of the quadratic equation below:`
            : `Tìm tập nghiệm của phương trình bậc hai sau:`,
          latexExpression: `x^2 - ${sum}x + ${prod} = 0`,
          correctText: `$S = \\{${k};\\, ${m}\\}$`,
          distractors: [
            `$S = \\{-${k};\\, -${m}\\}$`,
            `$S = \\{${k};\\, -${m}\\}$`,
            `$S = \\{${sum};\\, ${prod}\\}$`,
          ],
          explanation: isEn
            ? `Factoring $(x - ${k})(x - ${m}) = 0$ yields roots $x = ${k}$ and $x = ${m}$.`
            : `Phân tích $(x - ${k})(x - ${m}) = 0$ thu được hai nghiệm $x = ${k}$ và $x = ${m}$.`,
        };
      }
      if (difficulty === 'MEDIUM') {
        return {
          prompt: isEn
            ? `Compute the derivative $f'(1)$ of the function given by:`
            : `Tính giá trị đạo hàm $f'(1)$ của hàm số cho bởi biểu thức:`,
          latexExpression: `f(x) = ${k}x^3 - ${m}x^2 + 4x - 1`,
          correctText: `$f'(1) = ${3 * k - 2 * m + 4}$`,
          distractors: [
            `$f'(1) = ${3 * k + 2 * m + 4}$`,
            `$f'(1) = ${k - m + 4}$`,
            `$f'(1) = ${3 * k - 2 * m}$`,
          ],
          explanation: isEn
            ? `$f'(x) = ${3 * k}x^2 - ${2 * m}x + 4$, substituting $x = 1$ gives $${3 * k - 2 * m + 4}$.`
            : `Ta có $f'(x) = ${3 * k}x^2 - ${2 * m}x + 4$, thay $x = 1$ được $${3 * k - 2 * m + 4}$.`,
        };
      }
      return {
        prompt: isEn
          ? `Evaluate the definite integral over $[0, 2]$:`
          : `Tính giá trị tích phân xác định trên đoạn $[0; 2]$:`,
        latexExpression: `I = \\int_{0}^{2} (${k}x + ${m})\\,dx`,
        correctText: `$I = ${2 * k + 2 * m}$`,
        distractors: [
          `$I = ${k + 2 * m}$`,
          `$I = ${4 * k + m}$`,
          `$I = ${2 * k + m}$`,
        ],
        explanation: isEn
          ? `Antiderivative is $\\frac{${k}}{2}x^2 + ${m}x$; evaluating from $0$ to $2$ yields $${2 * k + 2 * m}$.`
          : `Nguyên hàm là $\\frac{${k}}{2}x^2 + ${m}x$; thế cận từ $0$ đến $2$ được $${2 * k + 2 * m}$.`,
      };
    }

    case 'PHYSICS': {
      const force = k * m;
      if (difficulty === 'EASY') {
        return {
          prompt: isEn
            ? `An object of mass $m = ${k}\\text{ kg}$ accelerates at $a = ${m}\\text{ m/s}^2$. What is the net force acting on it?`
            : `Một vật có khối lượng $m = ${k}\\text{ kg}$ chuyển động với gia tốc $a = ${m}\\text{ m/s}^2$. Hợp lực tác dụng lên vật có độ lớn là:`,
          latexExpression: `F = m \\cdot a`,
          correctText: `$F = ${force}\\text{ N}$`,
          distractors: [
            `$F = ${k + m}\\text{ N}$`,
            `$F = ${(m / k).toFixed(1)}\\text{ N}$`,
            `$F = ${force * 2}\\text{ N}$`,
          ],
          explanation: isEn
            ? `By Newton's second law $F = m \\cdot a = ${k} \\times ${m} = ${force}\\text{ N}$.`
            : `Theo định luật II Newton: $F = m \\cdot a = ${k} \\times ${m} = ${force}\\text{ N}$.`,
        };
      }
      const ek = 0.5 * 2 * k * k;
      return {
        prompt: isEn
          ? `Calculate the kinetic energy of a $2\\text{ kg}$ body moving at speed $v = ${k}\\text{ m/s}$:`
          : `Tính động năng của vật khối lượng $2\\text{ kg}$ đang chuyển động với vận tốc $v = ${k}\\text{ m/s}$:`,
        latexExpression: `E_k = \\frac{1}{2}mv^2`,
        correctText: `$E_k = ${ek}\\text{ J}$`,
        distractors: [
          `$E_k = ${2 * k}\\text{ J}$`,
          `$E_k = ${2 * ek}\\text{ J}$`,
          `$E_k = ${k * k * 4}\\text{ J}$`,
        ],
        explanation: isEn
          ? `Using $E_k = \\frac{1}{2}mv^2 = 0.5 \\times 2 \\times ${k}^2 = ${ek}\\text{ J}$.`
          : `Áp dụng $E_k = \\frac{1}{2}mv^2 = 0,5 \\times 2 \\times ${k}^2 = ${ek}\\text{ J}$.`,
      };
    }

    case 'CHEMISTRY': {
      const moles = k * 0.1;
      const molesStr = moles.toFixed(1);
      return {
        prompt: isEn
          ? `When $${molesStr}\\text{ mol}$ of $\\text{Fe}$ reacts completely with excess $\\text{HCl}$ solution, how many moles of $\\text{H}_2$ gas are released?`
          : `Cho $${molesStr}\\text{ mol}$ $\\text{Fe}$ tác dụng hoàn toàn với dung dịch $\\text{HCl}$ dư, số mol khí $\\text{H}_2$ thu được là:`,
        latexExpression: `\\text{Fe} + 2\\text{HCl} \\rightarrow \\text{FeCl}_2 + \\text{H}_2\\uparrow`,
        correctText: `$${molesStr}\\text{ mol}$`,
        distractors: [
          `$${(moles * 2).toFixed(1)}\\text{ mol}$`,
          `$${(moles / 2).toFixed(2)}\\text{ mol}$`,
          `$${(moles * 1.5).toFixed(2)}\\text{ mol}$`,
        ],
        explanation: isEn
          ? `1:1 molar ratio between $\\text{Fe}$ and $\\text{H}_2$ produces $${molesStr}\\text{ mol}$ of $\\text{H}_2$.`
          : `Theo tỉ lệ phương trình 1:1, $n_{\\text{H}_2} = n_{\\text{Fe}} = ${molesStr}\\text{ mol}$.`,
      };
    }

    case 'LITERATURE': {
      return {
        prompt: isEn
          ? `Which analytical statement best captures the rhetorical effect of "${focusTerm}"?`
          : `Nhận định nào phân tích chính xác nhất hiệu quả nghệ thuật liên quan đến "${focusTerm}"?`,
        latexExpression: null,
        correctText: isEn
          ? `It deepens emotional resonance and reinforces the central theme of ${topic}.`
          : `Làm nổi bật chiều sâu cảm xúc và khắc họa rõ tư tưởng chủ đạo của ${topic}.`,
        distractors: [
          isEn
            ? `It serves purely as chronological filler without thematic weight.`
            : `Chỉ mang tính liệt kê sự kiện theo trình tự thời gian đơn thuần.`,
          isEn
            ? `It negates the narrator's perspective introduced in the opening.`
            : `Phủ nhận hoàn toàn điểm nhìn trần thuật ở phần mở đầu văn bản.`,
          isEn
            ? `It restricts interpretation to literal dictionary definitions only.`
            : `Giới hạn ý nghĩa hình tượng trong phạm vi nghĩa đen thuần túy.`,
        ],
        explanation: isEn
          ? `Rhetorical imagery around "${focusTerm}" links tone directly to the author's core message.`
          : `Hình ảnh và biện pháp tu từ xoay quanh "${focusTerm}" gắn kết giọng điệu với chủ đề tác phẩm.`,
      };
    }

    case 'SCIENCE': {
      return {
        prompt: isEn
          ? `In a controlled investigation of "${focusTerm}", which principle ensures valid experimental conclusions?`
          : `Trong thí nghiệm khảo sát "${focusTerm}", nguyên tắc nào đảm bảo kết luận khoa học chính xác?`,
        latexExpression: null,
        correctText: isEn
          ? `Change only one independent variable while keeping control variables constant.`
          : `Chỉ thay đổi một biến độc lập và giữ cố định các yếu tố đối chứng.`,
        distractors: [
          isEn
            ? `Modify all variables simultaneously in a single trial.`
            : `Thay đổi đồng thời mọi biến số trong cùng một lần đo duy nhất.`,
          isEn
            ? `Discard measurements that differ from initial assumptions.`
            : `Loại bỏ các số liệu thực nghiệm không khớp với dự đoán ban đầu.`,
          isEn
            ? `Omit the control group to shorten observation time.`
            : `Bỏ qua nhóm đối chứng để rút ngắn thời gian quan sát.`,
        ],
        explanation: isEn
          ? `Isolating the independent variable around "${focusTerm}" prevents confounding effects.`
          : `Cô lập biến độc lập giúp xác định đúng mối quan hệ nhân quả đối với "${focusTerm}".`,
      };
    }

    case 'OTHER': {
      return {
        prompt: isEn
          ? `Regarding "${focusTerm}", which approach demonstrates accurate domain reasoning?`
          : `Đối với nội dung "${focusTerm}", phương án nào thể hiện tư duy vận dụng đúng đắn nhất?`,
        latexExpression: null,
        correctText: isEn
          ? `Synthesizing core definitions of ${focusTerm} with verifiable evidence in ${topic}.`
          : `Kết hợp bản chất lý thuyết của ${focusTerm} với dẫn chứng thực tiễn trong ${topic}.`,
        distractors: [
          isEn
            ? `Applying an unrelated rule without checking boundary conditions.`
            : `Áp dụng máy móc công thức ngoài phạm vi điều kiện cho phép.`,
          isEn
            ? `Relying on isolated memorization while ignoring context cues.`
            : `Chỉ học thuộc lòng rời rạc mà bỏ qua ngữ cảnh của vấn đề.`,
          isEn
            ? `Drawing conclusions before verifying foundational assumptions.`
            : `Rút ra kết luận khi chưa kiểm chứng các giả thiết cơ sở.`,
        ],
        explanation: isEn
          ? `Accurate application of "${focusTerm}" requires connecting concepts with contextual constraints.`
          : `Vận dụng chuẩn xác "${focusTerm}" đòi hỏi đối chiếu khái niệm với điều kiện ngữ cảnh cụ thể.`,
      };
    }

    case 'ENGLISH':
    default: {
      if (gradeBand === 'PRIMARY') {
        const primaryEnglishTemplates: SubjectStemPack[] = [
          {
            prompt: isEn
              ? `Choose the correct word to complete the sentence: "She _____ to school every morning."`
              : `Chọn từ đúng để hoàn thành câu: "She _____ to school every morning."`,
            latexExpression: null,
            correctText: `goes`,
            distractors: [`go`, `going`, `is go`],
            explanation: isEn
              ? `With subject "She" in the present simple tense, add "-es" to "go" -> "goes".`
              : `Chủ ngữ ngôi thứ ba số ít "She" ở thì hiện tại đơn đi với động từ "goes".`,
          },
          {
            prompt: isEn
              ? `Choose the correct answer: "There _____ three apples on the table."`
              : `Chọn đáp án đúng: "There _____ three apples on the table."`,
            latexExpression: null,
            correctText: `are`,
            distractors: [`is`, `am`, `be`],
            explanation: isEn
              ? `"Three apples" is plural, so we use "There are".`
              : `"Three apples" là danh từ số nhiều nên dùng "There are".`,
          },
          {
            prompt: isEn
              ? `Odd one out (choose the word that does not belong to the group):`
              : `Chọn từ khác loại với các từ còn lại:`,
            latexExpression: null,
            correctText: `pencil`,
            distractors: [`apple`, `banana`, `orange`],
            explanation: isEn
              ? `"Pencil" is a school item, while the other three are fruits.`
              : `"Pencil" là đồ dùng học tập, còn 3 từ còn lại đều là trái cây.`,
          },
        ];
        return primaryEnglishTemplates[
          variantSeed % primaryEnglishTemplates.length
        ]!;
      }

      const englishTemplates: SubjectStemPack[] = [
        {
          prompt: isEn
            ? `Choose the sentence that uses "${focusTerm}" with accurate academic grammar and collocation in the context of ${topic}:`
            : `Chọn câu sử dụng "${focusTerm}" đúng ngữ pháp và kết hợp từ học thuật trong chủ đề ${topic}:`,
          latexExpression: null,
          correctText: `Not only does consistent focus on ${focusTerm} strengthen comprehension, but it also improves fluency.`,
          distractors: [
            `Not only consistent focus on ${focusTerm} strengthen comprehension, it also improving fluency.`,
            `Consistent focus on ${focusTerm} are strengthening comprehension despite of errors.`,
            `Hardly learners had practiced ${focusTerm} than fluency was improve.`,
          ],
          explanation: isEn
            ? `Negative inversion after "Not only" requires auxiliary "does" + base verb "strengthen".`
            : `Đảo ngữ sau "Not only" cần trợ động từ "does" đi với động từ nguyên mẫu "strengthen".`,
        },
        {
          prompt: isEn
            ? `Select the best connector to complete the statement on ${topic}: "Learners reviewed ${focusTerm} thoroughly; _____, their test accuracy rose markedly."`
            : `Chọn từ nối phù hợp nhất cho câu thuộc chủ đề ${topic}: "Learners reviewed ${focusTerm} thoroughly; _____, their test accuracy rose markedly."`,
          latexExpression: null,
          correctText: `consequently`,
          distractors: [`although`, `despite`, `whereas`],
          explanation: isEn
            ? `"Consequently" is a conjunctive adverb preceded by a semicolon and followed by a comma to express cause-and-effect.`
            : `"Consequently" là trạng từ liên kết đứng sau dấu chấm phẩy và trước dấu phẩy để chỉ kết quả.`,
        },
        {
          prompt: isEn
            ? `Which option best paraphrases the key idea concerning "${focusTerm}" in ${topic} (${difficulty.toLowerCase()} difficulty)?`
            : `Phương án nào diễn đạt lại (paraphrase) sát nghĩa nhất ý chính về "${focusTerm}" trong chủ đề ${topic}?`,
          latexExpression: null,
          correctText: `Mastering ${focusTerm} plays a pivotal role in achieving long-term communicative competence.`,
          distractors: [
            `Mastering ${focusTerm} prevents students from practicing speaking skills altogether.`,
            `Communicative competence is unrelated to how learners acquire ${focusTerm}.`,
            `Only native speakers can ever apply ${focusTerm} in written discourse.`,
          ],
          explanation: isEn
            ? `"Plays a pivotal role" accurately paraphrases essential contribution without distorting scope.`
            : `Cấu trúc "plays a pivotal role" diễn đạt chuẩn xác vai trò trọng tâm mà không làm lệch nghĩa.`,
        },
      ];
      return englishTemplates[variantSeed % englishTemplates.length]!;
    }
  }
}

function buildDeterministicQuestion(params: {
  id: string;
  sectionId: string;
  questionType: ExamPaperQuestionType;
  subjectCode: SubjectCode;
  language: 'vi' | 'en';
  difficulty: ExamPaperDifficulty;
  gradeLevel?: string;
  points: number;
  topic: string;
  focusTerm: string;
  variantSeed: number;
  customHint?: string;
}): ExamPaperQuestionDTO {
  const {
    id,
    sectionId,
    questionType,
    subjectCode,
    language,
    difficulty,
    gradeLevel,
    points,
    topic,
    focusTerm,
    variantSeed,
    customHint,
  } = params;
  const isEn = language === 'en';
  const gradeNumber = detectGradeNumber(gradeLevel);
  const gradeBand = detectGradeBand(gradeLevel);
  const hintSuffix = customHint?.trim()
    ? ` [${customHint.trim().slice(0, 120)}]`
    : '';

  if (questionType === 'MCQ_SINGLE') {
    const pack = buildSubjectMcqPack({
      subjectCode,
      language,
      difficulty,
      gradeNumber,
      gradeBand,
      topic,
      focusTerm,
      variantSeed,
    });
    const correctIndex = variantSeed % 4;
    const rawChoices: Array<{ text: string; isCorrect: boolean }> = [];
    let dIdx = 0;
    for (let pos = 0; pos < 4; pos += 1) {
      if (pos === correctIndex) {
        rawChoices.push({ text: pack.correctText, isCorrect: true });
      } else {
        rawChoices.push({
          text: pack.distractors[dIdx++] ?? `Option ${pos + 1}`,
          isCorrect: false,
        });
      }
    }
    const letters = ['a', 'b', 'c', 'd'] as const;
    return {
      id,
      sectionId,
      questionType: 'MCQ_SINGLE',
      prompt: `${pack.prompt}${hintSuffix}`,
      latexExpression: pack.latexExpression,
      options: rawChoices.map((c, idx) => ({
        id: `${id}_opt_${letters[idx] ?? idx}`,
        text: c.text,
        isCorrect: c.isCorrect,
      })),
      sampleAnswer: pack.correctText,
      explanation: pack.explanation,
      difficulty,
      points,
    };
  }

  // WRITING / Constructed-response question
  if (subjectCode === 'MATH' && gradeBand === 'PRIMARY') {
    if (gradeNumber <= 2) {
      const a = 32 + (variantSeed % 4) * 5;
      const b = 15 + (variantSeed % 3) * 4;
      const total = a + b;
      return {
        id,
        sectionId,
        questionType: 'WRITING',
        prompt: isEn
          ? `A basket has $${a}$ oranges. Mom puts $${b}$ more oranges into the basket. How many oranges are in the basket altogether?${hintSuffix}`
          : `Trong giỏ có $${a}$ quả cam, mẹ bỏ thêm vào giỏ $${b}$ quả cam nữa. Hỏi trong giỏ có tất cả bao nhiêu quả cam?${hintSuffix}`,
        latexExpression: null,
        sampleAnswer: isEn
          ? `Total oranges: $${a} + ${b} = ${total}$ (oranges). Answer: $${total}$ oranges.`
          : `Bài giải: Số quả cam có tất cả trong giỏ là: $${a} + ${b} = ${total}$ (quả). Đáp số: $${total}$ quả cam.`,
        explanation: isEn
          ? `Check sentence statement, addition, and unit (${points} pts).`
          : `Chấm điểm theo lời giải đúng, phép tính chính xác và đáp số (${points} đ).`,
        difficulty,
        points,
      };
    }

    if (gradeNumber === 5) {
      const speed = 36 + (variantSeed % 3) * 6;
      const hours = 2.5;
      const dist = speed * hours;
      return {
        id,
        sectionId,
        questionType: 'WRITING',
        prompt: isEn
          ? `A motorbike travels from A to B at a constant speed of $${speed}\\text{ km/h}$ for $${hours}$ hours. Calculate the distance between A and B.${hintSuffix}`
          : `Một xe máy đi từ tỉnh A đến tỉnh B với vận tốc $${speed}\\text{ km/giờ}$ trong thời gian $2,5$ giờ. Tính độ dài quãng đường từ tỉnh A đến tỉnh B.${hintSuffix}`,
        latexExpression: null,
        sampleAnswer: isEn
          ? `Distance $s = v \\times t = ${speed} \\times 2.5 = ${dist}\\text{ km}$.`
          : `Bài giải: Quãng đường từ tỉnh A đến tỉnh B là: $${speed} \\times 2,5 = ${dist}\\text{ (km)}$. Đáp số: $${dist}\\text{ km}$.`,
        explanation: isEn
          ? `Apply $s = v \\times t$ with correct units (${points} pts).`
          : `Áp dụng công thức quãng đường $s = v \\times t$, ghi rõ lời giải và đơn vị (${points} đ).`,
        difficulty,
        points,
      };
    }

    const w = 6 + (variantSeed % 4) * 2;
    const l = w + 5;
    const area = w * l;
    const perim = (w + l) * 2;
    return {
      id,
      sectionId,
      questionType: 'WRITING',
      prompt: isEn
        ? `A rectangular garden is $${l}\\text{ m}$ long and $${w}\\text{ m}$ wide. Calculate the perimeter and area of the garden.${hintSuffix}`
        : `Một mảnh vườn hình chữ nhật có chiều dài $${l}\\text{ m}$ và chiều rộng $${w}\\text{ m}$. Tính chu vi và diện tích mảnh vườn đó.${hintSuffix}`,
      latexExpression: null,
      sampleAnswer: isEn
        ? `Perimeter: $(${l} + ${w}) \\times 2 = ${perim}\\text{ m}$. Area: $${l} \\times ${w} = ${area}\\text{ m}^2$.`
        : `Bài giải: Chu vi mảnh vườn là $(${l} + ${w}) \\times 2 = ${perim}\\text{ m}$. Diện tích mảnh vườn là $${l} \\times ${w} = ${area}\\text{ m}^2$. Đáp số: Chu vi $${perim}\\text{ m}$, diện tích $${area}\\text{ m}^2$.`,
      explanation: isEn
        ? `Check correct wording, formula, calculation, and units (${points} pts).`
        : `Chấm điểm theo lời giải đúng, phép tính chính xác và đầy đủ đơn vị (${points} đ).`,
      difficulty,
      points,
    };
  }

  const isStem =
    subjectCode === 'MATH' ||
    subjectCode === 'PHYSICS' ||
    subjectCode === 'CHEMISTRY';
  const stemLatex =
    subjectCode === 'MATH'
      ? gradeBand === 'MIDDLE'
        ? `x^2 - ${variantSeed + 5}x + ${2 * (variantSeed + 3)} = 0`
        : `g(x) = x^3 - 3x + ${variantSeed + 2}`
      : subjectCode === 'PHYSICS'
        ? `W = F \\cdot s \\cdot \\cos\\alpha`
        : subjectCode === 'CHEMISTRY'
          ? `n = \\frac{m}{M},\\quad C_M = \\frac{n}{V}`
          : null;

  const prompt = isStem
    ? isEn
      ? `Solve and show full mathematical derivations, intermediate formulas, and final conclusion for the problem below:${hintSuffix}`
      : `Trình bày đầy đủ các bước giải, công thức biến đổi và kết luận cho bài toán sau:${hintSuffix}`
    : isEn
      ? `Write a well-structured response (100–150 words) analyzing "${focusTerm}" within the theme of "${topic}". Support your argument with clear examples.${hintSuffix}`
      : `Viết đoạn văn / bài nghị luận ngắn (100–150 từ) phân tích khía cạnh "${focusTerm}" trong chủ đề "${topic}", kèm dẫn chứng minh họa rõ ràng.${hintSuffix}`;

  const sampleAnswer = isStem
    ? isEn
      ? `Rubric (${points} pts): State governing formula (30%), substitute values & transform accurately (50%), verify units & final conclusion (20%).`
      : `Biểu điểm (${points} đ): Nêu đúng công thức/định luật (30%), biến đổi và tính toán chính xác (50%), kiểm tra điều kiện/đơn vị và kết luận (20%).`
    : isEn
      ? `Rubric (${points} pts): Task response & thesis on "${focusTerm}" (30%), coherence & transitions (25%), lexical precision (25%), grammatical accuracy (20%).`
      : `Biểu điểm (${points} đ): Đúng trọng tâm "${focusTerm}" (30%), mạch lạc & liên kết ý (25%), từ vựng chọn lọc (25%), chuẩn ngữ pháp/diễn đạt (20%).`;

  return {
    id,
    sectionId,
    questionType: 'WRITING',
    prompt,
    latexExpression: stemLatex,
    sampleAnswer,
    explanation: isEn
      ? `Award partial credit according to the analytical steps and clarity of evidence.`
      : `Chấm điểm thành phần theo từng ý lập luận và độ chính xác của dẫn chứng.`,
    difficulty,
    points,
  };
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

    const isVi = input.locale === 'vi';
    const isEn = input.locale === 'en';
    const periodVi =
      input.periodLabel?.trim() ||
      (input.horizon === 'WEEKLY' ? 'tuần vừa qua' : 'tháng vừa qua');
    const periodEn =
      input.periodLabel?.trim() ||
      (input.horizon === 'WEEKLY' ? 'this past week' : 'this past month');

    const sessionsClauseVi =
      typeof input.completedSessionsCount === 'number' &&
      input.completedSessionsCount > 0
        ? ` (${input.completedSessionsCount} buổi đã học)`
        : '';
    const sessionsClauseEn =
      typeof input.completedSessionsCount === 'number' &&
      input.completedSessionsCount > 0
        ? ` (${input.completedSessionsCount} completed sessions)`
        : '';

    const avgClauseVi =
      input.averageScorePercent !== null
        ? ` và đạt điểm trung bình ${input.averageScorePercent}%`
        : '';
    const avgClauseEn =
      input.averageScorePercent !== null
        ? `, with a published score average of ${input.averageScorePercent}%`
        : '';

    const closingVi = isDeclining
      ? 'Thời gian tới gia sư sẽ kèm sát các phần kiến thức trọng tâm, rất mong Quý Phụ huynh cùng đồng hành nhắc nhở lịch ôn tập tại nhà để con sớm lấy lại nhịp học tốt nhất ạ.'
      : 'Con có tinh thần học tập tích cực và tiếp thu bài tốt trên lớp; mong gia đình tiếp tục khích lệ con duy trì thói quen ôn bài đều đặn mỗi ngày ạ.';
    const closingEn = isDeclining
      ? 'We will focus on targeted review drills in upcoming sessions, and we appreciate your support at home with steady daily study reminders so your child regains strong momentum.'
      : 'Your child has shown positive engagement in class, and maintaining a short daily review habit at home will help lock in even stronger progress next period.';

    const narrativeVi = `Dạ gia sư xin gửi Quý Phụ huynh tình hình học tập ${periodVi}: con đạt chuyên cần ${input.attendanceRatePercent}%${sessionsClauseVi}, hoàn thành ${input.homeworkCompletionPercent}% bài tập${avgClauseVi}. ${closingVi}`;
    const narrativeEn = `Dear Parent, here is a warm learning update for ${periodEn}: your child maintained ${input.attendanceRatePercent}% attendance${sessionsClauseEn} and completed ${input.homeworkCompletionPercent}% of assigned homework${avgClauseEn}. ${closingEn}`;

    const strengths = isVi
      ? [
          input.attendanceRatePercent >= 85
            ? 'Tham gia buổi học đầy đủ, đúng giờ và thái độ học tập nghiêm túc'
            : 'Tương tác tích cực với gia sư trong các buổi có mặt trên lớp',
          ...(input.homeworkCompletionPercent >= 80
            ? ['Hoàn thành bài tập về nhà đều đặn, nắm vững kiến thức cơ bản']
            : []),
        ]
      : [
          input.attendanceRatePercent >= 85
            ? 'Consistent class attendance'
            : 'Active participation during attended sessions',
          ...(isEn && input.homeworkCompletionPercent >= 80
            ? ['Steady on-time homework completion']
            : []),
        ];

    const weaknesses = isVi
      ? [
          input.weakestSkill
            ? `Cần rèn luyện thêm kỹ năng ${input.weakestSkill}`
            : 'Cần tiếp tục củng cố độ bền từ vựng và phản xạ vận dụng bài tập',
        ]
      : [
          input.weakestSkill
            ? `Needs extra practice in ${input.weakestSkill}`
            : 'Continue consolidating vocabulary retention',
        ];

    const recommendedNextGoals = isVi
      ? [
          'Hoàn thành đúng hạn 100% bài tập về nhà trong kỳ tới',
          'Dành 10–15 phút mỗi ngày ôn lại từ vựng và lỗi sai đã chữa',
        ]
      : [
          'Complete 100% of assigned homework on time this week',
          'Review key flashcards 10 minutes daily',
        ];

    const insight: AiProgressInsightPayloadDTO = {
      enrollmentId: input.enrollmentId,
      horizon: input.horizon,
      executiveSummary: `[${input.horizon}] Attendance ${input.attendanceRatePercent}%, homework completion ${input.homeworkCompletionPercent}%, published average ${avgLabel}.`,
      strengths,
      weaknesses,
      recommendedNextGoals,
      parentReportDraftNarrative: isEn ? narrativeEn : narrativeVi,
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

  protected buildDeterministicExamPaperWithReason(
    input: StructuredExamPaperPrompt,
    fallbackReason: ExamFallbackReason,
  ): { examPaper: ExamPaperDTO; meta: AiProviderMetadata } {
    const isEn = input.language === 'en';
    const focusTerms = extractFocusTerms(input.topic, input.scrubbedSourceText);
    const { mcqPoints, essayPoints } = distributeExamPoints(
      input.mcqCount,
      input.essayCount,
      input.totalScore,
    );

    const totalQuestions = input.mcqCount + input.essayCount;
    const allDiffs = allocateDifficulties(
      totalQuestions,
      input.difficultyDistribution,
    );

    const mcqScoreTotal = Math.round(mcqPoints.reduce((a, b) => a + b, 0) * 100) / 100;
    const essayScoreTotal = Math.round(essayPoints.reduce((a, b) => a + b, 0) * 100) / 100;
    const fmtScore = (n: number) =>
      isEn ? `${n} pts` : `${String(n).replace('.', ',')} điểm`;

    const sections: ExamPaperSectionDTO[] = [];
    if (input.mcqCount > 0) {
      sections.push({
        id: 'sec_mcq',
        title: isEn
          ? `PART I. MULTIPLE CHOICE (${fmtScore(mcqScoreTotal)})`
          : `PHẦN I. TRẮC NGHIỆM (${fmtScore(mcqScoreTotal)})`,
        instructions: isEn
          ? 'Circle the letter (A, B, C, or D) before the single best answer for each question.'
          : 'Khoanh tròn vào chữ cái đặt trước câu trả lời đúng nhất:',
        questionType: 'MCQ_SINGLE',
      });
    }
    if (input.essayCount > 0) {
      sections.push({
        id: 'sec_essay',
        title: isEn
          ? input.mcqCount > 0
            ? `PART II. CONSTRUCTED RESPONSE (${fmtScore(essayScoreTotal)})`
            : `PART I. CONSTRUCTED RESPONSE (${fmtScore(essayScoreTotal)})`
          : input.mcqCount > 0
            ? `PHẦN II. TỰ LUẬN (${fmtScore(essayScoreTotal)})`
            : `PHẦN I. TỰ LUẬN (${fmtScore(essayScoreTotal)})`,
        instructions: isEn
          ? 'Show complete steps, formulas, or structured answers below each problem.'
          : 'Trình bày chi tiết các bước giải hoặc bài làm vào phần giấy bên dưới:',
        questionType: 'WRITING',
      });
    }

    const questions: ExamPaperQuestionDTO[] = [];
    for (let i = 0; i < input.mcqCount; i += 1) {
      questions.push(
        buildDeterministicQuestion({
          id: `q_mcq_${i + 1}`,
          sectionId: 'sec_mcq',
          questionType: 'MCQ_SINGLE',
          subjectCode: input.subjectCode,
          language: input.language,
          difficulty: allDiffs[i] ?? 'MEDIUM',
          gradeLevel: input.gradeLevel,
          points: mcqPoints[i] ?? 1,
          topic: input.topic,
          focusTerm: focusTerms[i % focusTerms.length]!,
          variantSeed: i,
        }),
      );
    }

    for (let j = 0; j < input.essayCount; j += 1) {
      const globalIdx = input.mcqCount + j;
      questions.push(
        buildDeterministicQuestion({
          id: `q_essay_${j + 1}`,
          sectionId: 'sec_essay',
          questionType: 'WRITING',
          subjectCode: input.subjectCode,
          language: input.language,
          difficulty: allDiffs[globalIdx] ?? 'HARD',
          gradeLevel: input.gradeLevel,
          points: essayPoints[j] ?? 2,
          topic: input.topic,
          focusTerm: focusTerms[globalIdx % focusTerms.length]!,
          variantSeed: globalIdx,
        }),
      );
    }

    const examPaper = ExamPaperSchema.parse({
      header: {
        title: input.title,
        subjectCode: input.subjectCode,
        gradeLevel: input.gradeLevel,
        topic: input.topic,
        durationMinutes: input.durationMinutes,
        totalScore: input.totalScore,
        centerName: input.centerName ?? null,
        language: input.language,
      },
      sections,
      questions,
      generationMeta: {
        providerName: 'deterministic-structured',
        isFallback: true,
        fallbackReason,
      },
    });

    return {
      examPaper,
      meta: estimateTokensAndCost(
        input.topic.length +
          input.scrubbedSourceText.length +
          input.scrubbedCustomInstructions.length +
          160,
        JSON.stringify(examPaper).length,
        'deterministic-structured',
      ),
    };
  }

  protected buildDeterministicRegeneratedQuestionWithReason(
    input: RegenerateSingleQuestionPrompt,
    fallbackReason: ExamFallbackReason,
  ): {
    question: ExamPaperQuestionDTO;
    meta: AiProviderMetadata;
    generationMeta: ExamPaperGenerationMetaDTO;
  } {
    const focusTerms = extractFocusTerms(
      input.header.topic,
      input.scrubbedCustomHint,
    );
    const forbiddenPrompts = new Set(
      [input.targetQuestion.prompt, ...input.siblingPrompts].map((p) =>
        p.trim(),
      ),
    );

    let candidate: ExamPaperQuestionDTO | null = null;
    for (let seedOffset = 1; seedOffset <= 12; seedOffset += 1) {
      const seed = input.siblingPrompts.length + seedOffset * 3;
      const built = buildDeterministicQuestion({
        id: input.targetQuestion.id,
        sectionId: input.targetQuestion.sectionId,
        questionType: input.targetQuestion.questionType,
        subjectCode: input.header.subjectCode,
        language: input.header.language,
        difficulty: input.targetQuestion.difficulty,
        gradeLevel: input.header.gradeLevel,
        points: input.targetQuestion.points,
        topic: input.header.topic,
        focusTerm: focusTerms[seed % focusTerms.length]!,
        variantSeed: seed,
        customHint:
          input.scrubbedCustomHint ||
          (input.header.language === 'en'
            ? `Alternative variant #${seedOffset}`
            : `Phương án thay thế #${seedOffset}`),
      });
      if (!forbiddenPrompts.has(built.prompt.trim())) {
        candidate = built;
        break;
      }
    }

    const question = ExamPaperQuestionSchema.parse(
      candidate ?? {
        ...input.targetQuestion,
        prompt: `${input.targetQuestion.prompt} (${input.header.language === 'en' ? 'Revised' : 'Đề xuất mới'})`,
      },
    );

    return {
      question,
      generationMeta: {
        providerName: 'deterministic-structured',
        isFallback: true,
        fallbackReason,
      },
      meta: estimateTokensAndCost(
        input.targetQuestion.prompt.length + input.scrubbedCustomHint.length + 120,
        JSON.stringify(question).length,
        'deterministic-structured',
      ),
    };
  }

  async generateStructuredExamPaper(
    input: StructuredExamPaperPrompt,
  ): Promise<{ examPaper: ExamPaperDTO; meta: AiProviderMetadata }> {
    return this.buildDeterministicExamPaperWithReason(input, 'MISSING_API_KEY');
  }

  async regenerateSingleQuestion(
    input: RegenerateSingleQuestionPrompt,
  ): Promise<{
    question: ExamPaperQuestionDTO;
    meta: AiProviderMetadata;
    generationMeta: ExamPaperGenerationMetaDTO;
  }> {
    return this.buildDeterministicRegeneratedQuestionWithReason(
      input,
      'MISSING_API_KEY',
    );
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

  override async summarizeProgressInsight(input: ProgressInsightPrompt) {
    const baseline = await super.summarizeProgressInsight(input);
    const targetLang = input.locale === 'en' ? 'English' : 'Vietnamese';

    const systemPrompt = [
      'You are an experienced, warm, polite private tutor in Vietnam writing a periodic progress update to send to a parent via Zalo.',
      `Write all text fields strictly in ${targetLang}.`,
      'Return ONLY valid JSON with exact keys: { "executiveSummary": string, "parentReportDraftNarrative": string, "strengths": string[], "weaknesses": string[], "recommendedNextGoals": string[] }.',
      input.locale === 'en'
        ? 'For parentReportDraftNarrative: write 2-3 concise, warm, polite sentences suitable for a Zalo parent progress card (refer to the learner politely as "your child", never invent personal names or tuition details).'
        : 'For parentReportDraftNarrative: viết 2-3 câu ngắn gọn, lịch sự, ấm áp theo văn phong gia sư Việt Nam gửi Zalo cho Quý Phụ huynh (xưng "gia sư", gọi học sinh là "con", tuyệt đối không bịa tên riêng hay học phí).',
      'Each array (strengths, weaknesses, recommendedNextGoals) must contain 1 to 3 concise, actionable items based strictly on the provided metrics.',
    ].join(' ');

    const userPrompt = JSON.stringify({
      horizon: input.horizon,
      periodLabel: input.periodLabel ?? null,
      subjectCode: input.subjectCode ?? 'ENGLISH',
      completedSessionsCount: input.completedSessionsCount ?? null,
      attendanceRatePercent: input.attendanceRatePercent,
      homeworkCompletionPercent: input.homeworkCompletionPercent,
      averageScorePercent: input.averageScorePercent,
      scoreTrendPercentages: input.scoreTrendPercentages,
      weakestSkill: input.weakestSkill,
      publishedFeedbackSummaries: (input.publishedFeedbackSummaries ?? []).slice(
        0,
        5,
      ),
    });

    const live = await this.callGeminiStructuredWithReason(
      systemPrompt,
      userPrompt,
      15_000,
    );
    if (!live.ok || !live.parsed || typeof live.parsed !== 'object') {
      return baseline;
    }

    const raw = live.parsed as Record<string, unknown>;
    const narrative =
      typeof raw.parentReportDraftNarrative === 'string'
        ? raw.parentReportDraftNarrative.trim()
        : '';
    const executiveSummary =
      typeof raw.executiveSummary === 'string' && raw.executiveSummary.trim()
        ? raw.executiveSummary.trim()
        : baseline.insight.executiveSummary;

    const toCleanStringList = (val: unknown, fallback: string[]): string[] => {
      if (!Array.isArray(val)) return fallback;
      const cleaned = val
        .filter((item): item is string => typeof item === 'string')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 4);
      return cleaned.length > 0 ? cleaned : fallback;
    };

    if (narrative.length < 15) {
      return baseline;
    }

    const insight: AiProgressInsightPayloadDTO = {
      enrollmentId: input.enrollmentId,
      horizon: input.horizon,
      executiveSummary,
      strengths: toCleanStringList(raw.strengths, baseline.insight.strengths),
      weaknesses: toCleanStringList(raw.weaknesses, baseline.insight.weaknesses),
      recommendedNextGoals: toCleanStringList(
        raw.recommendedNextGoals,
        baseline.insight.recommendedNextGoals,
      ),
      parentReportDraftNarrative: narrative,
      declineWarning: baseline.insight.declineWarning,
    };

    return {
      insight,
      meta: {
        providerName: 'gemini-live' as const,
        promptTokens: live.promptTokens,
        completionTokens: live.completionTokens,
        estimatedCostUsdCents: Math.max(
          1,
          Math.ceil(
            (live.promptTokens * 0.015 + live.completionTokens * 0.06) / 100,
          ),
        ),
      },
    };
  }

  private async callGeminiStructuredWithReason(
    systemPrompt: string,
    userPrompt: string,
    timeoutMs = 25_000,
    inlineImage?: { mimeType: string; data: string } | null,
  ): Promise<
    | {
        ok: true;
        parsed: unknown;
        promptTokens: number;
        completionTokens: number;
      }
    | {
        ok: false;
        reason: Exclude<ExamFallbackReason, 'MISSING_API_KEY'>;
      }
  > {
    try {
      const userParts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [{ text: userPrompt }];
      if (inlineImage && inlineImage.data.length > 0) {
        userParts.push({
          inlineData: {
            mimeType: inlineImage.mimeType,
            data: inlineImage.data,
          },
        });
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: userParts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.35,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!resp.ok) {
        return { ok: false, reason: 'API_ERROR' };
      }
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return { ok: false, reason: 'INVALID_OUTPUT' };
      }
      try {
        const parsed = JSON.parse(rawText) as unknown;
        return {
          ok: true,
          parsed,
          promptTokens: json.usageMetadata?.promptTokenCount ?? 220,
          completionTokens: json.usageMetadata?.candidatesTokenCount ?? 480,
        };
      } catch {
        return { ok: false, reason: 'INVALID_OUTPUT' };
      }
    } catch (error) {
      const errName = (error as { name?: string } | null)?.name ?? '';
      const errMsg = String((error as { message?: string } | null)?.message ?? error);
      if (
        errName === 'TimeoutError' ||
        errName === 'AbortError' ||
        /timeout|aborted/i.test(errMsg)
      ) {
        return { ok: false, reason: 'TIMEOUT' };
      }
      return { ok: false, reason: 'API_ERROR' };
    }
  }

  override async generateStructuredExamPaper(
    input: StructuredExamPaperPrompt,
  ): Promise<{ examPaper: ExamPaperDTO; meta: AiProviderMetadata }> {
    const { mcqPoints, essayPoints } = distributeExamPoints(
      input.mcqCount,
      input.essayCount,
      input.totalScore,
    );
    const hasInlineImage = Boolean(
      input.inlineImage && input.inlineImage.data.length > 0,
    );
    const systemPrompt = [
      'You are a senior Vietnamese Ministry of Education and Training (MOET — GDPT 2018) examination author.',
      'Return ONLY valid JSON matching ExamPaperSchema: { header, sections, questions }.',
      'Strictly match the exact gradeLevel curriculum (Grades 1-5 Circular 27 Primary; Grades 6-9 CV 5512 & TT 22 Middle; Grades 10-12 2025 High School structure).',
      ...(hasInlineImage
        ? [
            'VISION SYLLABUS MODE: Carefully read the attached syllabus / review worksheet / sample exam image.',
            'Extract its topic focus, question archetypes, formulas, and difficulty balance, then author a NEW equivalent GDPT 2018 exam paper with CHANGED numbers, fresh contexts, and original wording (same problem types, never verbatim copy personal names or school watermarks from the photo).',
          ]
        : []),
      'Write natural exam questions directly — NEVER prepend "(topic)" or meta tags to question prompts.',
      'Use official section titles with score totals (e.g. "PHẦN I. TRẮC NGHIỆM (4 điểm)", "PHẦN II. TỰ LUẬN (6 điểm)") and concise student instructions.',
      'Every MCQ_SINGLE question MUST have 4 plausible options with exactly 1 option where isCorrect === true.',
      'LaTeX formatting rules (KaTeX-compatible): use single $...$ for inline math inside prompt/options/explanation; put PURE LaTeX WITHOUT outer $ or $$ delimiters in latexExpression (e.g. "x^2 - 5x + 6 = 0"), or null if no standalone equation is needed.',
      'Ensure sum of question points equals header.totalScore.',
    ].join(' ');

    const userPrompt = JSON.stringify({
      title: input.title,
      subjectCode: input.subjectCode,
      gradeLevel: input.gradeLevel,
      topic: input.topic,
      language: input.language,
      durationMinutes: input.durationMinutes,
      totalScore: input.totalScore,
      centerName: input.centerName,
      mcqCount: input.mcqCount,
      essayCount: input.essayCount,
      suggestedMcqPoints: mcqPoints,
      suggestedEssayPoints: essayPoints,
      difficultyDistribution: input.difficultyDistribution,
      sourceContext: input.scrubbedSourceText,
      customInstructions: input.scrubbedCustomInstructions,
      hasAttachedSyllabusImage: hasInlineImage,
    });

    const live = await this.callGeminiStructuredWithReason(
      systemPrompt,
      userPrompt,
      hasInlineImage ? 35_000 : 25_000,
      input.inlineImage ?? null,
    );
    if (!live.ok) {
      return this.buildDeterministicExamPaperWithReason(input, live.reason);
    }

    if (!live.parsed || typeof live.parsed !== 'object') {
      return this.buildDeterministicExamPaperWithReason(input, 'INVALID_OUTPUT');
    }

    const candidate = {
      ...(live.parsed as Record<string, unknown>),
      generationMeta: {
        providerName: 'gemini-live' as const,
        isFallback: false,
        fallbackReason: null,
      },
    };

    const validated = ExamPaperSchema.safeParse(candidate);
    if (!validated.success) {
      return this.buildDeterministicExamPaperWithReason(input, 'INVALID_OUTPUT');
    }

    return {
      examPaper: validated.data,
      meta: {
        providerName: 'gemini-live',
        promptTokens: live.promptTokens,
        completionTokens: live.completionTokens,
        estimatedCostUsdCents: Math.max(
          1,
          Math.ceil(
            (live.promptTokens * 0.015 + live.completionTokens * 0.06) / 100,
          ),
        ),
      },
    };
  }

  override async regenerateSingleQuestion(
    input: RegenerateSingleQuestionPrompt,
  ): Promise<{
    question: ExamPaperQuestionDTO;
    meta: AiProviderMetadata;
    generationMeta: ExamPaperGenerationMetaDTO;
  }> {
    const systemPrompt = [
      'You are a senior bilingual (Vietnamese/English) assessment author.',
      'Return ONLY valid JSON for a single replacement question matching ExamPaperQuestionSchema.',
      'The new question MUST be meaningfully different from targetQuestion.prompt and siblingPrompts,',
      'while preserving exact questionType, difficulty, points, and sectionId.',
    ].join(' ');

    const userPrompt = JSON.stringify({
      header: input.header,
      section: input.section,
      targetQuestion: input.targetQuestion,
      avoidPrompts: [input.targetQuestion.prompt, ...input.siblingPrompts],
      customHint: input.scrubbedCustomHint,
    });

    const live = await this.callGeminiStructuredWithReason(
      systemPrompt,
      userPrompt,
      25_000,
    );
    if (!live.ok) {
      return this.buildDeterministicRegeneratedQuestionWithReason(
        input,
        live.reason,
      );
    }

    if (!live.parsed || typeof live.parsed !== 'object') {
      return this.buildDeterministicRegeneratedQuestionWithReason(
        input,
        'INVALID_OUTPUT',
      );
    }

    const rawQ = live.parsed as Record<string, unknown>;
    const normalizedCandidate = {
      ...rawQ,
      id: input.targetQuestion.id,
      sectionId: input.targetQuestion.sectionId,
      questionType: input.targetQuestion.questionType,
      difficulty: input.targetQuestion.difficulty,
      points: input.targetQuestion.points,
    };

    const validated = ExamPaperQuestionSchema.safeParse(normalizedCandidate);
    if (
      !validated.success ||
      validated.data.prompt.trim() === input.targetQuestion.prompt.trim()
    ) {
      return this.buildDeterministicRegeneratedQuestionWithReason(
        input,
        'INVALID_OUTPUT',
      );
    }

    return {
      question: validated.data,
      generationMeta: {
        providerName: 'gemini-live',
        isFallback: false,
        fallbackReason: null,
      },
      meta: {
        providerName: 'gemini-live',
        promptTokens: live.promptTokens,
        completionTokens: live.completionTokens,
        estimatedCostUsdCents: Math.max(
          1,
          Math.ceil(
            (live.promptTokens * 0.015 + live.completionTokens * 0.06) / 100,
          ),
        ),
      },
    };
  }
}

export function getAiProvider(): IAiProvider {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    return new LiveGeminiAiProvider(apiKey);
  }
  return new DeterministicStructuredAiProvider();
}
