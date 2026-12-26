import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  ChartBar,
  Check,
  Copy,
  Crosshair,
  Dna,
  Eye,
  GitBranch,
  Info,
  Lightning,
  MagnifyingGlass,
  PlugsConnected,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  WarningCircle,
  Waveform,
} from '@phosphor-icons/react';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { analyzeAlphaGenome } from '../lib/apiClient';
import { PREVIEW_ALPHAGENOME } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaGenomeResult, AlphaGenomeTrackPoint } from '../lib/types';

export interface AlphaGenomeModuleProps {
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

type ExtendedAlphaGenomeResult = AlphaGenomeResult & {
  consequence?: string;
  sdkNote?: string;
};

interface VariantPreset {
  variant: string;
  gene: string;
  label: string;
  note: string;
  defaultAviPhred: number;
  defaultConsequence: string;
  defaultTopModality: string;
}

const VARIANT_PRESETS: VariantPreset[] = [
  {
    variant: 'chr17:7675088:C>T',
    gene: 'TP53',
    label: 'TP53 R175H',
    note: 'DNA-binding core / cryptic splice',
    defaultAviPhred: 31.6,
    defaultConsequence: 'missense_variant',
    defaultTopModality: 'AlphaMissense',
  },
  {
    variant: 'chr7:140753336:A>T',
    gene: 'BRAF',
    label: 'BRAF V600E',
    note: 'Kinase activation loop',
    defaultAviPhred: 34.2,
    defaultConsequence: 'missense_variant',
    defaultTopModality: 'AlphaMissense',
  },
  {
    variant: 'chr9:128225994:G>A',
    gene: 'ABL1',
    label: 'ABL1 Splice',
    note: 'Intron-exon regulatory junction',
    defaultAviPhred: 28.9,
    defaultConsequence: 'splice_region_variant',
    defaultTopModality: 'Splice Site Usage',
  },
  {
    variant: 'chr11:5227002:T>A',
    gene: 'HBB',
    label: 'HBB E6V',
    note: 'Exon 1 coding + chromatin locus',
    defaultAviPhred: 25.4,
    defaultConsequence: 'missense_variant',
    defaultTopModality: 'RNA-seq Expression',
  },
];

const BIOSAMPLE_OPTIONS = [
  { curie: 'UBERON:0000178_CL:0001054', label: 'UBERON:0000178_CL:0001054 Monocyte', tissue: 'Monocyte (Blood)' },
  { curie: 'UBERON:0002048', label: 'UBERON:0002048 Lung', tissue: 'Lung' },
  { curie: 'UBERON:0000955', label: 'UBERON:0000955 Brain', tissue: 'Brain' },
  { curie: 'UBERON:0002107', label: 'UBERON:0002107 Liver', tissue: 'Liver' },
];

const MODALITY_DESCRIPTIONS: Record<string, string> = {
  AlphaMissense: 'Structural and evolutionary amino-acid pathogenicity impact',
  'Splice Site Usage': 'Donor/acceptor usage shift across canonical and cryptic sites',
  'RNA-seq Expression': 'Steady-state transcript abundance perturbation (co-evaluated with splicing)',
  'ATAC-seq Chromatin': 'Local open chromatin accessibility remodeling around variant locus',
  'ChIP-TF Binding': 'Transcription factor motif affinity and occupancy perturbation',
  'DNase Accessibility': 'DNase I hypersensitive regulatory element footprint shift',
  'CAGE TSS Activity': 'Cap Analysis Gene Expression transcription start site initiation shift',
  '3D Contact Maps': 'Micro-C / Hi-C chromatin loop and TAD contact frequency delta',
};

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

const VARIANT_REGEX = /^(chr[0-9XYM]+):(\d+):([ACGT]+)>([ACGT]+)$/i;

function getAviTier(phred: number): { label: string; badgeClass: string; emphasis: 'critical' | 'high' | 'moderate' | 'low' } {
  if (phred >= 40) {
    return {
      label: 'Top 0.01%',
      badgeClass: 'bg-[#ef4444]/15 text-[#f87171] border-[#ef4444]/35',
      emphasis: 'critical',
    };
  }
  if (phred >= 30) {
    return {
      label: 'Top 0.1%',
      badgeClass: 'bg-[#0055ff]/18 text-[#4d8dff] border-[#0055ff]/40',
      emphasis: 'high',
    };
  }
  if (phred >= 20) {
    return {
      label: 'Top 1%',
      badgeClass: 'bg-[#0055ff]/12 text-[#3b82f6] border-[#0055ff]/30',
      emphasis: 'moderate',
    };
  }
  if (phred >= 15) {
    return {
      label: 'Top 3.16%',
      badgeClass: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
      emphasis: 'moderate',
    };
  }
  return {
    label: 'Background',
    badgeClass: 'bg-slate-500/12 text-[var(--ink-secondary)] border-[var(--hairline-strong)]',
    emphasis: 'low',
  };
}

function formatConsequence(raw?: string): string {
  if (!raw) return 'Missense / regulatory';
  return raw
    .split('_')
    .map((part) => (part.length ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

function formatCoord(pos: number): string {
  return pos.toLocaleString('en-US');
}

function buildPreviewForVariant(variantInput: string, geneInput: string, biosample: string): ExtendedAlphaGenomeResult {
  const m = variantInput.trim().match(VARIANT_REGEX);
  const chrom = m ? m[1] : PREVIEW_ALPHAGENOME.chromosome;
  const pos = m ? parseInt(m[2], 10) : PREVIEW_ALPHAGENOME.position;
  const ref = m ? m[3].toUpperCase() : PREVIEW_ALPHAGENOME.ref;
  const alt = m ? m[4].toUpperCase() : PREVIEW_ALPHAGENOME.alt;
  const gene = (geneInput || PREVIEW_ALPHAGENOME.gene).trim().toUpperCase();

  if (variantInput.trim().toLowerCase() === PREVIEW_ALPHAGENOME.variant.toLowerCase() && gene === PREVIEW_ALPHAGENOME.gene) {
    return {
      ...PREVIEW_ALPHAGENOME,
      biosample,
      consequence: 'missense_variant',
    };
  }

  const preset = VARIANT_PRESETS.find((p) => p.gene === gene || p.variant.toLowerCase() === variantInput.trim().toLowerCase());
  const points = 88;
  const span = 1200;
  const seed = ((pos % 997) + biosample.length * 13) / 997;

  const rnaSeq: AlphaGenomeTrackPoint[] = [];
  const atacSeq: AlphaGenomeTrackPoint[] = [];
  const dnaseSeq: AlphaGenomeTrackPoint[] = [];
  const spliceUsage: AlphaGenomeTrackPoint[] = [];

  for (let i = 0; i < points; i++) {
    const p = Math.round(pos - span / 2 + (i / (points - 1)) * span);
    const d = Math.abs(p - pos) / 135;
    const peak = Math.exp(-d * d);
    const flank = Math.exp(-Math.pow((p - (pos - 260)) / 165, 2));
    const rRef = 0.22 + 0.56 * peak + 0.2 * flank + 0.04 * Math.sin(i * 0.4 + seed * 5);
    const rAlt = Math.max(0.05, rRef - (0.36 - (seed % 0.12)) * peak + 0.04 * Math.cos(i * 0.35));
    const aRef = 0.14 + 0.7 * peak + 0.14 * Math.exp(-Math.pow((p - (pos + 240)) / 120, 2));
    const aAlt = Math.max(0.04, aRef - 0.39 * peak);
    const dRef = 0.11 + 0.62 * peak + 0.12 * flank;
    const dAlt = Math.max(0.03, dRef - 0.29 * peak);
    const sRef = 0.05 + 0.8 * Math.exp(-Math.pow((p - (pos - 38)) / 44, 2));
    const sAlt =
      0.05 +
      0.3 * Math.exp(-Math.pow((p - (pos - 38)) / 44, 2)) +
      0.58 * Math.exp(-Math.pow((p - (pos + 42)) / 40, 2));

    rnaSeq.push({ pos: p, ref: Number(rRef.toFixed(3)), alt: Number(rAlt.toFixed(3)) });
    atacSeq.push({ pos: p, ref: Number(aRef.toFixed(3)), alt: Number(aAlt.toFixed(3)) });
    dnaseSeq.push({ pos: p, ref: Number(dRef.toFixed(3)), alt: Number(dAlt.toFixed(3)) });
    spliceUsage.push({ pos: p, ref: Number(sRef.toFixed(3)), alt: Number(sAlt.toFixed(3)) });
  }

  const aviPhred = preset?.defaultAviPhred ?? 26.8;
  const consequence = preset?.defaultConsequence ?? 'missense_variant';
  const topModality = preset?.defaultTopModality ?? 'AlphaMissense';
  const canonicalVariant = `${chrom}:${pos}:${ref}>${alt}`;

  const modalities: AlphaGenomeResult['modalities'] = [
    { name: 'AlphaMissense', score: consequence.includes('missense') ? 0.94 : 0.46, direction: 'unsigned' },
    { name: 'Splice Site Usage', score: consequence.includes('splice') ? 0.91 : 0.68, direction: 'unsigned' },
    { name: 'RNA-seq Expression', score: -0.56, direction: 'down' },
    { name: 'ATAC-seq Chromatin', score: -0.45, direction: 'down' },
    { name: 'ChIP-TF Binding', score: -0.39, direction: 'down' },
    { name: 'DNase Accessibility', score: -0.33, direction: 'down' },
    { name: 'CAGE TSS Activity', score: -0.22, direction: 'down' },
    { name: '3D Contact Maps', score: 0.18, direction: 'unsigned' },
  ];
  modalities.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));

  return {
    variant: canonicalVariant,
    gene,
    chromosome: chrom,
    position: pos,
    ref,
    alt,
    transcriptId: gene === 'BRAF' ? 'ENST00000646891.2' : gene === 'ABL1' ? 'ENST00000318560.6' : gene === 'HBB' ? 'ENST00000335295.4' : 'ENST00000269305.9',
    biosample,
    consequence,
    aviPhred,
    aviRaw: Number((aviPhred / 45).toFixed(3)),
    topPercentile: Number((Math.pow(10, -aviPhred / 10) * 100).toFixed(4)),
    topModality,
    atlasUrl: `https://deepmind.google.com/science/alphagenome/atlas?variant=${encodeURIComponent(canonicalVariant)}`,
    exons: [
      { number: 3, start: pos - 520, end: pos - 300, overlapsVariant: false },
      { number: 4, start: pos - 82, end: pos + 118, overlapsVariant: true },
      { number: 5, start: pos + 295, end: pos + 495, overlapsVariant: false },
    ],
    modalities,
    tracks: { rnaSeq, atacSeq, dnaseSeq, spliceUsage },
    spliceJunctions: [
      { donor: pos - 300, acceptor: pos - 82, refUsage: 0.92, altUsage: 0.43, label: 'Canonical Intron' },
      { donor: pos - 300, acceptor: pos + 42, refUsage: 0.04, altUsage: 0.49, label: 'Cryptic Acceptor' },
      { donor: pos - 300, acceptor: pos + 295, refUsage: 0.04, altUsage: 0.08, label: 'Exon Skipping' },
    ],
    source: 'preview',
  };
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

interface TrackMeta {
  key: keyof AlphaGenomeResult['tracks'];
  title: string;
  subtitle: string;
  unit: string;
  refColor: string;
  altColor: string;
  badge?: string;
}

const TRACK_CONFIGS: TrackMeta[] = [
  {
    key: 'rnaSeq',
    title: 'RNA-seq Expression',
    subtitle: 'Co-plotted with splicing per AlphaGenome interpretation protocol',
    unit: 'TPM norm',
    refColor: '#38bdf8',
    altColor: '#0055ff',
    badge: 'Co-evaluated w/ Splicing',
  },
  {
    key: 'atacSeq',
    title: 'ATAC-seq Chromatin Accessibility',
    subtitle: 'Transposase-accessible cis-regulatory chromatin signal',
    unit: 'Signal norm',
    refColor: '#64748b',
    altColor: '#0055ff',
  },
  {
    key: 'dnaseSeq',
    title: 'DNase-seq Hypersensitivity',
    subtitle: 'DNase I cleavage footprint across regulatory elements',
    unit: 'Signal norm',
    refColor: '#38bdf8',
    altColor: '#0055ff',
  },
  {
    key: 'spliceUsage',
    title: 'Splice Site Usage',
    subtitle: 'Predicted donor/acceptor inclusion probability shift',
    unit: 'PSI prob',
    refColor: '#64748b',
    altColor: '#0055ff',
  },
];

export function AlphaGenomeModule({
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: AlphaGenomeModuleProps) {
  const prefersReducedMotion = useReducedMotion();

  const [variantInput, setVariantInput] = useState<string>('chr17:7675088:C>T');
  const [geneInput, setGeneInput] = useState<string>('TP53');
  const [biosample, setBiosample] = useState<string>(BIOSAMPLE_OPTIONS[0].curie);

  const [result, setResult] = useState<ExtendedAlphaGenomeResult>(() => ({
    ...PREVIEW_ALPHAGENOME,
    consequence: 'missense_variant',
  }));
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Interactive browser states
  const [viewMode, setViewMode] = useState<'overlay' | 'delta'>('overlay');
  const [showDeltaRibbon, setShowDeltaRibbon] = useState<boolean>(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [activeJunctionIdx, setActiveJunctionIdx] = useState<number | null>(null);
  const [hoveredModality, setHoveredModality] = useState<string | null>(null);
  const [copiedVariant, setCopiedVariant] = useState<boolean>(false);

  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  const runAnalysis = useCallback(
    async (nextVariant: string, nextGene: string, nextBiosample: string) => {
      const cleanedVariant = nextVariant.trim();
      const cleanedGene = nextGene.trim().toUpperCase() || 'TP53';

      if (!VARIANT_REGEX.test(cleanedVariant)) {
        setErrorMsg('Enter a valid GRCh38 variant in chr:pos:ref>alt format (for example, chr17:7675088:C>T).');
        return;
      }

      setErrorMsg(null);
      setLoading(true);
      soundEngine.playTick(620, 0.025);

      try {
        if (!openApisEnabled) {
          const previewRes = buildPreviewForVariant(cleanedVariant, cleanedGene, nextBiosample);
          setResult(previewRes);
        } else {
          const live = (await analyzeAlphaGenome(
            { variant: cleanedVariant, gene: cleanedGene, biosample: nextBiosample },
            false
          )) as ExtendedAlphaGenomeResult;

          if (live.source === 'preview' && cleanedVariant.toLowerCase() !== PREVIEW_ALPHAGENOME.variant.toLowerCase()) {
            setResult(buildPreviewForVariant(cleanedVariant, cleanedGene, nextBiosample));
          } else {
            setResult({
              ...live,
              consequence: live.consequence || (live.topModality.toLowerCase().includes('splice') ? 'splice_region_variant' : 'missense_variant'),
            });
          }
        }
        setHoverIndex(null);
        setActiveJunctionIdx(null);
        soundEngine.playSuccess();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to complete AlphaGenome analysis.');
      } finally {
        setLoading(false);
      }
    },
    [openApisEnabled]
  );

  // Sync live data when Open APIs toggle or initial mount
  useEffect(() => {
    runAnalysis(variantInput, geneInput, biosample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openApisEnabled]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAnalysis(variantInput, geneInput, biosample);
  };

  const handlePresetClick = (preset: VariantPreset) => {
    setVariantInput(preset.variant);
    setGeneInput(preset.gene);
    runAnalysis(preset.variant, preset.gene, biosample);
  };

  const handleBiosampleChange = (nextCurie: string) => {
    setBiosample(nextCurie);
    runAnalysis(variantInput, geneInput, nextCurie);
  };

  const handleOpenAtlas = (e: React.MouseEvent<HTMLAnchorElement>) => {
    soundEngine.playTick(700, 0.025);
    if (typeof window !== 'undefined' && window.biotechDesktop?.openExternal) {
      e.preventDefault();
      window.biotechDesktop.openExternal(result.atlasUrl).catch(() => {
        window.open(result.atlasUrl, '_blank', 'noopener,noreferrer');
      });
    }
  };

  const handleCopyVariant = () => {
    navigator.clipboard?.writeText(result.variant).catch(() => {});
    setCopiedVariant(true);
    soundEngine.playTick(740, 0.02);
    setTimeout(() => setCopiedVariant(false), 1600);
  };

  // Compute unified genomic domain from signal tracks
  const domain = useMemo(() => {
    const pts = result.tracks.rnaSeq;
    if (!pts || pts.length === 0) {
      return { minPos: result.position - 600, maxPos: result.position + 600, span: 1200, count: 0 };
    }
    const minPos = pts[0].pos;
    const maxPos = pts[pts.length - 1].pos;
    return { minPos, maxPos, span: Math.max(1, maxPos - minPos), count: pts.length };
  }, [result]);

  // SVG Coordinate System
  const SVG_W = 1040;
  const PAD_L = 176;
  const PAD_R = 46;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const RULER_H = 34;
  const TRACK_H = 88;
  const TRACK_GAP = 14;
  const SASHIMI_H = 126;
  const GENE_H = 74;

  const tracksTop = RULER_H + 8;
  const sashimiTop = tracksTop + TRACK_CONFIGS.length * (TRACK_H + TRACK_GAP) + 10;
  const geneTop = sashimiTop + SASHIMI_H + 14;
  const SVG_H = geneTop + GENE_H + 18;

  const posToX = useCallback(
    (p: number) => {
      const clamped = Math.max(domain.minPos, Math.min(domain.maxPos, p));
      return PAD_L + ((clamped - domain.minPos) / domain.span) * PLOT_W;
    },
    [domain, PLOT_W]
  );

  const variantX = posToX(result.position);

  // Track geometry calculations
  const trackPaths = useMemo(() => {
    return TRACK_CONFIGS.map((cfg) => {
      const pts = result.tracks[cfg.key] || [];
      if (pts.length === 0) {
        return {
          cfg,
          pts,
          maxVal: 1,
          maxAbsDelta: 0.5,
          peakDelta: 0,
          refLine: '',
          altLine: '',
          refArea: '',
          deltaLine: '',
          deltaPosArea: '',
          deltaNegArea: '',
          deltaRibbonGain: '',
          deltaRibbonLoss: '',
        };
      }

      let maxVal = 0.05;
      let maxAbsDelta = 0.05;
      let peakDelta = 0;

      for (const pt of pts) {
        if (pt.ref > maxVal) maxVal = pt.ref;
        if (pt.alt > maxVal) maxVal = pt.alt;
        const delta = pt.alt - pt.ref;
        if (Math.abs(delta) > Math.abs(peakDelta)) peakDelta = delta;
        if (Math.abs(delta) > maxAbsDelta) maxAbsDelta = Math.abs(delta);
      }

      const yScaleMax = Math.max(1.0, Math.ceil(maxVal * 10) / 10);
      const yDeltaMax = Math.max(0.4, Math.ceil(maxAbsDelta * 10) / 10);
      const plotTop = 18;
      const plotBottom = TRACK_H - 12;
      const plotInnerH = plotBottom - plotTop;
      const midY = plotTop + plotInnerH / 2;

      const valToY = (v: number) => plotBottom - (Math.max(0, v) / yScaleMax) * plotInnerH;
      const deltaToY = (d: number) => midY - (d / yDeltaMax) * (plotInnerH * 0.45);

      const refCoords = pts.map((pt) => [posToX(pt.pos), valToY(pt.ref)] as const);
      const altCoords = pts.map((pt) => [posToX(pt.pos), valToY(pt.alt)] as const);

      const refLine = refCoords
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');
      const altLine = altCoords
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

      const refArea = `${refLine} L${refCoords[refCoords.length - 1][0].toFixed(1)},${plotBottom.toFixed(
        1
      )} L${refCoords[0][0].toFixed(1)},${plotBottom.toFixed(1)} Z`;

      // Delta overlay polygons (between Ref and Alt)
      const gainParts: string[] = [];
      const lossParts: string[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const x1 = refCoords[i][0];
        const x2 = refCoords[i + 1][0];
        const r1 = refCoords[i][1];
        const r2 = refCoords[i + 1][1];
        const a1 = altCoords[i][1];
        const a2 = altCoords[i + 1][1];
        const meanDelta = (pts[i].alt - pts[i].ref + (pts[i + 1].alt - pts[i + 1].ref)) / 2;
        const poly = `M${x1.toFixed(1)},${r1.toFixed(1)} L${x2.toFixed(1)},${r2.toFixed(1)} L${x2.toFixed(
          1
        )},${a2.toFixed(1)} L${x1.toFixed(1)},${a1.toFixed(1)} Z`;
        if (meanDelta >= 0) gainParts.push(poly);
        else lossParts.push(poly);
      }

      // Delta-only view paths
      const deltaCoords = pts.map((pt) => [posToX(pt.pos), deltaToY(pt.alt - pt.ref)] as const);
      const deltaLine = deltaCoords
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

      const deltaPosParts: string[] = [];
      const deltaNegParts: string[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const x1 = deltaCoords[i][0];
        const x2 = deltaCoords[i + 1][0];
        const y1 = deltaCoords[i][1];
        const y2 = deltaCoords[i + 1][1];
        const meanDelta = (pts[i].alt - pts[i].ref + (pts[i + 1].alt - pts[i + 1].ref)) / 2;
        const poly = `M${x1.toFixed(1)},${midY.toFixed(1)} L${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(
          1
        )},${y2.toFixed(1)} L${x2.toFixed(1)},${midY.toFixed(1)} Z`;
        if (meanDelta >= 0) deltaPosParts.push(poly);
        else deltaNegParts.push(poly);
      }

      return {
        cfg,
        pts,
        maxVal: yScaleMax,
        maxAbsDelta: yDeltaMax,
        peakDelta,
        refLine,
        altLine,
        refArea,
        deltaLine,
        deltaPosArea: deltaPosParts.join(' '),
        deltaNegArea: deltaNegParts.join(' '),
        deltaRibbonGain: gainParts.join(' '),
        deltaRibbonLoss: lossParts.join(' '),
        refCoords,
        altCoords,
        deltaCoords,
        plotTop,
        plotBottom,
        midY,
      };
    });
  }, [result.tracks, posToX]);

  // Visible exons within local 1.2kb window + summary of full gene exons
  const localExons = useMemo(() => {
    const overlapping = result.exons.filter(
      (ex) => ex.end >= domain.minPos - 40 && ex.start <= domain.maxPos + 40
    );
    if (overlapping.length > 0) return overlapping;
    // Fallback centered exon representation if Ensembl returned distant exons only
    return [
      { number: 1, start: result.position - 95, end: result.position + 110, overlapsVariant: true },
    ];
  }, [result.exons, domain, result.position]);

  const fullGeneSpan = useMemo(() => {
    if (!result.exons.length) return null;
    const minS = Math.min(...result.exons.map((e) => e.start), result.position);
    const maxE = Math.max(...result.exons.map((e) => e.end), result.position);
    return { min: minS, max: maxE, span: Math.max(1, maxE - minS) };
  }, [result.exons, result.position]);

  // Mouse interaction across synchronized tracks
  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pts = result.tracks.rnaSeq;
    if (!pts || pts.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = SVG_W / Math.max(1, rect.width);
    const svgX = (e.clientX - rect.left) * scaleX;
    if (svgX < PAD_L || svgX > SVG_W - PAD_R) {
      setHoverIndex(null);
      return;
    }
    const frac = (svgX - PAD_L) / PLOT_W;
    const idx = Math.round(frac * (pts.length - 1));
    setHoverIndex(Math.max(0, Math.min(pts.length - 1, idx)));
  };

  const handleSvgPointerLeave = () => {
    setHoverIndex(null);
  };

  const hoveredReadout = useMemo(() => {
    const pts = result.tracks.rnaSeq;
    if (!pts || pts.length === 0) return null;
    const idx = hoverIndex !== null ? hoverIndex : Math.floor(pts.length / 2);
    const coord = pts[idx]?.pos ?? result.position;
    const offset = coord - result.position;
    const x = posToX(coord);
    const values = TRACK_CONFIGS.map((cfg) => {
      const pt = result.tracks[cfg.key]?.[idx] ?? { pos: coord, ref: 0, alt: 0 };
      return {
        key: cfg.key,
        title: cfg.title.split(' ')[0],
        ref: pt.ref,
        alt: pt.alt,
        delta: pt.alt - pt.ref,
      };
    });
    return { idx, coord, offset, x, isHovered: hoverIndex !== null, values };
  }, [hoverIndex, result, posToX]);

  const aviTier = getAviTier(result.aviPhred);
  const sourceBadge =
    result.source === 'live_alphagenome'
      ? { label: 'AlphaGenome v2 Live', dot: 'bg-emerald-400', tone: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' }
      : result.source === 'live_ensembl'
      ? { label: 'Ensembl + Atlas Ready', dot: 'bg-[#0055ff]', tone: 'text-[#4d8dff] border-[#0055ff]/35 bg-[#0055ff]/12' }
      : { label: 'Preview', dot: 'bg-amber-400', tone: 'text-amber-400 border-amber-500/30 bg-amber-500/10' };

  const maxModalityAbs = useMemo(() => {
    const vals = result.modalities.map((m) => Math.abs(m.score));
    return Math.max(1, ...vals);
  }, [result.modalities]);

  const activeBiosampleMeta =
    BIOSAMPLE_OPTIONS.find((b) => b.curie === biosample) || BIOSAMPLE_OPTIONS[0];

  const rulerTicks = useMemo(() => {
    const offsets = [-600, -300, 0, 300, 600];
    return offsets.map((off) => {
      const p = result.position + off;
      return {
        pos: p,
        x: posToX(p),
        label: off === 0 ? '0 bp (Locus)' : `${off > 0 ? '+' : ''}${off} bp`,
        coordText: formatCoord(p),
        isCenter: off === 0,
      };
    });
  }, [result.position, posToX]);

  return (
    <motion.section
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="space-y-6 pb-10"
      aria-label="AlphaGenome Variant Regulatory Workbench"
    >
      {/* Header Section: Swiss Editorial Grid + Module Numeral */}
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-5">
          <span
            aria-hidden="true"
            className="font-mono text-5xl sm:text-6xl font-light tracking-tighter leading-none select-none text-[var(--ink-muted)] opacity-55"
          >
            04
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="baseline-chip">
                <Dna size={12} weight="regular" className="text-[#0055ff]" />
                ALPHAGENOME V2 + ATLAS AVI
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 font-mono text-[11px] leading-none ${sourceBadge.tone}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${sourceBadge.dot}`} />
                {sourceBadge.label}
              </span>
              <span className="baseline-chip">{result.transcriptId}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] leading-[1.15]">
              <span className="text-[var(--ink-secondary)]">1Mb multimodal DNA regulatory profiling, </span>
              <span className="text-[var(--ink-primary)]">splicing &amp; chromatin deltas.</span>
            </h1>
          </div>
        </div>

        {/* Mandatory Open in AlphaGenome Atlas + Connections Action */}
        <div className="flex flex-wrap items-center gap-2.5">
          {result.source !== 'live_alphagenome' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playTick(580, 0.025);
                onOpenConnections();
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[#0055ff]/50 transition-transform active:scale-[0.98]"
            >
              <PlugsConnected size={14} weight="regular" className="text-[#0055ff]" />
              Connect AlphaGenome Key
            </button>
          )}
          <a
            href={result.atlasUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenAtlas}
            className="split-curtain-btn split-curtain-cobalt"
            aria-label={`Open ${result.variant} in AlphaGenome Atlas`}
          >
            <span className="split-curtain-layer split-curtain-base">
              <span className="leading-none">Open in AlphaGenome Atlas</span>
              <span className="w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 bg-white/20 text-white border border-white/20">
                <ArrowUpRight size={13} weight="regular" />
              </span>
            </span>
            <span aria-hidden="true" className="split-curtain-layer split-curtain-reveal">
              <span className="leading-none">Open in AlphaGenome Atlas</span>
              <span className="w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 bg-[var(--surface-canvas)]/15 text-[var(--surface-canvas)] border border-[var(--surface-canvas)]/20">
                <ArrowUpRight size={13} weight="regular" />
              </span>
            </span>
          </a>
        </div>
      </div>

      {/* Mandatory Concise Research Use Only Banner */}
      <div
        role="note"
        aria-label="Research Use Only Notice"
        className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-4 py-2.5 backdrop-blur-xl"
      >
        <div className="flex items-start sm:items-center gap-2.5 text-xs">
          <ShieldWarning size={16} weight="regular" className="shrink-0 text-[#0055ff] mt-0.5 sm:mt-0" />
          <p className="text-[var(--ink-secondary)] leading-relaxed">
            <strong className="font-semibold text-[var(--ink-primary)]">Research Use Only:</strong>{' '}
            Non-commercial research use only under Google DeepMind AlphaGenome terms. Predicted scores describe molecular and functional regulatory mechanisms and do not provide clinical or diagnostic conclusions.
          </p>
        </div>
        <span className="baseline-chip shrink-0">GRCh38 / Molecular Framing</span>
      </div>

      {/* Query Bar: Variant + Gene + Biosample Ontology CURIE */}
      <LiquidGlassCard padding="md" coreClassName="relative">
        <CornerCrosshairs />
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              {/* Variant Input */}
              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="ag-variant-input"
                  className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  <span>GRCh38 Variant (chr:pos:ref&gt;alt)</span>
                  <span className="text-[var(--ink-muted)]">SNV / Indel</span>
                </label>
                <div className="relative flex items-center">
                  <MagnifyingGlass
                    size={15}
                    weight="light"
                    className="pointer-events-none absolute left-3 text-[var(--ink-muted)]"
                  />
                  <input
                    id="ag-variant-input"
                    type="text"
                    value={variantInput}
                    onChange={(e) => setVariantInput(e.target.value)}
                    placeholder="chr17:7675088:C>T"
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] py-2.5 pl-9 pr-3 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#0055ff] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Gene Symbol Input */}
              <div className="md:col-span-2 space-y-1.5">
                <label
                  htmlFor="ag-gene-input"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Gene Symbol
                </label>
                <input
                  id="ag-gene-input"
                  type="text"
                  value={geneInput}
                  onChange={(e) => setGeneInput(e.target.value.toUpperCase())}
                  placeholder="TP53"
                  className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-3 py-2.5 font-mono text-xs uppercase text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#0055ff] focus:outline-none transition-colors"
                />
              </div>

              {/* Biosample / Ontology CURIE Selector */}
              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="ag-biosample-select"
                  className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  <span>Biosample / Ontology CURIE</span>
                  <span className="text-[var(--ink-muted)]">UBERON / CL</span>
                </label>
                <select
                  id="ag-biosample-select"
                  value={biosample}
                  onChange={(e) => handleBiosampleChange(e.target.value)}
                  className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] px-3 py-2.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[#0055ff] focus:outline-none transition-colors cursor-pointer"
                >
                  {BIOSAMPLE_OPTIONS.map((opt) => (
                    <option
                      key={opt.curie}
                      value={opt.curie}
                      style={{
                        backgroundColor: darkTheme ? '#0c1018' : '#ffffff',
                        color: darkTheme ? '#f5f7fb' : '#0b0d12',
                      }}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Submit Button */}
              <div className="md:col-span-2 flex items-end">
                <SplitCurtainButton
                  type="submit"
                  label={loading ? 'Scoring...' : 'Score Variant'}
                  variant="primary"
                  icon={<Lightning size={13} weight="regular" />}
                  disabled={loading}
                  className="w-full justify-center"
                />
              </div>
            </div>

            {/* Quick Variant Presets */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-mono text-[11px] text-[var(--ink-muted)] uppercase tracking-wider mr-1">
                Benchmark Loci:
              </span>
              {VARIANT_PRESETS.map((preset) => {
                const isActive =
                  result.variant.toLowerCase() === preset.variant.toLowerCase() &&
                  result.gene.toUpperCase() === preset.gene;
                return (
                  <button
                    key={preset.variant}
                    type="button"
                    onClick={() => handlePresetClick(preset)}
                    className={`group inline-flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-left transition-transform active:scale-[0.98] ${
                      isActive
                        ? 'border-[#0055ff] bg-[#0055ff]/14 text-[var(--ink-primary)]'
                        : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {preset.label}
                    </span>
                    <span className="hidden sm:inline font-mono text-[10px] text-[var(--ink-muted)]">
                      {preset.variant}
                    </span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence>
              {errorMsg && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
                  className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-400"
                >
                  <WarningCircle size={15} weight="regular" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
      </LiquidGlassCard>

      {/* Top Readout Bar: AVI Phred, Top Percentile, Leading Modality, Consequence */}
      <LiquidGlassCard padding="none" coreClassName="relative">
        <CornerCrosshairs />
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--hairline)]">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="p-4 sm:p-5 space-y-2.5 animate-pulse">
                  <div className="h-3 w-24 rounded bg-[var(--hairline-strong)]" />
                  <div className="h-7 w-28 rounded bg-[var(--hairline)]" />
                  <div className="h-3 w-20 rounded bg-[var(--hairline)]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--hairline)]">
              {/* AVI Phred Score */}
              <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                    AVI Phred Score
                  </span>
                  <span
                    className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10px] font-medium ${aviTier.badgeClass}`}
                  >
                    {aviTier.label}
                  </span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-editorial text-3xl sm:text-4xl leading-none tracking-tight text-[var(--ink-primary)] tabular-nums">
                    {result.aviPhred.toFixed(1)}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    raw {result.aviRaw.toFixed(3)}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Phred tiers: 40 (0.01%), 30 (0.1%), 20 (1%), 15 (3.16%)
                </span>
              </div>

              {/* Top Percentile */}
              <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Top Percentile
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl sm:text-3xl font-light tracking-tight text-[var(--ink-primary)] tabular-nums">
                    {result.topPercentile < 0.01
                      ? result.topPercentile.toFixed(4)
                      : result.topPercentile.toFixed(3)}
                    %
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Genome-wide functional impact rank
                </span>
              </div>

              {/* Leading Modality */}
              <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Leading Modality
                </span>
                <div className="flex items-center gap-2">
                  <Sparkle size={16} weight="regular" className="text-[#0055ff] shrink-0" />
                  <span className="text-base sm:text-lg font-medium tracking-tight text-[var(--ink-primary)] truncate">
                    {result.topModality}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--ink-muted)] truncate">
                  {activeBiosampleMeta.tissue} context
                </span>
              </div>

              {/* Consequence */}
              <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                  Consequence
                </span>
                <div className="text-base sm:text-lg font-medium tracking-tight text-[var(--ink-primary)] truncate">
                  {formatConsequence(result.consequence)}
                </div>
                <span className="baseline-chip w-fit">
                  {result.consequence || 'missense_variant'}
                </span>
              </div>

              {/* Locus & Quick Actions */}
              <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                    Locus Anchor
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyVariant}
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.97]"
                    title="Copy variant string"
                  >
                    {copiedVariant ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    {copiedVariant ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="font-mono text-xs sm:text-sm font-medium text-[var(--ink-primary)] tabular-nums truncate">
                  {result.variant}
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                  <span>Gene {result.gene}</span>
                  <span>
                    {result.ref} -&gt; {result.alt}
                  </span>
                </div>
              </div>
            </div>
          )}
      </LiquidGlassCard>

      {/* Main Grid: Synchronized Multi-Track Genomic Signal Browser + Feature Attribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT / PRIMARY: Synchronized Multi-Track Browser (8 cols on XL) */}
        <LiquidGlassCard padding="md" className="xl:col-span-8" coreClassName="relative space-y-4">
          <CornerCrosshairs />

            {/* Browser Header & View Controls */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">04.1</span>
                  <Waveform size={15} weight="regular" className="text-[#0055ff]" />
                  <h2 className="text-sm sm:text-base font-medium tracking-tight text-[var(--ink-primary)]">
                    Synchronized Multi-Track Genomic Signal Browser
                  </h2>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Hover any track to scrub GRCh38 coordinates across RNA-seq, ATAC-seq, DNase-seq, Splice Usage, Sashimi arcs, and GENCODE exons.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Track display mode"
                  className="inline-flex rounded-xl border border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(600, 0.02);
                      setViewMode('overlay');
                    }}
                    className={`rounded-[9px] px-2.5 py-1 font-mono text-[11px] whitespace-nowrap transition-colors active:scale-[0.98] ${
                      viewMode === 'overlay'
                        ? 'bg-[#0055ff] text-white'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    Ref vs Alt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(600, 0.02);
                      setViewMode('delta');
                    }}
                    className={`rounded-[9px] px-2.5 py-1 font-mono text-[11px] whitespace-nowrap transition-colors active:scale-[0.98] ${
                      viewMode === 'delta'
                        ? 'bg-[#0055ff] text-white'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    Delta (Alt - Ref)
                  </button>
                </div>

                {viewMode === 'overlay' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(560, 0.02);
                      setShowDeltaRibbon((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[11px] transition-colors active:scale-[0.98] ${
                      showDeltaRibbon
                        ? 'border-[#0055ff]/45 bg-[#0055ff]/12 text-[var(--ink-primary)]'
                        : 'border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Eye size={13} weight="regular" />
                    Delta Shading
                  </button>
                )}
              </div>
            </div>

            {/* Live Coordinate Crosshair Inspector Strip */}
            {hoveredReadout && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] px-3 py-2">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <Crosshair size={14} weight="regular" className="text-[#0055ff]" />
                  <span className="text-[var(--ink-primary)] font-medium tabular-nums">
                    {result.chromosome}:{formatCoord(hoveredReadout.coord)}
                  </span>
                  <span className="baseline-chip tabular-nums">
                    {hoveredReadout.offset === 0
                      ? 'Variant Locus (0 bp)'
                      : `${hoveredReadout.offset > 0 ? '+' : ''}${hoveredReadout.offset} bp`}
                  </span>
                  {!hoveredReadout.isHovered && (
                    <span className="hidden sm:inline text-[10px] text-[var(--ink-muted)]">
                      (Move pointer over tracks to inspect)
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                  {hoveredReadout.values.map((v) => {
                    const sign = v.delta >= 0 ? '+' : '';
                    const deltaColor =
                      Math.abs(v.delta) < 0.03
                        ? 'text-[var(--ink-muted)]'
                        : v.delta > 0
                        ? 'text-[#3b82f6]'
                        : 'text-[#f87171]';
                    return (
                      <div key={v.key} className="flex items-center gap-1.5">
                        <span className="text-[var(--ink-muted)]">{v.title}:</span>
                        <span className="text-[var(--ink-secondary)]">
                          {v.ref.toFixed(2)}/{v.alt.toFixed(2)}
                        </span>
                        <span className={`font-medium ${deltaColor}`}>
                          ({sign}
                          {v.delta.toFixed(2)})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Legend Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-secondary)]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-full bg-[#38bdf8]/75" />
                  Reference Allele ({result.ref})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-full bg-[#0055ff]" />
                  Alternate Allele ({result.alt})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3 rounded-sm bg-[#ef4444]/60" />
                  Loss Delta
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-3 rounded-sm bg-[#0055ff]/55" />
                  Gain Delta
                </span>
              </div>
              <span className="text-[var(--ink-muted)] tabular-nums">
                Window: {formatCoord(domain.minPos)} - {formatCoord(domain.maxPos)} ({domain.span} bp)
              </span>
            </div>

            <div className="baseline-dashed-rule" />

            {/* Custom High-DPI Synchronized Multi-Track SVG */}
            <div ref={svgContainerRef} className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className="w-full min-w-[720px] select-none cursor-crosshair"
                onPointerMove={handleSvgPointerMove}
                onPointerLeave={handleSvgPointerLeave}
                role="img"
                aria-label={`Synchronized genomic tracks for ${result.gene} ${result.variant}`}
              >
                <defs>
                  <linearGradient id="agRefFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={darkTheme ? 0.24 : 0.28} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="agCobaltGlow" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#0055ff" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="1" />
                  </linearGradient>
                </defs>

                {/* Top Genomic Coordinate Ruler */}
                <g>
                  <text
                    x={12}
                    y={16}
                    fill="var(--ink-secondary)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fontWeight="500"
                  >
                    {result.chromosome} (GRCh38)
                  </text>
                  <text
                    x={12}
                    y={29}
                    fill="var(--ink-muted)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {result.gene} / {result.transcriptId}
                  </text>
                  <line
                    x1={PAD_L}
                    y1={RULER_H}
                    x2={SVG_W - PAD_R}
                    y2={RULER_H}
                    stroke="var(--hairline-strong)"
                    strokeWidth="1"
                  />
                  {rulerTicks.map((tick) => (
                    <g key={tick.pos}>
                      <line
                        x1={tick.x}
                        y1={RULER_H - 6}
                        x2={tick.x}
                        y2={RULER_H}
                        stroke={tick.isCenter ? '#0055ff' : 'var(--hairline-strong)'}
                        strokeWidth={tick.isCenter ? 1.6 : 1}
                      />
                      <text
                        x={tick.x}
                        y={13}
                        textAnchor="middle"
                        fill={tick.isCenter ? '#0055ff' : 'var(--ink-secondary)'}
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                        fontWeight={tick.isCenter ? '600' : '400'}
                      >
                        {tick.label}
                      </text>
                      <text
                        x={tick.x}
                        y={25}
                        textAnchor="middle"
                        fill="var(--ink-muted)"
                        fontSize="8.5"
                        fontFamily="var(--font-mono)"
                      >
                        {tick.coordText}
                      </text>
                    </g>
                  ))}
                </g>

                {/* Background Vertical Hairline Grid */}
                {rulerTicks.map((tick) => (
                  <line
                    key={`grid-${tick.pos}`}
                    x1={tick.x}
                    y1={tracksTop}
                    x2={tick.x}
                    y2={geneTop + GENE_H - 8}
                    stroke={tick.isCenter ? 'rgba(0, 85, 255, 0.34)' : 'var(--hairline)'}
                    strokeWidth={tick.isCenter ? 1.2 : 0.75}
                    strokeDasharray={tick.isCenter ? '4 3' : '2 4'}
                  />
                ))}

                {/* 4 Synchronized Signal Tracks */}
                {trackPaths.map((tp, idx) => {
                  const yOffset = tracksTop + idx * (TRACK_H + TRACK_GAP);
                  const plotTop = tp.plotTop ?? 18;
                  const plotBottom = tp.plotBottom ?? TRACK_H - 12;
                  const midY = tp.midY ?? (plotTop + plotBottom) / 2;
                  const hoveredRefPt = hoveredReadout && tp.refCoords ? tp.refCoords[hoveredReadout.idx] : null;
                  const hoveredAltPt = hoveredReadout && tp.altCoords ? tp.altCoords[hoveredReadout.idx] : null;
                  const hoveredDeltaPt = hoveredReadout && tp.deltaCoords ? tp.deltaCoords[hoveredReadout.idx] : null;

                  return (
                    <g key={tp.cfg.key} transform={`translate(0, ${yOffset})`}>
                      {/* Track Container Background */}
                      <rect
                        x={PAD_L}
                        y={0}
                        width={PLOT_W}
                        height={TRACK_H}
                        rx={8}
                        fill={darkTheme ? 'rgba(255,255,255,0.022)' : 'rgba(15,23,42,0.025)'}
                        stroke="var(--hairline)"
                        strokeWidth="1"
                      />

                      {/* Left Track Label Panel */}
                      <text
                        x={12}
                        y={22}
                        fill="var(--ink-primary)"
                        fontSize="11.5"
                        fontWeight="500"
                        fontFamily="var(--font-sans)"
                      >
                        {tp.cfg.title.split(' ').slice(0, 2).join(' ')}
                      </text>
                      <text
                        x={12}
                        y={36}
                        fill="var(--ink-muted)"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                      >
                        {tp.cfg.title.split(' ').slice(2).join(' ') || tp.cfg.unit}
                      </text>
                      <text
                        x={12}
                        y={52}
                        fill={tp.peakDelta < 0 ? '#f87171' : '#3b82f6'}
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        Peak delta: {tp.peakDelta >= 0 ? '+' : ''}
                        {tp.peakDelta.toFixed(2)}
                      </text>
                      {tp.cfg.badge && (
                        <g transform="translate(12, 60)">
                          <rect
                            x={0}
                            y={0}
                            width={142}
                            height={18}
                            rx={5}
                            fill="rgba(0, 85, 255, 0.12)"
                            stroke="rgba(0, 85, 255, 0.34)"
                            strokeWidth="0.8"
                          />
                          <text
                            x={7}
                            y={12}
                            fill="#4d8dff"
                            fontSize="8.8"
                            fontFamily="var(--font-mono)"
                          >
                            {tp.cfg.badge}
                          </text>
                        </g>
                      )}

                      {/* Horizontal Guide Lines & Y-Axis Ticks */}
                      {viewMode === 'overlay' ? (
                        <>
                          <line
                            x1={PAD_L}
                            y1={plotTop}
                            x2={SVG_W - PAD_R}
                            y2={plotTop}
                            stroke="var(--hairline)"
                            strokeWidth="0.6"
                            strokeDasharray="2 4"
                          />
                          <line
                            x1={PAD_L}
                            y1={(plotTop + plotBottom) / 2}
                            x2={SVG_W - PAD_R}
                            y2={(plotTop + plotBottom) / 2}
                            stroke="var(--hairline)"
                            strokeWidth="0.6"
                            strokeDasharray="2 4"
                          />
                          <line
                            x1={PAD_L}
                            y1={plotBottom}
                            x2={SVG_W - PAD_R}
                            y2={plotBottom}
                            stroke="var(--hairline)"
                            strokeWidth="0.8"
                          />
                          <text
                            x={PAD_L - 6}
                            y={plotTop + 3}
                            textAnchor="end"
                            fill="var(--ink-muted)"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            {tp.maxVal.toFixed(1)}
                          </text>
                          <text
                            x={PAD_L - 6}
                            y={plotBottom + 3}
                            textAnchor="end"
                            fill="var(--ink-muted)"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            0.0
                          </text>

                          {/* Reference Area Fill */}
                          <path d={tp.refArea} fill="url(#agRefFill)" />

                          {/* Gain/Loss Delta Ribbon between Ref and Alt */}
                          {showDeltaRibbon && (
                            <>
                              <path d={tp.deltaRibbonLoss} fill="#ef4444" fillOpacity={darkTheme ? 0.24 : 0.22} />
                              <path d={tp.deltaRibbonGain} fill="#0055ff" fillOpacity={darkTheme ? 0.28 : 0.24} />
                            </>
                          )}

                          {/* Reference & Alternate Curves */}
                          <path
                            d={tp.refLine}
                            fill="none"
                            stroke={tp.cfg.refColor}
                            strokeWidth="1.5"
                            strokeOpacity={0.85}
                            strokeLinejoin="round"
                          />
                          <path
                            d={tp.altLine}
                            fill="none"
                            stroke={tp.cfg.altColor}
                            strokeWidth="2.1"
                            strokeLinejoin="round"
                          />

                          {/* Hovered Points */}
                          {hoveredReadout?.isHovered && hoveredRefPt && hoveredAltPt && (
                            <>
                              <circle
                                cx={hoveredRefPt[0]}
                                cy={hoveredRefPt[1]}
                                r={3.5}
                                fill={tp.cfg.refColor}
                                stroke="var(--surface-canvas)"
                                strokeWidth="1.4"
                              />
                              <circle
                                cx={hoveredAltPt[0]}
                                cy={hoveredAltPt[1]}
                                r={4}
                                fill="#0055ff"
                                stroke="#ffffff"
                                strokeWidth="1.5"
                              />
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {/* Delta-Only Zero Baseline */}
                          <line
                            x1={PAD_L}
                            y1={midY}
                            x2={SVG_W - PAD_R}
                            y2={midY}
                            stroke="var(--hairline-strong)"
                            strokeWidth="0.9"
                          />
                          <text
                            x={PAD_L - 6}
                            y={plotTop + 4}
                            textAnchor="end"
                            fill="#3b82f6"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            +{tp.maxAbsDelta.toFixed(1)}
                          </text>
                          <text
                            x={PAD_L - 6}
                            y={midY + 3}
                            textAnchor="end"
                            fill="var(--ink-muted)"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            0.0
                          </text>
                          <text
                            x={PAD_L - 6}
                            y={plotBottom + 2}
                            textAnchor="end"
                            fill="#f87171"
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            -{tp.maxAbsDelta.toFixed(1)}
                          </text>

                          <path d={tp.deltaPosArea} fill="#0055ff" fillOpacity={0.34} />
                          <path d={tp.deltaNegArea} fill="#ef4444" fillOpacity={0.34} />
                          <path
                            d={tp.deltaLine}
                            fill="none"
                            stroke="var(--ink-primary)"
                            strokeWidth="1.75"
                            strokeLinejoin="round"
                          />

                          {hoveredReadout?.isHovered && hoveredDeltaPt && (
                            <circle
                              cx={hoveredDeltaPt[0]}
                              cy={hoveredDeltaPt[1]}
                              r={4}
                              fill="#0055ff"
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            />
                          )}
                        </>
                      )}
                    </g>
                  );
                })}

                {/* Sashimi Splice Junction Arcs Track */}
                <g transform={`translate(0, ${sashimiTop})`}>
                  <rect
                    x={PAD_L}
                    y={0}
                    width={PLOT_W}
                    height={SASHIMI_H}
                    rx={8}
                    fill={darkTheme ? 'rgba(255,255,255,0.022)' : 'rgba(15,23,42,0.025)'}
                    stroke="var(--hairline)"
                    strokeWidth="1"
                  />
                  <text
                    x={12}
                    y={24}
                    fill="var(--ink-primary)"
                    fontSize="11.5"
                    fontWeight="500"
                    fontFamily="var(--font-sans)"
                  >
                    Sashimi Splice Arcs
                  </text>
                  <text
                    x={12}
                    y={39}
                    fill="var(--ink-muted)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    Donor -&gt; Acceptor usage
                  </text>
                  <text
                    x={12}
                    y={56}
                    fill="#38bdf8"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    Dashed: Ref PSI
                  </text>
                  <text
                    x={12}
                    y={70}
                    fill="#4d8dff"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    Solid: Alt PSI shift
                  </text>

                  {/* Baseline axis for junction anchor points */}
                  <line
                    x1={PAD_L + 10}
                    y1={SASHIMI_H - 18}
                    x2={SVG_W - PAD_R - 10}
                    y2={SASHIMI_H - 18}
                    stroke="var(--hairline-strong)"
                    strokeWidth="1"
                  />

                  {result.spliceJunctions.map((junc, jIdx) => {
                    const x1 = posToX(junc.donor);
                    const x2 = posToX(junc.acceptor);
                    const baseY = SASHIMI_H - 18;
                    const midX = (x1 + x2) / 2;
                    const arcHeight = 28 + jIdx * 28;
                    const ctrlY = Math.max(14, baseY - arcHeight);
                    const delta = junc.altUsage - junc.refUsage;
                    const isGain = delta > 0.04;
                    const isLoss = delta < -0.04;
                    const isFocused = activeJunctionIdx === null || activeJunctionIdx === jIdx;
                    const altStroke = isGain ? '#0055ff' : isLoss ? '#ef4444' : '#94a3b8';

                    const pathD = `M ${x1.toFixed(1)} ${baseY} Q ${midX.toFixed(1)} ${ctrlY.toFixed(
                      1
                    )} ${x2.toFixed(1)} ${baseY}`;
                    // Slight offset for reference arc so both Ref and Alt arcs stay readable
                    const refCtrlY = Math.max(8, ctrlY - 8);
                    const refPathD = `M ${x1.toFixed(1)} ${baseY} Q ${midX.toFixed(1)} ${refCtrlY.toFixed(
                      1
                    )} ${x2.toFixed(1)} ${baseY}`;
                    // Stagger label positions horizontally & vertically so adjacent junction pills never collide
                    const labelY = Math.max(16, baseY - arcHeight * 0.62 - (jIdx === 1 ? 14 : 0));
                    const labelX = midX + (jIdx === 0 ? -46 : jIdx === 1 ? 46 : 0);

                    return (
                      <g
                        key={`${junc.label}-${jIdx}`}
                        opacity={isFocused ? 1 : 0.28}
                        className="cursor-pointer"
                        onMouseEnter={() => setActiveJunctionIdx(jIdx)}
                        onMouseLeave={() => setActiveJunctionIdx(null)}
                      >
                        {/* Reference dashed Bezier arc */}
                        <path
                          d={refPathD}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={Math.max(1.2, junc.refUsage * 3.8)}
                          strokeDasharray="4 3"
                          strokeOpacity={0.75}
                        />
                        {/* Alternate solid Bezier arc */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke={altStroke}
                          strokeWidth={Math.max(1.6, junc.altUsage * 4.8)}
                          strokeOpacity={0.95}
                        />
                        {/* Donor & Acceptor pins */}
                        <circle cx={x1} cy={baseY} r={3} fill={altStroke} />
                        <circle cx={x2} cy={baseY} r={3} fill={altStroke} />
                        {/* Percentage pill along arc apex */}
                        <rect
                          x={labelX - 48}
                          y={labelY - 9}
                          width={96}
                          height={16}
                          rx={5}
                          fill={darkTheme ? 'rgba(11, 15, 25, 0.92)' : 'rgba(255, 255, 255, 0.94)'}
                          stroke={altStroke}
                          strokeWidth="0.9"
                        />
                        <text
                          x={labelX}
                          y={labelY + 2}
                          textAnchor="middle"
                          fill="var(--ink-primary)"
                          fontSize="8.8"
                          fontFamily="var(--font-mono)"
                        >
                          {Math.round(junc.refUsage * 100)}% -&gt; {Math.round(junc.altUsage * 100)}%
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* GENCODE Exon / Intron Gene Model Track */}
                <g transform={`translate(0, ${geneTop})`}>
                  <rect
                    x={PAD_L}
                    y={0}
                    width={PLOT_W}
                    height={GENE_H}
                    rx={8}
                    fill={darkTheme ? 'rgba(255,255,255,0.022)' : 'rgba(15,23,42,0.025)'}
                    stroke="var(--hairline)"
                    strokeWidth="1"
                  />
                  <text
                    x={12}
                    y={24}
                    fill="var(--ink-primary)"
                    fontSize="11.5"
                    fontWeight="500"
                    fontFamily="var(--font-sans)"
                  >
                    GENCODE Gene Model
                  </text>
                  <text
                    x={12}
                    y={39}
                    fill="var(--ink-muted)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {result.gene} Exon/Intron
                  </text>
                  <text
                    x={12}
                    y={54}
                    fill="#4d8dff"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    {result.exons.length} canonical exons
                  </text>

                  {/* Intron backbone line with directional chevrons */}
                  <line
                    x1={PAD_L + 12}
                    y1={36}
                    x2={SVG_W - PAD_R - 12}
                    y2={36}
                    stroke="var(--hairline-strong)"
                    strokeWidth="1.6"
                  />
                  {Array.from({ length: 14 }).map((_, ci) => {
                    const cx = PAD_L + 42 + ci * ((PLOT_W - 84) / 13);
                    return (
                      <polyline
                        key={ci}
                        points={`${cx - 3},32 ${cx + 2},36 ${cx - 3},40`}
                        fill="none"
                        stroke="var(--ink-muted)"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* Exon Blocks */}
                  {localExons.map((exon) => {
                    const sx = posToX(exon.start);
                    const ex = posToX(exon.end);
                    const w = Math.max(14, ex - sx);
                    const isVarExon = exon.overlapsVariant;
                    return (
                      <g key={`exon-${exon.number}`}>
                        <rect
                          x={sx}
                          y={22}
                          width={w}
                          height={28}
                          rx={5}
                          fill={
                            isVarExon
                              ? 'url(#agCobaltGlow)'
                              : darkTheme
                              ? 'rgba(148, 163, 184, 0.32)'
                              : 'rgba(51, 65, 85, 0.22)'
                          }
                          stroke={isVarExon ? '#60a5fa' : 'var(--hairline-strong)'}
                          strokeWidth={isVarExon ? 1.4 : 1}
                        />
                        {w >= 34 && (
                          <text
                            x={sx + w / 2}
                            y={39}
                            textAnchor="middle"
                            fill={isVarExon ? '#ffffff' : 'var(--ink-primary)'}
                            fontSize="9.5"
                            fontFamily="var(--font-mono)"
                            fontWeight="500"
                          >
                            Exon {exon.number}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Variant Locus Diamond Marker on Gene Model */}
                  <g transform={`translate(${variantX}, 36)`}>
                    <polygon
                      points="0,-19 6,-12 0,-5 -6,-12"
                      fill="#ef4444"
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                    <text
                      x={0}
                      y={27}
                      textAnchor="middle"
                      fill="#ef4444"
                      fontSize="9.2"
                      fontFamily="var(--font-mono)"
                      fontWeight="600"
                    >
                      {result.ref}&gt;{result.alt} @ {formatCoord(result.position)}
                    </text>
                  </g>
                </g>

                {/* Synchronized Vertical Hover Crosshair across all 6 tracks */}
                {hoveredReadout?.isHovered && (
                  <g className="pointer-events-none">
                    <line
                      x1={hoveredReadout.x}
                      y1={RULER_H}
                      x2={hoveredReadout.x}
                      y2={geneTop + GENE_H}
                      stroke="#0055ff"
                      strokeWidth="1.25"
                      strokeOpacity="0.85"
                    />
                    <rect
                      x={Math.min(SVG_W - PAD_R - 86, Math.max(PAD_L, hoveredReadout.x - 43))}
                      y={RULER_H - 17}
                      width={86}
                      height={16}
                      rx={4}
                      fill="#0055ff"
                    />
                    <text
                      x={Math.min(SVG_W - PAD_R - 43, Math.max(PAD_L + 43, hoveredReadout.x))}
                      y={RULER_H - 6}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                      fontWeight="500"
                    >
                      {hoveredReadout.offset >= 0 ? `+${hoveredReadout.offset}` : hoveredReadout.offset} bp
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* Interactive Splice Junction Comparison Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
              {result.spliceJunctions.map((junc, idx) => {
                const deltaPct = Math.round((junc.altUsage - junc.refUsage) * 100);
                const isActive = activeJunctionIdx === idx;
                return (
                  <button
                    key={`${junc.label}-${idx}`}
                    type="button"
                    onMouseEnter={() => setActiveJunctionIdx(idx)}
                    onMouseLeave={() => setActiveJunctionIdx(null)}
                    onClick={() => {
                      soundEngine.playTick(620, 0.02);
                      setActiveJunctionIdx((prev) => (prev === idx ? null : idx));
                    }}
                    className={`rounded-xl border p-3 text-left transition-transform active:scale-[0.98] ${
                      isActive
                        ? 'border-[#0055ff] bg-[#0055ff]/10'
                        : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)] hover:border-[var(--hairline-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
                        <GitBranch size={13} weight="regular" className="text-[#0055ff]" />
                        {junc.label}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-medium tabular-nums ${
                          deltaPct > 0 ? 'text-[#3b82f6]' : deltaPct < 0 ? 'text-[#f87171]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[var(--ink-secondary)] tabular-nums">
                      <span>Ref {Math.round(junc.refUsage * 100)}%</span>
                      <span>Alt {Math.round(junc.altUsage * 100)}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--hairline)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.round(junc.altUsage * 100))}%`,
                          backgroundColor: deltaPct > 0 ? '#0055ff' : '#ef4444',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Full-Transcript Context Mini-Map when Ensembl returns broader gene span */}
            {fullGeneSpan && result.exons.length > 3 && (
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--ink-secondary)]">
                  <span>Full Canonical Transcript Span ({result.transcriptId})</span>
                  <span className="tabular-nums">
                    {formatCoord(fullGeneSpan.min)} - {formatCoord(fullGeneSpan.max)} ({result.exons.length} exons)
                  </span>
                </div>
                <div className="relative h-4 w-full rounded bg-[var(--hairline)]/60 overflow-hidden">
                  {result.exons.map((ex) => {
                    const leftPct = ((ex.start - fullGeneSpan.min) / fullGeneSpan.span) * 100;
                    const widthPct = Math.max(1.2, ((ex.end - ex.start) / fullGeneSpan.span) * 100);
                    return (
                      <div
                        key={`mini-${ex.number}`}
                        title={`Exon ${ex.number}: ${formatCoord(ex.start)}-${formatCoord(ex.end)}`}
                        className="absolute top-0.5 bottom-0.5 rounded-[2px]"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: ex.overlapsVariant ? '#0055ff' : 'var(--ink-secondary)',
                          opacity: ex.overlapsVariant ? 1 : 0.55,
                        }}
                      />
                    );
                  })}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#ef4444]"
                    style={{
                      left: `${((result.position - fullGeneSpan.min) / fullGeneSpan.span) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}
        </LiquidGlassCard>

        {/* RIGHT: Biological Feature Attribution Panel (4 cols on XL) */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          <LiquidGlassCard padding="md" className="flex-1" coreClassName="relative flex flex-col justify-between gap-5">
            <CornerCrosshairs />

              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">04.2</span>
                      <ChartBar size={15} weight="regular" className="text-[#0055ff]" />
                      <h2 className="text-sm sm:text-base font-medium tracking-tight text-[var(--ink-primary)]">
                        Biological Feature Attribution
                      </h2>
                    </div>
                    <span className="baseline-chip">{result.modalities.length} tracks</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Diverging modality importance weights: left indicates predicted loss/downregulation, right indicates unsigned magnitude or gain.
                  </p>
                </div>

                {/* Diverging Axis Header */}
                <div className="grid grid-cols-12 items-center font-mono text-[10px] text-[var(--ink-muted)] px-1">
                  <span className="col-span-5">Modality</span>
                  <div className="col-span-5 flex items-center justify-between">
                    <span className="text-[#f87171]">-1.0</span>
                    <span>0</span>
                    <span className="text-[#4d8dff]">+1.0</span>
                  </div>
                  <span className="col-span-2 text-right">Weight</span>
                </div>

                <div className="baseline-dashed-rule" />

                {/* Diverging Horizontal Bar Chart */}
                <div className="space-y-2.5">
                  {result.modalities.map((mod, idx) => {
                    const isNeg = mod.score < 0;
                    const magPct = Math.min(100, (Math.abs(mod.score) / maxModalityAbs) * 100);
                    const isHovered = hoveredModality === mod.name;
                    const barColor = isNeg
                      ? '#ef4444'
                      : mod.direction === 'up'
                      ? '#10b981'
                      : '#0055ff';

                    return (
                      <motion.div
                        key={mod.name}
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.32, delay: idx * 0.03, ease: EASE_OUT_QUINT }}
                        onMouseEnter={() => setHoveredModality(mod.name)}
                        onMouseLeave={() => setHoveredModality(null)}
                        className={`rounded-xl border px-2.5 py-2 transition-colors ${
                          isHovered
                            ? 'border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)]'
                            : 'border-transparent hover:border-[var(--hairline)]'
                        }`}
                      >
                        <div className="grid grid-cols-12 items-center gap-2">
                          <div className="col-span-5 min-w-0">
                            <div className="truncate text-xs font-medium text-[var(--ink-primary)]">
                              {mod.name}
                            </div>
                            <div className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                              {mod.direction}
                            </div>
                          </div>

                          {/* Centered Zero-Axis Diverging Bar */}
                          <div className="col-span-5 flex items-center">
                            <div className="relative h-3 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
                              {/* Center zero hairline */}
                              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--hairline-strong)] z-10" />
                              {isNeg ? (
                                <div
                                  className="absolute top-0.5 bottom-0.5 rounded-l-full transition-all duration-300"
                                  style={{
                                    right: '50%',
                                    width: `${magPct / 2}%`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              ) : (
                                <div
                                  className="absolute top-0.5 bottom-0.5 rounded-r-full transition-all duration-300"
                                  style={{
                                    left: '50%',
                                    width: `${magPct / 2}%`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              )}
                            </div>
                          </div>

                          <div
                            className={`col-span-2 text-right font-mono text-xs font-medium tabular-nums ${
                              isNeg ? 'text-[#f87171]' : 'text-[#4d8dff]'
                            }`}
                          >
                            {mod.score >= 0 ? '+' : ''}
                            {mod.score.toFixed(2)}
                          </div>
                        </div>

                        {isHovered && MODALITY_DESCRIPTIONS[mod.name] && (
                          <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                            {MODALITY_DESCRIPTIONS[mod.name]}
                          </p>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>

              {/* Molecular Interpretation Card */}
              <div className="space-y-3 pt-2">
                <div className="baseline-dashed-rule" />
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-glass-pill)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-primary)]">
                      <Info size={14} weight="regular" className="text-[#0055ff]" />
                      Molecular Perturbation Readout
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {activeBiosampleMeta.tissue}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    In <span className="text-[var(--ink-primary)] font-medium">{activeBiosampleMeta.label}</span>,{' '}
                    <span className="font-mono text-[var(--ink-primary)]">{result.variant}</span> scores AVI Phred{' '}
                    <span className="font-mono text-[var(--ink-primary)]">{result.aviPhred.toFixed(1)}</span> (
                    {aviTier.label}), led by{' '}
                    <span className="text-[var(--ink-primary)] font-medium">{result.topModality}</span>. Splice usage shifts are co-plotted with RNA-seq expression to distinguish direct transcriptional attenuation from cryptic acceptor activation.
                  </p>
                  {result.sdkNote && (
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                      <SlidersHorizontal size={12} weight="regular" />
                      <span>{result.sdkNote}</span>
                    </div>
                  )}
                </div>
              </div>
          </LiquidGlassCard>
        </div>
      </div>
    </motion.section>
  );
}

export default AlphaGenomeModule;
