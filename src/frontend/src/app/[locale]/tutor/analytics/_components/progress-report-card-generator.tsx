'use client';

import * as React from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  Palette,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { StudentAnalyticsRowDTO } from '@/modules/reports/contracts/report-contract';

export type ReportCardThemeKey = 'EMERALD' | 'OCEAN' | 'GOLD';

export interface FourSkillScores {
  listening: number;
  speaking: number;
  reading: number;
  writing: number;
}

interface ProgressReportCardGeneratorProps {
  locale: 'vi' | 'en';
  students: StudentAnalyticsRowDTO[];
  selectedEnrollmentId?: string | null;
  onSelectEnrollmentId?: (enrollmentId: string) => void;
}

interface ThemePalette {
  bgStart: string;
  bgEnd: string;
  cardSurface: string;
  cardBorder: string;
  accent: string;
  accentSoft: string;
  badgeBg: string;
  badgeText: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  kpiBg: string;
  kpiBorder: string;
  trackBg: string;
  remarkBg: string;
  remarkBorder: string;
}

const THEME_PALETTES: Record<ReportCardThemeKey, ThemePalette> = {
  EMERALD: {
    bgStart: '#062922',
    bgEnd: '#0D3B32',
    cardSurface: '#0A332B',
    cardBorder: '#1B5E4F',
    accent: '#10B981',
    accentSoft: '#6EE7B7',
    badgeBg: '#064E3B',
    badgeText: '#A7F3D0',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    kpiBg: '#07221C',
    kpiBorder: '#164E41',
    trackBg: '#06201A',
    remarkBg: '#07221C',
    remarkBorder: '#1D6B59',
  },
  OCEAN: {
    bgStart: '#091E36',
    bgEnd: '#0F3156',
    cardSurface: '#0D2744',
    cardBorder: '#1E4976',
    accent: '#0EA5E9',
    accentSoft: '#7DD3FC',
    badgeBg: '#0C4A6E',
    badgeText: '#BAE6FD',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    kpiBg: '#081A2E',
    kpiBorder: '#1A3E66',
    trackBg: '#071626',
    remarkBg: '#081A2E',
    remarkBorder: '#1D548C',
  },
  GOLD: {
    bgStart: '#FFFDF7',
    bgEnd: '#FEF3C7',
    cardSurface: '#FFFBEB',
    cardBorder: '#F59E0B',
    accent: '#D97706',
    accentSoft: '#B45309',
    badgeBg: '#FDE68A',
    badgeText: '#78350F',
    textPrimary: '#1C1917',
    textSecondary: '#44403C',
    textMuted: '#78716C',
    kpiBg: '#FFFFFF',
    kpiBorder: '#FCD34D',
    trackBg: '#FDE68A',
    remarkBg: '#FFFFFF',
    remarkBorder: '#F59E0B',
  },
};

function getDefaultPeriodLabel(locale: 'vi' | 'en'): string {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (locale === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
    }).format(now);
  }
  return `Tháng ${String(month).padStart(2, '0')}/${year}`;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function deriveInitialSkills(student: StudentAnalyticsRowDTO | undefined): FourSkillScores {
  const base = student?.averagePublishedScorePercent ?? 80;
  return {
    listening: clampPercent(base + 2),
    speaking: clampPercent(base - 2),
    reading: clampPercent(base + 3),
    writing: clampPercent(base - 3),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]!}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i]!;
        if (lines.length >= maxLines) {
          break;
        }
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) {
      break;
    }
  }

  return lines.slice(0, maxLines);
}

