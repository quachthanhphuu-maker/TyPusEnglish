import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { ExamDetailDTO, SubjectCode } from '../contracts/assessment-contract';
import {
  buildPrintableExamVersion,
  type PrintableExamCode,
  type PrintableQuestionItem,
} from './exam-print-utils';

export interface BuildExamDocxOptions {
  examCode?: PrintableExamCode;
  includeAnswers?: boolean;
  includeExplanations?: boolean;
  centerName?: string | null;
  locale?: 'vi' | 'en';
}

const SUBJECT_NAMES_VI: Record<SubjectCode, string> = {
  ENGLISH: 'Tiếng Anh',
  MATH: 'Toán học',
  PHYSICS: 'Vật lý',
  CHEMISTRY: 'Hóa học',
  LITERATURE: 'Ngữ văn',
  SCIENCE: 'Khoa học tự nhiên',
  OTHER: 'Tổng hợp',
};

const SUBJECT_NAMES_EN: Record<SubjectCode, string> = {
  ENGLISH: 'English',
  MATH: 'Mathematics',
  PHYSICS: 'Physics',
  CHEMISTRY: 'Chemistry',
  LITERATURE: 'Literature',
  SCIENCE: 'Science',
  OTHER: 'General',
};

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
} as const;

const THIN_BOX_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '333333' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '333333' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '333333' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '333333' },
} as const;

const FONT_FAMILY = 'Times New Roman';

function formatPointsLabel(points: number, isEn: boolean): string {
  const clean = Number.isInteger(points) ? String(points) : String(points).replace('.', isEn ? '.' : ',');
  return isEn ? `${clean} pts` : `${clean} điểm`;
}

function formatExamCodeBadge(code: PrintableExamCode, isEn: boolean): string {
  if (code === 'ORIGINAL') {
    return isEn ? 'Exam Code: ORIGINAL' : 'Mã đề: GỐC';
  }
  return isEn ? `Exam Code: ${code}` : `Mã đề: ${code}`;
}

export function buildExamDocxFilename(
  title: string,
  examCode: PrintableExamCode = 'ORIGINAL',
): { asciiFilename: string; utf8Filename: string } {
  const normalizedAscii = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60) || 'exam-paper';

  const codeSuffix = examCode === 'ORIGINAL' ? 'goc' : examCode.toLowerCase();
  const asciiFilename = `${normalizedAscii}-ma-${codeSuffix}.docx`;

  const safeUtf8Base = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70) || 'De thi';
  const utf8Filename = `${safeUtf8Base} - Ma ${examCode === 'ORIGINAL' ? 'GOC' : examCode}.docx`;

  return { asciiFilename, utf8Filename };
}

function renderQuestionBlocks(
  q: PrintableQuestionItem,
  isEn: boolean,
): Array<Paragraph | Table> {
  const blocks: Array<Paragraph | Table> = [];

  const qPrefix = isEn
    ? `Question ${q.displayNumber} (${formatPointsLabel(q.points, true)}): `
    : `Câu ${q.displayNumber} (${formatPointsLabel(q.points, false)}): `;

  blocks.push(
    new Paragraph({
      spacing: { before: 140, after: 60 },
      children: [
        new TextRun({
          text: qPrefix,
          bold: true,
          font: FONT_FAMILY,
          size: 24, // 12pt
        }),
        new TextRun({
          text: q.prompt,
          font: FONT_FAMILY,
          size: 24,
        }),
      ],
    }),
  );

  if (q.latexExpression) {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 60 },
        children: [
          new TextRun({
            text: q.latexExpression,
            italics: true,
            font: 'Cambria Math',
            size: 24,
          }),
        ],
      }),
    );
  }

  if (q.options.length > 0) {
    const allShort =
      q.options.length === 4 && q.options.every((o) => o.text.length <= 36);

    if (allShort) {
      const rows: TableRow[] = [];
      for (let i = 0; i < q.options.length; i += 2) {
        const left = q.options[i]!;
        const right = q.options[i + 1];
        rows.push(
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                margins: { top: 40, bottom: 40, left: 160, right: 80 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `${left.letter}. `,
                        bold: true,
                        font: FONT_FAMILY,
                        size: 24,
                      }),
                      new TextRun({
                        text: left.text,
                        font: FONT_FAMILY,
                        size: 24,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                margins: { top: 40, bottom: 40, left: 80, right: 80 },
                children: [
                  new Paragraph({
                    children: right
                      ? [
                          new TextRun({
                            text: `${right.letter}. `,
                            bold: true,
                            font: FONT_FAMILY,
                            size: 24,
                          }),
                          new TextRun({
                            text: right.text,
                            font: FONT_FAMILY,
                            size: 24,
                          }),
                        ]
                      : [],
                  }),
                ],
              }),
            ],
          }),
        );
      }

      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
      );
    } else {
      for (const opt of q.options) {
        blocks.push(
          new Paragraph({
            indent: { left: convertMillimetersToTwip(6) },
            spacing: { before: 30, after: 30 },
            children: [
              new TextRun({
                text: `${opt.letter}. `,
                bold: true,
                font: FONT_FAMILY,
                size: 24,
              }),
              new TextRun({
                text: opt.text,
                font: FONT_FAMILY,
                size: 24,
              }),
            ],
          }),
        );
      }
    }
  } else {
    // Constructed-response / essay dotted handwriting lines
    const dottedLine =
      '....................................................................................................................................';
    for (let line = 0; line < 5; line += 1) {
      blocks.push(
        new Paragraph({
          spacing: { before: 90, after: 40 },
          children: [
            new TextRun({
              text: dottedLine,
              color: '666666',
              font: FONT_FAMILY,
              size: 22,
            }),
          ],
        }),
      );
    }
  }

  return blocks;
}

