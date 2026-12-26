import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';
import type { DomainSegment } from '../lib/types';

export interface PaeHeatmapCanvasProps {
  matrix: number[][];
  step: number;
  domains?: DomainSegment[];
  selectedResidue?: number | null;
  onSelectResidue?: (res: number) => void;
  className?: string;
}

interface HoverCell {
  row: number;
  col: number;
  resI: number;
  resJ: number;
  value: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// DeepMind PAE color ramp: 0 A deep cobalt/emerald -> 15 A muted slate -> 30 A crisp canvas background
function paeToRgb(value: number, isDark: boolean): [number, number, number] {
  const clamped = Math.max(0, Math.min(30, value));
  const t = clamped / 30;

  // Stops: 0.0 -> #0055ff / deep cobalt-emerald, 0.22 -> #0d9488 emerald-teal, 0.5 -> slate, 1.0 -> crisp bg
  const c0: [number, number, number] = [0, 85, 255];
  const c1: [number, number, number] = [10, 146, 134];
  const c2: [number, number, number] = isDark ? [67, 84, 108] : [132, 151, 176];
  const c3: [number, number, number] = isDark ? [14, 18, 28] : [242, 245, 250];

  if (t <= 0.22) {
    const u = t / 0.22;
    return [
      Math.round(lerp(c0[0], c1[0], u)),
      Math.round(lerp(c0[1], c1[1], u)),
      Math.round(lerp(c0[2], c1[2], u)),
    ];
  }
  if (t <= 0.5) {
    const u = (t - 0.22) / 0.28;
    return [
      Math.round(lerp(c1[0], c2[0], u)),
      Math.round(lerp(c1[1], c2[1], u)),
      Math.round(lerp(c1[2], c2[2], u)),
    ];
  }
  const u = (t - 0.5) / 0.5;
  return [
    Math.round(lerp(c2[0], c3[0], u)),
    Math.round(lerp(c2[1], c3[1], u)),
    Math.round(lerp(c2[2], c3[2], u)),
  ];
}

export function PaeHeatmapCanvas({
  matrix,
  step,
  domains = [],
  selectedResidue = null,
  onSelectResidue,
  className,
}: PaeHeatmapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<number>(340);
  const [hover, setHover] = useState<HoverCell | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : true
  );

  // Track theme switches cleanly
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Measure container width for crisp square canvas layout
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setCanvasSize(Math.max(220, Math.min(480, Math.floor(w))));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = matrix.length;
  const safeStep = Math.max(1, step || 1);
  const totalResidues = n * safeStep;