async function renderReportCardToBlob(params: {
  locale: 'vi' | 'en';
  theme: ReportCardThemeKey;
  periodLabel: string;
  studentName: string;
  className: string;
  avgScoreText: string;
  attendanceText: string;
  homeworkText: string;
  showSkills: boolean;
  skills: FourSkillScores;
  remark: string;
}): Promise<Blob> {
  const width = 760;
  const height = 920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE');
  }

  const isEn = params.locale === 'en';
  const palette = THEME_PALETTES[params.theme];
  const fontFamily =
    '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif';

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.bgStart);
  bgGrad.addColorStop(1, palette.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle outer frame
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 28);
  ctx.fillStyle = palette.cardSurface;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Top accent bar
  drawRoundedRect(ctx, 56, 54, 72, 6, 3);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  // Brand header
  ctx.fillStyle = palette.accentSoft;
  ctx.font = `700 15px ${fontFamily}`;
  ctx.fillText('TYPUSENGLISH • ACADEMIC PROGRESS CARD', 56, 86);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 30px ${fontFamily}`;
  ctx.fillText(
    isEn ? 'Student Progress Report' : 'Phiếu Báo Cáo Học Tập',
    56,
    126,
  );

  // Period badge (top right)
  const periodClean = params.periodLabel.trim() || getDefaultPeriodLabel(params.locale);
  ctx.font = `700 15px ${fontFamily}`;
  const badgePadX = 18;
  const badgeWidth = Math.min(240, Math.max(120, ctx.measureText(periodClean).width + badgePadX * 2));
  const badgeX = width - 56 - badgeWidth;
  drawRoundedRect(ctx, badgeX, 68, badgeWidth, 40, 20);
  ctx.fillStyle = palette.badgeBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();
  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = 'center';
  ctx.fillText(periodClean, badgeX + badgeWidth / 2, 93);
  ctx.textAlign = 'left';

  // Student info banner
  drawRoundedRect(ctx, 56, 156, width - 112, 110, 20);
  ctx.fillStyle = palette.kpiBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.kpiBorder;
  ctx.stroke();

  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 13px ${fontFamily}`;
  ctx.fillText(isEn ? 'STUDENT' : 'HỌC SINH', 80, 186);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillText(params.studentName.slice(0, 38), 80, 220);

  ctx.fillStyle = palette.accentSoft;
  ctx.font = `600 16px ${fontFamily}`;
  ctx.fillText(
    `${isEn ? 'Class' : 'Lớp'}: ${params.className.slice(0, 48)}`,
    80,
    248,
  );

  // 3 KPI Pills
  const kpiTop = 290;
  const kpiGap = 16;
  const kpiWidth = (width - 112 - kpiGap * 2) / 3;
  const kpiHeight = 124;
  const kpis = [
    {
      label: isEn ? 'AVERAGE SCORE' : 'ĐIỂM TRUNG BÌNH',
      value: params.avgScoreText,
      sub: isEn ? 'Published tests' : 'Bài kiểm tra đã chấm',
    },
    {
      label: isEn ? 'ATTENDANCE' : 'CHUYÊN CẦN',
      value: params.attendanceText,
      sub: isEn ? 'On-time participation' : 'Tham gia buổi học',
    },
    {
      label: isEn ? 'HOMEWORK' : 'HOÀN THÀNH BÀI TẬP',
      value: params.homeworkText,
      sub: isEn ? 'Submitted tasks' : 'Tỷ lệ nộp bài',
    },
  ];

  kpis.forEach((kpi, index) => {
    const x = 56 + index * (kpiWidth + kpiGap);
    drawRoundedRect(ctx, x, kpiTop, kpiWidth, kpiHeight, 18);
    ctx.fillStyle = palette.kpiBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.kpiBorder;
    ctx.stroke();

    ctx.fillStyle = palette.textMuted;
    ctx.font = `700 12px ${fontFamily}`;
    ctx.fillText(kpi.label, x + 18, kpiTop + 30);

    ctx.fillStyle = palette.accent;
    ctx.font = `700 32px ${fontFamily}`;
    ctx.fillText(kpi.value, x + 18, kpiTop + 74);

    ctx.fillStyle = palette.textSecondary;
    ctx.font = `500 13px ${fontFamily}`;
    ctx.fillText(kpi.sub, x + 18, kpiTop + 102);
  });

  let nextSectionY = kpiTop + kpiHeight + 26;

  // Optional 4-Skill Progress Bars
  if (params.showSkills) {
    const skillBoxH = 176;
    drawRoundedRect(ctx, 56, nextSectionY, width - 112, skillBoxH, 20);
    ctx.fillStyle = palette.kpiBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.kpiBorder;
    ctx.stroke();

    ctx.fillStyle = palette.textPrimary;
    ctx.font = `700 15px ${fontFamily}`;
    ctx.fillText(
      isEn ? '4-Skill English Breakdown' : 'Đánh Giá 4 Kỹ Năng Tiếng Anh',
      78,
      nextSectionY + 30,
    );

    const skillItems = [
      { label: isEn ? 'Listening' : 'Nghe (Listening)', val: params.skills.listening },
      { label: isEn ? 'Speaking' : 'Nói (Speaking)', val: params.skills.speaking },
      { label: isEn ? 'Reading' : 'Đọc (Reading)', val: params.skills.reading },
      { label: isEn ? 'Writing' : 'Viết (Writing)', val: params.skills.writing },
    ];

    const colW = (width - 112 - 64) / 2;
    skillItems.forEach((sk, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = 78 + col * (colW + 20);
      const sy = nextSectionY + 60 + row * 56;

      ctx.fillStyle = palette.textSecondary;
      ctx.font = `600 14px ${fontFamily}`;
      ctx.fillText(sk.label, sx, sy);

      ctx.fillStyle = palette.accentSoft;
      ctx.textAlign = 'right';
      ctx.font = `700 14px ${fontFamily}`;
      ctx.fillText(`${sk.val}%`, sx + colW, sy);
      ctx.textAlign = 'left';

      // Track
      drawRoundedRect(ctx, sx, sy + 10, colW, 12, 6);
      ctx.fillStyle = palette.trackBg;
      ctx.fill();

      // Fill
      const fillW = Math.max(8, (colW * clampPercent(sk.val)) / 100);
      drawRoundedRect(ctx, sx, sy + 10, fillW, 12, 6);
      ctx.fillStyle = palette.accent;
      ctx.fill();
    });

    nextSectionY += skillBoxH + 24;
  }

  // Tutor Remark Box
  const footerReserve = 66;
  const remarkBoxH = Math.max(150, height - 24 - footerReserve - nextSectionY);
  drawRoundedRect(ctx, 56, nextSectionY, width - 112, remarkBoxH, 20);
  ctx.fillStyle = palette.remarkBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.remarkBorder;
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.font = `700 14px ${fontFamily}`;
  ctx.fillText(
    isEn ? "TUTOR'S REMARK FOR PARENTS" : 'NHẬN XÉT CỦA GIA SƯ GỬI PHỤ HUYNH',
    78,
    nextSectionY + 32,
  );

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `500 17px ${fontFamily}`;
  const maxLines = params.showSkills ? 4 : 8;
  const wrappedLines = wrapCanvasText(
    ctx,
    params.remark.trim() || (isEn ? 'Keep up the steady effort!' : 'Chúc em tiếp tục học tốt!'),
    width - 160,
    maxLines,
  );
  wrappedLines.forEach((line, lineIdx) => {
    ctx.fillText(line, 78, nextSectionY + 66 + lineIdx * 26);
  });

  // Footer
  ctx.fillStyle = palette.textMuted;
  ctx.font = `500 13px ${fontFamily}`;
  ctx.fillText(
    isEn
      ? 'Sent directly by your Tutor via TyPusEnglish • No login required'
      : 'Gửi trực tiếp từ Gia sư qua TyPusEnglish • Phụ huynh xem nhanh trên Zalo',
    56,
    height - 46,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('PNG_EXPORT_FAILED'));
      }
    }, 'image/png');
  });
}

