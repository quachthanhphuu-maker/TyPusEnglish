'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Circle,
  Download,
  Eraser,
  Minus,
  PenTool,
  Redo2,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';

interface WhiteboardClientProps {
  locale: 'vi' | 'en';
}

type ToolMode = 'pen' | 'eraser' | 'rect' | 'circle' | 'line';

const COLOR_PALETTE = [
  '#FFFFFF',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#A855F7',
  '#EC4899',
  '#0B131E',
];

export function WhiteboardClient({ locale }: WhiteboardClientProps) {
  const t = useTranslations('whiteboard');

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = React.useState<ToolMode>('pen');
  const [color, setColor] = React.useState<string>('#FFFFFF');
  const [strokeWidth, setStrokeWidth] = React.useState<number>(4);

  const [isDrawing, setIsDrawing] = React.useState(false);
  const [startX, setStartX] = React.useState(0);
  const [startY, setStartY] = React.useState(0);

  const [history, setHistory] = React.useState<ImageData[]>([]);
  const [redoStack, setRedoStack] = React.useState<ImageData[]>([]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const initialData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory([initialData]);
  }, []);

  const saveState = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev.slice(-20), data]);
    setRedoStack([]);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setIsDrawing(true);
    setStartX(x);
    setStartY(y);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (tool === 'pen' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'pen') {
      ctx.strokeStyle = color;
      ctx.lineTo(x, y);
      ctx.stroke();
    } else if (tool === 'eraser') {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = strokeWidth * 2;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = color;

    if (tool === 'rect') {
      ctx.strokeRect(startX, startY, currentX - startX, currentY - startY);
    } else if (tool === 'circle') {
      const radius = Math.sqrt(
        Math.pow(currentX - startX, 2) + Math.pow(currentY - startY, 2),
      );
      ctx.beginPath();
      ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
      ctx.stroke();
    } else if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(currentX, currentY);
      ctx.stroke();
    }

    saveState();
  };

  const handleUndo = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const current = history[history.length - 1];
    const previous = history[history.length - 2];

    setRedoStack((prev) => [current, ...prev]);
    setHistory((prev) => prev.slice(0, prev.length - 1));
    ctx.putImageData(previous, 0, 0);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const next = redoStack[0];
    setRedoStack((prev) => prev.slice(1));
    setHistory((prev) => [...prev, next]);
    ctx.putImageData(next, 0, 0);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    saveState();
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `whiteboard-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <Link
            href={`/${locale}/tutor/materials`}
            className="flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 font-medium text-slate-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('back')}</span>
          </Link>
          <span className="font-bold text-white hidden sm:inline">{t('title')}</span>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] p-1">
          <button
            type="button"
            title={t('tools.pen')}
            aria-label={t('tools.pen')}
            onClick={() => setTool('pen')}
            className={`p-1.5 rounded-lg transition-colors ${
              tool === 'pen' ? 'bg-[#0EA5E9] text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <PenTool className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t('tools.eraser')}
            aria-label={t('tools.eraser')}
            onClick={() => setTool('eraser')}
            className={`p-1.5 rounded-lg transition-colors ${
              tool === 'eraser'
                ? 'bg-[#0EA5E9] text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Eraser className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t('tools.rect')}
            aria-label={t('tools.rect')}
            onClick={() => setTool('rect')}
            className={`p-1.5 rounded-lg transition-colors ${
              tool === 'rect' ? 'bg-[#0EA5E9] text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Square className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t('tools.circle')}
            aria-label={t('tools.circle')}
            onClick={() => setTool('circle')}
            className={`p-1.5 rounded-lg transition-colors ${
              tool === 'circle'
                ? 'bg-[#0EA5E9] text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Circle className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t('tools.line')}
            aria-label={t('tools.line')}
            onClick={() => setTool('line')}
            className={`p-1.5 rounded-lg transition-colors ${
              tool === 'line' ? 'bg-[#0EA5E9] text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label={t('colorLabel')}>
          {COLOR_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`${t('colorLabel')}: ${c}`}
              onClick={() => setColor(c)}
              className={`h-5 w-5 rounded-full border border-slate-700 transition-transform ${
                color === c ? 'scale-125 ring-2 ring-sky-400' : 'hover:scale-110'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label={t('strokeWidthLabel')}
        >
          {[2, 4, 8, 14].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setStrokeWidth(w)}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                strokeWidth === w
                  ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {w}px
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length <= 1}
            title={t('undo')}
            aria-label={t('undo')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title={t('redo')}
            aria-label={t('redo')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title={t('clear')}
            aria-label={t('clear')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="flex items-center gap-1 rounded-xl bg-[#0EA5E9] px-3 py-1.5 font-semibold text-white shadow hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('exportPng')}</span>
          </button>
        </div>
      </div>

      <div className="relative flex-1 rounded-3xl border border-[#1E293B] bg-[#0F172A] overflow-hidden shadow-2xl flex items-center justify-center">
        <canvas
          ref={canvasRef}
          aria-label={t('canvasAriaLabel')}
          width={1280}
          height={720}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => setIsDrawing(false)}
          className="cursor-crosshair max-w-full max-h-full aspect-video"
        />
      </div>
    </div>
  );
}
