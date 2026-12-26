import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  Brain,
  Check,
  Copy,
  Cube,
  Flask,
  MagnifyingGlass,
  PaperPlaneRight,
  PlugsConnected,
  ShieldCheck,
  Sparkle,
  Target,
  WarningCircle,
} from '@phosphor-icons/react';
import { motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { fetchCompoundProfile, fetchOpenTargets, runTxGemmaReason } from '../lib/apiClient';
import { PREVIEW_COMPOUND, PREVIEW_OPENTARGETS } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { CompoundResult, OpenTargetsDiseaseAssoc } from '../lib/types';

export interface TxGemmaModuleProps {
  initialCompound?: string;
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

type ReasonMode = 'txgemma' | 'medgemma';

interface OpenTargetsState {
  ensemblId: string;
  symbol: string;
  approvedName: string;
  tractability: Array<{ label: string; modality: string; value: boolean }>;
  associations: OpenTargetsDiseaseAssoc[];
  source: 'live' | 'preview';
}

const EASE_EXPO = [0.19, 1, 0.22, 1] as const;

const CURATED_COMPOUNDS: Array<{ name: string; defaultGene: string; classTag: string }> = [
  { name: 'Osimertinib', defaultGene: 'EGFR', classTag: '3rd-Gen EGFR TKI' },
  { name: 'Imatinib', defaultGene: 'ABL1', classTag: 'BCR-ABL Inhibitor' },
  { name: 'Sotorasib', defaultGene: 'KRAS', classTag: 'KRAS G12C Covalent' },
  { name: 'Remdesivir', defaultGene: 'TP53', classTag: 'Nucleotide Prodrug' },
  { name: 'Aspirin', defaultGene: 'PTGS2', classTag: 'COX-1/2 Inhibitor' },
  { name: 'Caffeine', defaultGene: 'ADORA2A', classTag: 'Adenosine Antagonist' },
];

const CURATED_GENES = ['EGFR', 'TP53', 'KRAS', 'BRAF', 'ABL1'] as const;

// Clean geometrically valid V2000 3D conformer SDF (quinazoline-like kinase core) used ONLY when preview/offline compound lacks live PubChem SDF
const FALLBACK_CONFORMER_SDF = `Preview_Kinase_Scaffold_3D
  BiotechGoogleLab 3D Conformer Fallback

 18 20  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.3950    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    2.0920    1.2080    0.0420 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.3950    2.4160    0.0850 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000    2.4160    0.0420 C   0  0  0  0  0  0  0  0  0  0  0  0
   -0.6970    1.2080    0.0000 N   0  0  0  0  0  0  0  0  0  0  0  0
    3.4870    1.2080    0.0850 N   0  0  0  0  0  0  0  0  0  0  0  0
    4.1840    2.4160    0.1280 C   0  0  0  0  0  0  0  0  0  0  0  0
    3.4870    3.6240    0.1710 N   0  0  0  0  0  0  0  0  0  0  0  0
    2.0920    3.6240    0.1280 C   0  0  0  0  0  0  0  0  0  0  0  0
    5.5800    2.4160    0.3600 N   0  0  0  0  0  0  0  0  0  0  0  0
    6.3200    1.2600    0.7200 C   0  0  0  0  0  0  0  0  0  0  0  0
    7.7050    1.3400    0.9200 C   0  0  0  0  0  0  0  0  0  0  0  0
    8.3800    2.5400    0.6800 C   0  0  0  0  0  0  0  0  0  0  0  0
    7.6600    3.6800    0.2600 C   0  0  0  0  0  0  0  0  0  0  0  0
    6.2700    3.6100    0.1100 C   0  0  0  0  0  0  0  0  0  0  0  0
    9.7400    2.6200    0.8800 O   0  0  0  0  0  0  0  0  0  0  0  0
   -0.7200   -1.2100   -0.1400 F   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  2  0  0  0  0
  2  3  1  0  0  0  0
  3  4  2  0  0  0  0
  4  5  1  0  0  0  0
  5  6  2  0  0  0  0
  6  1  1  0  0  0  0
  3  7  1  0  0  0  0
  7  8  2  0  0  0  0
  8  9  1  0  0  0  0
  9 10  2  0  0  0  0
 10  4  1  0  0  0  0
  8 11  1  0  0  0  0
 11 12  1  0  0  0  0
 12 13  2  0  0  0  0
 13 14  1  0  0  0  0
 14 15  2  0  0  0  0
 15 16  1  0  0  0  0
 16 12  1  0  0  0  0
 14 17  1  0  0  0  0
  1 18  1  0  0  0  0
M  END
$$$$`;

const INITIAL_OT_STATE: OpenTargetsState = {
  ensemblId: 'ENSG00000146648',
  symbol: 'EGFR',
  approvedName: 'Epidermal growth factor receptor',
  tractability: [
    { label: 'Approved Drug', modality: 'SM', value: true },
    { label: 'Structure with Ligand', modality: 'SM', value: true },
    { label: 'High-Quality Ligand', modality: 'SM', value: true },
    { label: 'Approved Drug', modality: 'AB', value: true },
  ],
  associations: PREVIEW_OPENTARGETS,
  source: 'preview',
};

function potencyTier(valNm: number): { label: string; color: string } {
  if (valNm <= 10) return { label: 'Sub-10 nM Lead', color: '#0055ff' };
  if (valNm <= 100) return { label: 'Potent', color: '#10b981' };
  if (valNm <= 1000) return { label: 'Active', color: '#d97706' };
  return { label: 'Moderate', color: '#94a3b8' };
}

function buildTdcPrompt(compound: CompoundResult, geneSymbol: string, question: string): string {
  return [
    'Instructions: Answer the following question about drug ADMET properties and target pharmacology.',
    `Context: Compound ${compound.name} (CID ${compound.cid}, Formula ${compound.formula}, MW ${compound.molecularWeight} Da, XLogP ${compound.xLogP}, TPSA ${compound.tpsa} A^2, HBD ${compound.hBondDonors}, HBA ${compound.hBondAcceptors}, QED ${compound.qedScore}, Target ${geneSymbol}).`,
    `Question: Given the drug SMILES string <Drug SMILES>${compound.smiles}</Drug SMILES>, ${question}`,
    'Answer:',
  ].join('\n');
}

export function TxGemmaModule({
  initialCompound,
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: TxGemmaModuleProps) {
  const prefersReducedMotion = useReducedMotion();

  // Compound state
  const [compoundQuery, setCompoundQuery] = useState<string>(initialCompound || 'Osimertinib');
  const [compound, setCompound] = useState<CompoundResult>(PREVIEW_COMPOUND);
  const [loadingCompound, setLoadingCompound] = useState<boolean>(false);
  const [compoundError, setCompoundError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [copiedSmiles, setCopiedSmiles] = useState<boolean>(false);
  const [hoveredRadarAxis, setHoveredRadarAxis] = useState<number | null>(null);
  const [hoveredAssayIdx, setHoveredAssayIdx] = useState<number | null>(null);

  // Open Targets state
  const [geneQuery, setGeneQuery] = useState<string>('EGFR');
  const [otData, setOtData] = useState<OpenTargetsState>(INITIAL_OT_STATE);
  const [loadingOt, setLoadingOt] = useState<boolean>(false);
  const [otError, setOtError] = useState<string | null>(null);
  const [hoveredDiseaseIdx, setHoveredDiseaseIdx] = useState<number | null>(null);

  // TxGemma / MedGemma console state
  const [reasonMode, setReasonMode] = useState<ReasonMode>('txgemma');
  const [promptInput, setPromptInput] = useState<string>(
    'Evaluate the oral bioavailability, BBB permeability, hERG/CYP liabilities, and structural optimization priorities for this compound against its primary target.'
  );
  const [reasonResult, setReasonResult] = useState<{
    provider: string;
    answer: string;
    needsKey?: boolean;
    source: 'live' | 'preview';
  } | null>(null);
  const [loadingReason, setLoadingReason] = useState<boolean>(false);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [copiedTdc, setCopiedTdc] = useState<boolean>(false);

  const loadCompound = useCallback(
    async (queryText: string) => {
      const q = queryText.trim();
      if (!q) return;
      setLoadingCompound(true);
      setCompoundError(null);
      setImgFailed(false);
      setCompoundQuery(q);
      try {
        const res = await fetchCompoundProfile(q, !openApisEnabled);
        setCompound(res);
        soundEngine.playSuccess();
      } catch (err) {
        setCompoundError(err instanceof Error ? err.message : `Failed to load compound "${q}".`);
      } finally {
        setLoadingCompound(false);
      }
    },
    [openApisEnabled]
  );

  const loadOpenTargets = useCallback(
    async (geneText: string) => {
      const g = geneText.trim().toUpperCase();
      if (!g) return;
      setLoadingOt(true);
      setOtError(null);
      setGeneQuery(g);
      try {
        const res = await fetchOpenTargets(g, !openApisEnabled);
        setOtData(res);
        soundEngine.playSuccess();
      } catch (err) {
        setOtError(err instanceof Error ? err.message : `Failed to query Open Targets for ${g}.`);
      } finally {
        setLoadingOt(false);
      }
    },
    [openApisEnabled]
  );

  // Hydrate initial live PubChem + Open Targets data or react to external compound handoff
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (initialCompound) {
      hydratedRef.current = true;
      const preset = CURATED_COMPOUNDS.find(
        (c) => c.name.toLowerCase() === initialCompound.toLowerCase()
      );
      void loadCompound(initialCompound);
      if (preset) {
        void loadOpenTargets(preset.defaultGene);
      }
      return;
    }
    if (openApisEnabled && !hydratedRef.current) {
      hydratedRef.current = true;
      void Promise.all([loadCompound('Osimertinib'), loadOpenTargets('EGFR')]);
    }
  }, [initialCompound, loadCompound, loadOpenTargets, openApisEnabled]);

  const handleCopySmiles = useCallback(() => {
    if (!compound.smiles) return;
    navigator.clipboard?.writeText(compound.smiles).catch(() => {});
    setCopiedSmiles(true);
    soundEngine.playSuccess();
    setTimeout(() => setCopiedSmiles(false), 1800);
  }, [compound.smiles]);

  const handleCopyTdc = useCallback(() => {
    const tdc = buildTdcPrompt(compound, otData.symbol, promptInput);
    navigator.clipboard?.writeText(tdc).catch(() => {});
    setCopiedTdc(true);
    soundEngine.playSuccess();
    setTimeout(() => setCopiedTdc(false), 2000);
  }, [compound, otData.symbol, promptInput]);

  const handleRunReasoning = useCallback(
    async (overridePrompt?: string) => {
      const text = (overridePrompt ?? promptInput).trim();
      if (!text) return;
      if (overridePrompt) setPromptInput(overridePrompt);
      setLoadingReason(true);
      setReasonError(null);

      const context = [
        `Compound: ${compound.name} (CID ${compound.cid}, Formula ${compound.formula})`,
        `SMILES: ${compound.smiles}`,
        `Physicochemical: MW=${compound.molecularWeight} Da, XLogP=${compound.xLogP}, TPSA=${compound.tpsa} A^2, HBD=${compound.hBondDonors}, HBA=${compound.hBondAcceptors}, RotBonds=${compound.rotatableBonds}, LipinskiViolations=${compound.lipinskiViolations}, QED=${compound.qedScore}, BBB=${compound.bbbPermeable ? 'Permeable' : 'Low'}`,
        `ChEMBL Bioassays: ${compound.bioassays.slice(0, 4).map((b) => `${b.targetName} ${b.type}=${b.value}${b.units}`).join('; ') || 'None loaded'}`,
        `Open Targets Gene: ${otData.symbol} (${otData.approvedName}, ${otData.ensemblId})`,
        `Top Disease Associations: ${otData.associations.slice(0, 4).map((d) => `${d.diseaseName} (${d.overallScore.toFixed(2)})`).join('; ')}`,
      ].join('\n');

      try {
        const res = await runTxGemmaReason({ prompt: text, mode: reasonMode, context });
        setReasonResult(res);
        soundEngine.playSuccess();
      } catch (err) {
        setReasonError(err instanceof Error ? err.message : 'Reasoning request failed.');
      } finally {
        setLoadingReason(false);
      }
    },
    [compound, otData, promptInput, reasonMode]
  );

  // 6-Axis ADMET Radar geometry
  const radarAxes = useMemo(() => {
    const clamp01 = (v: number) => Math.max(0.06, Math.min(1, v));
    return [
      {
        key: 'MW',
        label: 'MW',
        raw: `${compound.molecularWeight.toFixed(1)} Da`,
        limit: '<= 500 Da',
        norm: clamp01(compound.molecularWeight / 600),
        optimal: 500 / 600,
      },
      {
        key: 'XLogP',
        label: 'XLogP',
        raw: compound.xLogP.toFixed(2),
        limit: '<= 5.0',
        norm: clamp01((compound.xLogP + 1) / 7),
        optimal: (5 + 1) / 7,
      },
      {
        key: 'TPSA',
        label: 'TPSA',
        raw: `${compound.tpsa.toFixed(1)} A^2`,
        limit: '<= 140 A^2',
        norm: clamp01(compound.tpsa / 160),
        optimal: 140 / 160,
      },
      {
        key: 'HBD',
        label: 'HBD',
        raw: `${compound.hBondDonors}`,
        limit: '<= 5',
        norm: clamp01(compound.hBondDonors / 6),
        optimal: 5 / 6,
      },
      {
        key: 'HBA',
        label: 'HBA',
        raw: `${compound.hBondAcceptors}`,
        limit: '<= 10',
        norm: clamp01(compound.hBondAcceptors / 12),
        optimal: 10 / 12,
      },
      {
        key: 'QED',
        label: 'QED',
        raw: compound.qedScore.toFixed(3),
        limit: '>= 0.50',
        norm: clamp01(compound.qedScore),
        optimal: 0.78,
      },
    ];
  }, [compound]);

  const radarCx = 145;
  const radarCy = 132;
  const radarR = 88;

  const polarPoint = (axisIndex: number, ratio: number): [number, number] => {
    const angle = (axisIndex / 6) * Math.PI * 2 - Math.PI / 2;
    return [radarCx + Math.cos(angle) * radarR * ratio, radarCy + Math.sin(angle) * radarR * ratio];
  };

  const optimalPolygon = radarAxes
    .map((a, idx) => polarPoint(idx, a.optimal).map((n) => n.toFixed(1)).join(','))
    .join(' ');
  const compoundPolygon = radarAxes
    .map((a, idx) => polarPoint(idx, a.norm).map((n) => n.toFixed(1)).join(','))
    .join(' ');

  const promptTemplates = useMemo(
    () => [
      {
        label: 'ADMET & BBB Profile',
        text: `Evaluate oral bioavailability, BBB permeability (TPSA ${compound.tpsa} A^2, XLogP ${compound.xLogP}), hERG cardiotoxicity risk, and CYP3A4 metabolism flags for ${compound.name}.`,
      },
      {
        label: 'SAR Optimization',
        text: `Propose 3 medicinal chemistry bioisostere or R-group modifications to ${compound.name} to improve QED (${compound.qedScore}) and selectivity toward ${otData.symbol}.`,
      },
      {
        label: 'Target Mechanism',
        text: `Summarize the molecular binding mode and pathway modulation of ${otData.symbol} relevant to ${otData.associations[0]?.diseaseName || 'oncology'} for preclinical assay design.`,
      },
      {
        label: 'Tox & Selectivity Flags',
        text: `Identify structural alerts, reactive electrophiles, off-target kinase or GPCR selectivity risks, and recommended counter-screens for ${compound.name}.`,
      },
    ],
    [compound, otData]
  );

  // ChEMBL log-scale potency normalization (0.1 nM -> 100%, 10,000 nM -> 10%)
  const bioassayBars = useMemo(() => {
    return compound.bioassays.slice(0, 6).map((b) => {
      const safeVal = Math.max(0.1, b.value || 100);
      const log10 = Math.log10(safeVal); // -1 (0.1 nM) to 4 (10000 nM)
      const pct = Math.max(10, Math.min(100, ((4.2 - log10) / 5.2) * 100));
      const pActivity = Number((9 - log10).toFixed(2));
      return { ...b, pct, pActivity, tier: potencyTier(safeVal) };
    });
  }, [compound.bioassays]);

  const sdfToRender = compound.sdf3D && compound.sdf3D.trim().length > 40 ? compound.sdf3D : FALLBACK_CONFORMER_SDF;
  const usingLive3DSdf = Boolean(compound.sdf3D && compound.sdf3D.trim().length > 40);

  return (
    <div className="space-y-6 pb-10">
      {/* Module Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4">
          <span
            className="font-mono text-5xl sm:text-6xl font-light tracking-[-0.05em] leading-none select-none text-[var(--ink-muted)]/45"
            aria-hidden="true"
          >
            06
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="baseline-chip">
                <Flask size={12} weight="regular" />
                TxGemma + PubChem + ChEMBL + Open Targets
              </span>
              <span
                className={clsx(
                  'baseline-chip',
                  openApisEnabled
                    ? 'border-[var(--accent-cobalt)]/40 text-[var(--accent-cobalt)]'
                    : 'text-[var(--ink-secondary)]'
                )}
              >
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    openApisEnabled ? 'bg-[var(--accent-cobalt)]' : 'bg-[var(--ink-muted)]'
                  )}
                />
                {openApisEnabled ? 'Live Cheminformatics APIs' : 'Preview Snapshot'}
              </span>
              {!openApisEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                  className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] transition-colors active:scale-[0.98]"
                >
                  <PlugsConnected size={12} weight="regular" />
                  Connect Live APIs
                </button>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-medium tracking-[-0.025em] leading-snug max-w-2xl">
              <span className="text-[var(--ink-secondary)]">Therapeutic profiling and AI synthesis: </span>
              <span className="text-[var(--ink-primary)]">
                inspect 2D/3D conformers, ADMET radar envelopes, ChEMBL potency, and Open Targets genetics.
              </span>
            </h1>
          </div>
        </div>
      </div>

      <div className="baseline-dashed-rule" />

      {/* Compound Search Bar & Curated Quick Pills */}
      <LiquidGlassCard padding="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadCompound(compoundQuery);
          }}
          className="flex flex-col gap-3 md:flex-row md:items-center"
        >
          <div className="relative flex-1">
            <MagnifyingGlass
              size={16}
              weight="regular"
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
            />
            <input
              type="text"
              value={compoundQuery}
              onChange={(e) => setCompoundQuery(e.target.value)}
              placeholder="Search small molecule in PubChem / ChEMBL (e.g. Osimertinib, Sotorasib, Imatinib)..."
              className="w-full pl-11 pr-4 py-2.5 rounded-full text-sm bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-cobalt)]"
            />
          </div>
          <SplitCurtainButton
            type="submit"
            variant="cobalt"
            disabled={loadingCompound}
            label={loadingCompound ? 'Profiling...' : 'Profile Compound'}
            icon={<Atom size={13} weight="regular" />}
          />
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] mr-1">
              Curated Drugs:
            </span>
            {CURATED_COMPOUNDS.map((c) => {
              const isCurrent = compound.name.toLowerCase() === c.name.toLowerCase();
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    void loadCompound(c.name);
                    if (c.defaultGene !== otData.symbol) {
                      void loadOpenTargets(c.defaultGene);
                    }
                  }}
                  className={clsx(
                    'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                    isCurrent
                      ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                      : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
          <span className="baseline-chip">
            {compound.source === 'live' ? `PubChem CID ${compound.cid} Live` : `Preview CID ${compound.cid}`}
          </span>
        </div>

        {compoundError && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400 flex items-center gap-2">
            <WarningCircle size={15} weight="regular" />
            {compoundError}
          </div>
        )}
      </LiquidGlassCard>

      {/* VISUAL TOP ROW: 2D Depiction | 3D Conformer | 6-Axis ADMET Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Card: 2D Chemical Depiction & Drug-Likeness Fingerprint */}
        <LiquidGlassCard className="lg:col-span-4" padding="md">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">06.A</span>
              <h2 className="text-sm font-medium text-[var(--ink-primary)] truncate">{compound.name}</h2>
            </div>
            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">{compound.formula}</span>
          </div>

          {/* 2D Depiction Frame */}
          <div className="relative h-44 rounded-2xl border border-[var(--hairline)] bg-white/95 dark:bg-white/[0.94] flex items-center justify-center overflow-hidden p-3">
            {loadingCompound ? (
              <div className="w-28 h-28 rounded-xl bg-slate-200 animate-pulse" />
            ) : compound.image2DUrl && !imgFailed ? (
              <img
                src={compound.image2DUrl}
                alt={`2D chemical structure of ${compound.name}`}
                onError={() => setImgFailed(true)}
                className="max-h-full max-w-full object-contain select-none"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center px-3 text-slate-700">
                {/* Clean geometric aromatic scaffold schematic fallback */}
                <svg width="112" height="68" viewBox="0 0 112 68" className="mb-1.5" aria-hidden="true">
                  <polygon points="28,12 46,22 46,44 28,54 10,44 10,22" fill="none" stroke="#0b0d12" strokeWidth="1.8" />
                  <polygon points="28,17 41,25 41,41 28,49 15,41 15,25" fill="none" stroke="#0055ff" strokeWidth="1.1" strokeDasharray="3 2" />
                  <line x1="46" y1="33" x2="64" y2="33" stroke="#0b0d12" strokeWidth="1.8" />
                  <polygon points="82,12 100,22 100,44 82,54 64,44 64,22" fill="none" stroke="#0b0d12" strokeWidth="1.8" />
                  <circle cx="100" cy="22" r="3.5" fill="#0055ff" />
                </svg>
                <span className="font-mono text-[11px] font-medium text-slate-900">{compound.formula}</span>
                <span className="font-mono text-[10px] text-slate-500">
                  Connect live APIs for PubChem 2D PNG
                </span>
              </div>
            )}
            <span className="absolute top-2 left-2.5 rounded-[5px] bg-slate-900/80 text-white font-mono text-[9.5px] px-1.5 py-0.5">
              CID {compound.cid}
            </span>
            <span className="absolute top-2 right-2.5 rounded-[5px] bg-slate-900/80 text-white font-mono text-[9.5px] px-1.5 py-0.5 tabular-nums">
              {compound.molecularWeight.toFixed(1)} Da
            </span>
          </div>

          {/* Badges: Lipinski Ro5, BBB, QED */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            <span
              className={clsx(
                'baseline-chip',
                compound.lipinskiViolations === 0
                  ? 'border-emerald-500/45 text-emerald-500'
                  : 'border-amber-500/45 text-amber-500'
              )}
            >
              <ShieldCheck size={11} weight="regular" />
              {compound.lipinskiViolations === 0
                ? 'Lipinski Ro5 Pass'
                : `${compound.lipinskiViolations} Ro5 Violation${compound.lipinskiViolations > 1 ? 's' : ''}`}
            </span>

            <span
              className={clsx(
                'baseline-chip',
                compound.bbbPermeable
                  ? 'border-[var(--accent-cobalt)]/50 text-[var(--accent-cobalt)]'
                  : 'text-[var(--ink-secondary)]'
              )}
            >
              {compound.bbbPermeable ? 'BBB Permeable' : 'Low BBB'}
            </span>

            <span className="baseline-chip border-[var(--accent-cobalt)]/35 text-[var(--ink-primary)] tabular-nums">
              QED <strong className="font-editorial text-xs text-[var(--accent-cobalt)]">{compound.qedScore.toFixed(3)}</strong>
            </span>
          </div>

          {/* SMILES & InChIKey */}
          <div className="mt-3 space-y-2 pt-3 border-t border-[var(--hairline)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">Canonical SMILES</span>
              <button
                type="button"
                onClick={handleCopySmiles}
                className={clsx(
                  'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                  copiedSmiles
                    ? 'border-emerald-500/50 text-emerald-500'
                    : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {copiedSmiles ? <Check size={10} weight="regular" /> : <Copy size={10} weight="regular" />}
                {copiedSmiles ? 'Copied' : 'Copy SMILES'}
              </button>
            </div>
            <div className="rounded-lg border border-[var(--hairline)] bg-[var(--surface-canvas)]/50 px-2.5 py-1.5 font-mono text-[10px] text-[var(--ink-secondary)] truncate">
              {compound.smiles || 'Unavailable'}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
              <span>InChIKey</span>
              <span className="truncate ml-2 text-[var(--ink-secondary)]">{compound.inchiKey || 'N/A'}</span>
            </div>
          </div>
        </LiquidGlassCard>

        {/* Center Card: Live 3D Conformer WebGL Viewer */}
        <LiquidGlassCard className="lg:col-span-4" padding="md">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">06.B</span>
              <h2 className="text-sm font-medium text-[var(--ink-primary)]">3D Conformer Viewport</h2>
            </div>
            <span className="baseline-chip">
              <Cube size={11} weight="regular" />
              {usingLive3DSdf ? 'PubChem 3D SDF' : 'Preview 3D SDF'}
            </span>
          </div>

          {loadingCompound ? (
            <div className="h-[305px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface-stage)] animate-pulse flex items-center justify-center">
              <span className="font-mono text-xs text-[var(--ink-muted)]">Loading 3D conformer coordinates...</span>
            </div>
          ) : (
            <Mol3DViewer
              data={sdfToRender}
              format="sdf"
              representation="stick"
              height={305}
              darkTheme={darkTheme}
            />
          )}

          <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] text-[var(--ink-muted)]">
            <span>Rotatable Bonds: {compound.rotatableBonds}</span>
            <span>Complexity: {compound.complexity}</span>
          </div>
        </LiquidGlassCard>

        {/* Right Card: Custom SVG 6-Axis ADMET & Drug-Likeness Radar */}
        <LiquidGlassCard className="lg:col-span-4" padding="md">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">06.C</span>
              <h2 className="text-sm font-medium text-[var(--ink-primary)]">6-Axis ADMET Radar</h2>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9.5px] text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-cobalt)]" />
                Drug
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500/70" />
                Bioavail Zone
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-2">
            <svg
              viewBox="0 0 290 264"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Six-axis ADMET and Lipinski drug-likeness radar chart"
            >
              {/* Concentric hexagonal grid rings */}
              {[0.25, 0.5, 0.75, 1.0].map((ring) => {
                const pts = [0, 1, 2, 3, 4, 5]
                  .map((i) => polarPoint(i, ring).map((n) => n.toFixed(1)).join(','))
                  .join(' ');
                return (
                  <polygon
                    key={`ring-${ring}`}
                    points={pts}
                    fill="none"
                    stroke="var(--hairline)"
                    strokeWidth={ring === 1 ? 1.2 : 0.9}
                  />
                );
              })}

              {/* Spokes & Labels */}
              {radarAxes.map((axis, idx) => {
                const [ex, ey] = polarPoint(idx, 1);
                const [lx, ly] = polarPoint(idx, 1.22);
                const isHov = hoveredRadarAxis === idx;
                return (
                  <g key={axis.key}>
                    <line
                      x1={radarCx}
                      y1={radarCy}
                      x2={ex}
                      y2={ey}
                      stroke={isHov ? 'var(--accent-cobalt)' : 'var(--hairline-strong)'}
                      strokeWidth={isHov ? 1.4 : 0.9}
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      fill={isHov ? 'var(--accent-cobalt)' : 'var(--ink-secondary)'}
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fontWeight={isHov ? '600' : '500'}
                    >
                      {axis.label}
                    </text>
                  </g>
                );
              })}

              {/* Optimal Bioavailability Zone Polygon */}
              <polygon
                points={optimalPolygon}
                fill="#10b981"
                fillOpacity={0.11}
                stroke="#10b981"
                strokeOpacity={0.65}
                strokeWidth={1.3}
                strokeDasharray="4 3"
              />

              {/* Compound ADMET Polygon */}
              <polygon
                points={compoundPolygon}
                fill="var(--accent-cobalt)"
                fillOpacity={0.24}
                stroke="var(--accent-cobalt)"
                strokeWidth={2}
              />

              {/* Interactive Vertices */}
              {radarAxes.map((axis, idx) => {
                const [px, py] = polarPoint(idx, axis.norm);
                const isHov = hoveredRadarAxis === idx;
                return (
                  <g
                    key={`pt-${axis.key}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredRadarAxis(idx)}
                    onMouseLeave={() => setHoveredRadarAxis(null)}
                  >
                    <circle cx={px} cy={py} r={11} fill="transparent" />
                    <circle
                      cx={px}
                      cy={py}
                      r={isHov ? 5.5 : 3.8}
                      fill="var(--accent-cobalt)"
                      stroke={darkTheme ? '#f5f7fb' : '#ffffff'}
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Metric Strip below Radar */}
            <div className="mt-1 pt-2 border-t border-[var(--hairline)] px-1.5 flex items-center justify-between font-mono text-[10.5px]">
              {hoveredRadarAxis !== null ? (
                <>
                  <span className="text-[var(--ink-primary)] font-medium">
                    {radarAxes[hoveredRadarAxis].label}: {radarAxes[hoveredRadarAxis].raw}
                  </span>
                  <span className="text-emerald-500">
                    Rule {radarAxes[hoveredRadarAxis].limit}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[var(--ink-secondary)]">
                    XLogP {compound.xLogP.toFixed(1)} / TPSA {compound.tpsa.toFixed(0)} A^2
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    HBD {compound.hBondDonors} / HBA {compound.hBondAcceptors}
                  </span>
                </>
              )}
            </div>
          </div>
        </LiquidGlassCard>
      </div>

      {/* MIDDLE ROW: ChEMBL Bioactivity Chart | Open Targets Disease Evidence */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: ChEMBL Target Bioactivity Chart */}
        <LiquidGlassCard className="xl:col-span-6" padding="md">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">FIG 06.D</span>
                <h2 className="text-sm font-medium text-[var(--ink-primary)]">
                  ChEMBL Target Bioactivity Potency (Log-Scale nM)
                </h2>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                Longer bars represent higher biochemical affinity (lower IC50 / Ki in nanomolar).
              </p>
            </div>
            <span className="baseline-chip tabular-nums">{bioassayBars.length} assays</span>
          </div>

          {loadingCompound ? (
            <div className="space-y-3 animate-pulse py-4">
              {[0, 1, 2, 3].map((k) => (
                <div key={k} className="h-11 rounded-xl bg-[var(--hairline)]/60" />
              ))}
            </div>
          ) : bioassayBars.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--hairline-strong)] p-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-[var(--ink-primary)]">
                No quantitative IC50/Ki records returned by ChEMBL for {compound.name}.
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Try a kinase or GPCR reference compound such as Osimertinib, Imatinib, or Sotorasib.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3.5 space-y-3">
              {/* Log-scale ruler header */}
              <div className="flex items-center justify-between font-mono text-[9.5px] text-[var(--ink-muted)] px-1 border-b border-[var(--hairline)] pb-1.5">
                <span>10 uM (pAct 5)</span>
                <span>1 uM (6)</span>
                <span>100 nM (7)</span>
                <span>10 nM (8)</span>
                <span className="text-[var(--accent-cobalt)]">1 nM (9)</span>
              </div>

              {/* SVG Bars per Assay */}
              <div className="space-y-2.5">
                {bioassayBars.map((assay, idx) => {
                  const isHov = hoveredAssayIdx === idx;
                  return (
                    <div
                      key={`${assay.assayId}-${idx}`}
                      onMouseEnter={() => setHoveredAssayIdx(idx)}
                      onMouseLeave={() => setHoveredAssayIdx(null)}
                      className={clsx(
                        'rounded-xl border p-2.5 transition-colors',
                        isHov
                          ? 'border-[var(--accent-cobalt)]/60 bg-[var(--accent-cobalt-soft)]/40'
                          : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)]/30'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-[var(--ink-primary)] truncate block">
                            {assay.targetName}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            {assay.assayId} / {assay.type} / pActivity {assay.pActivity}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-medium text-[var(--ink-primary)] tabular-nums">
                            {assay.value} {assay.units}
                          </span>
                          <span
                            className="rounded-[5px] border px-1.5 py-0.5 font-mono text-[9.5px]"
                            style={{
                              borderColor: `${assay.tier.color}55`,
                              backgroundColor: `${assay.tier.color}18`,
                              color: assay.tier.color,
                            }}
                          >
                            {assay.tier.label}
                          </span>
                        </div>
                      </div>

                      <svg viewBox="0 0 400 10" className="w-full h-2.5 block">
                        <rect x="0" y="1" width="400" height="8" rx="4" fill="var(--hairline)" fillOpacity={0.55} />
                        <rect
                          x="0"
                          y="1"
                          width={Math.max(16, (assay.pct / 100) * 400)}
                          height="8"
                          rx="4"
                          fill={assay.tier.color}
                          fillOpacity={isHov ? 1 : 0.85}
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </LiquidGlassCard>

        {/* Right: Open Targets Platform Target-Disease Evidence Matrix */}
        <LiquidGlassCard className="xl:col-span-6" padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">FIG 06.E</span>
                <h2 className="text-sm font-medium text-[var(--ink-primary)]">
                  Open Targets Target-Disease Evidence
                </h2>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                {otData.symbol} ({otData.ensemblId}): {otData.approvedName}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadOpenTargets(geneQuery);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={geneQuery}
                onChange={(e) => setGeneQuery(e.target.value)}
                placeholder="Gene (EGFR)"
                className="px-3 py-1.5 rounded-full text-xs font-mono uppercase bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-cobalt)] w-28"
              />
              <button
                type="submit"
                disabled={loadingOt}
                className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] active:scale-[0.98]"
              >
                <Target size={11} weight="regular" />
                Query
              </button>
            </form>
          </div>

          {/* Quick Genes + Tractability Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex flex-wrap items-center gap-1">
              {CURATED_GENES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    void loadOpenTargets(g);
                  }}
                  className={clsx(
                    'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                    otData.symbol.toUpperCase() === g
                      ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                      : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
            <span className="baseline-chip">
              {otData.source === 'live' ? 'Open Targets GraphQL' : 'Preview Matrix'}
            </span>
          </div>

          {otData.tractability.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)] mr-1">Tractability:</span>
              {otData.tractability.slice(0, 5).map((t, i) => (
                <span
                  key={`${t.modality}-${t.label}-${i}`}
                  className="baseline-chip border-emerald-500/35 text-emerald-500"
                >
                  {t.modality}: {t.label}
                </span>
              ))}
            </div>
          )}

          {otError && (
            <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {otError}
            </div>
          )}

          {loadingOt ? (
            <div className="space-y-2.5 animate-pulse py-3">
              {[0, 1, 2, 3, 4].map((k) => (
                <div key={k} className="h-10 rounded-xl bg-[var(--hairline)]/60" />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3 space-y-2.5">
              {/* Evidence Channel Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--hairline)] font-mono text-[9.5px] text-[var(--ink-muted)]">
                <span>Disease Indication</span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#0055ff]" />Genetics</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#10b981]" />Drugs</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#8b5cf6]" />Pathways</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#f59e0b]" />Lit</span>
                </div>
              </div>

              {otData.associations.slice(0, 6).map((assoc, idx) => {
                const isHov = hoveredDiseaseIdx === idx;
                return (
                  <div
                    key={`${assoc.diseaseId}-${idx}`}
                    onMouseEnter={() => setHoveredDiseaseIdx(idx)}
                    onMouseLeave={() => setHoveredDiseaseIdx(null)}
                    className={clsx(
                      'rounded-xl border px-3 py-2 transition-colors',
                      isHov
                        ? 'border-[var(--accent-cobalt)]/60 bg-[var(--accent-cobalt-soft)]/35'
                        : 'border-[var(--hairline)] bg-[var(--surface-glass-pill)]/25'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-medium text-[var(--ink-primary)] truncate">
                        {assoc.diseaseName}
                      </span>
                      <span className="font-mono text-[11px] font-medium text-[var(--accent-cobalt)] tabular-nums shrink-0">
                        {assoc.overallScore.toFixed(3)}
                      </span>
                    </div>

                    {/* 4-Modal Evidence Mini Bars */}
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: 'GEN', val: assoc.geneticScore, color: '#0055ff' },
                        { label: 'DRG', val: assoc.drugScore, color: '#10b981' },
                        { label: 'PTH', val: assoc.pathwayScore, color: '#8b5cf6' },
                        { label: 'LIT', val: assoc.literatureScore, color: '#f59e0b' },
                      ].map((ch) => (
                        <div key={ch.label} className="space-y-0.5">
                          <div className="flex justify-between font-mono text-[9px] text-[var(--ink-muted)] tabular-nums">
                            <span>{ch.label}</span>
                            <span>{ch.val.toFixed(2)}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--hairline)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, ch.val * 100)}%`,
                                backgroundColor: ch.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </LiquidGlassCard>
      </div>

      {/* BOTTOM PANEL: TxGemma / MedGemma / Gemini Scientific Synthesis Console */}
      <LiquidGlassCard padding="md">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Brain size={15} weight="regular" className="text-[var(--accent-cobalt)]" />
              <h2 className="text-sm font-medium text-[var(--ink-primary)]">
                TxGemma / MedGemma / Gemini Scientific Synthesis Console
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Grounded automatically in {compound.name} (CID {compound.cid}) and target {otData.symbol} ({otData.ensemblId}). Research framing only.
            </p>
          </div>

          {/* Mode Toggle Segmented Pill */}
          <div className="liquid-glass-pill inline-flex p-1 rounded-full self-start lg:self-auto">
            {(
              [
                { id: 'txgemma', label: 'TxGemma Preclinical ADMET' },
                { id: 'medgemma', label: 'MedGemma Molecular Mechanism' },
              ] as const
            ).map((m) => {
              const isActive = reasonMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    setReasonMode(m.id);
                  }}
                  className={clsx(
                    'relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer active:scale-[0.98]',
                    isActive ? 'text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="txgemma-mode-pill"
                      transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: EASE_EXPO }}
                      className="absolute inset-0 rounded-full bg-[var(--accent-cobalt)]"
                    />
                  )}
                  <span className="relative z-10">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grounded Quick Prompt Templates */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] mr-1">
            Templates:
          </span>
          {promptTemplates.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                soundEngine.playTick();
                setPromptInput(tpl.text);
              }}
              className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] transition-colors active:scale-[0.98]"
            >
              <Sparkle size={10} weight="regular" />
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-[var(--hairline-strong)] bg-[var(--surface-canvas)]/45 p-3">
          <textarea
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            rows={3}
            aria-label="Scientific reasoning prompt"
            placeholder="Ask TxGemma or MedGemma about ADMET liabilities, SAR hypotheses, or target mechanism..."
            className="w-full bg-transparent text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none resize-y"
          />

          <div className="mt-2.5 pt-2.5 border-t border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTdc}
                className={clsx(
                  'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                  copiedTdc
                    ? 'border-emerald-500/50 text-emerald-500'
                    : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {copiedTdc ? <Check size={11} weight="regular" /> : <Copy size={11} weight="regular" />}
                {copiedTdc ? 'TDC Prompt Copied' : 'Copy TDC Format'}
              </button>
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                Injects SMILES + ADMET + Open Targets context
              </span>
            </div>

            <SplitCurtainButton
              label={loadingReason ? 'Synthesizing...' : 'Run Scientific Synthesis'}
              variant="cobalt"
              disabled={loadingReason || !promptInput.trim()}
              icon={<PaperPlaneRight size={13} weight="regular" />}
              onClick={() => void handleRunReasoning()}
            />
          </div>
        </div>

        {reasonError && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400 flex items-center gap-2">
            <WarningCircle size={15} weight="regular" />
            {reasonError}
          </div>
        )}

        {loadingReason && (
          <div className="mt-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-4 space-y-2.5 animate-pulse">
            <div className="h-4 w-44 rounded bg-[var(--hairline-strong)]" />
            <div className="h-3.5 w-full rounded bg-[var(--hairline)]" />
            <div className="h-3.5 w-5/6 rounded bg-[var(--hairline)]" />
            <div className="h-3.5 w-2/3 rounded bg-[var(--hairline)]" />
          </div>
        )}

        {reasonResult && !loadingReason && (
          <div className="mt-4 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--surface-canvas)]/55 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--hairline)]">
              <div className="flex items-center gap-2">
                <span className="baseline-chip border-[var(--accent-cobalt)]/45 text-[var(--accent-cobalt)]">
                  {reasonResult.provider}
                </span>
                <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                  Mode: {reasonMode === 'txgemma' ? 'TxGemma ADMET' : 'MedGemma Mechanism'}
                </span>
              </div>
              {reasonResult.needsKey && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                  className="baseline-chip cursor-pointer border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] active:scale-[0.98]"
                >
                  <PlugsConnected size={11} weight="regular" />
                  Configure API Key
                </button>
              )}
            </div>

            <div className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-[var(--ink-primary)] whitespace-pre-wrap">
              {reasonResult.answer}
            </div>
          </div>
        )}
      </LiquidGlassCard>
    </div>
  );
}

export default TxGemmaModule;
