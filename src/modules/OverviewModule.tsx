import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Atom,
  Books,
  Cube,
  Dna,
  Flame,
  Flask,
  IntersectThree,
  PlugsConnected,
  Waveform,
} from '@phosphor-icons/react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { clsx } from 'clsx';
import { BiotechLabLogo } from '../components/BiotechLabLogo';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { fetchAlphaFold2, type ProvidersResponse } from '../lib/apiClient';
import { PREVIEW_ALPHAFOLD2 } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaFold2Result, ModuleId, ProviderId } from '../lib/types';

export interface OverviewModuleProps {
  onNavigate: (mod: ModuleId) => void;
  onOpenConnections: () => void;
  providers: ProvidersResponse | null;
  darkTheme: boolean;
  onSelectProtein: (acc: string) => void;
}

const STAGE_PRESETS = [
  { accession: 'P04637', gene: 'TP53', caption: 'Cellular tumor antigen p53' },
  { accession: 'P00533', gene: 'EGFR', caption: 'Epidermal growth factor receptor' },
  { accession: 'P68871', gene: 'HBB', caption: 'Hemoglobin subunit beta' },
] as const;

interface EngineIndexItem {
  id: ModuleId;
  num: string;
  name: string;
  headline: string;
  description: string;
  metric: string;
  metricLabel: string;
  providerId: ProviderId;
  chips: string[];
  icon: React.ComponentType<{ size?: number; weight?: 'light' | 'regular'; className?: string }>;
}

const ENGINE_INDEX: EngineIndexItem[] = [
  {
    id: 'alphafold2',
    num: '01',
    name: 'AlphaFold 2 / DB',
    headline: 'Atomic protein structure, PAE matrices & rigid domain segmentation.',
    description:
      'Query UniProtKB live, render full 3D folds in WebGL colored by pLDDT confidence, and inspect inter-residue alignment uncertainty.',
    metric: '200M+',
    metricLabel: 'Predicted protein structures indexed in AFDB',
    providerId: 'alphafold_db',
    chips: ['mmCIF / PDB', 'PAE Canvas', 'pLDDT Track', 'UniProt Live'],
    icon: Dna,
  },
  {
    id: 'alphafold3',
    num: '02',
    name: 'AlphaFold 3 Studio',
    headline: 'Multi-chain protein, nucleic acid, PTM & ligand complex engine.',
    description:
      'Compose validated v4 fold_input.json complexes, inspect ipTM/pTM matrices, drop local CIF predictions, or estimate Cloud Run L4 GPU runs.',
    metric: 'v4 JSON',
    metricLabel: 'Full complex schema + RCSB 3D inspector',
    providerId: 'alphafold3_cloud',
    chips: ['Protein + DNA/RNA', 'Ligands & PTMs', 'ipTM Matrix', 'Cloud L4'],
    icon: Cube,
  },
  {
    id: 'alphamissense',
    num: '03',
    name: 'AlphaMissense',
    headline: 'Full proteome saturation mutagenesis mapped onto 3D backbones.',
    description:
      'Stream real 19xL amino-acid pathogenicity matrices directly from EBI, locate hotspots like R175H, and paint residue scores in 3D.',
    metric: '71M',
    metricLabel: 'Human missense variants scored proteome-wide',
    providerId: 'alphamissense',
    chips: ['20xL Heatmap', 'Synced 3D Paint', 'Hotspot Table', 'CSV Export'],
    icon: Flame,
  },
  {
    id: 'alphagenome',
    num: '04',
    name: 'AlphaGenome v2',
    headline: '1Mb DNA regulatory signal tracks, Sashimi arcs & AVI scoring.',
    description:
      'Inspect synchronized Reference vs Alternate RNA-seq, ATAC-seq, DNase, and Splice Site Usage tracks with direct AlphaGenome Atlas links.',
    metric: '1Mb DNA',
    metricLabel: 'Base-pair regulatory & splicing resolution',
    providerId: 'alphagenome',
    chips: ['RNA-seq + Splicing', 'Sashimi Arcs', 'GENCODE Exons', 'Atlas AVI'],
    icon: Waveform,
  },
  {
    id: 'alphaproteo',
    num: '05',
    name: 'AlphaProteo & Foldseek',
    headline: 'De novo binder hotspot design, 3Di structural search & PPI graphs.',
    description:
      'Click target surface residues directly on 3D structures, submit live Foldseek structural homology queries, and map human STRING interactomes.',
    metric: '3Di Align',
    metricLabel: 'Fast structural search across AFDB50 & PDB100',
    providerId: 'foldseek',
    chips: ['Binder Hotspots', 'Foldseek API', 'STRING PPI', 'Spec Export'],
    icon: IntersectThree,
  },
  {
    id: 'txgemma',
    num: '06',
    name: 'TxGemma & MedGemma',
    headline: 'Small-molecule 3D conformers, ADMET radar & Open Targets evidence.',
    description:
      'Profile drug candidates via PubChem, ChEMBL IC50 assays, RDKit QED descriptors, Open Targets GraphQL, and Gemini/TxGemma reasoning.',
    metric: '6-Axis',
    metricLabel: 'ADMET, Lipinski & target-disease evidence',
    providerId: 'gemini_txgemma',
    chips: ['3D SDF Conformer', 'ADMET Radar', 'ChEMBL IC50', 'Open Targets'],
    icon: Flask,
  },
  {
    id: 'deepvariant',
    num: '07',
    name: 'DeepVariant & Literature',
    headline: 'VCF quality distributions, Ensembl VEP & live Europe PMC papers.',
    description:
      'Drop VCF callsets to chart QUAL vs VAF scatter plots and Ti/Tv spectra, paired with citation-ranked literature search and BibTeX export.',
    metric: 'VCF + Lit',
    metricLabel: 'Ensembl VEP, ClinVar & Europe PMC synthesis',
    providerId: 'open_databases',
    chips: ['QUAL vs VAF', 'Ti/Tv Spectrum', 'Ensembl VEP', 'BibTeX'],
    icon: Books,
  },
];

