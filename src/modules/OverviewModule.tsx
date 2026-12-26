import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Atom,
  Brain,
  CirclesThreePlus,
  Cube,
  Dna,
  Flask,
  GitBranch,
  Pause,
  Play,
  PlugsConnected,
  Pulse,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import { fetchAlphaFold2, type ProvidersResponse } from '../lib/apiClient';
import { PREVIEW_ALPHAFOLD2, PREVIEW_ALPHAGENOME } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaFold2Result, ConnectionState, ModuleId, ProviderId } from '../lib/types';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

export interface OverviewModuleProps {
  onNavigate: (mod: ModuleId) => void;
  onOpenConnections: () => void;
  providers: ProvidersResponse | null;
  darkTheme: boolean;
  onSelectProtein: (acc: string) => void;
}

interface HeroProteinPreset {
  accession: string;
  gene: string;
  label: string;
  subtitle: string;
}

const HERO_PROTEINS: HeroProteinPreset[] = [
  { accession: 'P04637', gene: 'TP53', label: 'TP53', subtitle: 'Tumor suppressor p53' },
  { accession: 'P00533', gene: 'EGFR', label: 'EGFR', subtitle: 'Receptor tyrosine kinase' },
  { accession: 'P68871', gene: 'HBB', label: 'HBB', subtitle: 'Hemoglobin beta subunit' },
];

interface BentoToolItem {
  numeral: string;
  id: ModuleId;
  providerId: ProviderId;
  title: string;
  capability: string;
  tags: string[];
  featured?: 'alphafold2' | 'alphagenome';
  colSpanClass: string;
  icon: typeof Atom;
}

const BENTO_TOOLS: BentoToolItem[] = [
  {
    numeral: '01',
    id: 'alphafold2',
    providerId: 'alphafold_db',
    title: 'AlphaFold 2 / DB',
    capability: '3D atomic folds, PAE rigid domains, and per-residue pLDDT inspection from live EBI endpoints.',
    tags: ['mmCIF', 'PAE', 'pLDDT', 'UniProtKB'],
    featured: 'alphafold2',
    colSpanClass: 'md:col-span-2 lg:col-span-7',
    icon: Atom,
  },
  {
    numeral: '02',
    id: 'alphafold3',
    providerId: 'alphafold3_cloud',
    title: 'AlphaFold 3 Complex',
    capability: 'Multi-chain protein, DNA, RNA, PTM, and ligand composer with local CIF and ipTM heatmaps.',
    tags: ['Schema v4', 'PTMs', 'ipTM', 'L4 / A100'],
    colSpanClass: 'md:col-span-1 lg:col-span-5',
    icon: CirclesThreePlus,
  },
  {
    numeral: '03',
    id: 'alphamissense',
    providerId: 'alphamissense',
    title: 'AlphaMissense',
    capability: '19xL proteome-wide substitution pathogenicity matrices mapped directly onto 3D structures.',
    tags: ['19xL Matrix', 'Hotspots', 'CSV'],
    colSpanClass: 'md:col-span-1 lg:col-span-3',
    icon: ShieldCheck,
  },
  {
    numeral: '04',
    id: 'alphagenome',
    providerId: 'alphagenome',
    title: 'AlphaGenome v2',
    capability: '1Mb multimodal DNA regulatory tracks, splice junction arcs, and Atlas AVI variant scoring.',
    tags: ['1Mb Tracks', 'Splicing', 'AVI', 'Ensembl'],
    featured: 'alphagenome',
    colSpanClass: 'md:col-span-2 lg:col-span-6',
    icon: Dna,
  },
  {
    numeral: '05',
    id: 'alphaproteo',
    providerId: 'foldseek',
    title: 'AlphaProteo & Foldseek',
    capability: '3Di structural alignment against AFDB50 and PDB100 paired with binder hotspot discovery.',
    tags: ['3Di Search', 'Binders', 'STRING'],
    colSpanClass: 'md:col-span-1 lg:col-span-3',
    icon: Cube,
  },
  {
    numeral: '06',
    id: 'txgemma',
    providerId: 'gemini_txgemma',
    title: 'TxGemma & MedGemma',
    capability: 'Therapeutic ADMET reasoning fused with PubChem 3D conformers and ChEMBL bioassays.',
    tags: ['ADMET', 'PubChem', 'ChEMBL', 'Gemini Bio'],
    colSpanClass: 'md:col-span-1 lg:col-span-5',
    icon: Flask,
  },
  {
    numeral: '07',
    id: 'deepvariant',
    providerId: 'open_databases',
    title: 'DeepVariant & Open Targets',
    capability: 'Clinical variant annotation, ClinVar concordance, disease genetics, and Europe PMC literature.',
    tags: ['VCF', 'ClinVar', 'Open Targets', 'Europe PMC'],
    colSpanClass: 'md:col-span-2 lg:col-span-7',
    icon: GitBranch,
  },
];