export function ProgressReportCardGenerator({
  locale,
  students,
  selectedEnrollmentId,
  onSelectEnrollmentId,
}: ProgressReportCardGeneratorProps) {
  const isEn = locale === 'en';

  const presets = React.useMemo(
    () => [
      {
        id: 'praise',
        label: isEn ? '🌟 Praise progress' : '🌟 Khen ngợi tiến bộ',
        text: isEn
          ? 'Dear Parent, your child showed positive learning momentum this period, grasped key concepts quickly, and completed class goals well. Thank you for your continued encouragement at home!'
          : 'Kính gửi Quý Phụ huynh, trong kỳ vừa qua em có tinh thần học tập tích cực, nắm bài nhanh và hoàn thành tốt các mục tiêu trên lớp. Mong gia đình tiếp tục đồng hành để em giữ vững phong độ!',
      },
      {
        id: 'encourage',
        label: isEn ? '💪 Encourage consistency' : '💪 Khích lệ đều đặn',
        text: isEn
          ? 'Dear Parent, your child participates actively in lessons; building a steadier daily vocabulary review and on-time homework routine will help boost test scores next period.'
          : 'Kính gửi Quý Phụ huynh, em tiếp thu bài trên lớp khá tốt nhưng cần duy trì thói quen ôn từ vựng và hoàn thành bài tập đúng hạn đều đặn hơn để bứt phá điểm số trong giai đoạn tới.',
      },
      {
        id: 'support',
        label: isEn ? '🤝 Coordinate support' : '🤝 Phối hợp nhắc nhở',
        text: isEn
          ? 'Dear Parent, we noticed a few missed homework items or absences recently. Let us coordinate closely on study reminders this week so your child stays confident and on track.'
          : 'Kính gửi Quý Phụ huynh, thời gian gần đây em có một số buổi vắng hoặc chưa hoàn thành đủ bài tập về nhà. Rất mong Phụ huynh phối hợp nhắc nhở lịch ôn tập để gia sư hỗ trợ em tốt nhất.',
      },
    ],
    [isEn],
  );

  const [internalEnrollmentId, setInternalEnrollmentId] = React.useState<string>(
    () => selectedEnrollmentId || students[0]?.enrollmentId || '',
  );

  React.useEffect(() => {
    if (selectedEnrollmentId) {
      setInternalEnrollmentId(selectedEnrollmentId);
    } else if (
      students.length > 0 &&
      !students.some((s) => s.enrollmentId === internalEnrollmentId)
    ) {
      setInternalEnrollmentId(students[0]!.enrollmentId);
    }
  }, [selectedEnrollmentId, students, internalEnrollmentId]);

  const currentStudent = React.useMemo(
    () =>
      students.find((s) => s.enrollmentId === internalEnrollmentId) ??
      students[0],
    [students, internalEnrollmentId],
  );

  const [periodLabel, setPeriodLabel] = React.useState<string>(() =>
    getDefaultPeriodLabel(locale),
  );
  const [theme, setTheme] = React.useState<ReportCardThemeKey>('EMERALD');
  const [remark, setRemark] = React.useState<string>(() => presets[0]!.text);
  const [showSkills, setShowSkills] = React.useState<boolean>(true);
  const [skills, setSkills] = React.useState<FourSkillScores>(() =>
    deriveInitialSkills(currentStudent),
  );
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [copyState, setCopyState] = React.useState<'IDLE' | 'COPIED' | 'FALLBACK'>('IDLE');
  const [busy, setBusy] = React.useState<boolean>(false);

  const handleStudentChange = (nextEnrollmentId: string) => {
    setInternalEnrollmentId(nextEnrollmentId);
    onSelectEnrollmentId?.(nextEnrollmentId);
    const nextStu = students.find((s) => s.enrollmentId === nextEnrollmentId);
    if (nextStu) {
      setSkills(deriveInitialSkills(nextStu));
      if (nextStu.isAtRisk) {
        setRemark(presets[2]!.text);
      } else if ((nextStu.averagePublishedScorePercent ?? 80) >= 80) {
        setRemark(presets[0]!.text);
      } else {
        setRemark(presets[1]!.text);
      }
    }
  };

  if (students.length === 0 || !currentStudent) {
    return (
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-center text-xs text-slate-400">
        {isEn
          ? 'No active students found in the current filter to generate a Zalo report card.'
          : 'Chưa có học sinh nào trong bộ lọc hiện tại để tạo thiệp báo cáo gửi Zalo.'}
      </section>
    );
  }

  const avgScoreText =
    currentStudent.averagePublishedScorePercent !== null
      ? `${currentStudent.averagePublishedScorePercent}%`
      : isEn
        ? 'N/A'
        : 'Chưa chấm';
  const attendanceText = `${currentStudent.attendanceRatePercent}%`;
  const homeworkText = `${currentStudent.homeworkCompletionRatePercent}%`;

  const buildCurrentBlob = () =>
    renderReportCardToBlob({
      locale,
      theme,
      periodLabel,
      studentName: currentStudent.studentName,
      className: currentStudent.className,
      avgScoreText,
      attendanceText,
      homeworkText,
      showSkills,
      skills,
      remark,
    });

  const handleDownloadPng = async () => {
    try {
      setBusy(true);
      setStatusMsg(null);
      const blob = await buildCurrentBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'progress-report-card.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMsg(
        isEn
          ? 'Downloaded progress-report-card.png — ready to send on Zalo!'
          : 'Đã tải progress-report-card.png — sẵn sàng gửi ngay qua Zalo!',
      );
    } catch {
      setStatusMsg(
        isEn
          ? 'Could not generate PNG image. Please try again.'
          : 'Không thể xuất ảnh PNG. Vui lòng thử lại.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPng = async () => {
    try {
      setBusy(true);
      setStatusMsg(null);
      const blob = await buildCurrentBlob();

      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopyState('COPIED');
        setStatusMsg(
          isEn
            ? 'Copied report image! Open Zalo chat and press Ctrl+V / Paste.'
            : 'Đã chép ảnh báo cáo! Mở khung chat Zalo với Phụ huynh và nhấn Ctrl+V (Dán).',
        );
        setTimeout(() => setCopyState('IDLE'), 2600);
      } else {
        setCopyState('FALLBACK');
        setStatusMsg(
          isEn
            ? 'Image clipboard is not supported in this browser — please click "Download Report (.png)" instead.'
            : 'Trình duyệt này chưa hỗ trợ chép ảnh trực tiếp — vui lòng bấm "Tải ảnh báo cáo (.png)".',
        );
        setTimeout(() => setCopyState('IDLE'), 3500);
      }
    } catch {
      setCopyState('FALLBACK');
      setStatusMsg(
        isEn
          ? 'Could not copy image to clipboard — please use "Download Report (.png)".'
          : 'Không thể chép ảnh vào bộ nhớ tạm — vui lòng dùng nút "Tải ảnh báo cáo (.png)".',
      );
      setTimeout(() => setCopyState('IDLE'), 3500);
    } finally {
      setBusy(false);
    }
  };

  const themeOptions: Array<{
    key: ReportCardThemeKey;
    label: string;
    swatch: string;
  }> = [
    {
      key: 'EMERALD',
      label: isEn ? 'Emerald Mint' : 'Xanh Ngọc',
      swatch: 'bg-emerald-500',
    },
    {
      key: 'OCEAN',
      label: isEn ? 'Ocean Blue' : 'Xanh Biển',
      swatch: 'bg-sky-500',
    },
    {
      key: 'GOLD',
      label: isEn ? 'Cream Gold' : 'Vàng Kem',
      swatch: 'bg-amber-400',
    },
  ];

  const isGold = theme === 'GOLD';

  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-[#131E2B] p-5 shadow-xl space-y-5 print:hidden">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1E293B] pb-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <span>
              {isEn
                ? '1-Click Zalo Progress Report Card (.png)'
                : 'Tạo Thiệp Báo Cáo Học Tập Gửi Zalo (.png)'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isEn
              ? 'Export a crisp visual report card to paste or send directly to parents on Zalo — no parent account needed.'
              : 'Xuất ảnh phiếu điểm & nhận xét sắc nét để dán hoặc gửi thẳng cho Phụ huynh qua Zalo — không cần tài khoản Phụ huynh.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleCopyPng}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {copyState === 'COPIED' ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copyState === 'COPIED'
                ? isEn
                  ? 'Copied!'
                  : 'Đã chép ảnh!'
                : isEn
                  ? 'Copy Report Image'
                  : 'Chép ảnh báo cáo'}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadPng}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 hover:opacity-95 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {isEn ? 'Download Report (.png)' : 'Tải ảnh báo cáo (.png)'}
            </span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Controls */}
        <div className="xl:col-span-5 space-y-4">
          {/* Student Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="zalo-card-student-select"
              className="text-xs font-semibold text-slate-300 flex items-center gap-1.5"
            >
              <UserCheck className="h-3.5 w-3.5 text-sky-400" />
              <span>{isEn ? 'Select Student' : 'Chọn học sinh'}</span>
            </label>
            <select
              id="zalo-card-student-select"
              value={currentStudent.enrollmentId}
              onChange={(e) => handleStudentChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-medium text-white"
            >
              {students.map((stu) => (
                <option key={stu.enrollmentId} value={stu.enrollmentId}>
                  {stu.studentName} — {stu.className}
                </option>
              ))}
            </select>
          </div>

          {/* Period Label & Theme */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="zalo-card-period-input"
                className="text-xs font-semibold text-slate-300"
              >
                {isEn ? 'Report Period' : 'Kỳ báo cáo'}
              </label>
              <input
                id="zalo-card-period-input"
                type="text"
                maxLength={40}
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder={isEn ? 'December 2026' : 'Tháng 12/2026'}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-amber-400" />
                <span>{isEn ? 'Card Theme' : 'Màu giao diện thiệp'}</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {themeOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setTheme(opt.key)}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] font-bold transition ${
                      theme === opt.key
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${opt.swatch}`} />
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Optional 4-Skill Scores Toggle & Sliders */}
          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-violet-400" />
                <span>
                  {isEn
                    ? 'Include 4-Skill Bars (Optional)'
                    : 'Hiển thị thanh 4 kỹ năng (Tùy chọn)'}
                </span>
              </span>
              <input
                type="checkbox"
                checked={showSkills}
                onChange={(e) => setShowSkills(e.target.checked)}
                aria-label={
                  isEn ? 'Include 4-Skill Bars' : 'Hiển thị thanh 4 kỹ năng'
                }
                className="h-4 w-4 accent-emerald-500 rounded"
              />
            </div>

            {showSkills && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {(
                  [
                    ['listening', isEn ? 'Listening' : 'Nghe'],
                    ['speaking', isEn ? 'Speaking' : 'Nói'],
                    ['reading', isEn ? 'Reading' : 'Đọc'],
                    ['writing', isEn ? 'Writing' : 'Viết'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 py-1.5 text-[11px] text-slate-300"
                  >
                    <span>{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={skills[key]}
                      onChange={(e) =>
                        setSkills((prev) => ({
                          ...prev,
                          [key]: clampPercent(Number(e.target.value)),
                        }))
                      }
                      className="w-14 rounded bg-[#0B131E] border border-[#243244] px-1.5 py-0.5 text-right text-xs font-bold text-white tabular-nums"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Tutor Remark Presets + Editable Textarea */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="zalo-card-remark"
                className="text-xs font-semibold text-slate-300"
              >
                {isEn
                  ? 'Tutor Remark / Parent Greeting'
                  : 'Lời nhắn & nhận xét gửi Phụ huynh'}
              </label>
              <span className="text-[10px] text-slate-500">
                {remark.length}/360
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setRemark(preset.text)}
                  className="rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <textarea
              id="zalo-card-remark"
              rows={4}
              maxLength={360}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs leading-relaxed text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="xl:col-span-7 flex flex-col items-center justify-center">
          <div
            className={`w-full max-w-[540px] rounded-3xl border-2 p-6 shadow-2xl transition-colors space-y-5 ${
              theme === 'EMERALD'
                ? 'border-emerald-700/70 bg-gradient-to-br from-[#062922] to-[#0D3B32] text-slate-50'
                : theme === 'OCEAN'
                  ? 'border-sky-700/70 bg-gradient-to-br from-[#091E36] to-[#0F3156] text-slate-50'
                  : 'border-amber-400 bg-gradient-to-br from-[#FFFDF7] to-[#FEF3C7] text-stone-900'
            }`}
          >
            {/* Preview Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div
                  className={`h-1.5 w-12 rounded-full mb-2.5 ${
                    theme === 'EMERALD'
                      ? 'bg-emerald-400'
                      : theme === 'OCEAN'
                        ? 'bg-sky-400'
                        : 'bg-amber-500'
                  }`}
                />
                <p
                  className={`text-[10px] font-bold tracking-wider uppercase ${
                    theme === 'EMERALD'
                      ? 'text-emerald-300'
                      : theme === 'OCEAN'
                        ? 'text-sky-300'
                        : 'text-amber-700'
                  }`}
                >
                  TyPusEnglish • Academic Progress Card
                </p>
                <h3 className="mt-1 text-xl font-extrabold tracking-tight">
                  {isEn ? 'Student Progress Report' : 'Phiếu Báo Cáo Học Tập'}
                </h3>
              </div>

              <span
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                  theme === 'EMERALD'
                    ? 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200'
                    : theme === 'OCEAN'
                      ? 'border-sky-400/50 bg-sky-950/80 text-sky-200'
                      : 'border-amber-500 bg-amber-200/80 text-amber-950'
                }`}
              >
                {periodLabel.trim() || getDefaultPeriodLabel(locale)}
              </span>
            </div>

            {/* Student & Class Box */}
            <div
              className={`rounded-2xl border p-4 ${
                isGold
                  ? 'border-amber-300 bg-white/90'
                  : 'border-white/10 bg-black/25'
              }`}
            >
              <p
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isGold ? 'text-stone-500' : 'text-slate-400'
                }`}
              >
                {isEn ? 'Student' : 'Học sinh'}
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-lg font-extrabold">
                  {currentStudent.studentName}
                </p>
                <span
                  className={`text-xs font-semibold ${
                    theme === 'EMERALD'
                      ? 'text-emerald-300'
                      : theme === 'OCEAN'
                        ? 'text-sky-300'
                        : 'text-amber-700'
                  }`}
                >
                  {isEn ? 'Class' : 'Lớp'}: {currentStudent.className}
                </span>
              </div>
            </div>

            {/* 3 KPI Pills */}
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  label: isEn ? 'Avg Score' : 'Điểm TB',
                  val: avgScoreText,
                },
                {
                  label: isEn ? 'Attendance' : 'Chuyên cần',
                  val: attendanceText,
                },
                {
                  label: isEn ? 'Homework' : 'Bài tập',
                  val: homeworkText,
                },
              ].map((pill) => (
                <div
                  key={pill.label}
                  className={`rounded-2xl border p-3 ${
                    isGold
                      ? 'border-amber-300 bg-white/95'
                      : 'border-white/10 bg-black/25'
                  }`}
                >
                  <p
                    className={`text-[10px] font-bold uppercase ${
                      isGold ? 'text-stone-500' : 'text-slate-400'
                    }`}
                  >
                    {pill.label}
                  </p>
                  <p
                    className={`mt-1 text-xl font-extrabold tabular-nums ${
                      theme === 'EMERALD'
                        ? 'text-emerald-400'
                        : theme === 'OCEAN'
                          ? 'text-sky-400'
                          : 'text-amber-600'
                    }`}
                  >
                    {pill.val}
                  </p>
                </div>
              ))}
            </div>

            {/* Optional 4-Skill Progress Bars */}
            {showSkills && (
              <div
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  isGold
                    ? 'border-amber-300 bg-white/90'
                    : 'border-white/10 bg-black/25'
                }`}
              >
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    {isEn
                      ? '4-Skill English Breakdown'
                      : 'Đánh Giá 4 Kỹ Năng Tiếng Anh'}
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: isEn ? 'Listening' : 'Nghe', val: skills.listening },
                    { label: isEn ? 'Speaking' : 'Nói', val: skills.speaking },
                    { label: isEn ? 'Reading' : 'Đọc', val: skills.reading },
                    { label: isEn ? 'Writing' : 'Viết', val: skills.writing },
                  ].map((sk) => (
                    <div key={sk.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>{sk.label}</span>
                        <span className="tabular-nums">{sk.val}%</span>
                      </div>
                      <div
                        className={`h-2 w-full rounded-full overflow-hidden ${
                          isGold ? 'bg-amber-200' : 'bg-black/40'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full ${
                            theme === 'EMERALD'
                              ? 'bg-emerald-400'
                              : theme === 'OCEAN'
                                ? 'bg-sky-400'
                                : 'bg-amber-500'
                          }`}
                          style={{ width: `${clampPercent(sk.val)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tutor Remark Box */}
            <div
              className={`rounded-2xl border p-4 space-y-1.5 ${
                isGold
                  ? 'border-amber-400 bg-white/95'
                  : 'border-white/15 bg-black/25'
              }`}
            >
              <p
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  theme === 'EMERALD'
                    ? 'text-emerald-300'
                    : theme === 'OCEAN'
                      ? 'text-sky-300'
                      : 'text-amber-700'
                }`}
              >
                {isEn
                  ? "Tutor's Remark for Parents"
                  : 'Nhận xét của Gia sư gửi Phụ huynh'}
              </p>
              <p className="text-xs leading-relaxed whitespace-pre-line">
                {remark.trim() ||
                  (isEn
                    ? 'Keep up the steady effort!'
                    : 'Chúc em tiếp tục học tốt!')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