const MARQUEE_NAMES = [
  'AlphaFold 2',
  'AlphaFold 3',
  'AlphaMissense',
  'AlphaGenome',
  'AlphaProteo',
  'Foldseek 3Di',
  'TxGemma',
  'MedGemma',
  'DeepVariant',
  'Open Targets',
  'PubChem 3D',
  'ChEMBL',
  'UniProtKB',
  'STRING PPI',
  'Europe PMC',
];

const SCRUB_STATEMENT =
  'We unified every flagship DeepMind structural, genomic, and therapeutic model into one fluid macOS workspace so researchers never lose momentum between terminals, browsers, and 3D viewers.';

const MANIFESTO_COL_1 = [
  'Modern computational biology moves faster than the interfaces built around it.',
  'Structures sit in one portal, variant pathogenicity sits in a flat CSV, regulatory splicing tracks require custom scripts, and small-molecule assays live in another tab entirely.',
  'Every handoff costs clarity. Scientists spend hours wiring parsers instead of testing biological hypotheses.',
];

const MANIFESTO_COL_2 = [
  'A real scientific workstation should feel like a precision optical instrument, not a cluttered enterprise dashboard.',
  'HIGHLIGHT::So let us decode biology in real time.',
  'One cohesive architecture from atomic coordinates to genomic tracks, framed in refractive Apple Liquid Glass and razor-thin Swiss grid geometry.',
];

const MANIFESTO_COL_3 = [
  'Open your MacBook, search any human gene, protein, variant, or compound, and inspect live 3D folds, PAE matrices, and pathogenicity heatmaps instantaneously.',
  'Zero boilerplate, zero leaked credentials, full dual-edition separation so anyone can connect their own scientific APIs in seconds.',
  'When every signal aligns on one stage, discovery accelerates.',
];

const SCRAMBLE_GLYPHS = 'ATCG@#%=*;:+-~.';

function scrambleText(text: string, seed: number, intensity: number): string {
  if (intensity <= 0.02) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '.' || ch === ',') {
      out += ch;
      continue;
    }
    const h = Math.abs(Math.sin(i * 12.9898 + seed * 78.233)) % 1;
    if (h < intensity) {
      const idx = Math.floor(((i * 7 + seed * 13) % SCRAMBLE_GLYPHS.length + SCRAMBLE_GLYPHS.length) % SCRAMBLE_GLYPHS.length);
      out += SCRAMBLE_GLYPHS[idx];
    } else {
      out += ch;
    }
  }
  return out;
}

function ScrubWord({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: ReturnType<typeof useScroll>['scrollYProgress'];
}) {
  const start = (index / total) * 0.72;
  const end = Math.min(1, start + 0.14);
  const opacity = useTransform(progress, [start, end], [0.22, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.28em]">
      {word}
    </motion.span>
  );
}

