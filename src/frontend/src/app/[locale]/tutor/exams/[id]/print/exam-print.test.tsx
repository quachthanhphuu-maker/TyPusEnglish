import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/assessments/actions', () => ({
  createExamShareLinkAction: vi.fn(),
  listExamShareLinksAction: vi.fn().mockResolvedValue([]),
  revokeExamShareLinkAction: vi.fn(),
}));
import viMessages from '../../../../../../../messages/vi.json';
import enMessages from '../../../../../../../messages/en.json';
import {
  MathBlock,
  MathText,
  normalizeBlockLatex,
} from '@/components/shared/math-text';
import type { ExamDetailDTO } from '@/modules/assessments/contracts/assessment-contract';
import { buildPrintableExamVersion } from '@/modules/assessments/lib/exam-print-utils';
import { ExamPrintClient } from './exam-print-client';

const SAMPLE_EXAM: ExamDetailDTO = {
  id: 'exam_print_001',
  title: 'Đề kiểm tra giữa kỳ Toán 9',
  description: 'Center: Trung tâm Gia sư TyPus | Duration: 45m',
  subjectCode: 'MATH',
  gradeLevel: 'Lớp 9',
  proficiencyLevel: 'INTERMEDIATE',
  tags: ['ai-reviewed', 'duration:45'],
  status: 'ACTIVE',
  questionCount: 5,
  totalPoints: 10,
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
  questions: [
    {
      id: 'q1',
      position: 0,
      questionType: 'MCQ_SINGLE',
      prompt: 'Nghiệm của phương trình $x^2 - 5x + 6 = 0$ là:',
      points: 1.5,
      explanation: 'Phân tích thành $(x - 2)(x - 3) = 0$.',
      rubric: null,
      metadata: {
        sectionTitle: 'PHẦN I. TRẮC NGHIỆM',
        difficulty: 'EASY',
        latexExpression: 'x^2 - 5x + 6 = 0',
      },
      options: [
        { id: 'q1_a', position: 0, text: '$x = 2$ hoặc $x = 3$', imageUrl: null, isCorrect: true },
        { id: 'q1_b', position: 1, text: '$x = -2$ hoặc $x = -3$', imageUrl: null, isCorrect: false },
        { id: 'q1_c', position: 2, text: '$x = 1$ hoặc $x = 6$', imageUrl: null, isCorrect: false },
        { id: 'q1_d', position: 3, text: 'Vô nghiệm', imageUrl: null, isCorrect: false },
      ],
    },
    {
      id: 'q2',
      position: 1,
      questionType: 'MCQ_SINGLE',
      prompt: 'Giá trị của $\\sqrt{49}$ bằng:',
      points: 1.5,
      explanation: 'Vì $7^2 = 49$ và $7 > 0$.',
      rubric: null,
      metadata: { sectionTitle: 'PHẦN I. TRẮC NGHIỆM', difficulty: 'EASY' },
      options: [
        { id: 'q2_a', position: 0, text: '6', imageUrl: null, isCorrect: false },
        { id: 'q2_b', position: 1, text: '7', imageUrl: null, isCorrect: true },
        { id: 'q2_c', position: 2, text: '8', imageUrl: null, isCorrect: false },
        { id: 'q2_d', position: 3, text: '9', imageUrl: null, isCorrect: false },
      ],
    },
    {
      id: 'q3',
      position: 2,
      questionType: 'MCQ_SINGLE',
      prompt: 'Đồ thị hàm số $y = 2x + 1$ đi qua điểm nào?',
      points: 1.5,
      explanation: 'Thay $x = 1 \\Rightarrow y = 3$.',
      rubric: null,
      metadata: { sectionTitle: 'PHẦN I. TRẮC NGHIỆM', difficulty: 'MEDIUM' },
      options: [
        { id: 'q3_a', position: 0, text: '$(0; 2)$', imageUrl: null, isCorrect: false },
        { id: 'q3_b', position: 1, text: '$(1; 3)$', imageUrl: null, isCorrect: true },
        { id: 'q3_c', position: 2, text: '$(2; 3)$', imageUrl: null, isCorrect: false },
        { id: 'q3_d', position: 3, text: '$(-1; 1)$', imageUrl: null, isCorrect: false },
      ],
    },
    {
      id: 'q4',
      position: 3,
      questionType: 'MCQ_SINGLE',
      prompt: 'Hệ số góc của đường thẳng $y = -3x + 4$ là:',
      points: 1.5,
      explanation: 'Hệ số góc là $a = -3$.',
      rubric: null,
      metadata: { sectionTitle: 'PHẦN I. TRẮC NGHIỆM', difficulty: 'MEDIUM' },
      options: [
        { id: 'q4_a', position: 0, text: '4', imageUrl: null, isCorrect: false },
        { id: 'q4_b', position: 1, text: '3', imageUrl: null, isCorrect: false },
        { id: 'q4_c', position: 2, text: '-3', imageUrl: null, isCorrect: true },
        { id: 'q4_d', position: 3, text: '-4', imageUrl: null, isCorrect: false },
      ],
    },
    {
      id: 'q5',
      position: 4,
      questionType: 'WRITING',
      prompt: 'Giải hệ phương trình và trình bày chi tiết các bước.',
      points: 4,
      explanation: 'Cộng hai phương trình để khử biến $y$.',
      rubric: 'SECRET_ESSAY_SAMPLE_ANSWER_X_EQUALS_3_Y_EQUALS_2',
      metadata: {
        sectionTitle: 'PHẦN II. TỰ LUẬN',
        difficulty: 'HARD',
        latexExpression: '\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}',
      },
      options: [],
    },
  ],
};

