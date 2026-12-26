import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';
import type { DomainSegment } from '../lib/types';

export interface PlddtTrackChartProps {
  values: number[];
  domains?: DomainSegment[];
  selectedResidue?: number | null;
  onSelectResidue?: (res: number) => void;
  className?: string;
  height?: number;
}

function getPlddtBand(score: number): { label: string; color: string } {
  if (score > 90) return { label: 'Very high', color: '#0053D6' };
  if (score >= 70) return { label: 'Confident', color: '#65CBF3' };
  if (score >= 50) return { label: 'Low', color: '#FFDB13' };
  return { label: 'Very low', color: '#FF7D45' };
}

export function PlddtTrackChart({
  values,
  domains = [],
  selectedResidue = null,
  onSelectResidue,
  className,
  height = 200,
}: PlddtTrackChartProps) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [width, setWidth] = useState<number>(640);
  const [hoverRes, setHoverRes] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) {
        setWidth(Math.max(260, Math.floor(el.clientWidth)));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);

  const count = values.length;

  const xForRes = (res: number): number => {
    if (count <= 1) return padLeft;
    return padLeft + ((res - 1) / (count - 1)) * plotW;
  };

  const yForScore = (score: number): number => {
    const clamped = Math.max(0, Math.min(100, score));
    return padTop + ((100 - clamped) / 100) * plotH;
  };

  // Downsample path points cleanly if sequence is very long while preserving local detail
  const { linePath, areaPath, meanScore, stats } = useMemo(() => {
    if (count === 0) {
      return {
        linePath: '',
        areaPath: '',
        meanScore: 0,
        stats: { vh: 0, conf: 0, low: 0, vlow: 0 },
      };
    }

    let sum = 0;
    let vh = 0;
    let conf = 0;
    let low = 0;
    let vlow = 0;
    for (let i = 0; i < count; i++) {
      const v = values[i];
      sum += v;
      if (v > 90) vh++;
      else if (v >= 70) conf++;
      else if (v >= 50) low++;
      else vlow++;
    }

    const stride = count > 900 ? Math.ceil(count / 600) : 1;
    const cmds: string[] = [];
    for (let i = 0; i < count; i += stride) {
      const x = xForRes(i + 1);
      const y = yForScore(values[i]);
      cmds.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
    }
    if ((count - 1) % stride !== 0) {
      const xLast = xForRes(count);
      const yLast = yForScore(values[count - 1]);
      cmds.push(`L${xLast.toFixed(2)},${yLast.toFixed(2)}`);
    }

    const line = cmds.join(' ');
    const baselineY = (padTop + plotH).toFixed(2);
    const area = `${line} L${xForRes(count).toFixed(2)},${baselineY} L${xForRes(1).toFixed(2)},${baselineY} Z`;

    return {
      linePath: line,
      areaPath: area,
      meanScore: sum / count,
      stats: {
        vh: Math.round((vh / count) * 100),
        conf: Math.round((conf / count) * 100),
        low: Math.round((low / count) * 100),
        vlow: Math.round((vlow / count) * 100),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, count, plotW, plotH]);

  const resolveResidueFromPointer = (e: React.MouseEvent<SVGSVGElement>): number | null => {
    const svg = svgRef.current;
    if (!svg || count === 0) return null;
    const rect = svg.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    if (mx < padLeft || mx > padLeft + plotW) return null;
    const frac = (mx - padLeft) / plotW;
    return Math.min(count, Math.max(1, Math.round(frac * (count - 1)) + 1));
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    setHoverRes(resolveResidueFromPointer(e));
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const res = resolveResidueFromPointer(e);
    if (!res) return;
    soundEngine.playTick(660, 0.02);
    onSelectResidue?.(res);
  };

  const activeRes = hoverRes ?? selectedResidue ?? null;
  const activeScore =
    activeRes && activeRes >= 1 && activeRes <= count ? values[activeRes - 1] : null;
  const activeBand = activeScore !== null ? getPlddtBand(activeScore) : null;

  if (count === 0) {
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
          Per-Residue pLDDT Track Empty
        </p>
        <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">
          Load a protein structure to chart per-residue local confidence scores.
        </p>
      </div>
    );
  }

  const strokeGradId = `plddt-stroke-${uid}`;
  const fillGradId = `plddt-fill-${uid}`;

  // X-axis tick positions
  const xTicks = [1, Math.round(count * 0.25), Math.round(count * 0.5), Math.round(count * 0.75), count].filter(
    (v, i, arr) => v >= 1 && arr.indexOf(v) === i
  );

  const y90 = yForScore(90);
  const y70 = yForScore(70);
  const y50 = yForScore(50);

  return (
    <div ref={containerRef} className={twMerge(clsx('w-full flex flex-col gap-2', className))}>
      {/* Top Metric & Interactive Hover Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[26px]">
        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          {activeRes && activeScore !== null && activeBand ? (
            <>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeBand.color }}
              />
              <span className="text-[var(--ink-primary)] font-medium">
                Residue #{activeRes}
              </span>
              <span className="text-[var(--ink-muted)]">/</span>
              <span className="text-[var(--ink-primary)] font-semibold">
                {activeScore.toFixed(1)}
              </span>
              <span className="baseline-chip text-[10px] py-[2px] px-[6px]">
                {activeBand.label}
              </span>
            </>
          ) : (
            <span className="text-[var(--ink-secondary)]">
              Mean pLDDT:{' '}
              <span className="text-[var(--ink-primary)] font-semibold">
                {meanScore.toFixed(1)}
              </span>{' '}
              <span className="text-[var(--ink-muted)]">({count} residues)</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0053D6]" />
            &gt;90: {stats.vh}%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#65CBF3]" />
            70-90: {stats.conf}%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FFDB13]" />
            50-70: {stats.low}%
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF7D45]" />
            &lt;50: {stats.vlow}%
          </span>
        </div>
      </div>

      {/* Responsive Precision SVG Track */}
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverRes(null)}
        onClick={handleClick}
        className="w-full overflow-visible cursor-crosshair select-none"
        role="img"
        aria-label="Per-residue pLDDT confidence track chart"
      >
        <defs>
          {/* Exact Y-mapped threshold gradient for AlphaFold pLDDT stroke */}
          <linearGradient
            id={strokeGradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1={padTop}
            x2="0"
            y2={padTop + plotH}
          >
            <stop offset="0%" stopColor="#0053D6" />
            <stop offset="10%" stopColor="#0053D6" />
            <stop offset="10.1%" stopColor="#65CBF3" />
            <stop offset="30%" stopColor="#65CBF3" />
            <stop offset="30.1%" stopColor="#FFDB13" />
            <stop offset="50%" stopColor="#FFDB13" />
            <stop offset="50.1%" stopColor="#FF7D45" />
            <stop offset="100%" stopColor="#FF7D45" />
          </linearGradient>

          {/* Translucent area fill gradient matching pLDDT thresholds */}
          <linearGradient
            id={fillGradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1={padTop}
            x2="0"
            y2={padTop + plotH}
          >
            <stop offset="0%" stopColor="#0053D6" stopOpacity="0.28" />
            <stop offset="10%" stopColor="#0053D6" stopOpacity="0.22" />
            <stop offset="10.1%" stopColor="#65CBF3" stopOpacity="0.20" />
            <stop offset="30%" stopColor="#65CBF3" stopOpacity="0.16" />
            <stop offset="30.1%" stopColor="#FFDB13" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#FFDB13" stopOpacity="0.12" />
            <stop offset="50.1%" stopColor="#FF7D45" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#FF7D45" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Rigid Domain Shaded Bands */}
        {domains.map((dom) => {
          const x1 = xForRes(Math.max(1, dom.start));
          const x2 = xForRes(Math.min(count, dom.end));
          const bw = Math.max(2, x2 - x1);
          return (
            <g key={dom.domain}>
              <rect
                x={x1}
                y={padTop}
                width={bw}
                height={plotH}
                fill="var(--accent-cobalt)"
                fillOpacity={0.07}
                rx={4}
              />
              <text
                x={x1 + 5}
                y={Math.max(10, padTop - 4)}
                fill="var(--accent-cobalt)"
                fontSize={9.5}
                fontFamily="Geist Mono Variable, ui-monospace, monospace"
                fontWeight={500}
              >
                D{dom.domain} ({dom.start}-{dom.end})
              </text>
            </g>
          );
        })}

        {/* Plot Frame Baseline */}
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={padLeft + plotW}
          y2={padTop + plotH}
          stroke="var(--hairline-strong)"
          strokeWidth={1}
        />
        <line
          x1={padLeft}
          y1={padTop}
          x2={padLeft}
          y2={padTop + plotH}
          stroke="var(--hairline)"
          strokeWidth={1}
        />

        {/* Horizontal Confidence Threshold Dashed Rules (90, 70, 50) */}
        {[
          { score: 90, y: y90, color: '#0053D6' },
          { score: 70, y: y70, color: '#65CBF3' },
          { score: 50, y: y50, color: '#FFDB13' },
        ].map((line) => (
          <g key={line.score}>
            <line
              x1={padLeft}
              y1={line.y}
              x2={padLeft + plotW}
              y2={line.y}
              stroke={line.color}
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="3 4"
            />
            <text
              x={padLeft - 6}
              y={line.y + 3}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize={9.5}
              fontFamily="Geist Mono Variable, ui-monospace, monospace"
            >
              {line.score}
            </text>
          </g>
        ))}

        {/* Top / Bottom Y Labels */}
        <text
          x={padLeft - 6}
          y={padTop + 4}
          textAnchor="end"
          fill="var(--ink-muted)"
          fontSize={9.5}
          fontFamily="Geist Mono Variable, ui-monospace, monospace"
        >
          100
        </text>
        <text
          x={padLeft - 6}
          y={padTop + plotH}
          textAnchor="end"
          fill="var(--ink-muted)"
          fontSize={9.5}
          fontFamily="Geist Mono Variable, ui-monospace, monospace"
        >
          0
        </text>

        {/* Gradient Area Fill & Color-Coded Stroke */}
        <path d={areaPath} fill={`url(#${fillGradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={`url(#${strokeGradId})`}
          strokeWidth={1.85}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Persistent Selected Residue Vertical Marker */}
        {selectedResidue && selectedResidue >= 1 && selectedResidue <= count && (
          <g>
            <line
              x1={xForRes(selectedResidue)}
              y1={padTop}
              x2={xForRes(selectedResidue)}
              y2={padTop + plotH}
              stroke="var(--accent-cobalt)"
              strokeWidth={1.25}
              strokeOpacity={0.85}
            />
            <circle
              cx={xForRes(selectedResidue)}
              cy={yForScore(values[selectedResidue - 1])}
              r={4.2}
              fill="var(--accent-cobalt)"
              stroke="#ffffff"
              strokeWidth={1.5}
            />
          </g>
        )}

        {/* Interactive Hover Scrub Crosshair & Focus Dot */}
        {hoverRes && hoverRes >= 1 && hoverRes <= count && (
          <g pointerEvents="none">
            <line
              x1={xForRes(hoverRes)}
              y1={padTop}
              x2={xForRes(hoverRes)}
              y2={padTop + plotH}
              stroke="var(--ink-primary)"
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="2 3"
            />
            <circle
              cx={xForRes(hoverRes)}
              cy={yForScore(values[hoverRes - 1])}
              r={4.5}
              fill={getPlddtBand(values[hoverRes - 1]).color}
              stroke="var(--surface-canvas)"
              strokeWidth={1.75}
            />
          </g>
        )}

        {/* X-Axis Residue Ticks */}
        {xTicks.map((tick, idx) => {
          const x = xForRes(tick);
          return (
            <g key={tick}>
              <line
                x1={x}
                y1={padTop + plotH}
                x2={x}
                y2={padTop + plotH + 4}
                stroke="var(--hairline-strong)"
                strokeWidth={1}
              />
              <text
                x={x}
                y={padTop + plotH + 15}
                textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
                fill="var(--ink-muted)"
                fontSize={9.5}
                fontFamily="Geist Mono Variable, ui-monospace, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default PlddtTrackChart;