function statusStyle(state: ConnectionState): { dot: string; label: string } {
  switch (state) {
    case 'connected':
      return { dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]', label: 'Live' };
    case 'ready':
      return { dot: 'bg-[#0055ff] shadow-[0_0_8px_rgba(0,85,255,0.65)]', label: 'Ready' };
    case 'needs_key':
      return { dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]', label: 'Key Needed' };
    case 'error':
      return { dot: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.55)]', label: 'Error' };
    default:
      return { dot: 'bg-[var(--ink-muted)]', label: 'Standby' };
  }
}

function MiniPlddtSparkline({ values }: { values: number[] }) {
  const pathData = useMemo(() => {
    const sample = values.length > 0 ? values : PREVIEW_ALPHAFOLD2.perResiduePlddt;
    const width = 260;
    const height = 44;
    const step = Math.max(1, Math.floor(sample.length / 64));
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < sample.length; i += step) {
      const x = (i / Math.max(1, sample.length - 1)) * width;
      const clamped = Math.max(25, Math.min(100, sample[i]));
      const y = height - ((clamped - 25) / 75) * (height - 8) - 4;
      pts.push([x, y]);
    }
    const line = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const area = `${line} L${width},${height} L0,${height} Z`;
    return { line, area };
  }, [values]);

  return (
    <svg
      viewBox="0 0 260 44"
      className="h-11 w-full overflow-visible"
      role="img"
      aria-label="Per-residue pLDDT confidence profile sparkline"
    >
      <defs>
        <linearGradient id="overviewPlddtGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0055ff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0055ff" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <line x1="0" y1="12" x2="260" y2="12" stroke="var(--hairline)" strokeDasharray="2 4" strokeWidth="1" />
      <line x1="0" y1="28" x2="260" y2="28" stroke="var(--hairline)" strokeDasharray="2 4" strokeWidth="1" />
      <path d={pathData.area} fill="url(#overviewPlddtGrad)" />
      <path d={pathData.line} fill="none" stroke="var(--accent-cobalt)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function MiniGenomeTrackMotif() {
  const { refLine, altLine } = useMemo(() => {
    const pts = PREVIEW_ALPHAGENOME.tracks.rnaSeq;
    const width = 260;
    const height = 44;
    const mapPath = (key: 'ref' | 'alt') =>
      pts
        .map((pt, idx) => {
          const x = (idx / Math.max(1, pts.length - 1)) * width;
          const y = height - Math.min(1, pt[key]) * (height - 10) - 4;
          return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return { refLine: mapPath('ref'), altLine: mapPath('alt') };
  }, []);

  return (
    <svg
      viewBox="0 0 260 44"
      className="h-11 w-full overflow-visible"
      role="img"
      aria-label="AlphaGenome Ref versus Alt regulatory coverage sparkline"
    >
      <line x1="130" y1="2" x2="130" y2="42" stroke="var(--accent-cobalt)" strokeDasharray="2 3" strokeOpacity="0.5" />
      <path
        d="M52,38 Q130,6 208,38"
        fill="none"
        stroke="var(--hairline-strong)"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <path d={refLine} fill="none" stroke="var(--ink-secondary)" strokeWidth="1.25" strokeOpacity="0.65" />
      <path d={altLine} fill="none" stroke="var(--accent-cobalt)" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function OverviewModule({
  onNavigate,
  onOpenConnections,
  providers,
  darkTheme,
  onSelectProtein,
}: OverviewModuleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeAcc, setActiveAcc] = useState<string>('P04637');
  const [heroStructure, setHeroStructure] = useState<AlphaFold2Result>(PREVIEW_ALPHAFOLD2);
  const [loadingHero, setLoadingHero] = useState<boolean>(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [spinning, setSpinning] = useState<boolean>(true);

  const openApisEnabled = Boolean(providers?.openApisEnabled);

  useEffect(() => {
    let cancelled = false;
    setLoadingHero(true);
    setHeroError(null);

    fetchAlphaFold2(activeAcc, !openApisEnabled)
      .then((res) => {
        if (!cancelled) {
          setHeroStructure(res);
          setLoadingHero(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setHeroError(err instanceof Error ? err.message : 'Unable to fetch structure');
          setHeroStructure(PREVIEW_ALPHAFOLD2);
          setLoadingHero(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAcc, openApisEnabled]);

  const providerMap = useMemo(() => {
    const map = new Map<ProviderId, ConnectionState>();
    for (const p of providers?.providers ?? []) {
      map.set(p.id, p.state);
    }
    return map;
  }, [providers]);

  const totalProviders = providers?.providers.length || 7;
  const connectedCount = useMemo(() => {
    if (!providers?.providers.length) return 0;
    return providers.providers.filter((p) => p.state === 'connected' || p.state === 'ready').length;
  }, [providers]);

  const activePreset = HERO_PROTEINS.find((p) => p.accession === activeAcc) || HERO_PROTEINS[0];

  const handleSwitchProtein = (acc: string) => {
    soundEngine.playTick(680, 0.022);
    setActiveAcc(acc);
  };

  const handleInspectActiveInAF2 = () => {
    soundEngine.playSuccess();
    onSelectProtein(activeAcc);
    onNavigate('alphafold2');
  };

  return (
    <div className="space-y-8 pb-6">
      {/* HERO SECTION: Authentic Baseline 2x2 Quadrant Grid inside Apple Liquid Glass Shell */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
        className="liquid-glass-shell"
      >
        <div className="liquid-glass-core relative overflow-hidden">
          {/* Subtle top refractive highlight glow */}
          <div
            className="pointer-events-none absolute -top-24 left-1/4 h-52 w-2/3 rounded-full opacity-45 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, var(--accent-cobalt-soft) 0%, transparent 72%)',
            }}
          />

          {/* 2x2 Architectural Quadrant Grid */}
          <div className="relative grid grid-cols-1 lg:grid-cols-2">
            {/* QUADRANT 1 (Top-Left): Status Tag + Two-Tone Display Headline + Concise Subtext */}
            <div
              className="relative flex flex-col justify-between gap-6 border-b p-6 sm:p-8 lg:min-h-[340px] lg:border-r"
              style={{ borderColor: 'var(--hairline)' }}
            >
              {/* Exact Center + Crosshair Intersection locked to the 2x2 grid hairline crossing */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 z-20 hidden translate-x-1/2 translate-y-1/2 lg:flex items-center justify-center"
              >
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full font-mono text-sm leading-none"
                  style={{
                    background: 'var(--surface-glass-elevated)',
                    border: '1px solid var(--hairline-strong)',
                    color: 'var(--ink-primary)',
                    boxShadow: 'inset 0 1px 0 var(--glass-specular-top)',
                  }}
                >
                  +
                </div>
              </div>
              {/* Top-left corner architectural crosshair */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-2.5 font-mono text-[11px] select-none"
                style={{ color: 'var(--ink-muted)' }}
              >
                +
              </span>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-3 py-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: openApisEnabled ? '#34d399' : 'var(--accent-cobalt)',
                      boxShadow: openApisEnabled
                        ? '0 0 8px rgba(52, 211, 153, 0.7)'
                        : '0 0 8px var(--accent-cobalt-glow)',
                    }}
                  />
                  <span
                    className="font-mono text-[11px] uppercase tracking-[0.06em]"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    Biotech Google Lab
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    /
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {openApisEnabled ? 'Live Scientific Mesh' : 'Curated Preview'}
                  </span>
                </div>

                <span className="baseline-chip">v2.4 Swiss Glass</span>
              </div>

              <div className="space-y-4">
                <h1 className="text-[clamp(1.95rem,3.3vw,3.15rem)] font-medium leading-[1.05] tracking-[-0.038em]">
                  <span className="masked-line-wrap">
                    <motion.span
                      className="block"
                      style={{ color: 'var(--ink-secondary)' }}
                      initial={prefersReducedMotion ? false : { y: '112%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      transition={{ duration: 0.72, ease: EASE_OUT_EXPO }}
                    >
                      DeepMind biological engines,
                    </motion.span>
                  </span>
                  <span className="masked-line-wrap">
                    <motion.span
                      className="block"
                      style={{ color: 'var(--ink-primary)' }}
                      initial={prefersReducedMotion ? false : { y: '112%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      transition={{ duration: 0.78, delay: 0.08, ease: EASE_OUT_EXPO }}
                    >
                      unified in one live lab.
                    </motion.span>
                  </span>
                </h1>

                <p
                  className="max-w-lg text-[15px] leading-relaxed"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Inspect 3D protein folds, multi-chain complexes, variant pathogenicity, and regulatory genomics directly from live APIs.
                </p>
              </div>
            </div>

            {/* QUADRANT 2 (Top-Right): LIVE Interactive 3D WebGL Protein Stage */}
            <div
              className="relative flex flex-col justify-between gap-3 border-b p-4 sm:p-5 lg:min-h-[340px]"
              style={{ borderColor: 'var(--hairline)' }}
            >
              {/* Clean Stage Header Bar above Mol3DViewer (zero overlap with internal HUD) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-3 py-1">
                    <Atom size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                    <span className="font-mono text-[11px] font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {heroStructure.uniprotAccession}
                    </span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {heroStructure.gene || activePreset.gene}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                      style={{
                        background:
                          heroStructure.source === 'live'
                            ? 'rgba(16, 185, 129, 0.16)'
                            : 'var(--accent-cobalt-soft)',
                        color: heroStructure.source === 'live' ? '#34d399' : 'var(--accent-cobalt)',
                      }}
                    >
                      {heroStructure.source === 'live' ? 'LIVE AFDB' : 'PREVIEW'}
                    </span>
                  </div>

                  <span className="baseline-chip tabular-nums">
                    pLDDT {heroStructure.globalPlddt.toFixed(1)} | {heroStructure.sequenceLength} aa | v{heroStructure.modelVersion}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setSpinning((s) => !s);
                    }}
                    className="liquid-glass-pill flex h-7 w-7 items-center justify-center rounded-full transition-transform active:scale-[0.95]"
                    style={{ color: 'var(--ink-primary)' }}
                    title={spinning ? 'Pause rotation' : 'Resume rotation'}
                    aria-label={spinning ? 'Pause 3D rotation' : 'Resume 3D rotation'}
                  >
                    {spinning ? <Pause size={13} weight="regular" /> : <Play size={13} weight="regular" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleInspectActiveInAF2}
                    className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] transition-transform hover:border-[#0055ff] active:scale-[0.97]"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    Inspect
                    <ArrowUpRight size={12} weight="regular" />
                  </button>
                </div>
              </div>

              {/* Live 3Dmol WebGL Viewer */}
              <div className="relative overflow-hidden rounded-[18px] border" style={{ borderColor: 'var(--hairline-strong)' }}>
                <Mol3DViewer
                  data={heroStructure.pdbText}
                  format="pdb"
                  colorMode="plddt"
                  representation="cartoon"
                  spinning={spinning}
                  height={292}
                  darkTheme={darkTheme}
                />

                {loadingHero && (
                  <div
                    className="absolute inset-0 z-30 flex items-center justify-center backdrop-blur-sm"
                    style={{ background: 'rgba(7, 9, 14, 0.42)' }}
                  >
                    <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-xs text-white">
                      <Pulse size={14} weight="regular" className="animate-pulse text-[#0055ff]" />
                      Loading {activeAcc} coordinates...
                    </div>
                  </div>
                )}
              </div>

              {heroError && (
                <p className="font-mono text-[11px] text-amber-400">
                  Fallback preview active: {heroError}
                </p>
              )}
            </div>

            {/* QUADRANT 3 (Bottom-Left): Dual Split-Curtain CTAs + 3-Column KPI Strip */}
            <div
              className="flex flex-col justify-between gap-6 border-b p-6 sm:p-8 lg:border-b-0 lg:border-r"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <SplitCurtainButton
                  label="Launch AlphaFold 3D"
                  variant="cobalt"
                  icon={<Atom size={15} weight="regular" />}
                  onClick={() => {
                    soundEngine.playSuccess();
                    onSelectProtein(activeAcc);
                    onNavigate('alphafold2');
                  }}
                />
                <SplitCurtainButton
                  label="Connect APIs"
                  variant="default"
                  icon={<PlugsConnected size={15} weight="regular" />}
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                />
              </div>

              <div className="baseline-dashed-rule" />

              {/* 3-Column KPI Strip: Geist bold numerals + Hedvig editorial italic accents */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className="text-2xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[28px]"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      8
                    </span>
                    <span
                      className="font-editorial text-sm italic sm:text-base"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Modules
                    </span>
                  </div>
                  <p className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Full biotech stack
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenConnections}
                  className="group space-y-0.5 text-left transition-transform active:scale-[0.98]"
                >
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className="text-2xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[28px]"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {connectedCount}/{totalProviders}
                    </span>
                    <span
                      className="font-editorial text-sm italic transition-colors group-hover:text-[#0055ff] sm:text-base"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Live APIs
                    </span>
                  </div>
                  <p className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {openApisEnabled ? 'EBI & Open Bio active' : 'Click to connect'}
                  </p>
                </button>

                <div className="space-y-0.5">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className="text-2xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[28px]"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      3D
                    </span>
                    <span
                      className="font-editorial text-sm italic sm:text-base"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      WebGL
                    </span>
                  </div>
                  <p className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Real-time GPU stage
                  </p>
                </div>
              </div>
            </div>

            {/* QUADRANT 4 (Bottom-Right): Quick-Switch Protein Chips + Live Stage Telemetry */}
            <div className="flex flex-col justify-between gap-5 p-6 sm:p-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-[11px] uppercase tracking-[0.06em]"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Quick Switch 3D Stage
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {activePreset.subtitle}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {HERO_PROTEINS.map((preset) => {
                    const isActive = preset.accession === activeAcc;
                    return (
                      <button
                        key={preset.accession}
                        type="button"
                        onClick={() => handleSwitchProtein(preset.accession)}
                        className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 font-mono text-xs transition-all active:scale-[0.98]"
                        style={{
                          background: isActive ? 'var(--accent-cobalt)' : 'var(--surface-glass-pill)',
                          color: isActive ? '#ffffff' : 'var(--ink-primary)',
                          border: isActive
                            ? '1px solid var(--accent-cobalt)'
                            : '1px solid var(--hairline-strong)',
                          boxShadow: isActive ? '0 8px 22px var(--accent-cobalt-glow)' : 'none',
                        }}
                      >
                        <span className="font-semibold">{preset.label}</span>
                        <span style={{ opacity: isActive ? 0.82 : 0.58 }}>{preset.accession}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Confidence Composition Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span style={{ color: 'var(--ink-secondary)' }}>
                    pLDDT Distribution ({heroStructure.gene || activePreset.gene})
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                    {(heroStructure.fractionVeryHigh * 100).toFixed(0)}% Very High
                  </span>
                </div>
                <div
                  className="flex h-2 w-full overflow-hidden rounded-full"
                  style={{ background: 'var(--hairline)' }}
                >
                  <div
                    style={{
                      width: `${Math.max(4, heroStructure.fractionVeryHigh * 100)}%`,
                      backgroundColor: '#0055ff',
                    }}
                    title="Very High (>90)"
                  />
                  <div
                    style={{
                      width: `${Math.max(2, heroStructure.fractionConfident * 100)}%`,
                      backgroundColor: '#60a5fa',
                    }}
                    title="Confident (70-90)"
                  />
                  <div
                    style={{
                      width: `${Math.max(2, heroStructure.fractionLow * 100)}%`,
                      backgroundColor: '#fbbf24',
                    }}
                    title="Low (50-70)"
                  />
                  <div
                    style={{
                      width: `${Math.max(2, heroStructure.fractionVeryLow * 100)}%`,
                      backgroundColor: '#f97316',
                    }}
                    title="Very Low (<50)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* SECTION HEADER: Asymmetric 7-Tool Bento Matrix */}
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-muted)' }}>
            <Sparkle size={13} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
            Module Directory / 01 to 07
          </div>
          <h2 className="text-xl font-medium tracking-[-0.025em] sm:text-2xl">
            <span style={{ color: 'var(--ink-secondary)' }}>Seven specialized workbenches, </span>
            <span style={{ color: 'var(--ink-primary)' }}>zero context switching.</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenConnections}
          className="baseline-chip transition-transform hover:border-[#0055ff] active:scale-[0.98]"
        >
          <Brain size={12} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
          Manage Connectors ({connectedCount}/{totalProviders})
        </button>
      </div>

      {/* ASYMMETRIC 7-TOOL BENTO MATRIX (Exact 2 + 3 + 2 = 7 Tiles, Zero Empty Cells) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
        {BENTO_TOOLS.map((tool, index) => {
          const IconComponent = tool.icon;
          const connState: ConnectionState = providerMap.get(tool.providerId) ?? 'disconnected';
          const status = statusStyle(connState);
          const isFeatured = Boolean(tool.featured);

          return (
            <motion.div
              key={tool.id}
              className={tool.colSpanClass}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.48,
                delay: 0.05 * index,
                ease: EASE_OUT_QUINT,
              }}
            >
              <LiquidGlassCard
                interactive
                padding="none"
                aria-label={`Open ${tool.title}`}
                onClick={() => {
                  soundEngine.playTick(620 + index * 25, 0.024);
                  onNavigate(tool.id);
                }}
                className="group h-full"
                coreClassName="flex h-full flex-col justify-between overflow-hidden p-5 sm:p-6"
              >
                  {/* Featured cobalt/ice refractive gradient tint */}
                  {isFeatured && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-90 transition-opacity duration-300 group-hover:opacity-100"
                      style={{
                        background:
                          tool.featured === 'alphafold2'
                            ? 'linear-gradient(135deg, rgba(0, 85, 255, 0.13) 0%, rgba(147, 197, 253, 0.05) 45%, transparent 78%)'
                            : 'linear-gradient(145deg, rgba(0, 85, 255, 0.11) 0%, rgba(186, 230, 253, 0.06) 50%, transparent 82%)',
                      }}
                    />
                  )}

                  {/* Top Row: Oversized Swiss Numeral + Connection Status Dot + Launch Arrow */}
                  <div className="relative z-10 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="font-mono text-[38px] font-light leading-none tracking-[-0.06em] transition-opacity duration-200 group-hover:opacity-90"
                        style={{ color: 'var(--ink-muted)', opacity: 0.52 }}
                      >
                        {tool.numeral}
                      </span>
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors duration-200 group-hover:border-[#0055ff]"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline-strong)',
                          color: isFeatured ? 'var(--accent-cobalt)' : 'var(--ink-primary)',
                        }}
                      >
                        <IconComponent size={18} weight="light" />
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-mono text-[10px]"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          border: '1px solid var(--hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>

                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full border transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:border-[#0055ff] group-hover:text-[#0055ff]"
                        style={{
                          borderColor: 'var(--hairline)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <ArrowUpRight size={14} weight="regular" />
                      </span>
                    </div>
                  </div>

                  {/* Middle Content: Title + Capability Note + Featured Visual Data Motif */}
                  <div className="relative z-10 my-5 space-y-3">
                    <div className="space-y-1.5">
                      <h3
                        className="text-lg font-medium tracking-[-0.02em] transition-colors group-hover:text-[#0055ff]"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {tool.title}
                      </h3>
                      <p
                        className="text-[13px] leading-relaxed"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {tool.capability}
                      </p>
                    </div>

                    {tool.featured === 'alphafold2' && (
                      <div
                        className="rounded-xl border px-3 py-2.5"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            Live pLDDT Ribbon ({heroStructure.gene || 'TP53'})
                          </span>
                          <span className="tabular-nums" style={{ color: 'var(--accent-cobalt)' }}>
                            Global {heroStructure.globalPlddt.toFixed(1)}
                          </span>
                        </div>
                        <MiniPlddtSparkline values={heroStructure.perResiduePlddt} />
                      </div>
                    )}

                    {tool.featured === 'alphagenome' && (
                      <div
                        className="rounded-xl border px-3 py-2.5"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            Regulatory Ref / Alt Signal ({PREVIEW_ALPHAGENOME.gene})
                          </span>
                          <span className="tabular-nums" style={{ color: 'var(--accent-cobalt)' }}>
                            AVI {PREVIEW_ALPHAGENOME.aviPhred.toFixed(1)}
                          </span>
                        </div>
                        <MiniGenomeTrackMotif />
                      </div>
                    )}
                  </div>

                  {/* Footer: Dashed Rule + 6px Baseline Taxonomy Chips */}
                  <div className="relative z-10 space-y-3">
                    <div className="baseline-dashed-rule" />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tool.tags.map((tag) => (
                        <span key={tag} className="baseline-chip">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </LiquidGlassCard>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export default OverviewModule;