describe('Printable A4 Exam Paper, Shuffling (101/102), KaTeX & Answer Key Visibility', () => {
  it('generates reproducible, independent shuffled versions for Exam Codes 101 and 102 with exact answer key synchronization and zero mutation of saved exam', () => {
    const snapshotBefore = JSON.stringify(SAMPLE_EXAM);

    const v101a = buildPrintableExamVersion(SAMPLE_EXAM, { examCode: '101' });
    const v101b = buildPrintableExamVersion(SAMPLE_EXAM, { examCode: '101' });
    const v102 = buildPrintableExamVersion(SAMPLE_EXAM, { examCode: '102' });

    // Reproducibility
    expect(v101a).toEqual(v101b);
    // Zero mutation of original saved exam
    expect(JSON.stringify(SAMPLE_EXAM)).toBe(snapshotBefore);
    // Independent question or option ordering between 101 and 102
    const sig101 = v101a.questions.map((q) => `${q.id}:${q.options.map((o) => o.id).join(',')}`).join('|');
    const sig102 = v102.questions.map((q) => `${q.id}:${q.options.map((o) => o.id).join(',')}`).join('|');
    expect(sig101).not.toBe(sig102);

    // Every answer key entry matches the exact shuffled option letter where isCorrect === true
    for (const version of [v101a, v102]) {
      expect(version.answerKey).toHaveLength(5);
      for (const entry of version.answerKey) {
        const q = version.questions.find((item) => item.id === entry.questionId)!;
        expect(q.displayNumber).toBe(entry.displayNumber);
        if (q.questionType === 'MCQ_SINGLE') {
          const correctOpt = q.options.find((o) => o.isCorrect)!;
          expect(entry.answerLabel).toBe(correctOpt.letter);
        } else {
          expect(entry.answerLabel).toBe('SECRET_ESSAY_SAMPLE_ANSWER_X_EQUALS_3_Y_EQUALS_2');
        }
      }
    }
  });

  it('renders MathText inline/block KaTeX, strips duplicate $ delimiters in MathBlock, and gracefully handles malformed LaTeX', () => {
    const validHtml = renderToStaticMarkup(
      <MathText text="Inline $x^2 + 1$, parens \\(y = 2x\\), and block $$\\frac{a}{b}$$" />,
    );
    expect(validHtml).toContain('katex');

    // Regression check: pre-wrapped `$x^2 - 5x + 6 = 0$` must NOT produce katex-error or stray `$`
    expect(normalizeBlockLatex('$x^2 - 5x + 6 = 0$')).toBe('x^2 - 5x + 6 = 0');
    expect(normalizeBlockLatex('$$x^2 - 5x + 6 = 0$$')).toBe('x^2 - 5x + 6 = 0');
    expect(normalizeBlockLatex('\\[x^2 - 5x + 6 = 0\\]')).toBe('x^2 - 5x + 6 = 0');
    const blockHtml = renderToStaticMarkup(
      <MathBlock expression="$x^2 - 5x + 6 = 0$" />,
    );
    expect(blockHtml).toContain('katex-display');
    expect(blockHtml).not.toContain('katex-error');

    const malformedHtml = renderToStaticMarkup(
      <MathText text="Broken formula $\\unknownmacro{unclosed$" />,
    );
    expect(malformedHtml.length).toBeGreaterThan(0);
  });

  it('omits answer keys and explanations from DOM by default on student A4 print sheet (VI & EN)', () => {
    for (const [locale, messages] of [
      ['vi', viMessages],
      ['en', enMessages],
    ] as const) {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} timeZone="Asia/Ho_Chi_Minh" messages={messages}>
          <ExamPrintClient locale={locale} exam={SAMPLE_EXAM} />
        </NextIntlClientProvider>,
      );

      expect(html).toContain(SAMPLE_EXAM.title);
      expect(html).toContain('katex');
      // Default state hides answer keys & explanations completely from DOM!
      expect(html).not.toContain('SECRET_ESSAY_SAMPLE_ANSWER_X_EQUALS_3_Y_EQUALS_2');
      expect(html).not.toContain('Phân tích thành');
      expect(html).not.toContain('exam-answer-key-page');
    }
  });
});
