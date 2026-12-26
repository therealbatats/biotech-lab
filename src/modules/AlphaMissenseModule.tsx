import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  CaretLeft,
  CaretRight,
  Check,
  Crosshair,
  Cube,
  Dna,
  DownloadSimple,
  FunnelSimple,
  MagnifyingGlass,
  PlugsConnected,
  SlidersHorizontal,
  Sparkle,
  Table as TableIcon,
  Target,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { fetchAlphaFold2, fetchAlphaMissense, searchUniProt } from '../lib/apiClient';
import { PREVIEW_ALPHAFOLD2, PREVIEW_ALPHAMISSENSE } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaFold2Result, AlphaMissenseResidue, AlphaMissenseResult } from '../lib/types';

export interface AlphaMissenseModuleProps {
  initialAccession?: string;
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

const AMINO_ACIDS = [
  'A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L',
  'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y',
] as const;

const AA_THREE_LETTER: Record<string, string> = {
  A: 'Ala', C: 'Cys', D: 'Asp', E: 'Glu', F: 'Phe',
  G: 'Gly', H: 'His', I: 'Ile', K: 'Lys', L: 'Leu',
  M: 'Met', N: 'Asn', P: 'Pro', Q: 'Gln', R: 'Arg',
  S: 'Ser', T: 'Thr', V: 'Val', W: 'Trp', Y: 'Tyr',
};

interface ProteinPreset {
  accession: string;
  gene: string;
  name: string;
  exampleVariant: string;
}

const PROTEIN_PRESETS: ProteinPreset[] = [
  { accession: 'P04637', gene: 'TP53', name: 'Cellular tumor antigen p53', exampleVariant: 'R175H' },
  { accession: 'P00533', gene: 'EGFR', name: 'Epidermal growth factor receptor', exampleVariant: 'L858R' },
  { accession: 'P15056', gene: 'BRAF', name: 'Serine/threonine-protein kinase B-raf', exampleVariant: 'V600E' },
  { accession: 'P01116', gene: 'KRAS', name: 'GTPase KRas', exampleVariant: 'G12D' },
  { accession: 'P68871', gene: 'HBB', name: 'Hemoglobin subunit beta', exampleVariant: 'E7V' },
];

const WINDOW_SIZES = [60, 100, 160] as const;
type WindowSize = (typeof WINDOW_SIZES)[number];

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function rgbToCss(r: number, g: number, b: number): string {
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Calibrated AlphaMissense heatmap color mapping:
 * - Benign (<0.34): cobalt-blue (#1d4ed8 -> #2563eb -> #60a5fa)
 * - Ambiguous (0.34-0.564): neutral slate (#94a3b8)
 * - Pathogenic (>=0.564): coral-crimson (#ef4444 -> #dc2626)
 */
function scoreToHeatmapColor(score: number): string {
  if (score < 0.34) {
    const t = score / 0.34;
    // Deep cobalt #1d4ed8 (29,78,216) -> #2563eb (37,99,235) -> soft slate-blue #60a5fa (96,165,250)
    if (t < 0.6) {
      const k = t / 0.6;
      return rgbToCss(lerpChannel(29, 37, k), lerpChannel(78, 99, k), lerpChannel(216, 235, k));
    }
    const k = (t - 0.6) / 0.4;
    return rgbToCss(lerpChannel(37, 96, k), lerpChannel(99, 165, k), lerpChannel(235, 250, k));
  }
  if (score < 0.564) {
    const t = (score - 0.34) / (0.564 - 0.34);
    // Neutral slate #8aa0bc (138,160,188) -> #94a3b8 (148,163,184) -> warm neutral #b8a3a3 (184,163,163)
    return rgbToCss(lerpChannel(132, 178, t), lerpChannel(158, 160, t), lerpChannel(194, 170, t));
  }
  const t = Math.min(1, (score - 0.564) / (1 - 0.564));
  // Coral #ef4444 (239,68,68) -> deep crimson #dc2626 (220,38,38) -> #b91c1c (185,28,28)
  if (t < 0.55) {
    const k = t / 0.55;
    return rgbToCss(lerpChannel(245, 239, k), lerpChannel(101, 68, k), lerpChannel(84, 68, k));
  }
  const k = (t - 0.55) / 0.45;
  return rgbToCss(lerpChannel(239, 200, k), lerpChannel(68, 28, k), lerpChannel(68, 34, k));
}

function classifyScore(score: number): 'likely_pathogenic' | 'ambiguous' | 'likely_benign' {
  if (score >= 0.564) return 'likely_pathogenic';
  if (score >= 0.34) return 'ambiguous';
  return 'likely_benign';
}

function classBadgeTone(cls: string): string {
  if (cls === 'likely_pathogenic') {
    return 'border-[#ef4444]/40 bg-[#ef4444]/14 text-[#f87171]';
  }
  if (cls === 'ambiguous') {
    return 'border-slate-400/35 bg-slate-500/15 text-[var(--ink-secondary)]';
  }
  return 'border-[#2563eb]/40 bg-[#2563eb]/14 text-[#60a5fa]';
}

interface HoveredCell {
  position: number;
  wt: string;
  mut: string;
  isWildType: boolean;
  score: number | null;
  classification: string;
  meanScore: number;
  maxScore: number;
  pathogenicCount: number;
  clientX: number;
  clientY: number;
}

interface VariantRow {
  variant: string;
  position: number;
  wt: string;
  mut: string;
  score: number;
  classification: string;
  meanScore: number;
}

function CornerCrosshairs() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-1.5 left-2 font-mono text-[10px] leading-none text-[var(--ink-muted)]"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-1.5 right-2 font-mono text-[10px] leading-none text-[var(--ink-muted)]"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute bottom-1.5 left-2 font-mono text-[10px] leading-none text-[var(--ink-muted)]"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute bottom-1.5 right-2 font-mono text-[10px] leading-none text-[var(--ink-muted)]"
      >
        +
      </span>
    </>
  );
}

export function AlphaMissenseModule({
  initialAccession,
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: AlphaMissenseModuleProps) {
  const prefersReducedMotion = useReducedMotion();

  const [accessionInput, setAccessionInput] = useState<string>(initialAccession || 'P04637');
  const [activeAccession, setActiveAccession] = useState<string>(initialAccession || 'P04637');
  const [variantQuery, setVariantQuery] = useState<string>('');

  const [amData, setAmData] = useState<AlphaMissenseResult>(PREVIEW_ALPHAMISSENSE);
  const [af2Data, setAf2Data] = useState<AlphaFold2Result>(PREVIEW_ALPHAFOLD2);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [csvExported, setCsvExported] = useState<boolean>(false);

  // Interactive Heatmap & 3D Sync state
  const [windowSize, setWindowSize] = useState<WindowSize>(100);
  const [windowStartIdx, setWindowStartIdx] = useState<number>(0);
  const [selectedResidue, setSelectedResidue] = useState<number | null>(
    PREVIEW_ALPHAMISSENSE.topHotspots[0]?.position ?? 24
  );
  const [selectedMut, setSelectedMut] = useState<string | null>(
    PREVIEW_ALPHAMISSENSE.topHotspots[0]?.mut ?? 'H'
  );
  const [hoveredCell, setHoveredCell] = useState<HoveredCell | null>(null);
  const [tableClassFilter, setTableClassFilter] = useState<'all' | 'likely_pathogenic' | 'ambiguous' | 'likely_benign'>('all');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(760);

  // Load both AlphaMissense 19xL saturation matrix AND AlphaFold 2 3D coordinates in parallel
  const loadAccession = useCallback(
    async (rawQuery: string) => {
      const cleaned = rawQuery.trim().toUpperCase();
      if (!cleaned) return;

      setLoading(true);
      setErrorMsg(null);
      soundEngine.playTick(600, 0.025);

      // Resolve preset gene symbol -> accession if needed
      let resolvedAccession = cleaned;
      const presetMatch = PROTEIN_PRESETS.find(
        (p) => p.accession === cleaned || p.gene === cleaned
      );
      if (presetMatch) {
        resolvedAccession = presetMatch.accession;
      } else if (openApisEnabled && !/^[A-NR-Z][0-9][A-Z0-9]{3}[0-9]/.test(cleaned) && !/^[OPQ][0-9][A-Z0-9]{3}[0-9]/.test(cleaned)) {
        // User typed a gene symbol like BRCA1 or INS: look up human UniProt accession
        try {
          const hits = await searchUniProt(cleaned);
          const humanHit =
            hits.results.find((h) => h.geneName.toUpperCase() === cleaned) || hits.results[0];
          if (humanHit?.accession) {
            resolvedAccession = humanHit.accession;
          }
        } catch {
          // Keep original input
        }
      }

      setAccessionInput(resolvedAccession);
      setActiveAccession(resolvedAccession);

      const forcePreview = !openApisEnabled;

      try {
        const [amSettled, af2Settled] = await Promise.allSettled([
          fetchAlphaMissense(resolvedAccession, forcePreview),
          fetchAlphaFold2(resolvedAccession, forcePreview),
        ]);

        const nextAm = amSettled.status === 'fulfilled' ? amSettled.value : PREVIEW_ALPHAMISSENSE;
        const nextAf2 = af2Settled.status === 'fulfilled' ? af2Settled.value : PREVIEW_ALPHAFOLD2;

        if (amSettled.status === 'rejected') {
          setErrorMsg(
            `AlphaMissense saturation CSV unavailable for ${resolvedAccession}. Showing preview snapshot.`
          );
        }

        setAmData(nextAm);
        setAf2Data(nextAf2);

        const defaultHotspot = nextAm.topHotspots[0];
        if (defaultHotspot) {
          setSelectedResidue(defaultHotspot.position);
          setSelectedMut(defaultHotspot.mut);
          const idx = nextAm.residues.findIndex((r) => r.position === defaultHotspot.position);
          const targetStart = Math.max(0, (idx >= 0 ? idx : 0) - Math.floor(windowSize / 2));
          const maxStart = Math.max(0, nextAm.residues.length - windowSize);
          setWindowStartIdx(Math.min(targetStart, maxStart));
        } else {
          setSelectedResidue(nextAm.residues[0]?.position ?? null);
          setSelectedMut(null);
          setWindowStartIdx(0);
        }

        soundEngine.playSuccess();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch AlphaMissense matrix.');
      } finally {
        setLoading(false);
      }
    },
    [openApisEnabled, windowSize]
  );

  // Sync external initialAccession changes
  useEffect(() => {
    if (initialAccession && initialAccession.toUpperCase() !== activeAccession) {
      loadAccession(initialAccession);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAccession]);

  // Initial load & live toggle reload
  useEffect(() => {
    loadAccession(activeAccession);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openApisEnabled]);

  // Measure canvas host width for sharp Retina rendering
  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 120) setCanvasWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalResidues = amData.residues.length;
  const effectiveWindow = Math.min(windowSize, Math.max(1, totalResidues));
  const maxWindowStart = Math.max(0, totalResidues - effectiveWindow);
  const clampedStartIdx = Math.min(windowStartIdx, maxWindowStart);

  const visibleResidues = useMemo(
    () => amData.residues.slice(clampedStartIdx, clampedStartIdx + effectiveWindow),
    [amData.residues, clampedStartIdx, effectiveWindow]
  );

  const residueByPos = useMemo(() => {
    const map = new Map<number, AlphaMissenseResidue>();
    for (const r of amData.residues) {
      map.set(r.position, r);
    }
    return map;
  }, [amData.residues]);

  // Exact residueScores mapping for Mol3DViewer (`colorMode="alphamissense"`)
  const residueScoresMap = useMemo<Record<number, number>>(
    () => Object.fromEntries(amData.residues.map((r) => [r.position, r.meanScore])),
    [amData.residues]
  );

  // Center heatmap window around a specific residue position
  const jumpToResidue = useCallback(
    (position: number, mut?: string | null) => {
      const idx = amData.residues.findIndex((r) => r.position === position);
      setSelectedResidue(position);
      if (mut !== undefined) setSelectedMut(mut);
      if (idx >= 0) {
        const nextStart = Math.max(
          0,
          Math.min(Math.max(0, amData.residues.length - effectiveWindow), idx - Math.floor(effectiveWindow / 2))
        );
        setWindowStartIdx(nextStart);
      }
      soundEngine.playTick(680, 0.02);
    },
    [amData.residues, effectiveWindow]
  );

  const handle3DResidueClick = useCallback(
    (resi: number) => {
      jumpToResidue(resi, null);
    },
    [jumpToResidue]
  );

  // Parse specific variant filter (e.g. "R175H", "V600E", "G12D", "175")
  const parsedVariantFilter = useMemo(() => {
    const q = variantQuery.trim().toUpperCase();
    if (!q) return null;
    const fullMatch = q.match(/^([A-Z])(\d+)([A-Z])$/);
    if (fullMatch) {
      const wt = fullMatch[1];
      const pos = parseInt(fullMatch[2], 10);
      const mut = fullMatch[3];
      const rec = residueByPos.get(pos);
      const sub = rec?.substitutions[mut];
      return {
        raw: q,
        wt,
        pos,
        mut,
        foundResidue: rec ?? null,
        wtMatches: rec ? rec.wt === wt : false,
        substitution: sub ?? null,
      };
    }
    const posMatch = q.match(/^([A-Z])?(\d+)$/);
    if (posMatch) {
      const pos = parseInt(posMatch[2], 10);
      const rec = residueByPos.get(pos);
      return {
        raw: q,
        wt: posMatch[1] || rec?.wt || null,
        pos,
        mut: null,
        foundResidue: rec ?? null,
        wtMatches: rec ? (!posMatch[1] || rec.wt === posMatch[1]) : false,
        substitution: null,
      };
    }
    return { raw: q, wt: null, pos: null, mut: null, foundResidue: null, wtMatches: false, substitution: null };
  }, [variantQuery, residueByPos]);

  // Filtered hotspots / variant table rows
  const tableRows = useMemo<VariantRow[]>(() => {
    const q = variantQuery.trim().toUpperCase();
    let rows: VariantRow[] = [];

    if (q) {
      // Search across ALL residues in the saturation matrix if a specific position/variant is queried
      if (parsedVariantFilter?.foundResidue) {
        const rec = parsedVariantFilter.foundResidue;
        const subs = Object.entries(rec.substitutions)
          .filter(([mut]) => !parsedVariantFilter.mut || mut === parsedVariantFilter.mut)
          .map(([mut, info]) => ({
            variant: `${rec.wt}${rec.position}${mut}`,
            position: rec.position,
            wt: rec.wt,
            mut,
            score: info.score,
            classification: info.classification,
            meanScore: rec.meanScore,
          }))
          .sort((a, b) => b.score - a.score);
        rows = subs;
      } else {
        rows = amData.topHotspots
          .filter(
            (h) =>
              h.variant.toUpperCase().includes(q) ||
              String(h.position).includes(q) ||
              h.wt.toUpperCase() === q ||
              h.mut.toUpperCase() === q
          )
          .map((h) => ({
            ...h,
            meanScore: residueByPos.get(h.position)?.meanScore ?? h.score,
          }));
      }
    } else {
      rows = amData.topHotspots.map((h) => ({
        ...h,
        meanScore: residueByPos.get(h.position)?.meanScore ?? h.score,
      }));
    }

    if (tableClassFilter !== 'all') {
      rows = rows.filter((r) => r.classification === tableClassFilter);
    }

    return rows.slice(0, 40);
  }, [variantQuery, parsedVariantFilter, amData.topHotspots, residueByPos, tableClassFilter]);

  // Canvas Layout Constants
  const LEFT_AXIS_W = 42;
  const RIGHT_PAD = 14;
  const TOP_AXIS_H = 44;
  const BOTTOM_PAD = 16;
  const ROW_H = 17;
  const CANVAS_H = TOP_AXIS_H + AMINO_ACIDS.length * ROW_H + BOTTOM_PAD;
  const GRID_W = Math.max(200, canvasWidth - LEFT_AXIS_W - RIGHT_PAD);
  const CELL_W = visibleResidues.length > 0 ? GRID_W / visibleResidues.length : 8;

  // High-DPI Canvas Heatmap Render (60fps smooth on 1,200-AA proteins)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(canvasWidth * dpr);
    canvas.height = Math.round(CANVAS_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear stage
    ctx.clearRect(0, 0, canvasWidth, CANVAS_H);

    const inkPrimary = darkTheme ? '#f5f7fb' : '#0b0d12';
    const inkSecondary = darkTheme ? 'rgba(245,247,251,0.58)' : 'rgba(11,13,18,0.56)';
    const inkMuted = darkTheme ? 'rgba(245,247,251,0.34)' : 'rgba(11,13,18,0.38)';
    const wtBg = darkTheme ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    const wtDot = darkTheme ? 'rgba(245,247,251,0.75)' : 'rgba(11,13,18,0.68)';
    const cellGap = CELL_W >= 9 ? 1 : 0.4;

    // Header label
    ctx.font = '500 9.5px "Geist Mono Variable", ui-monospace, monospace';
    ctx.fillStyle = inkMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEAN', 6, 14);
    ctx.fillText('AA\\POS', 4, 33);

    // Top mean pathogenicity strip + residue position ticks
    const tickInterval = effectiveWindow <= 60 ? 5 : effectiveWindow <= 100 ? 10 : 20;

    for (let col = 0; col < visibleResidues.length; col++) {
      const res = visibleResidues[col];
      const x = LEFT_AXIS_W + col * CELL_W;
      const centerX = x + CELL_W / 2;

      // Mean pathogenicity micro-bar strip (y: 6..20)
      const meanH = Math.max(2, res.meanScore * 14);
      ctx.fillStyle = scoreToHeatmapColor(res.meanScore);
      ctx.fillRect(x + cellGap * 0.5, 20 - meanH, Math.max(1, CELL_W - cellGap), meanH);

      // Residue position tick
      if (col === 0 || res.position % tickInterval === 0 || col === visibleResidues.length - 1) {
        ctx.fillStyle = res.position === selectedResidue ? '#0055ff' : inkMuted;
        ctx.font = '500 9px "Geist Mono Variable", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(res.position), centerX, 27);
      }

      // Wild-type 1-letter sequence when cell width allows crisp text
      if (CELL_W >= 8.2) {
        ctx.fillStyle = res.position === selectedResidue ? '#0055ff' : inkSecondary;
        ctx.font = '600 8.5px "Geist Mono Variable", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(res.wt, centerX, 37);
      }
    }

    // Left Amino Acid Y-axis labels
    ctx.font = '500 10px "Geist Mono Variable", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let row = 0; row < AMINO_ACIDS.length; row++) {
      const aa = AMINO_ACIDS[row];
      const yCenter = TOP_AXIS_H + row * ROW_H + ROW_H / 2;
      const isHoveredRow = hoveredCell?.mut === aa;
      ctx.fillStyle = isHoveredRow ? '#0055ff' : inkSecondary;
      ctx.fillText(aa, LEFT_AXIS_W - 8, yCenter);
    }

    // Heatmap Cells (20 x visibleResidues.length)
    for (let col = 0; col < visibleResidues.length; col++) {
      const res = visibleResidues[col];
      const x = LEFT_AXIS_W + col * CELL_W;
      const w = Math.max(1, CELL_W - cellGap);

      for (let row = 0; row < AMINO_ACIDS.length; row++) {
        const aa = AMINO_ACIDS[row];
        const y = TOP_AXIS_H + row * ROW_H;
        const h = ROW_H - 1.5;

        if (aa === res.wt) {
          ctx.fillStyle = wtBg;
          ctx.fillRect(x, y, w, h);
          // Subtle centered wild-type dot
          ctx.fillStyle = wtDot;
          ctx.beginPath();
          ctx.arc(x + w / 2, y + h / 2, Math.min(2.1, Math.max(1.1, w * 0.2)), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sub = res.substitutions[aa];
          if (sub) {
            ctx.fillStyle = scoreToHeatmapColor(sub.score);
          } else {
            ctx.fillStyle = darkTheme ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.04)';
          }
          ctx.fillRect(x, y, w, h);
        }
      }
    }

    // Selected Residue Column Outline (Synced with 3D Viewer)
    if (selectedResidue !== null) {
      const selCol = visibleResidues.findIndex((r) => r.position === selectedResidue);
      if (selCol >= 0) {
        const sx = LEFT_AXIS_W + selCol * CELL_W;
        ctx.strokeStyle = '#0055ff';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(
          sx - 0.5,
          TOP_AXIS_H - 1,
          Math.max(2, CELL_W - cellGap) + 1,
          AMINO_ACIDS.length * ROW_H + 1
        );

        // If a specific substitution is selected, draw crisp highlight box on that cell
        if (selectedMut) {
          const mRow = AMINO_ACIDS.indexOf(selectedMut as (typeof AMINO_ACIDS)[number]);
          if (mRow >= 0) {
            const my = TOP_AXIS_H + mRow * ROW_H;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(sx + 0.5, my + 0.5, Math.max(2, CELL_W - cellGap) - 1, ROW_H - 2.5);
          }
        }
      }
    }

    // Hovered Cell Crosshair & Crisp Highlight Box
    if (hoveredCell) {
      const hCol = visibleResidues.findIndex((r) => r.position === hoveredCell.position);
      const hRow = AMINO_ACIDS.indexOf(hoveredCell.mut as (typeof AMINO_ACIDS)[number]);
      if (hCol >= 0 && hRow >= 0) {
        const hx = LEFT_AXIS_W + hCol * CELL_W;
        const hy = TOP_AXIS_H + hRow * ROW_H;

        ctx.fillStyle = darkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(0,85,255,0.08)';
        ctx.fillRect(LEFT_AXIS_W, hy, GRID_W, ROW_H - 1.5);
        ctx.fillRect(hx, TOP_AXIS_H, Math.max(2, CELL_W - cellGap), AMINO_ACIDS.length * ROW_H);

        ctx.strokeStyle = inkPrimary;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(hx - 0.5, hy - 0.5, Math.max(2, CELL_W - cellGap) + 1, ROW_H - 0.5);
      }
    }
  }, [
    canvasWidth,
    CANVAS_H,
    GRID_W,
    CELL_W,
    visibleResidues,
    effectiveWindow,
    selectedResidue,
    selectedMut,
    hoveredCell,
    darkTheme,
  ]);

  // Pointer hit-testing on high-DPI canvas
  const getCellFromPointer = (e: React.PointerEvent<HTMLCanvasElement>): HoveredCell | null => {
    const canvas = canvasRef.current;
    if (!canvas || visibleResidues.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (x < LEFT_AXIS_W || x > LEFT_AXIS_W + GRID_W || y < TOP_AXIS_H || y > TOP_AXIS_H + AMINO_ACIDS.length * ROW_H) {
      return null;
    }

    const col = Math.floor((x - LEFT_AXIS_W) / CELL_W);
    const row = Math.floor((y - TOP_AXIS_H) / ROW_H);
    if (col < 0 || col >= visibleResidues.length || row < 0 || row >= AMINO_ACIDS.length) {
      return null;
    }

    const res = visibleResidues[col];
    const aa = AMINO_ACIDS[row];
    const isWildType = aa === res.wt;
    const sub = res.substitutions[aa];

    return {
      position: res.position,
      wt: res.wt,
      mut: aa,
      isWildType,
      score: isWildType ? null : sub?.score ?? null,
      classification: isWildType ? 'wild_type' : sub?.classification ?? (sub ? classifyScore(sub.score) : 'unknown'),
      meanScore: res.meanScore,
      maxScore: res.maxScore,
      pathogenicCount: res.pathogenicCount,
      clientX: e.clientX,
      clientY: e.clientY,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = getCellFromPointer(e);
    setHoveredCell(hit);
  };

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = getCellFromPointer(e);
    if (!hit) return;
    setSelectedResidue(hit.position);
    setSelectedMut(hit.isWildType ? null : hit.mut);
    soundEngine.playTick(700, 0.022);
  };

  // Export complete AlphaMissense saturation matrix to CSV
  const handleExportCsv = async () => {
    const lines: string[] = [
      'uniprot_accession,gene,variant,position,wt,mut,am_pathogenicity,am_class,residue_mean_score',
    ];
    for (const res of amData.residues) {
      for (const aa of AMINO_ACIDS) {
        if (aa === res.wt) continue;
        const sub = res.substitutions[aa];
        if (!sub) continue;
        lines.push(
          `${amData.uniprotAccession},${amData.gene},${res.wt}${res.position}${aa},${res.position},${res.wt},${aa},${sub.score.toFixed(
            4
          )},${sub.classification},${res.meanScore.toFixed(4)}`
        );
      }
    }
    const csvContent = lines.join('\n');
    const filename = `alphamissense_${amData.uniprotAccession}_${amData.gene}.csv`;

    try {
      if (typeof window !== 'undefined' && window.biotechDesktop?.saveFileDialog) {
        await window.biotechDesktop.saveFileDialog(filename, csvContent);
      } else {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
      setCsvExported(true);
      soundEngine.playSuccess();
      setTimeout(() => setCsvExported(false), 1800);
    } catch {
      // Ignore canceled dialog
    }
  };

  const handleAccessionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadAccession(accessionInput);
  };

  const handleVariantLocate = () => {
    if (parsedVariantFilter?.foundResidue) {
      jumpToResidue(parsedVariantFilter.foundResidue.position, parsedVariantFilter.mut);
    } else if (tableRows[0]) {
      jumpToResidue(tableRows[0].position, tableRows[0].mut);
    }
  };

  // Sparkline SVG path for full-protein navigation scrubber
  const sparklineBars = useMemo(() => {
    if (amData.residues.length === 0) return [];
    const maxBins = 160;
    const step = Math.max(1, Math.ceil(amData.residues.length / maxBins));
    const bins: Array<{ startIdx: number; mean: number }> = [];
    for (let i = 0; i < amData.residues.length; i += step) {
      let sum = 0;
      let count = 0;
      for (let j = i; j < Math.min(amData.residues.length, i + step); j++) {
        sum += amData.residues[j].meanScore;
        count++;
      }
      bins.push({ startIdx: i, mean: sum / Math.max(1, count) });
    }
    return bins;
  }, [amData.residues]);

  const selectedResidueData = useMemo(
    () => (selectedResidue !== null ? residueByPos.get(selectedResidue) ?? null : null),
    [selectedResidue, residueByPos]
  );

  const selectedResidueSubstitutions = useMemo(() => {
    if (!selectedResidueData) return [];
    return Object.entries(selectedResidueData.substitutions)
      .map(([mut, info]) => ({ mut, ...info }))
      .sort((a, b) => b.score - a.score);
  }, [selectedResidueData]);

  const totalVariantsSafe = Math.max(1, amData.totalVariants);
  const pathPct = (amData.likelyPathogenicCount / totalVariantsSafe) * 100;
  const ambigPct = (amData.ambiguousCount / totalVariantsSafe) * 100;
  const benignPct = (amData.likelyBenignCount / totalVariantsSafe) * 100;

  const visibleStartPos = visibleResidues[0]?.position ?? 1;
  const visibleEndPos = visibleResidues[visibleResidues.length - 1]?.position ?? totalResidues;

  // Inspector readout values (hover takes precedence over selected cell)
  const inspectorPayload = useMemo(() => {
    if (hoveredCell) {
      return {
        mode: 'Hover' as const,
        variant: hoveredCell.isWildType
          ? `${hoveredCell.wt}${hoveredCell.position} (WT)`
          : `${hoveredCell.wt}${hoveredCell.position}${hoveredCell.mut}`,
        scoreText: hoveredCell.score !== null ? hoveredCell.score.toFixed(3) : 'Wild-type',
        classification: hoveredCell.classification,
        meanScore: hoveredCell.meanScore,
        pathogenicCount: hoveredCell.pathogenicCount,
      };
    }
    if (selectedResidueData) {
      const sub = selectedMut ? selectedResidueData.substitutions[selectedMut] : null;
      return {
        mode: 'Selected' as const,
        variant:
          selectedMut && sub
            ? `${selectedResidueData.wt}${selectedResidueData.position}${selectedMut}`
            : `${selectedResidueData.wt}${selectedResidueData.position} (Residue)`,
        scoreText: sub ? sub.score.toFixed(3) : `${selectedResidueData.meanScore.toFixed(3)} mean`,
        classification: sub ? sub.classification : classifyScore(selectedResidueData.meanScore),
        meanScore: selectedResidueData.meanScore,
        pathogenicCount: selectedResidueData.pathogenicCount,
      };
    }
    return null;
  }, [hoveredCell, selectedResidueData, selectedMut]);

  return (
    <motion.section
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="space-y-6 pb-10"
      aria-label="AlphaMissense Proteome Pathogenicity Workbench"
    >
      {/* Header Section */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-5">
          <span
            aria-hidden="true"
            className="font-mono text-5xl sm:text-6xl font-light tracking-tighter leading-none select-none text-[var(--ink-muted)] opacity-55"
          >
            03
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="baseline-chip">
                <Dna size={12} weight="regular" className="text-[#0055ff]" />
                ALPHAMISSENSE 19xL SATURATION
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 font-mono text-[11px] leading-none ${
                  amData.source === 'live'
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400'
                    : 'border-amber-500/35 bg-amber-500/12 text-amber-400'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    amData.source === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {amData.source === 'live' ? 'AFDB Live CSV + 3D' : 'Preview Snapshot'}
              </span>
              <span className="baseline-chip">
                {amData.uniprotAccession} / {amData.gene}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] leading-[1.15]">
              <span className="text-[var(--ink-secondary)]">Proteome-wide missense saturation, </span>
              <span className="text-[var(--ink-primary)]">3D structural pathogenicity mapping.</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!openApisEnabled && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playTick(580, 0.025);
                onOpenConnections();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[#0055ff]/50 transition-transform active:scale-[0.98]"
            >
              <PlugsConnected size={14} weight="regular" className="text-[#0055ff]" />
              Connect Live AFDB
            </button>
          )}
          <SplitCurtainButton
            label={csvExported ? 'CSV Exported' : 'Export CSV'}
            variant="cobalt"
            icon={csvExported ? <Check size={13} weight="regular" /> : <DownloadSimple size={13} weight="regular" />}
            onClick={handleExportCsv}
            disabled={loading || amData.residues.length === 0}
          />
        </div>
      </div>

      {/* Search Bar: UniProt Accession + Presets + Specific Variant Filter */}
      <LiquidGlassCard padding="md" coreClassName="relative">
        <CornerCrosshairs />
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* UniProt Accession Search */}
            <form onSubmit={handleAccessionSubmit} className="lg:col-span-6 flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="am-accession-input"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  UniProt Accession or Gene Symbol
                </label>
                <div className="relative flex items-center">
                  <MagnifyingGlass
                    size={15}
                    weight="light"
                    className="pointer-events-none absolute left-3 text-[var(--ink-muted)]"
                  />
                  <input
                    id="am-accession-input"
                    type="text"
                    value={accessionInput}
                    onChange={(e) => setAccessionInput(e.target.value)}
                    placeholder="P04637 or TP53, EGFR, BRAF..."
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] py-2.5 pl-9 pr-3 font-mono text-xs uppercase text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#0055ff] focus:outline-none transition-colors"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <SplitCurtainButton
                  type="submit"
                  label={loading ? 'Loading...' : 'Load Matrix'}
                  variant="primary"
                  icon={<Sparkle size={13} weight="regular" />}
                  disabled={loading}
                  className="w-full sm:w-auto justify-center"
                />
              </div>
            </form>

            {/* Specific Variant Search Filter */}
            <div className="lg:col-span-6 space-y-1">
              <label
                htmlFor="am-variant-filter"
                className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]"
              >
                <span>Specific Variant Filter (e.g. R175H, V600E, G12D)</span>
                {parsedVariantFilter?.foundResidue && (
                  <span className="text-[#4d8dff]">
                    Pos {parsedVariantFilter.foundResidue.position} matched
                  </span>
                )}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <FunnelSimple
                    size={15}
                    weight="light"
                    className="pointer-events-none absolute left-3 text-[var(--ink-muted)]"
                  />
                  <input
                    id="am-variant-filter"
                    type="text"
                    value={variantQuery}
                    onChange={(e) => setVariantQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleVariantLocate();
                      }
                    }}
                    placeholder="Filter variant or residue position (R175H, 175, V600E)..."
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] py-2.5 pl-9 pr-8 font-mono text-xs uppercase text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#0055ff] focus:outline-none transition-colors"
                  />
                  {variantQuery && (
                    <button
                      type="button"
                      onClick={() => setVariantQuery('')}
                      aria-label="Clear variant filter"
                      className="absolute right-2.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      <X size={13} weight="regular" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleVariantLocate}
                  disabled={!variantQuery.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-3 py-2.5 font-mono text-xs text-[var(--ink-primary)] hover:border-[#0055ff] disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap transition-transform active:scale-[0.98]"
                >
                  <Target size={14} weight="regular" className="text-[#0055ff]" />
                  Focus
                </button>
              </div>
            </div>
          </div>

          {/* Quick-Select Human Proteome Presets */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mr-1">
              Quick Presets:
            </span>
            {PROTEIN_PRESETS.map((preset) => {
              const isActive = activeAccession.toUpperCase() === preset.accession;
              return (
                <button
                  key={preset.accession}
                  type="button"
                  onClick={() => {
                    setVariantQuery('');
                    loadAccession(preset.accession);
                  }}
                  className={`inline-flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5 font-mono text-[11px] transition-transform active:scale-[0.98] ${
                    isActive
                      ? 'border-[#0055ff] bg-[#0055ff]/14 text-[var(--ink-primary)]'
                      : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{preset.accession}</span>
                  <span className="text-[#4d8dff]">{preset.gene}</span>
                </button>
              );
            })}
            <span className="ml-auto hidden xl:inline font-mono text-[11px] text-[var(--ink-muted)] truncate max-w-[320px]">
              {amData.proteinName} ({amData.length} AA)
            </span>
          </div>

          {/* Matched Specific Variant Instant Readout */}
          <AnimatePresence>
            {parsedVariantFilter?.substitution && parsedVariantFilter.foundResidue && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0055ff]/40 bg-[#0055ff]/10 px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {parsedVariantFilter.foundResidue.wt}
                    {parsedVariantFilter.foundResidue.position}
                    {parsedVariantFilter.mut}
                  </span>
                  <span className="text-[var(--ink-secondary)]">
                    Score:{' '}
                    <strong className="text-[var(--ink-primary)] tabular-nums">
                      {parsedVariantFilter.substitution.score.toFixed(4)}
                    </strong>
                  </span>
                  <span
                    className={`rounded-[6px] border px-2 py-0.5 text-[10.5px] ${classBadgeTone(
                      parsedVariantFilter.substitution.classification
                    )}`}
                  >
                    {parsedVariantFilter.substitution.classification}
                  </span>
                  {!parsedVariantFilter.wtMatches && (
                    <span className="text-[11px] text-amber-400">
                      Note: Sequence WT at pos {parsedVariantFilter.pos} is {parsedVariantFilter.foundResidue.wt}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    jumpToResidue(parsedVariantFilter.foundResidue!.position, parsedVariantFilter.mut)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055ff] px-2.5 py-1 font-mono text-[11px] text-white active:scale-[0.98]"
                >
                  <Crosshair size={13} weight="regular" />
                  Jump Heatmap &amp; 3D
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error Notice */}
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
              <WarningCircle size={15} weight="regular" className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </LiquidGlassCard>

      {/* Top KPI Strip */}
      <LiquidGlassCard padding="none" coreClassName="relative">
        <CornerCrosshairs />
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--hairline)]">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 sm:p-5 space-y-2.5 animate-pulse">
                <div className="h-3 w-28 rounded bg-[var(--hairline-strong)]" />
                <div className="h-7 w-24 rounded bg-[var(--hairline)]" />
                <div className="h-1.5 w-full rounded bg-[var(--hairline)]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--hairline)]">
            {/* Total Substitutions */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Total Substitutions
                </span>
                <span className="baseline-chip">{amData.length} AA</span>
              </div>
              <div className="font-editorial text-3xl sm:text-4xl leading-none tracking-tight text-[var(--ink-primary)] tabular-nums">
                {amData.totalVariants.toLocaleString('en-US')}
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--hairline)]">
                <div style={{ width: `${pathPct}%`, backgroundColor: '#ef4444' }} />
                <div style={{ width: `${ambigPct}%`, backgroundColor: '#94a3b8' }} />
                <div style={{ width: `${benignPct}%`, backgroundColor: '#2563eb' }} />
              </div>
            </div>

            {/* Likely Pathogenic */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Likely Pathogenic
                </span>
                <span className="font-mono text-[10.5px] text-[#f87171]">&gt;= 0.564</span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl sm:text-3xl font-light tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {amData.likelyPathogenicCount.toLocaleString('en-US')}
                </span>
                <span className="font-mono text-xs text-[#f87171] tabular-nums">
                  {pathPct.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hairline)]">
                <div className="h-full rounded-full bg-[#ef4444]" style={{ width: `${pathPct}%` }} />
              </div>
            </div>

            {/* Ambiguous */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Ambiguous
                </span>
                <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">0.34 - 0.564</span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl sm:text-3xl font-light tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {amData.ambiguousCount.toLocaleString('en-US')}
                </span>
                <span className="font-mono text-xs text-[var(--ink-secondary)] tabular-nums">
                  {ambigPct.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hairline)]">
                <div className="h-full rounded-full bg-[#94a3b8]" style={{ width: `${ambigPct}%` }} />
              </div>
            </div>

            {/* Likely Benign */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Likely Benign
                </span>
                <span className="font-mono text-[10.5px] text-[#60a5fa]">&lt; 0.34</span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl sm:text-3xl font-light tracking-tight text-[var(--ink-primary)] tabular-nums">
                  {amData.likelyBenignCount.toLocaleString('en-US')}
                </span>
                <span className="font-mono text-xs text-[#60a5fa] tabular-nums">
                  {benignPct.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hairline)]">
                <div className="h-full rounded-full bg-[#2563eb]" style={{ width: `${benignPct}%` }} />
              </div>
            </div>
          </div>
        )}
      </LiquidGlassCard>

      {/* Main Split Workspace: Interactive Canvas Heatmap (Left 7 cols) + Synced 3D Structure (Right 5 cols) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT: 20 AA x Residue Window Interactive Canvas Heatmap */}
        <LiquidGlassCard padding="md" className="xl:col-span-7" coreClassName="relative space-y-4">
          <CornerCrosshairs />

          {/* Heatmap Header & Zoom Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">03.1</span>
                <SlidersHorizontal size={15} weight="regular" className="text-[#0055ff]" />
                <h2 className="text-sm sm:text-base font-medium tracking-tight text-[var(--ink-primary)]">
                  20 AA x Residue Saturation Heatmap
                </h2>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Hover any substitution cell to inspect pathogenicity; click to highlight residue in the synced 3D protein viewer.
              </p>
            </div>

            {/* Zoom Window Width Selector */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10.5px] uppercase text-[var(--ink-muted)]">Window:</span>
              <div
                role="group"
                aria-label="Heatmap residue window size"
                className="inline-flex rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] p-0.5"
              >
                {WINDOW_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(600, 0.02);
                      setWindowSize(sz);
                    }}
                    className={`rounded-[9px] px-2.5 py-1 font-mono text-[11px] whitespace-nowrap transition-colors active:scale-[0.98] ${
                      windowSize === sz
                        ? 'bg-[#0055ff] text-white'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {sz} AA
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Glass Cell Inspector Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] px-3.5 py-2.5 min-h-[44px]">
            {inspectorPayload ? (
              <>
                <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
                  <span className="baseline-chip">{inspectorPayload.mode}</span>
                  <span className="text-[var(--ink-primary)] font-semibold">
                    Variant: {inspectorPayload.variant}
                  </span>
                  <span className="text-[var(--hairline-strong)]">|</span>
                  <span className="text-[var(--ink-secondary)]">
                    Score:{' '}
                    <strong className="text-[var(--ink-primary)] tabular-nums">
                      {inspectorPayload.scoreText}
                    </strong>
                  </span>
                  <span className="text-[var(--hairline-strong)]">|</span>
                  <span
                    className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[10.5px] ${classBadgeTone(
                      inspectorPayload.classification
                    )}`}
                  >
                    Class: {inspectorPayload.classification}
                  </span>
                </div>
                <div className="font-mono text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                  Mean {inspectorPayload.meanScore.toFixed(3)} / Pathogenic {inspectorPayload.pathogenicCount}/19
                </div>
              </>
            ) : (
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                Move pointer across matrix cells to inspect individual substitutions.
              </span>
            )}
          </div>

          {/* Full-Protein Pathogenicity Sparkline Scrubber + Window Range Slider */}
          <div className="space-y-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] p-3">
            <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--ink-secondary)]">
              <span className="tabular-nums">
                Showing residues <strong className="text-[var(--ink-primary)]">{visibleStartPos} - {visibleEndPos}</strong> of {totalResidues}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick(540, 0.018);
                    setWindowStartIdx((s) => Math.max(0, s - Math.round(effectiveWindow * 0.5)));
                  }}
                  disabled={clampedStartIdx === 0}
                  aria-label="Pan window left"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--hairline-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-35 active:scale-[0.95]"
                >
                  <CaretLeft size={12} weight="regular" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick(540, 0.018);
                    setWindowStartIdx((s) => Math.min(maxWindowStart, s + Math.round(effectiveWindow * 0.5)));
                  }}
                  disabled={clampedStartIdx >= maxWindowStart}
                  aria-label="Pan window right"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--hairline-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-35 active:scale-[0.95]"
                >
                  <CaretRight size={12} weight="regular" />
                </button>
              </div>
            </div>

            {/* Clickable Full-Protein Mean Pathogenicity Overview Bar */}
            <div
              role="presentation"
              onClick={(e) => {
                if (totalResidues <= effectiveWindow) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                const targetCenter = Math.round(frac * totalResidues);
                const nextStart = Math.max(
                  0,
                  Math.min(maxWindowStart, targetCenter - Math.floor(effectiveWindow / 2))
                );
                setWindowStartIdx(nextStart);
                soundEngine.playTick(620, 0.018);
              }}
              className="relative h-7 w-full cursor-pointer rounded-lg overflow-hidden border border-[var(--hairline)] bg-[var(--surface-canvas)]/50"
              title="Click anywhere along sequence to jump heatmap window"
            >
              <div className="absolute inset-0 flex items-end gap-px px-0.5 py-0.5">
                {sparklineBars.map((b, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t-[1px]"
                    style={{
                      height: `${Math.max(12, Math.round(b.mean * 100))}%`,
                      backgroundColor: scoreToHeatmapColor(b.mean),
                      opacity: 0.78,
                    }}
                  />
                ))}
              </div>
              {/* Active Viewport Window Indicator */}
              {totalResidues > 0 && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 border-x-2 border-[#0055ff] bg-[#0055ff]/18"
                  style={{
                    left: `${(clampedStartIdx / totalResidues) * 100}%`,
                    width: `${Math.max(4, (effectiveWindow / totalResidues) * 100)}%`,
                  }}
                />
              )}
            </div>

            {maxWindowStart > 0 && (
              <input
                type="range"
                min={0}
                max={maxWindowStart}
                value={clampedStartIdx}
                onChange={(e) => setWindowStartIdx(Number(e.target.value))}
                aria-label="Slide residue window position"
                className="w-full accent-[#0055ff] cursor-pointer h-1.5"
              />
            )}
          </div>

          {/* High-DPI Canvas Container */}
          <div
            ref={canvasHostRef}
            className="relative w-full rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-2 overflow-hidden"
          >
            {loading ? (
              <div
                style={{ height: `${CANVAS_H}px` }}
                className="flex items-center justify-center font-mono text-xs text-[var(--ink-secondary)] animate-pulse"
              >
                Streaming 19xL AlphaMissense saturation matrix...
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                style={{ width: `${canvasWidth}px`, height: `${CANVAS_H}px` }}
                onPointerMove={handleCanvasPointerMove}
                onPointerLeave={() => setHoveredCell(null)}
                onClick={handleCanvasClick}
                className="block cursor-crosshair select-none"
                aria-label={`AlphaMissense saturation heatmap for ${amData.gene}`}
              />
            )}
          </div>

          {/* Color Scale Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-[var(--ink-secondary)]">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#2563eb]" />
                Benign (&lt;0.34)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#94a3b8]" />
                Ambiguous (0.34-0.564)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#ef4444]" />
                Pathogenic (&gt;=0.564)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-[3px] border border-[var(--hairline-strong)]">
                  <span className="h-1 w-1 rounded-full bg-[var(--ink-primary)]" />
                </span>
                Wild-type
              </span>
            </div>
            <span className="text-[var(--ink-muted)]">Click cell to lock residue in 3D</span>
          </div>
        </LiquidGlassCard>

        {/* RIGHT: Synced 3D Structural Pathogenicity Panel */}
        <LiquidGlassCard padding="md" className="xl:col-span-5" coreClassName="relative flex flex-col justify-between gap-4">
          <CornerCrosshairs />

          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">03.2</span>
                  <Cube size={15} weight="regular" className="text-[#0055ff]" />
                  <h2 className="text-sm sm:text-base font-medium tracking-tight text-[var(--ink-primary)]">
                    Synced 3D Structural Pathogenicity
                  </h2>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Mean AlphaMissense scores painted directly onto AlphaFold 2 backbone ({af2Data.entryId}).
                </p>
              </div>
              {selectedResidue !== null && (
                <span className="baseline-chip text-[#4d8dff] border-[#0055ff]/40">
                  Res {selectedResidueData?.wt || ''}
                  {selectedResidue}
                </span>
              )}
            </div>

            <Mol3DViewer
              data={af2Data.pdbText}
              format="pdb"
              colorMode="alphamissense"
              residueScores={residueScoresMap}
              highlightResidue={selectedResidue}
              onResidueClick={handle3DResidueClick}
              darkTheme={darkTheme}
              height={415}
            />
          </div>

          {/* Selected Residue 19-Substitution Breakdown Strip */}
          {selectedResidueData && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    Residue {AA_THREE_LETTER[selectedResidueData.wt] || selectedResidueData.wt}{' '}
                    {selectedResidueData.position}
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    Mean {selectedResidueData.meanScore.toFixed(3)}
                  </span>
                </div>
                <span className="font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                  {selectedResidueData.pathogenicCount}/19 likely pathogenic
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                <div
                  title={`Wild-type: ${selectedResidueData.wt}${selectedResidueData.position}`}
                  className="flex flex-col items-center justify-center rounded-md py-1 font-mono text-[10px] border border-[var(--hairline-strong)] bg-[var(--surface-canvas)]/60 text-[var(--ink-primary)]"
                >
                  <span className="font-semibold leading-none">{selectedResidueData.wt}</span>
                  <span className="text-[8.5px] text-[var(--ink-muted)] leading-tight mt-0.5">WT</span>
                </div>
                {selectedResidueSubstitutions.map((sub) => {
                  const isPicked = selectedMut === sub.mut;
                  return (
                    <button
                      key={sub.mut}
                      type="button"
                      onClick={() => {
                        setSelectedMut(sub.mut);
                        soundEngine.playTick(660, 0.018);
                      }}
                      title={`${selectedResidueData.wt}${selectedResidueData.position}${sub.mut}: ${sub.score.toFixed(3)} (${sub.classification})`}
                      className={`flex flex-col items-center justify-center rounded-md py-1 font-mono text-[10px] transition-transform active:scale-[0.95] ${
                        isPicked ? 'ring-2 ring-[#0055ff] ring-offset-1 ring-offset-[var(--surface-canvas)]' : ''
                      }`}
                      style={{
                        backgroundColor: scoreToHeatmapColor(sub.score),
                        color: '#ffffff',
                      }}
                    >
                      <span className="font-semibold leading-none">{sub.mut}</span>
                      <span className="text-[8.5px] opacity-90 leading-tight mt-0.5 tabular-nums">
                        {sub.score.toFixed(2).replace('0.', '.')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </LiquidGlassCard>
      </div>

      {/* Top Pathogenic Hotspots Table */}
      <LiquidGlassCard padding="md" coreClassName="relative space-y-4">
        <CornerCrosshairs />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">03.3</span>
              <TableIcon size={15} weight="regular" className="text-[#0055ff]" />
              <h2 className="text-sm sm:text-base font-medium tracking-tight text-[var(--ink-primary)]">
                Top Pathogenic Hotspots &amp; Variant Catalog
              </h2>
              <span className="baseline-chip">{tableRows.length} rows</span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Click any missense hotspot to center the saturation heatmap window and spotlight its side-chain coordinate in 3D.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'likely_pathogenic', label: 'Pathogenic' },
                { id: 'ambiguous', label: 'Ambiguous' },
                { id: 'likely_benign', label: 'Benign' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundEngine.playTick(580, 0.018);
                  setTableClassFilter(opt.id);
                }}
                className={`rounded-[7px] border px-2.5 py-1 font-mono text-[11px] transition-colors active:scale-[0.98] ${
                  tableClassFilter === opt.id
                    ? 'border-[#0055ff] bg-[#0055ff]/14 text-[var(--ink-primary)]'
                    : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="baseline-dashed-rule" />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--hairline-strong)] font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 pr-3 font-medium">No.</th>
                <th className="py-2.5 px-3 font-medium">Variant</th>
                <th className="py-2.5 px-3 font-medium">Substitution</th>
                <th className="py-2.5 px-3 font-medium">AM Score</th>
                <th className="py-2.5 px-3 font-medium">Residue Mean</th>
                <th className="py-2.5 px-3 font-medium">Classification</th>
                <th className="py-2.5 pl-3 text-right font-medium">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)] text-xs">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center font-mono text-xs text-[var(--ink-muted)]">
                    No variants match &quot;{variantQuery}&quot; under the active classification filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((row, idx) => {
                  const isSelected = selectedResidue === row.position && (!selectedMut || selectedMut === row.mut);
                  return (
                    <tr
                      key={`${row.variant}-${idx}`}
                      onClick={() => jumpToResidue(row.position, row.mut)}
                      className={`group cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#0055ff]/10'
                          : 'hover:bg-[var(--surface-glass-pill)]'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--ink-primary)]">
                        {row.variant}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                        {AA_THREE_LETTER[row.wt] || row.wt} {row.position} -&gt;{' '}
                        {AA_THREE_LETTER[row.mut] || row.mut}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums w-12">
                            {row.score.toFixed(4)}
                          </span>
                          <div className="hidden sm:block h-1.5 w-24 overflow-hidden rounded-full bg-[var(--hairline)]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.round(row.score * 100)}%`,
                                backgroundColor: scoreToHeatmapColor(row.score),
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                        {row.meanScore.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] ${classBadgeTone(
                            row.classification
                          )}`}
                        >
                          {row.classification}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-2 py-1 font-mono text-[10.5px] text-[var(--ink-secondary)] group-hover:border-[#0055ff] group-hover:text-[var(--ink-primary)] transition-colors">
                          <Crosshair size={12} weight="regular" className="text-[#0055ff]" />
                          Focus 3D
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </LiquidGlassCard>
    </motion.section>
  );
}

export default AlphaMissenseModule;