export async function buildExamDocxBuffer(
  exam: ExamDetailDTO,
  options: BuildExamDocxOptions = {},
): Promise<Buffer> {
  const examCode = options.examCode ?? 'ORIGINAL';
  const includeAnswers = Boolean(options.includeAnswers);
  const includeExplanations = Boolean(options.includeExplanations);
  const isEn = options.locale === 'en';

  const printable = buildPrintableExamVersion(exam, { examCode });
  const centerTitle =
    options.centerName?.trim() ||
    (isEn ? 'TYPUS TUTORING CENTER' : 'LỚP GIA SƯ / TRUNG TÂM TYPUS');
  const subjectLabel = isEn
    ? SUBJECT_NAMES_EN[printable.subjectCode] ?? printable.subjectCode
    : SUBJECT_NAMES_VI[printable.subjectCode] ?? printable.subjectCode;
  const gradeLabel =
    printable.gradeLevel && printable.gradeLevel !== 'ALL'
      ? printable.gradeLevel
      : isEn
        ? 'General'
        : 'Tổng hợp';

  const children: Array<Paragraph | Table> = [];

  // 1. Two-column MOET standard header
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 42, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              verticalAlign: VerticalAlign.TOP,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: centerTitle.toUpperCase(),
                      bold: true,
                      font: FONT_FAMILY,
                      size: 22,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40, after: 40 },
                  children: [
                    new TextRun({
                      text: isEn ? 'OFFICIAL EXAMINATION' : 'ĐỀ KIỂM TRA CHÍNH THỨC',
                      bold: true,
                      underline: {},
                      font: FONT_FAMILY,
                      size: 22,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 58, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              verticalAlign: VerticalAlign.TOP,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: printable.title.toUpperCase(),
                      bold: true,
                      font: FONT_FAMILY,
                      size: 26,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40 },
                  children: [
                    new TextRun({
                      text: isEn
                        ? `Subject: ${subjectLabel} — Grade: ${gradeLabel}`
                        : `Môn: ${subjectLabel} — Khối/Lớp: ${gradeLabel}`,
                      bold: true,
                      font: FONT_FAMILY,
                      size: 23,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 30 },
                  children: [
                    new TextRun({
                      text: isEn
                        ? `Time allowed: ${printable.durationMinutes} minutes`
                        : `Thời gian làm bài: ${printable.durationMinutes} phút (không kể thời gian phát đề)`,
                      italics: true,
                      font: FONT_FAMILY,
                      size: 22,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 60 },
                  children: [
                    new TextRun({
                      text: `[ ${formatExamCodeBadge(examCode, isEn)} ]`,
                      bold: true,
                      font: FONT_FAMILY,
                      size: 23,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  );

  children.push(new Paragraph({ spacing: { before: 120, after: 40 }, children: [] }));

  // 2. Student Name / Class / Score & Teacher's Remarks Box
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 65, type: WidthType.PERCENTAGE },
              borders: THIN_BOX_BORDERS,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: isEn
                        ? 'Student Full Name: ...........................................................'
                        : 'Họ và tên thí sinh: ...........................................................',
                      bold: true,
                      font: FONT_FAMILY,
                      size: 23,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 35, type: WidthType.PERCENTAGE },
              borders: THIN_BOX_BORDERS,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: isEn
                        ? 'Class: ..............................'
                        : 'Lớp: .................................',
                      bold: true,
                      font: FONT_FAMILY,
                      size: 23,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({
              width: { size: 28, type: WidthType.PERCENTAGE },
              borders: THIN_BOX_BORDERS,
              margins: { top: 80, bottom: 280, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: isEn ? 'SCORE' : 'ĐIỂM SỐ',
                      bold: true,
                      font: FONT_FAMILY,
                      size: 22,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 72, type: WidthType.PERCENTAGE },
              borders: THIN_BOX_BORDERS,
              margins: { top: 80, bottom: 280, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: isEn ? "TEACHER'S REMARKS" : 'LỜI PHÊ CỦA GIÁO VIÊN',
                      bold: true,
                      font: FONT_FAMILY,
                      size: 22,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  );

  // 3. Sections & Questions
  for (const section of printable.sections) {
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 80 },
        children: [
          new TextRun({
            text: section.sectionTitle,
            bold: true,
            font: FONT_FAMILY,
            size: 25,
          }),
        ],
      }),
    );

    for (const q of section.questions) {
      children.push(...renderQuestionBlocks(q, isEn));
    }
  }

  // End-of-exam marker
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 280, after: 120 },
      children: [
        new TextRun({
          text: isEn ? '— END OF TEST —' : '— HẾT —',
          bold: true,
          italics: true,
          font: FONT_FAMILY,
          size: 23,
        }),
      ],
    }),
  );

  // 4. Separate Answer Key Page (only when includeAnswers === true)
  if (includeAnswers) {
    children.push(
      new Paragraph({
        children: [new PageBreak()],
      }),
    );

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 160 },
        children: [
          new TextRun({
            text: isEn
              ? `ANSWER KEY & GRADING GUIDE — ${formatExamCodeBadge(examCode, true).toUpperCase()}`
              : `ĐÁP ÁN & HƯỚNG DẪN CHẤM — ${formatExamCodeBadge(examCode, false).toUpperCase()}`,
            bold: true,
            font: FONT_FAMILY,
            size: 26,
          }),
        ],
      }),
    );

    const headerCells: TableCell[] = [
      new TableCell({
        width: { size: 14, type: WidthType.PERCENTAGE },
        borders: THIN_BOX_BORDERS,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: isEn ? 'No.' : 'Câu',
                bold: true,
                font: FONT_FAMILY,
                size: 23,
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        width: {
          size: includeExplanations ? 36 : 68,
          type: WidthType.PERCENTAGE,
        },
        borders: THIN_BOX_BORDERS,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: isEn ? 'Correct Answer / Rubric' : 'Đáp án / Hướng dẫn chấm',
                bold: true,
                font: FONT_FAMILY,
                size: 23,
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        width: { size: 18, type: WidthType.PERCENTAGE },
        borders: THIN_BOX_BORDERS,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: isEn ? 'Points' : 'Điểm',
                bold: true,
                font: FONT_FAMILY,
                size: 23,
              }),
            ],
          }),
        ],
      }),
    ];

    if (includeExplanations) {
      headerCells.push(
        new TableCell({
          width: { size: 32, type: WidthType.PERCENTAGE },
          borders: THIN_BOX_BORDERS,
          margins: { top: 60, bottom: 60, left: 80, right: 80 },
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: isEn ? 'Explanation' : 'Lời giải chi tiết',
                  bold: true,
                  font: FONT_FAMILY,
                  size: 23,
                }),
              ],
            }),
          ],
        }),
      );
    }

    const answerRows: TableRow[] = [new TableRow({ children: headerCells })];

    for (const entry of printable.answerKey) {
      const cells: TableCell[] = [
        new TableCell({
          borders: THIN_BOX_BORDERS,
          margins: { top: 50, bottom: 50, left: 80, right: 80 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: String(entry.displayNumber),
                  bold: true,
                  font: FONT_FAMILY,
                  size: 22,
                }),
              ],
            }),
          ],
        }),
        new TableCell({
          borders: THIN_BOX_BORDERS,
          margins: { top: 50, bottom: 50, left: 80, right: 80 },
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: entry.answerLabel,
                  bold: true,
                  font: FONT_FAMILY,
                  size: 22,
                }),
              ],
            }),
          ],
        }),
        new TableCell({
          borders: THIN_BOX_BORDERS,
          margins: { top: 50, bottom: 50, left: 80, right: 80 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: formatPointsLabel(entry.points, isEn),
                  font: FONT_FAMILY,
                  size: 22,
                }),
              ],
            }),
          ],
        }),
      ];

      if (includeExplanations) {
        cells.push(
          new TableCell({
            borders: THIN_BOX_BORDERS,
            margins: { top: 50, bottom: 50, left: 80, right: 80 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: entry.explanation ?? '—',
                    font: FONT_FAMILY,
                    size: 21,
                  }),
                ],
              }),
            ],
          }),
        );
      }

      answerRows.push(new TableRow({ children: cells }));
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: answerRows,
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: convertMillimetersToTwip(18),
              bottom: convertMillimetersToTwip(18),
              left: convertMillimetersToTwip(20),
              right: convertMillimetersToTwip(20),
            },
          },
        },
        children,
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  return Buffer.from(buf);
}