  // Pre-build offscreen bitmap for the matrix whenever data or theme changes
  const bitmapCanvas = useMemo(() => {
    if (typeof document === 'undefined' || n === 0) return null;
    const off = document.createElement('canvas');
    off.width = n;
    off.height = n;
    const octx = off.getContext('2d');
    if (!octx) return null;

    const img = octx.createImageData(n, n);
    const data = img.data;
    for (let i = 0; i < n; i++) {
      const row = matrix[i];
      for (let j = 0; j < n; j++) {
        const val = row && typeof row[j] === 'number' ? row[j] : 30;
        const [r, g, b] = paeToRgb(val, isDark);
        const idx = (i * n + j) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    return off;
  }, [matrix, n, isDark]);

  // Layout geometry inside canvas
  const padLeft = 44;
  const padTop = 14;
  const padRight = 14;
  const padBottom = 38;
  const plotSize = Math.max(120, canvasSize - Math.max(padLeft + padRight, padTop + padBottom));
  const totalW = plotSize + padLeft + padRight;
  const totalH = plotSize + padTop + padBottom;

  // Render high-DPI canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || n === 0 || !bitmapCanvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(totalW * dpr);
    canvas.height = Math.round(totalH * dpr);
    canvas.style.width = `${totalW}px`;
    canvas.style.height = `${totalH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, totalW, totalH);

    // Draw crisp pixelated matrix
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmapCanvas, padLeft, padTop, plotSize, plotSize);

    // Outer hairline border around heatmap plot
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(11,13,18,0.20)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padLeft + 0.5, padTop + 0.5, plotSize - 1, plotSize - 1);

    // Rigid Domain Outline Boxes
    if (domains.length > 0) {
      ctx.save();
      for (const dom of domains) {
        const startIdx = Math.max(0, (dom.start - 1) / safeStep);
        const endIdx = Math.min(n, dom.end / safeStep);
        const x = padLeft + (startIdx / n) * plotSize;
        const y = padTop + (startIdx / n) * plotSize;
        const boxW = Math.max(2, ((endIdx - startIdx) / n) * plotSize);

        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.82)' : 'rgba(0,85,255,0.85)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x, y, boxW, boxW);
        ctx.setLineDash([]);

        // Domain badge in top-left corner of box
        const label = `D${dom.domain}`;
        ctx.font = '500 10px "Geist Mono Variable", ui-monospace, monospace';
        const tw = ctx.measureText(label).width;
        const bw = tw + 8;
        const bh = 15;
        ctx.fillStyle = '#0055ff';
        ctx.fillRect(x + 2, y + 2, bw, bh);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(label, x + 6, y + 2 + bh / 2);
      }
      ctx.restore();
    }

    // Selected Residue Reference Crosshair
    if (selectedResidue && selectedResidue >= 1 && selectedResidue <= totalResidues) {
      const selIdx = Math.min(n - 1, Math.max(0, (selectedResidue - 1) / safeStep));
      const posX = padLeft + ((selIdx + 0.5) / n) * plotSize;
      const posY = padTop + ((selIdx + 0.5) / n) * plotSize;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 85, 255, 0.72)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(posX, padTop);
      ctx.lineTo(posX, padTop + plotSize);
      ctx.moveTo(padLeft, posY);
      ctx.lineTo(padLeft + plotSize, posY);
      ctx.stroke();
      ctx.restore();
    }

    // Interactive Hover Crosshair
    if (hover) {
      const cellPx = plotSize / n;
      const cx = padLeft + (hover.col + 0.5) * cellPx;
      const cy = padTop + (hover.row + 0.5) * cellPx;

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(245, 247, 251, 0.85)' : 'rgba(11, 13, 18, 0.82)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padTop);
      ctx.lineTo(cx, padTop + plotSize);
      ctx.moveTo(padLeft, cy);
      ctx.lineTo(padLeft + plotSize, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Focused intersection ring
      ctx.fillStyle = '#0055ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }

    // Crisp Axis Ticks
    const tickCount = 4;
    const inkColor = isDark ? 'rgba(245, 247, 251, 0.56)' : 'rgba(11, 13, 18, 0.56)';
    const tickLine = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(11, 13, 18, 0.22)';
    ctx.font = '400 10px "Geist Mono Variable", ui-monospace, monospace';
    ctx.fillStyle = inkColor;
    ctx.strokeStyle = tickLine;
    ctx.lineWidth = 1;

    for (let t = 0; t <= tickCount; t++) {
      const frac = t / tickCount;
      const resVal = Math.max(1, Math.round(frac * totalResidues));
      const xPos = padLeft + frac * plotSize;
      const yPos = padTop + frac * plotSize;

      // X-axis tick (bottom)
      ctx.beginPath();
      ctx.moveTo(xPos, padTop + plotSize);
      ctx.lineTo(xPos, padTop + plotSize + 4);
      ctx.stroke();
      ctx.textAlign = t === 0 ? 'left' : t === tickCount ? 'right' : 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(resVal), xPos, padTop + plotSize + 6);

      // Y-axis tick (left)
      ctx.beginPath();
      ctx.moveTo(padLeft - 4, yPos);
      ctx.lineTo(padLeft, yPos);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = t === 0 ? 'top' : t === tickCount ? 'bottom' : 'middle';
      ctx.fillText(String(resVal), padLeft - 7, yPos);
    }

    // Axis Titles
    ctx.fillStyle = isDark ? 'rgba(245, 247, 251, 0.40)' : 'rgba(11, 13, 18, 0.44)';
    ctx.font = '500 9.5px "Geist Mono Variable", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SCORED RESIDUE (j)', padLeft + plotSize / 2, totalH - 2);

    ctx.save();
    ctx.translate(10, padTop + plotSize / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ALIGNED RESIDUE (i)', 0, 0);
    ctx.restore();
  }, [
    bitmapCanvas,
    n,
    totalW,
    totalH,
    plotSize,
    domains,
    safeStep,
    totalResidues,
    selectedResidue,
    hover,
    isDark,
  ]);

  const computeCellFromPointer = (e: React.MouseEvent<HTMLCanvasElement>): HoverCell | null => {
    const canvas = canvasRef.current;
    if (!canvas || n === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (
      mx < padLeft ||
      mx > padLeft + plotSize ||
      my < padTop ||
      my > padTop + plotSize
    ) {
      return null;
    }

    const col = Math.min(n - 1, Math.max(0, Math.floor(((mx - padLeft) / plotSize) * n)));
    const row = Math.min(n - 1, Math.max(0, Math.floor(((my - padTop) / plotSize) * n)));
    const val = matrix[row]?.[col] ?? 0;

    return {
      row,
      col,
      resI: row * safeStep + 1,
      resJ: col * safeStep + 1,
      value: val,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setHover(computeCellFromPointer(e));
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cell = computeCellFromPointer(e);
    if (!cell) return;
    soundEngine.playTick(680, 0.02);
    onSelectResidue?.(cell.resJ);
  };

  if (n === 0) {
    return (
      <div
        className={twMerge(
          clsx(
            'rounded-[16px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-6 text-center',
            className
          )
        )}
      >
        <p className="text-[12.5px] font-medium text-[var(--ink-primary)]">
          PAE Matrix Unavailable
        </p>
        <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">
          Predicted Aligned Error data will render once an AFDB structure is loaded.
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={twMerge(clsx('w-full flex flex-col gap-2.5', className))}>
      {/* Live Hover Readout Bar */}
      <div className="flex items-center justify-between gap-2 min-h-[26px]">
        <div className="font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
          {hover ? (
            <span>
              Aligned residue{' '}
              <span className="text-[var(--ink-primary)] font-medium">{hover.resI}</span> vs
              Scored residue{' '}
              <span className="text-[var(--ink-primary)] font-medium">{hover.resJ}</span>:{' '}
              <span className="text-[var(--accent-cobalt)] font-semibold">
                {hover.value.toFixed(1)} A
              </span>
            </span>
          ) : (
            <span className="text-[var(--ink-muted)]">
              Hover matrix to inspect expected position error (Angstroms); click to select residue
            </span>
          )}
        </div>

        {domains.length > 0 && (
          <span className="baseline-chip shrink-0 text-[10px]">
            {domains.length} Rigid {domains.length === 1 ? 'Domain' : 'Domains'}
          </span>
        )}
      </div>

      {/* High-DPI Canvas */}
      <div className="w-full flex justify-center">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHover(null)}
          onClick={handleClick}
          className="cursor-crosshair block rounded-[12px]"
          aria-label="Predicted Aligned Error heatmap matrix"
        />
      </div>

      {/* Color Scale Bar Legend */}
      <div className="flex items-center gap-3 pt-1">
        <span className="font-mono text-[10px] tabular-nums text-[var(--ink-secondary)] shrink-0">
          0 A (High Confidence)
        </span>
        <div
          className="flex-1 h-2 rounded-full border border-[var(--hairline)]"
          style={{
            background: isDark
              ? 'linear-gradient(90deg, #0055ff 0%, #0a9286 24%, #43546c 54%, #0e121c 100%)'
              : 'linear-gradient(90deg, #0055ff 0%, #0a9286 24%, #8497b0 54%, #f2f5fa 100%)',
          }}
        />
        <span className="font-mono text-[10px] tabular-nums text-[var(--ink-muted)] shrink-0">
          15 A
        </span>
        <span className="font-mono text-[10px] tabular-nums text-[var(--ink-muted)] shrink-0">
          30 A
        </span>
      </div>
    </div>
  );
}

export default PaeHeatmapCanvas;