export function OverviewModule({
  onNavigate,
  onOpenConnections,
  providers,
  darkTheme,
  onSelectProtein,
}: OverviewModuleProps) {
  const reducedMotion = useReducedMotion();
  const [activePresetIdx, setActivePresetIdx] = useState(0);
  const [stageData, setStageData] = useState<AlphaFold2Result>(PREVIEW_ALPHAFOLD2);
  const [loadingStage, setLoadingStage] = useState(false);

  // Dark editorial engine showcase active index
  const [activeEngineIdx, setActiveEngineIdx] = useState(0);

  // Scroll-scrubbed statement ref
  const scrubRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: scrubProgress } = useScroll({
    target: scrubRef,
    offset: ['start 0.85', 'end 0.35'],
  });

  // Kinetic ASCII/DNA scramble manifesto interactive Liquid Glass lens state
  const manifestoRef = useRef<HTMLDivElement | null>(null);
  const [lensPos, setLensPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });
  const [scrambleTick, setScrambleTick] = useState(1);

  const openApisEnabled = Boolean(providers?.openApisEnabled);
  const liveCount =
    providers?.providers.filter((p) => p.state === 'connected' || p.state === 'ready').length ?? 0;
  const totalCount = providers?.providers.length ?? 7;

  const activePreset = STAGE_PRESETS[activePresetIdx];
  const activeEngine = ENGINE_INDEX[activeEngineIdx];

  const loadStageProtein = useCallback(
    async (accession: string) => {
      if (!openApisEnabled) {
        setStageData(PREVIEW_ALPHAFOLD2);
        return;
      }
      setLoadingStage(true);
      try {
        const res = await fetchAlphaFold2(accession, false);
        setStageData(res);
      } catch {
        setStageData(PREVIEW_ALPHAFOLD2);
      } finally {
        setLoadingStage(false);
      }
    },
    [openApisEnabled]
  );

  useEffect(() => {
    void loadStageProtein(activePreset.accession);
  }, [activePreset.accession, loadStageProtein]);

  // Subtle slow kinetic scramble tick for the Baseline manifesto field
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setScrambleTick((t) => (t + 1) % 24);
    }, 650);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  const scrubWords = useMemo(() => SCRUB_STATEMENT.split(' '), []);

  const getProviderState = (pid: ProviderId) => {
    const found = providers?.providers.find((p) => p.id === pid);
    return found?.state ?? 'disconnected';
  };

  const handleManifestoMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = manifestoRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setLensPos({ x, y, active: true });
  };

  const stepEngine = (dir: -1 | 1) => {
    soundEngine.playTick(dir > 0 ? 640 : 520, 0.02);
    setActiveEngineIdx((prev) => (prev + dir + ENGINE_INDEX.length) % ENGINE_INDEX.length);
  };

  return (
    <div className="w-full">
      {/* =====================================================================
          SECTION 1: BASELINE AGENCY 2x2 ARCHITECTURAL CROSSHAIR HERO (100dvh)
          ===================================================================== */}
      <section className="relative min-h-[calc(100dvh-58px)] w-full overflow-hidden border-b border-[var(--hairline)]">
        {/* Architectural 2x2 Full-Bleed Hairlines + Center '+' Crosshair */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-[52%] w-[1px] bg-[var(--hairline-strong)] hero-hairline-y z-10"
        />
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute left-0 right-0 top-[56%] h-[1px] bg-[var(--hairline-strong)] hero-hairline-x z-10"
        />
        <span
          aria-hidden="true"
          className="hidden lg:flex pointer-events-none absolute left-[52%] top-[56%] -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 items-center justify-center font-mono text-[18px] font-light text-[var(--ink-primary)] select-none"
        >
          +
        </span>

        <div className="grid grid-cols-1 lg:grid-cols-[52%_48%] min-h-[calc(100dvh-58px)]">
          {/* LEFT COLUMN (Top-Left + Bottom-Left Quadrants) */}
          <div className="flex flex-col justify-between">
            {/* Top-Left Quadrant: CTAs + Two-Tone Editorial Lead */}
            <div className="px-6 sm:px-10 pt-10 lg:pt-20 pb-10 lg:min-h-[56%] flex flex-col justify-end gap-7">
              <div className="flex flex-wrap items-center gap-3">
                <SplitCurtainButton
                  label="Launch AlphaFold 3D"
                  variant="primary"
                  shape="sharp"
                  onClick={() => onNavigate('alphafold2')}
                />
                <SplitCurtainButton
                  label="Connect APIs"
                  variant="default"
                  shape="sharp"
                  onClick={onOpenConnections}
                />
              </div>

              <div className="max-w-[52ch] space-y-4 text-[15px] sm:text-[16px] leading-[1.52] tracking-[-0.015em]">
                <p className="text-[var(--ink-secondary)]">
                  Computational biology grew fast across terminal flags, notebooks, and fragmented web portals.
                </p>
                <p className="text-[var(--ink-secondary)]">
                  <strong className="font-semibold text-[var(--ink-primary)]">
                    Every DeepMind engine deserves one live visual stage.
                  </strong>{' '}
                  Biotech Lab fuses protein folding, missense pathogenicity, 1Mb regulatory genomics, and therapeutic chemistry into a single native macOS Liquid Glass studio.
                </p>
              </div>
            </div>

            {/* Bottom-Left Quadrant: Baseline 3-Column Editorial KPI Strip */}
            <div className="px-6 sm:px-10 py-9 lg:py-10 lg:min-h-[44%] flex flex-col justify-end border-t border-[var(--hairline)] lg:border-t-0">
              <div className="grid grid-cols-3 gap-6 max-w-[560px]">
                <div>
                  <div className="text-[28px] sm:text-[36px] font-semibold tracking-[-0.04em] leading-none text-[var(--ink-primary)] tabular-nums">
                    8
                  </div>
                  <div className="mt-2 text-[12px] font-medium tracking-[-0.01em] text-[var(--ink-secondary)]">
                    Unified engines
                  </div>
                </div>

                <div>
                  <div className="font-editorial text-[27px] sm:text-[35px] tracking-[-0.03em] leading-none text-[var(--ink-primary)]">
                    3D live
                  </div>
                  <div className="mt-2 text-[12px] font-medium tracking-[-0.01em] text-[var(--ink-secondary)]">
                    WebGL molecular stage
                  </div>
                </div>

                <div>
                  <div className="text-[28px] sm:text-[36px] font-semibold tracking-[-0.04em] leading-none text-[var(--ink-primary)] tabular-nums">
                    {liveCount}/{totalCount}
                  </div>
                  <div className="mt-2 text-[12px] font-medium tracking-[-0.01em] text-[var(--ink-secondary)]">
                    Active endpoints
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (Top-Right + Bottom-Right Quadrants) */}
          <div className="flex flex-col justify-between">
            {/* Top-Right Quadrant: Baseline Descriptor + Vertical Quick Menu + Massive Two-Tone Display H1 */}
            <div className="px-6 sm:px-10 pt-6 lg:pt-8 pb-8 lg:min-h-[56%] flex flex-col justify-between gap-8">
              {/* Sub-header strip mirroring Baseline top-right */}
              <div className="flex flex-wrap items-start justify-between gap-6">
                <div className="text-[13px] font-medium leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] max-w-[200px]">
                  (Computational biology studio, designed and live)
                </div>

                <div className="flex items-start gap-8 text-[12.5px]">
                  <span className="text-[var(--ink-muted)] font-medium">Menu</span>
                  <div className="flex flex-col items-start gap-1">
                    {(
                      [
                        { id: 'alphafold2', label: 'AlphaFold 2' },
                        { id: 'alphafold3', label: 'AlphaFold 3' },
                        { id: 'alphagenome', label: 'AlphaGenome' },
                        { id: 'txgemma', label: 'TxGemma' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          onNavigate(item.id);
                        }}
                        className="baseline-slide-link font-medium tracking-[-0.015em] text-[var(--ink-primary)] cursor-pointer"
                      >
                        <span className="slide-arrow">
                          <ArrowUpRight size={12} weight="regular" />
                        </span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Massive Two-Tone Display Headline with Masked Line Rise */}
              <h1 className="text-[clamp(34px,3.6vw,58px)] font-semibold leading-[0.95] tracking-[-0.04em] pb-1">
                <span className="masked-line-wrap">
                  <span
                    className="masked-line-inner text-[var(--ink-secondary)]"
                    style={{ animationDelay: '60ms' }}
                  >
                    Every DeepMind engine
                  </span>
                </span>
                <span className="masked-line-wrap">
                  <span
                    className="masked-line-inner text-[var(--ink-secondary)]"
                    style={{ animationDelay: '150ms' }}
                  >
                    built for discovery.
                  </span>
                </span>
                <span className="masked-line-wrap">
                  <span
                    className="masked-line-inner text-[var(--ink-primary)]"
                    style={{ animationDelay: '240ms' }}
                  >
                    Unified in one live lab.
                  </span>
                </span>
              </h1>
            </div>

            {/* Bottom-Right Quadrant: Refractive Apple Liquid Glass 3D Molecular Showreel Stage */}
            <div className="p-5 sm:p-6 lg:min-h-[44%] flex flex-col justify-between gap-3 border-t border-[var(--hairline)] lg:border-t-0">
              <div className="relative flex-1 min-h-[285px] rounded-[18px] p-[4px] apple-liquid-glass overflow-hidden">
                <div className="relative h-full w-full rounded-[14px] overflow-hidden bg-[#07080c]">
                  <Mol3DViewer
                    data={stageData.pdbText}
                    format="pdb"
                    colorMode="plddt"
                    representation="cartoon"
                    spinning={!reducedMotion}
                    height={285}
                    darkTheme={true}
                    showLegend={false}
                  />

                  {/* Floating Obsidian Apple Liquid Glass Telemetry Pill (High Contrast Over Dark Stage) */}
                  <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
                    <div
                      className="pointer-events-auto rounded-full px-3 py-1.5 flex items-center gap-2 text-[11px] font-mono text-white border border-white/25 backdrop-blur-2xl"
                      style={{
                        background:
                          'linear-gradient(140deg, rgba(255,255,255,0.16), rgba(14,17,24,0.78))',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 24px rgba(0,0,0,0.45)',
                      }}
                    >
                      <span
                        className={clsx(
                          'w-1.5 h-1.5 rounded-full',
                          stageData.source === 'live' ? 'bg-[#3b82f6]' : 'bg-white/55'
                        )}
                      />
                      <span className="font-semibold text-white">{stageData.gene}</span>
                      <span className="text-white/75">{stageData.uniprotAccession}</span>
                      <span className="text-white/40">|</span>
                      <span className="text-white/90">pLDDT {stageData.globalPlddt.toFixed(1)}</span>
                      {loadingStage && <span className="text-white/70">loading...</span>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean switcher strip right below the showreel stage */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {STAGE_PRESETS.map((preset, idx) => {
                    const active = idx === activePresetIdx;
                    return (
                      <button
                        key={preset.accession}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          setActivePresetIdx(idx);
                        }}
                        className={clsx(
                          'px-2.5 py-1 rounded-[5px] font-mono text-[11px] border transition-colors cursor-pointer active:scale-[0.97]',
                          active
                            ? 'bg-[var(--ink-primary)] text-[var(--surface-canvas)] border-[var(--ink-primary)]'
                            : 'border-[var(--hairline-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {preset.gene}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onSelectProtein(activePreset.accession);
                  }}
                  className="baseline-underline font-mono text-[11px] text-[var(--ink-primary)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <span>Inspect {activePreset.gene} full 3D</span>
                  <ArrowUpRight size={12} weight="regular" className="shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: FULL-BLEED OBSIDIAN #111214 ENGINE TAKEOVER (Baseline Style)
          ===================================================================== */}
      <section className="relative w-full bg-[#111214] text-[#f4f5f7] border-b border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-[32%_68%]">
          {/* Left Sticky Narrative Rail */}
          <div className="relative px-6 sm:px-10 py-14 lg:py-16 lg:border-r border-white/12 flex flex-col justify-between gap-12">
            {/* Crosshair at top-right seam */}
            <span
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute -right-[7px] top-6 font-mono text-[16px] text-white/50 select-none"
            >
              +
            </span>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onNavigate(activeEngine.id);
                  }}
                  className="px-4 py-2 bg-white text-[#0d0e11] text-[12.5px] font-medium tracking-[-0.015em] inline-flex items-center gap-2 hover:bg-[#0055ff] hover:text-white transition-colors cursor-pointer active:scale-[0.97]"
                >
                  <span>Open {activeEngine.name}</span>
                  <ArrowUpRight size={13} weight="regular" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                  className="px-4 py-2 bg-white/12 text-white text-[12.5px] font-medium tracking-[-0.015em] inline-flex items-center gap-2 hover:bg-white/22 transition-colors cursor-pointer active:scale-[0.97]"
                >
                  <span>API Status</span>
                  <PlugsConnected size={13} weight="light" />
                </button>
              </div>

              <div className="space-y-4 text-[14.5px] leading-[1.55] tracking-[-0.01em] text-white/62 max-w-[38ch]">
                <p className="text-white font-medium">
                  Seven specialized scientific workbenches built as one instrument.
                </p>
                <p>
                  Hover any engine on the right to inspect its live optical telemetry card, or click directly to open its full interactive visual canvas.
                </p>
              </div>
            </div>

            {/* Bottom Baseline Counter + Progress Bar + Editorial Metric */}
            <div className="space-y-4 pt-8 border-t border-white/12">
              <div className="flex items-center justify-between text-white/60">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stepEngine(-1)}
                    aria-label="Previous engine"
                    className="w-8 h-8 rounded-[4px] border border-white/15 inline-flex items-center justify-center hover:bg-white hover:text-black transition-colors cursor-pointer"
                  >
                    <ArrowLeft size={14} weight="regular" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepEngine(1)}
                    aria-label="Next engine"
                    className="w-8 h-8 rounded-[4px] border border-white/15 inline-flex items-center justify-center hover:bg-white hover:text-black transition-colors cursor-pointer"
                  >
                    <ArrowRight size={14} weight="regular" />
                  </button>
                </div>
                <span className="font-mono text-[12px] tabular-nums">
                  {activeEngineIdx + 1}/{ENGINE_INDEX.length}
                </span>
              </div>

              <div className="flex items-baseline gap-4">
                <span className="font-editorial text-[44px] sm:text-[52px] leading-none tracking-[-0.03em] text-white">
                  {activeEngine.metric}
                </span>
                <span className="text-[12px] leading-[1.35] text-white/58 max-w-[180px]">
                  {activeEngine.metricLabel}
                </span>
              </div>

              {/* 3px Baseline progress underline */}
              <div className="h-[3px] w-full bg-white/12 overflow-hidden">
                <motion.div
                  className="h-full bg-[#0055ff]"
                  animate={{
                    width: `${((activeEngineIdx + 1) / ENGINE_INDEX.length) * 100}%`,
                  }}
                  transition={{ duration: 0.45, ease: [0.19, 1, 0.22, 1] }}
                />
              </div>
            </div>
          </div>

          {/* Right Expansive Interactive Engine Index (Baseline Somnia/Takeover Rows + Liquid Glass Preview Lens) */}
          <div className="px-6 sm:px-10 py-14 lg:py-16 flex flex-col justify-between gap-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeEngine.chips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-[6px] border border-white/25 px-2 py-1 font-mono text-[11px] leading-none text-white/75"
                  >
                    {chip}
                  </span>
                ))}
              </div>
              <span className="font-mono text-[11px] text-white/45 uppercase">
                Live Scientific Index (01-07)
              </span>
            </div>

            {/* Interactive Hover-Reveal Rows */}
            <div className="divide-y divide-white/12 border-y border-white/12">
              {ENGINE_INDEX.map((engine, idx) => {
                const isSelected = idx === activeEngineIdx;
                const Icon = engine.icon;
                const pState = getProviderState(engine.providerId);
                const isLive = pState === 'connected' || pState === 'ready';

                return (
                  <div
                    key={engine.id}
                    onMouseEnter={() => setActiveEngineIdx(idx)}
                    onClick={() => {
                      soundEngine.playTick(650, 0.024);
                      onNavigate(engine.id);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate(engine.id);
                      }
                    }}
                    className={clsx(
                      'group relative py-5 sm:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors cursor-pointer',
                      isSelected ? 'text-white' : 'text-white/55 hover:text-white'
                    )}
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={clsx(
                          'font-mono text-[12px] tabular-nums transition-colors',
                          isSelected ? 'text-[#4d8dff]' : 'text-white/35'
                        )}
                      >
                        ({engine.num})
                      </span>
                      <div className="min-w-0">
                        <div className="text-[22px] sm:text-[28px] font-medium tracking-[-0.03em] leading-tight flex items-center gap-3">
                          <span>{engine.name}</span>
                          <span
                            className={clsx(
                              'w-1.5 h-1.5 rounded-full shrink-0',
                              isLive ? 'bg-[#0055ff]' : 'bg-white/25'
                            )}
                          />
                        </div>
                        {isSelected && (
                          <motion.p
                            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.35, ease: [0.19, 1, 0.22, 1] }}
                            className="mt-1.5 text-[13.5px] leading-[1.45] text-white/62 max-w-[54ch]"
                          >
                            {engine.description}
                          </motion.p>
                        )}
                      </div>
                    </div>

                    {/* Floating Apple Liquid Glass Optical Badge on Active Row */}
                    <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                      {isSelected && (
                        <motion.div
                          layoutId="engine-preview-glass-badge"
                          transition={{ duration: 0.42, ease: [0.19, 1, 0.22, 1] }}
                          className="rounded-[14px] px-4 py-3 border border-white/25 backdrop-blur-2xl flex items-center gap-3"
                          style={{
                            background:
                              'linear-gradient(145deg, rgba(255,255,255,0.16) 0%, rgba(20,24,34,0.82) 100%)',
                            boxShadow:
                              'inset 0 1px 0 rgba(255,255,255,0.34), 0 18px 42px rgba(0,0,0,0.45)',
                          }}
                        >
                          <span className="w-9 h-9 rounded-[10px] bg-white text-[#0d0e11] flex items-center justify-center shrink-0">
                            <Icon size={19} weight="regular" />
                          </span>
                          <div className="text-left">
                            <div className="font-mono text-[10px] uppercase text-white/65">
                              {isLive ? 'Live Ready' : 'Interface Preview'}
                            </div>
                            <div className="text-[12.5px] font-medium text-white inline-flex items-center gap-1 whitespace-nowrap">
                              <span>Launch Workbench</span>
                              <ArrowUpRight size={13} weight="regular" />
                            </div>
                          </div>
                        </motion.div>
                      )}
                      {!isSelected && (
                        <ArrowUpRight
                          size={18}
                          weight="light"
                          className="text-white/30 group-hover:text-white transition-colors"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: SCROLL-SCRUBBED WORD REVEAL + EDGE-MASKED ENGINE MARQUEE
          ===================================================================== */}
      <section
        ref={scrubRef}
        className="relative w-full py-24 sm:py-32 border-b border-[var(--hairline)]"
        style={{ backgroundColor: 'var(--surface-editorial-light)' }}
      >
        <div className="max-w-[1380px] mx-auto px-6 sm:px-10 space-y-20">
          {/* Oversized Scroll-Scrubbed Statement */}
          <p className="text-[clamp(26px,3.3vw,50px)] font-semibold leading-[1.12] tracking-[-0.035em] text-[var(--ink-primary)] max-w-[34ch]">
            {scrubWords.map((word, idx) => (
              <ScrubWord
                key={`${word}-${idx}`}
                word={word}
                index={idx}
                total={scrubWords.length}
                progress={scrubProgress}
              />
            ))}
          </p>

          {/* Baseline Edge-Masked Infinite Marquee (Max 1 per page) */}
          <div className="baseline-marquee-mask overflow-hidden py-4 border-y border-[var(--hairline)]">
            <div className="baseline-marquee-track items-center gap-12">
              {[...MARQUEE_NAMES, ...MARQUEE_NAMES, ...MARQUEE_NAMES].map((name, idx) => (
                <div
                  key={`${name}-${idx}`}
                  className="inline-flex items-center gap-4 text-[18px] sm:text-[21px] font-semibold tracking-[-0.03em] text-[var(--ink-primary)]/72 whitespace-nowrap select-none"
                >
                  <Atom size={16} weight="light" className="text-[var(--accent-cobalt)] opacity-75" />
                  <span>{name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: INTERACTIVE 3-COLUMN DNA/ASCII SCRAMBLE MANIFESTO
          WITH REFRACTIVE APPLE LIQUID GLASS UNSCRAMBLING LENS (Baseline Signature)
          ===================================================================== */}
      <section
        ref={manifestoRef}
        onPointerMove={handleManifestoMove}
        onPointerLeave={() => setLensPos((prev) => ({ ...prev, active: false }))}
        className="relative w-full py-24 sm:py-32 overflow-hidden border-b border-[var(--hairline)] select-none"
        style={{ backgroundColor: 'var(--surface-editorial-light)' }}
      >
        {/* Floating Refractive Liquid Glass Optical Lens following cursor */}
        {lensPos.active && !reducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute z-20 w-[220px] h-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 backdrop-blur-[0.6px]"
            style={{
              left: `${lensPos.x}%`,
              top: `${lensPos.y}%`,
              background:
                'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.32), rgba(0,85,255,0.06) 58%, rgba(255,255,255,0.12) 100%)',
              boxShadow:
                'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -2px 4px rgba(0,85,255,0.18), 0 18px 48px rgba(0,0,0,0.09)',
            }}
          />
        )}

        <div className="relative z-10 max-w-[1380px] mx-auto px-6 sm:px-10">
          <div className="mb-8 flex items-center justify-between text-[11px] font-mono text-[var(--ink-muted)]">
            <span>KINETIC SEQUENCE FIELD / MOVE CURSOR TO FOCUS GLASS LENS</span>
            <span>(004)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14 text-[15px] sm:text-[16.5px] leading-[1.58] tracking-[-0.015em]">
            {[MANIFESTO_COL_1, MANIFESTO_COL_2, MANIFESTO_COL_3].map((col, colIdx) => {
              // Compute proximity of this column to the pointer lens
              const colCenterPct = colIdx === 0 ? 18 : colIdx === 1 ? 50 : 82;
              const dist = lensPos.active ? Math.abs(lensPos.x - colCenterPct) : 45;
              const scrambleIntensity =
                reducedMotion
                  ? 0
                  : colIdx === 1 && !lensPos.active
                  ? 0.08
                  : Math.min(0.58, Math.max(0, (dist - 12) / 72));

              return (
                <div key={colIdx} className="space-y-6">
                  {col.map((para, pIdx) => {
                    if (para.startsWith('HIGHLIGHT::')) {
                      return (
                        <p
                          key={pIdx}
                          className="text-[20px] sm:text-[23px] font-semibold tracking-[-0.03em] leading-[1.2] text-[#0055ff]"
                        >
                          {para.replace('HIGHLIGHT::', '')}
                        </p>
                      );
                    }
                    const display = scrambleText(para, scrambleTick + colIdx * 3 + pIdx, scrambleIntensity);
                    return (
                      <p
                        key={pIdx}
                        className="font-mono text-[13.5px] sm:text-[14px] leading-[1.65] transition-colors duration-300"
                        style={{
                          color:
                            scrambleIntensity < 0.14
                              ? 'var(--ink-primary)'
                              : 'var(--ink-secondary)',
                        }}
                      >
                        {display}
                      </p>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: FULL-BLEED DARK ARCHITECTURAL FINALE + BASELINE FOOTER
          ===================================================================== */}
      <section className="relative w-full min-h-[540px] bg-[#0c0d10] text-white overflow-hidden flex flex-col justify-between border-b border-white/10">
        {/* 12 Subtle Architectural Vertical Hairline Grid Columns (Baseline Finale Signature) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-6 lg:grid-cols-12"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="border-r border-white/[0.06] h-full" />
          ))}
        </div>

        {/* Soft refractive cobalt radial bloom behind center CTA */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(48% 55% at 50% 48%, rgba(0, 85, 255, 0.22) 0%, rgba(12, 13, 16, 0.92) 70%)',
          }}
        />

        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 py-24">
          <h2 className="text-[clamp(32px,4.2vw,62px)] font-semibold leading-[0.98] tracking-[-0.04em] max-w-[16ch]">
            Let us inspect the molecules behind the data.
          </h2>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <SplitCurtainButton
              label="Open AlphaFold 2"
              variant="cobalt"
              shape="sharp"
              onClick={() => onNavigate('alphafold2')}
            />
            <button
              type="button"
              onClick={() => {
                soundEngine.playTick();
                onOpenConnections();
              }}
              className="px-5 py-[11px] bg-white/12 text-white text-[13px] font-medium tracking-[-0.015em] border border-white/20 hover:bg-white hover:text-[#0d0e11] transition-colors cursor-pointer"
            >
              Configure API Connectors
            </button>
          </div>
        </div>

        <div className="relative z-10 px-6 sm:px-10 py-6 flex flex-wrap items-end justify-between gap-4 border-t border-white/10 text-[12px] text-white/48">
          <div className="max-w-[44ch] space-y-1">
            <div className="text-white/80 font-medium">Research Use Notice</div>
            <p>
              Computational outputs from AlphaFold, AlphaMissense, AlphaGenome, and TxGemma are for non-commercial molecular research only.
            </p>
          </div>
          <div className="font-mono text-[11px] text-white/45">
            MACOS LIQUID GLASS / BASELINE ARCHITECTURE
          </div>
        </div>
      </section>

      {/* Baseline Compact Editorial Footer with Self-Drawing Molecular Signature */}
      <footer className="relative w-full bg-[#090a0d] text-white px-6 sm:px-10 pt-14 pb-28">
        <div className="max-w-[1380px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-10 pb-14 border-b border-white/10">
          <div className="space-y-3">
            <div className="font-editorial text-[15px] text-white/45 lowercase">structures</div>
            <div className="flex flex-col items-start gap-1.5 text-[13px]">
              <button
                type="button"
                onClick={() => onNavigate('alphafold2')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>AlphaFold 2 / DB</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('alphafold3')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>AlphaFold 3 Complex</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('alphaproteo')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>AlphaProteo & Foldseek</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-editorial text-[15px] text-white/45 lowercase">genomics</div>
            <div className="flex flex-col items-start gap-1.5 text-[13px]">
              <button
                type="button"
                onClick={() => onNavigate('alphamissense')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>AlphaMissense 19xL</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('alphagenome')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>AlphaGenome 1Mb</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('deepvariant')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>DeepVariant & VCF</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-editorial text-[15px] text-white/45 lowercase">therapeutics</div>
            <div className="flex flex-col items-start gap-1.5 text-[13px]">
              <button
                type="button"
                onClick={() => onNavigate('txgemma')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>TxGemma & MedGemma</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('txgemma')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>Open Targets GraphQL</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('deepvariant')}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>Europe PMC Literature</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-editorial text-[15px] text-white/45 lowercase">connections</div>
            <div className="flex flex-col items-start gap-1.5 text-[13px]">
              <button
                type="button"
                onClick={onOpenConnections}
                className="baseline-slide-link text-white cursor-pointer"
              >
                <span className="slide-arrow"><ArrowUpRight size={12} /></span>
                <span>Manage API Keys</span>
              </button>
              <span className="text-[12px] text-white/42 font-mono">
                {providers?.edition === 'personal' ? 'Edition: Personal Live' : 'Edition: Public Interface'}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Philosophy + Self-Drawing Molecular Helix Signature + Oversized Biotech Lab Bar Mark */}
        <div className="max-w-[1380px] mx-auto pt-10 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-8">
          <div className="space-y-3 max-w-[36ch]">
            <div className="font-editorial text-[14px] text-white/48 lowercase">philosophy</div>
            <p className="text-[13px] leading-[1.55] text-white/58">
              Scientific software should carry the same visual clarity and tactile speed as the instruments in the wet lab.
            </p>
            {/* Self-drawing SVG wave signature inspired by Baseline footer */}
            <svg
              width="148"
              height="28"
              viewBox="0 0 148 28"
              fill="none"
              aria-hidden="true"
              className="opacity-75"
            >
              <motion.path
                d="M2 18 C 18 2, 34 26, 52 10 C 70 -2, 86 26, 106 12 C 122 2, 134 19, 146 11"
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeLinecap="round"
                initial={{ pathLength: reducedMotion ? 1 : 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 1.4, ease: [0.6, 0, 0.3, 1] }}
              />
              <motion.path
                d="M2 10 C 18 26, 34 2, 52 18 C 70 26, 86 2, 106 16 C 122 24, 134 9, 146 17"
                stroke="#0055ff"
                strokeWidth="1.2"
                strokeLinecap="round"
                initial={{ pathLength: reducedMotion ? 1 : 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 1.5, delay: 0.15, ease: [0.6, 0, 0.3, 1] }}
              />
            </svg>
          </div>

          <BiotechLabLogo className="text-white scale-110 origin-bottom-right" />
        </div>
      </footer>
    </div>
  );
}

export default OverviewModule;
