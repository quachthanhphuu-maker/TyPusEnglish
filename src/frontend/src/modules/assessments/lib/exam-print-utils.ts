import type {
  ExamDetailDTO,
  ExamQuestionAuthorDTO,
  QuestionOptionAuthorDTO,
} from '../contracts/assessment-contract';

export type PrintableExamCode = 'ORIGINAL' | '101' | '102';

export interface PrintableOptionItem {
  id: string;
  letter: string;
  text: string;
  isCorrect: boolean;
}

export interface PrintableQuestionItem {
  id: string;
  displayNumber: number;
  originalPosition: number;
  questionType: ExamQuestionAuthorDTO['questionType'];
  sectionTitle: string;
  difficulty: string | null;
  prompt: string;
  latexExpression: string | null;
  points: number;
  options: PrintableOptionItem[];
  correctLetters: string[];
  sampleAnswer: string | null;
  explanation: string | null;
}

export interface PrintableSectionGroup {
  sectionTitle: string;
  questions: PrintableQuestionItem[];
}

export interface PrintableAnswerKeyEntry {
  questionId: string;
  displayNumber: number;
  points: number;
  answerLabel: string;
  explanation: string | null;
}

export interface PrintableExamVersion {
  examId: string;
  examCode: PrintableExamCode;
  title: string;
  subjectCode: ExamDetailDTO['subjectCode'];
  gradeLevel: string;
  durationMinutes: number;
  totalPoints: number;
  sections: PrintableSectionGroup[];
  questions: PrintableQuestionItem[];
  answerKey: PrintableAnswerKeyEntry[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function hashSeed(seedText: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], seedText: string): T[] {
  const copy = [...items];
  if (copy.length <= 1) return copy;
  const rand = createMulberry32(hashSeed(seedText));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function readQuestionMeta(q: ExamQuestionAuthorDTO): {
  sectionTitle: string;
  difficulty: string | null;
  latexExpression: string | null;
} {
  const meta = (q.metadata ?? {}) as Record<string, unknown>;
  const rawSection =
    typeof meta.sectionTitle === 'string' && meta.sectionTitle.trim()
      ? meta.sectionTitle.trim()
      : q.questionType === 'WRITING' || q.questionType === 'SPEAKING'
        ? 'PHẦN II. TỰ LUẬN'
        : 'PHẦN I. TRẮC NGHIỆM';
  const difficulty =
    typeof meta.difficulty === 'string' && meta.difficulty.trim()
      ? meta.difficulty.trim()
      : null;
  const latexExpression =
    typeof meta.latexExpression === 'string' && meta.latexExpression.trim()
      ? meta.latexExpression.trim()
      : null;

  return { sectionTitle: rawSection, difficulty, latexExpression };
}

function parseDurationFromExam(exam: ExamDetailDTO): number {
  const desc = exam.description ?? '';
  const match = desc.match(/(?:Duration|Thời lượng|Thời gian)\s*:\s*(\d{1,3})/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 300) {
      return parsed;
    }
  }
  const tagMatch = (exam.tags ?? []).find((t) => /^duration:\d{1,3}$/i.test(t));
  if (tagMatch) {
    const parsed = Number(tagMatch.split(':')[1]);
    if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 300) {
      return parsed;
    }
  }
  return 45;
}

/**
 * Pure, read-only printable exam version builder.
 * Never mutates the saved Exam / ExamQuestion / QuestionOption records.
 * Exam Codes '101' and '102' always generate reproducible, independent permutations
 * of both questions (within sections) and MCQ options with synchronized Answer Key mappings.
 */
export function buildPrintableExamVersion(
  exam: ExamDetailDTO,
  options: {
    examCode?: PrintableExamCode;
    shuffleQuestions?: boolean;
    shuffleOptions?: boolean;
  } = {},
): PrintableExamVersion {
  const examCode = options.examCode ?? 'ORIGINAL';
  const shouldShuffleQuestions =
    examCode !== 'ORIGINAL' || Boolean(options.shuffleQuestions);
  const shouldShuffleOptions =
    examCode !== 'ORIGINAL' || Boolean(options.shuffleOptions);

  const orderedOriginal = [...exam.questions].sort((a, b) => a.position - b.position);

  // Group questions by section while preserving section order
  const sectionOrder: string[] = [];
  const sectionMap = new Map<string, ExamQuestionAuthorDTO[]>();
  for (const q of orderedOriginal) {
    const { sectionTitle } = readQuestionMeta(q);
    if (!sectionMap.has(sectionTitle)) {
      sectionOrder.push(sectionTitle);
      sectionMap.set(sectionTitle, []);
    }
    sectionMap.get(sectionTitle)!.push(q);
  }

  const sections: PrintableSectionGroup[] = [];
  const flatQuestions: PrintableQuestionItem[] = [];
  const answerKey: PrintableAnswerKeyEntry[] = [];
  let displayNumber = 1;

  for (const sectionTitle of sectionOrder) {
    const rawGroup = sectionMap.get(sectionTitle) ?? [];
    const arrangedGroup = shouldShuffleQuestions
      ? deterministicShuffle(rawGroup, `${exam.id}::${examCode}::sec::${sectionTitle}`)
      : rawGroup;

    const mappedGroup: PrintableQuestionItem[] = arrangedGroup.map((q) => {
      const meta = readQuestionMeta(q);
      const rawOptions: QuestionOptionAuthorDTO[] = [...(q.options ?? [])].sort(
        (a, b) => a.position - b.position,
      );
      const arrangedOptions =
        shouldShuffleOptions && rawOptions.length > 1
          ? deterministicShuffle(
              rawOptions,
              `${exam.id}::${examCode}::q::${q.id}::opts`,
            )
          : rawOptions;

      const printableOptions: PrintableOptionItem[] = arrangedOptions.map(
        (opt, idx) => ({
          id: opt.id,
          letter: OPTION_LETTERS[idx] ?? String(idx + 1),
          text: opt.text,
          isCorrect: Boolean(opt.isCorrect),
        }),
      );

      const correctLetters = printableOptions
        .filter((o) => o.isCorrect)
        .map((o) => o.letter);

      const num = displayNumber;
      displayNumber += 1;

      const sampleAnswer = q.rubric?.trim() ? q.rubric.trim() : null;
      const explanation = q.explanation?.trim() ? q.explanation.trim() : null;

      const item: PrintableQuestionItem = {
        id: q.id,
        displayNumber: num,
        originalPosition: q.position,
        questionType: q.questionType,
        sectionTitle,
        difficulty: meta.difficulty,
        prompt: q.prompt,
        latexExpression: meta.latexExpression,
        points: q.points,
        options: printableOptions,
        correctLetters,
        sampleAnswer,
        explanation,
      };

      const answerLabel =
        correctLetters.length > 0
          ? correctLetters.join(', ')
          : sampleAnswer ?? '—';

      answerKey.push({
        questionId: q.id,
        displayNumber: num,
        points: q.points,
        answerLabel,
        explanation,
      });

      flatQuestions.push(item);
      return item;
    });

    sections.push({
      sectionTitle,
      questions: mappedGroup,
    });
  }

  return {
    examId: exam.id,
    examCode,
    title: exam.title,
    subjectCode: exam.subjectCode,
    gradeLevel: exam.gradeLevel,
    durationMinutes: parseDurationFromExam(exam),
    totalPoints:
      Math.round(
        flatQuestions.reduce((acc, q) => acc + q.points, 0) * 100,
      ) / 100,
    sections,
    questions: flatQuestions,
    answerKey,
  };
}
