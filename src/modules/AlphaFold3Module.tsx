import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  BracketsCurly,
  Check,
  CheckCircle,
  CirclesThreePlus,
  Cloud,
  Copy,
  Cpu,
  DownloadSimple,
  FileCode,
  Info,
  LinkSimple,
  Pause,
  Play,
  PlugsConnected,
  Plus,
  ShieldCheck,
  Sparkle,
  TerminalWindow,
  Trash,
  UploadSimple,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import { fetchRcsbPdb, validateAlphaFold3Input } from '../lib/apiClient';
import { PREVIEW_ALPHAFOLD2 } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AF3Bond, AF3ConfidenceSummary, AF3Entity } from '../lib/types';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

export interface AlphaFold3ModuleProps {
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

type AF3Tab = 'composer' | 'inspector' | 'cloud';

interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  tokenCount: number;
  gpuTier: string;
  estimatedSpotUsd: number;
  estimatedStandardUsd: number;
  foldInput: Record<string, unknown>;
  gcpProjectConfigured: boolean;
}

interface ComplexPreset {
  pdbId: string;
  label: string;
  subtitle: string;
  summary: AF3ConfidenceSummary;
}

const RCSB_PRESETS: ComplexPreset[] = [
  {
    pdbId: '1TUP',
    label: '1TUP',
    subtitle: 'p53 Core + DNA + ZN',
    summary: {
      name: '1tup_p53_dna_zn_ref',
      rankingScore: 0.91,
      ptm: 0.92,
      iptm: 0.9,
      fractionDisordered: 0.04,
      hasClash: 0,
      chainIds: ['A', 'B', 'C', 'D', 'E'],
      chainPtm: [0.94, 0.93, 0.92, 0.87, 0.86],
      chainPairIptm: [
        [0.94, 0.86, 0.82, 0.91, 0.89],
        [0.86, 0.93, 0.84, 0.88, 0.9],
        [0.82, 0.84, 0.92, 0.85, 0.84],
        [0.91, 0.88, 0.85, 0.87, 0.95],
        [0.89, 0.9, 0.84, 0.95, 0.86],
      ],
      chainPairPaeMin: [
        [0.8, 2.4, 3.1, 1.9, 2.1],
        [2.4, 0.9, 2.7, 2.2, 1.8],
        [3.1, 2.7, 0.9, 2.9, 3.0],
        [1.9, 2.2, 2.9, 1.1, 1.3],
        [2.1, 1.8, 3.0, 1.3, 1.2],
      ],
      tokenCount: 642,
      estimatedSpotUsd: 0.58,
      estimatedStandardUsd: 1.24,
    },
  },
  {
    pdbId: '4HHB',
    label: '4HHB',
    subtitle: 'Hemoglobin + Heme',
    summary: {
      name: '4hhb_hemoglobin_heme_ref',
      rankingScore: 0.94,
      ptm: 0.95,
      iptm: 0.93,
      fractionDisordered: 0.01,
      hasClash: 0,
      chainIds: ['A', 'B', 'C', 'D', 'HEM'],
      chainPtm: [0.96, 0.95, 0.96, 0.95, 0.92],
      chainPairIptm: [
        [0.96, 0.94, 0.91, 0.93, 0.95],
        [0.94, 0.95, 0.93, 0.91, 0.94],
        [0.91, 0.93, 0.96, 0.94, 0.95],
        [0.93, 0.91, 0.94, 0.95, 0.94],
        [0.95, 0.94, 0.95, 0.94, 0.92],
      ],
      chainPairPaeMin: [
        [0.7, 1.4, 1.9, 1.6, 1.1],
        [1.4, 0.7, 1.5, 1.8, 1.2],
        [1.9, 1.5, 0.7, 1.4, 1.1],
        [1.6, 1.8, 1.4, 0.7, 1.2],
        [1.1, 1.2, 1.1, 1.2, 0.6],
      ],
      tokenCount: 618,
      estimatedSpotUsd: 0.58,
      estimatedStandardUsd: 1.24,
    },
  },
  {
    pdbId: '7BV2',
    label: '7BV2',
    subtitle: 'SARS-CoV-2 RdRp + RNA',
    summary: {
      name: '7bv2_rdrp_rna_remdesivir_ref',
      rankingScore: 0.88,
      ptm: 0.89,
      iptm: 0.87,
      fractionDisordered: 0.06,
      hasClash: 0,
      chainIds: ['A', 'B', 'C', 'P', 'T'],
      chainPtm: [0.91, 0.88, 0.86, 0.84, 0.85],
      chainPairIptm: [
        [0.91, 0.89, 0.87, 0.88, 0.89],
        [0.89, 0.88, 0.84, 0.72, 0.74],
        [0.87, 0.84, 0.86, 0.68, 0.71],
        [0.88, 0.72, 0.68, 0.84, 0.93],
        [0.89, 0.74, 0.71, 0.93, 0.85],
      ],
      chainPairPaeMin: [
        [0.9, 1.9, 2.3, 1.8, 1.7],
        [1.9, 1.0, 2.5, 4.2, 3.9],
        [2.3, 2.5, 1.1, 4.6, 4.1],
        [1.8, 4.2, 4.6, 1.2, 1.4],
        [1.7, 3.9, 4.1, 1.4, 1.2],
      ],
      tokenCount: 1348,
      estimatedSpotUsd: 1.45,
      estimatedStandardUsd: 3.15,
    },
  },
  {
    pdbId: '6LU7',
    label: '6LU7',
    subtitle: 'Mpro + N3 Inhibitor',
    summary: {
      name: '6lu7_mpro_inhibitor_ref',
      rankingScore: 0.93,
      ptm: 0.94,
      iptm: 0.92,
      fractionDisordered: 0.02,
      hasClash: 0,
      chainIds: ['A', 'C'],
      chainPtm: [0.95, 0.91],
      chainPairIptm: [
        [0.95, 0.92],
        [0.92, 0.91],
      ],
      chainPairPaeMin: [
        [0.7, 1.3],
        [1.3, 0.8],
      ],
      tokenCount: 342,
      estimatedSpotUsd: 0.58,
      estimatedStandardUsd: 1.24,
    },
  },
];

const INITIAL_ENTITIES: AF3Entity[] = [
  {
    id: 'ent_prot_1',
    type: 'protein',
    chainIds: ['A'],
    sequence:
      'SSSVPSQKTYQGSYGFRLGFLHSGTAKSVTCTYSPALNKMFCQLAKTCPVQLWVDSTPPPGTRVRAMAIYKQSQHMTEVVRRCPHHERCSDSDGLAPPQHLIRVEGNLRVEYLDDRNTFRHSVVVPYEPPEVGSDCTTIHYNYMCNSSCMGGMNRRPILTIITLEDSSGNLLGRNSFEVRVCACPGRDRRTEEENLRKKGEPHHELPPGSTKRALPNNT',
    modifications: [{ ptmType: 'SEP', ptmPosition: 1 }],
  },
  {
    id: 'ent_dna_1',
    type: 'dna',
    chainIds: ['B'],
    sequence: 'ATAATTGGGCAAGTCTAGGAA',
  },
  {
    id: 'ent_dna_2',
    type: 'dna',
    chainIds: ['C'],
    sequence: 'TTCCTAGACTTGCCCAATTAT',
  },
  {
    id: 'ent_lig_1',
    type: 'ligand',
    chainIds: ['D'],
    ccdCodes: ['ZN'],
  },
];

const INITIAL_BONDS: AF3Bond[] = [
  { atom1: ['A', 83, 'SG'], atom2: ['D', 1, 'ZN'] },
];

const QUICK_CCDS = ['ATP', 'HEM', 'ZN', 'MG', 'GTP', 'NAD', 'FAD', 'CA'];
const QUICK_PTMS = [
  { code: 'SEP', label: 'Phospho-Ser (S)' },
  { code: 'TPO', label: 'Phospho-Thr (T)' },
  { code: 'PTR', label: 'Phospho-Tyr (Y)' },
  { code: 'MLY', label: 'Dimethyl-Lys (K)' },
  { code: 'ALY', label: 'Acetyl-Lys (K)' },
];

function iptmColor(val: number, darkTheme: boolean): string {
  const clamped = Math.max(0, Math.min(1, val));
  if (darkTheme) {
    const alpha = 0.14 + clamped * 0.82;
    return `rgba(0, 85, 255, ${alpha.toFixed(2)})`;
  }
  const alpha = 0.1 + clamped * 0.84;
  return `rgba(0, 85, 255, ${alpha.toFixed(2)})`;
}

function nextChainLetter(entities: AF3Entity[]): string {
  const used = new Set(entities.flatMap((e) => e.chainIds));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const ch of letters) {
    if (!used.has(ch)) return ch;
  }
  return `X${entities.length + 1}`;
}

function openExternalSafe(url: string) {
  if (typeof window !== 'undefined' && window.biotechDesktop?.openExternal) {
    window.biotechDesktop.openExternal(url).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function parseAf3SummaryJson(raw: Record<string, unknown>, fallbackName: string): AF3ConfidenceSummary {
  const rankingScore = Number(raw.ranking_score ?? raw.rankingScore ?? 0);
  const ptm = Number(raw.ptm ?? 0);
  const iptmRaw = raw.iptm ?? null;
  const iptm = iptmRaw === null || iptmRaw === undefined ? null : Number(iptmRaw);
  const fractionDisordered = Number(raw.fraction_disordered ?? raw.fractionDisordered ?? 0);
  const hasClash = Number(raw.has_clash ?? raw.hasClash ?? 0);

  const chainPtmRaw = (raw.chain_ptm ?? raw.chainPtm) as unknown;
  const chainPtm = Array.isArray(chainPtmRaw) ? chainPtmRaw.map((v) => Number(v) || 0) : [];

  const chainPairIptmRaw = (raw.chain_pair_iptm ?? raw.chainPairIptm) as unknown;
  const chainPairIptm = Array.isArray(chainPairIptmRaw)
    ? chainPairIptmRaw.map((row) =>
        Array.isArray(row) ? row.map((v) => (v === null || v === undefined ? 0 : Number(v))) : []
      )
    : [];

  const chainPairPaeRaw = (raw.chain_pair_pae_min ?? raw.chainPairPaeMin) as unknown;
  const chainPairPaeMin = Array.isArray(chainPairPaeRaw)
    ? chainPairPaeRaw.map((row) =>
        Array.isArray(row) ? row.map((v) => (v === null || v === undefined ? 0 : Number(v))) : []
      )
    : [];

  const nChains = Math.max(chainPtm.length, chainPairIptm.length, 1);
  const chainIdsRaw = (raw.chain_ids ?? raw.chainIds) as unknown;
  const chainIds =
    Array.isArray(chainIdsRaw) && chainIdsRaw.length === nChains
      ? chainIdsRaw.map(String)
      : Array.from({ length: nChains }, (_, i) => String.fromCharCode(65 + (i % 26)));

  return {
    name: String(raw.name || fallbackName),
    rankingScore,
    ptm,
    iptm,
    fractionDisordered,
    hasClash,
    chainIds,
    chainPtm: chainPtm.length ? chainPtm : Array.from({ length: nChains }, () => ptm),
    chainPairIptm:
      chainPairIptm.length
        ? chainPairIptm
        : Array.from({ length: nChains }, (_, i) =>
            Array.from({ length: nChains }, (_, j) => (i === j ? ptm : iptm ?? ptm))
          ),
    chainPairPaeMin:
      chainPairPaeMin.length
        ? chainPairPaeMin
        : Array.from({ length: nChains }, (_, i) =>
            Array.from({ length: nChains }, (_, j) => (i === j ? 1.0 : 3.2))
          ),
    tokenCount: Number(raw.token_count ?? raw.tokenCount ?? 0),
    estimatedSpotUsd: 0.58,
    estimatedStandardUsd: 1.24,
  };
}

export function AlphaFold3Module({
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: AlphaFold3ModuleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<AF3Tab>('composer');

  // --- COMPOSER STATE ---
  const [jobName, setJobName] = useState<string>('tp53_dna_zn_complex');
  const [entities, setEntities] = useState<AF3Entity[]>(INITIAL_ENTITIES);
  const [bonds, setBonds] = useState<AF3Bond[]>(INITIAL_BONDS);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [savedJson, setSavedJson] = useState<boolean>(false);

  // --- INSPECTOR STATE ---
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [viewerData, setViewerData] = useState<string>(PREVIEW_ALPHAFOLD2.pdbText);
  const [viewerFormat, setViewerFormat] = useState<'pdb' | 'cif'>('pdb');
  const [viewerColor, setViewerColor] = useState<'chain' | 'spectrum' | 'ss' | 'plddt'>('chain');
  const [viewerRep, setViewerRep] = useState<'cartoon' | 'stick' | 'surface' | 'sphere'>('cartoon');
  const [viewerSpin, setViewerSpin] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<string>('1TUP');
  const [loadedStructureMeta, setLoadedStructureMeta] = useState<{
    label: string;
    title: string;
    method: string;
    resolution: number | null;
    entityCount: number;
    nonPolymerCount: number;
    source: 'live' | 'preview' | 'local';
  }>({
    label: '1TUP',
    title: 'Tumor suppressor p53 core domain in complex with DNA',
    method: 'X-RAY DIFFRACTION',
    resolution: 2.2,
    entityCount: 3,
    nonPolymerCount: 1,
    source: 'preview',
  });
  const [loadingComplex, setLoadingComplex] = useState<boolean>(false);
  const [inspectorNotice, setInspectorNotice] = useState<string | null>(null);

  // --- CONFIDENCE DASHBOARD STATE ---
  const [confidenceSummary, setConfidenceSummary] = useState<AF3ConfidenceSummary>(
    RCSB_PRESETS[0].summary
  );
  const [summaryOrigin, setSummaryOrigin] = useState<'reference' | 'local'>('reference');
  const [hoveredPair, setHoveredPair] = useState<{ i: number; j: number } | null>(null);

  // --- GCP BRIDGE STATE ---
  const [gcpProjectInput, setGcpProjectInput] = useState<string>('biotech-lab-af3-prod');
  const [gcpBucketInput, setGcpBucketInput] = useState<string>('gs://biotech-lab-af3-jobs');
  const [gcpRegion, setGcpRegion] = useState<string>('us-central1');
  const [gcpProvisioning, setGcpProvisioning] = useState<'SPOT' | 'STANDARD'>('SPOT');
  const [copiedCmdId, setCopiedCmdId] = useState<string | null>(null);

  // Validate composer input via backend API
  const runValidation = useCallback(
    async (nextName = jobName, nextEntities = entities, nextBonds = bonds) => {
      setValidating(true);
      try {
        const res = await validateAlphaFold3Input({
          name: nextName,
          entities: nextEntities,
          bondedAtomPairs: nextBonds,
        });
        setValidation(res);
      } finally {
        setValidating(false);
      }
    },
    [jobName, entities, bonds]
  );

  // Run initial validation once on mount
  useEffect(() => {
    void runValidation(INITIAL_ENTITIES.length ? jobName : 'complex', INITIAL_ENTITIES, INITIAL_BONDS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load initial RCSB complex when switching to inspector or if open APIs enabled
  const handleLoadRcsbPreset = useCallback(
    async (preset: ComplexPreset) => {
      soundEngine.playTick(640, 0.025);
      setActivePresetId(preset.pdbId);
      setLoadingComplex(true);
      setInspectorNotice(null);

      try {
        const data = await fetchRcsbPdb(preset.pdbId);
        setViewerData(data.pdbText);
        setViewerFormat('pdb');
        setLoadedStructureMeta({
          label: data.pdbId,
          title: data.title,
          method: data.method,
          resolution: data.resolution,
          entityCount: data.entityCount,
          nonPolymerCount: data.nonPolymerCount,
          source: data.source,
        });
        setConfidenceSummary(preset.summary);
        setSummaryOrigin('reference');
      } catch (err) {
        setInspectorNotice(
          err instanceof Error ? err.message : `Could not fetch ${preset.pdbId} from RCSB`
        );
      } finally {
        setLoadingComplex(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeTab === 'inspector' && loadedStructureMeta.source === 'preview' && openApisEnabled) {
      void handleLoadRcsbPreset(RCSB_PRESETS[0]);
    }
  }, [activeTab, openApisEnabled, loadedStructureMeta.source, handleLoadRcsbPreset]);

  // --- ENTITY MUTATORS ---
  const addEntity = (type: AF3Entity['type']) => {
    soundEngine.playTick(700, 0.022);
    const cid = nextChainLetter(entities);
    const next: AF3Entity =
      type === 'protein'
        ? {
            id: `ent_${Date.now()}`,
            type: 'protein',
            chainIds: [cid],
            sequence: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEKAVQVKVKALPDAQFEVV',
            modifications: [],
          }
        : type === 'dna'
        ? { id: `ent_${Date.now()}`, type: 'dna', chainIds: [cid], sequence: 'GCTAGCATCGATCGTA' }
        : type === 'rna'
        ? { id: `ent_${Date.now()}`, type: 'rna', chainIds: [cid], sequence: 'GCUAGCAUCGAUCGUA' }
        : { id: `ent_${Date.now()}`, type: 'ligand', chainIds: [cid], ccdCodes: ['ATP'] };
    setEntities((prev) => [...prev, next]);
  };

  const updateEntity = (id: string, patch: Partial<AF3Entity>) => {
    setEntities((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const removeEntity = (id: string) => {
    soundEngine.playTick(480, 0.02);
    setEntities((prev) => prev.filter((e) => e.id !== id));
  };

  const addPtmToEntity = (entityId: string, ptmType = 'SEP') => {
    soundEngine.playTick(720, 0.02);
    setEntities((prev) =>
      prev.map((e) => {
        if (e.id !== entityId) return e;
        const seq = e.sequence || '';
        const targetChar = ptmType === 'SEP' ? 'S' : ptmType === 'TPO' ? 'T' : ptmType === 'PTR' ? 'Y' : 'K';
        const autoPos = Math.max(1, seq.indexOf(targetChar) + 1);
        const mods = [...(e.modifications || []), { ptmType, ptmPosition: autoPos }];
        return { ...e, modifications: mods };
      })
    );
  };

  const updatePtm = (
    entityId: string,
    modIdx: number,
    patch: Partial<{ ptmType: string; ptmPosition: number }>
  ) => {
    setEntities((prev) =>
      prev.map((e) => {
        if (e.id !== entityId) return e;
        const mods = (e.modifications || []).map((m, idx) =>
          idx === modIdx ? { ...m, ...patch } : m
        );
        return { ...e, modifications: mods };
      })
    );
  };

  const removePtm = (entityId: string, modIdx: number) => {
    setEntities((prev) =>
      prev.map((e) => {
        if (e.id !== entityId) return e;
        return { ...e, modifications: (e.modifications || []).filter((_, i) => i !== modIdx) };
      })
    );
  };

  const addBond = () => {
    soundEngine.playTick(680, 0.02);
    const chainIds = entities.flatMap((e) => e.chainIds);
    const c1 = chainIds[0] || 'A';
    const c2 = chainIds[chainIds.length - 1] || 'B';
    setBonds((prev) => [...prev, { atom1: [c1, 1, 'SG'], atom2: [c2, 1, 'C1'] }]);
  };

  const updateBond = (
    idx: number,
    side: 'atom1' | 'atom2',
    tupleIdx: 0 | 1 | 2,
    rawVal: string
  ) => {
    setBonds((prev) =>
      prev.map((b, i) => {
        if (i !== idx) return b;
        const nextTuple: [string, number, string] = [...b[side]] as [string, number, string];
        if (tupleIdx === 1) {
          nextTuple[1] = Math.max(1, parseInt(rawVal, 10) || 1);
        } else {
          nextTuple[tupleIdx] = rawVal.toUpperCase();
        }
        return { ...b, [side]: nextTuple };
      })
    );
  };

  const removeBond = (idx: number) => {
    setBonds((prev) => prev.filter((_, i) => i !== idx));
  };

  // --- JSON COPY & DOWNLOAD ---
  const formattedJson = useMemo(() => {
    if (!validation?.foldInput) return '{}';
    return JSON.stringify(validation.foldInput, null, 2);
  }, [validation]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      soundEngine.playSuccess();
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadJson = async () => {
    const cleanName = (jobName || 'biotech_complex').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const filename = `${cleanName}_fold_input.json`;
    soundEngine.playSuccess();

    if (typeof window !== 'undefined' && window.biotechDesktop?.saveFileDialog) {
      try {
        const res = await window.biotechDesktop.saveFileDialog(filename, formattedJson);
        if (res?.saved) {
          setSavedJson(true);
          setTimeout(() => setSavedJson(false), 2000);
        }
        return;
      } catch {
        // Fallback to browser download
      }
    }

    const blob = new Blob([formattedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSavedJson(true);
    setTimeout(() => setSavedJson(false), 2000);
  };

  // --- LOCAL FILE DROP / PICKER FOR CIF, PDB, & summary_confidences.json ---
  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setInspectorNotice(null);
    const messages: string[] = [];

    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const text = await file.text();

      if (lower.endsWith('.cif') || lower.endsWith('.mmcif') || lower.endsWith('.pdb')) {
        const fmt: 'cif' | 'pdb' = lower.endsWith('.pdb') ? 'pdb' : 'cif';
        setViewerData(text);
        setViewerFormat(fmt);
        setActivePresetId('');
        setLoadedStructureMeta({
          label: file.name,
          title: `Local AlphaFold 3 ${fmt.toUpperCase()} Model`,
          method: 'ALPHAFOLD 3 DIFFUSION',
          resolution: null,
          entityCount: confidenceSummary.chainIds.length,
          nonPolymerCount: 0,
          source: 'local',
        });
        messages.push(`Loaded 3D coordinates: ${file.name}`);
      } else if (lower.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          const summary = parseAf3SummaryJson(parsed, file.name.replace(/\.json$/i, ''));
          setConfidenceSummary(summary);
          setSummaryOrigin('local');
          messages.push(`Parsed AF3 confidence summary: ${file.name}`);
        } catch {
          messages.push(`Could not parse JSON in ${file.name}`);
        }
      } else {
        messages.push(`Unsupported file type: ${file.name} (expected .cif, .pdb, or .json)`);
      }
    }

    if (messages.length > 0) {
      soundEngine.playSuccess();
      setInspectorNotice(messages.join(' | '));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  // --- GCP BRIDGE COMMANDS ---
  const cleanJobSlug = (jobName || 'biotech_complex').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const recommendedGpu = (validation?.tokenCount ?? 0) <= 1280 ? 'L4' : 'A100';

  const gcpCommands = useMemo(() => {
    const bucket = gcpBucketInput.replace(/\/+$/, '');
    const inputUri = `${bucket}/inputs/${cleanJobSlug}_fold_input.json`;
    const outputUri = `${bucket}/outputs/${cleanJobSlug}`;
    const gpuFlag =
      recommendedGpu === 'L4'
        ? '--gpu=1 --gpu-type=nvidia-l4 --memory=24Gi --cpu=6'
        : '--machine-type=a2-highgpu-1g --accelerator=type=nvidia-tesla-a100,count=1';

    return [
      {
        id: 'upload',
        step: '01',
        title: 'Stage fold_input.json to Cloud Storage',
        cmd: `gcloud storage cp ./${cleanJobSlug}_fold_input.json ${inputUri} --project=${gcpProjectInput}`,
      },
      {
        id: 'submit',
        step: '02',
        title:
          recommendedGpu === 'L4'
            ? 'Launch Cloud Run GPU Job (NVIDIA L4 24GB)'
            : 'Submit Cloud Batch GPU Job (NVIDIA A100 40GB)',
        cmd:
          recommendedGpu === 'L4'
            ? `gcloud run jobs execute alphafold3-l4-runner --region=${gcpRegion} --project=${gcpProjectInput} --update-env-vars="AF3_INPUT=${inputUri},AF3_OUTPUT=${outputUri}" # Configured with ${gpuFlag}`
            : `gcloud batch jobs submit af3-${cleanJobSlug.replace(/_/g, '-')} --location=${gcpRegion} --project=${gcpProjectInput} --provisioning-model=${gcpProvisioning} --config=af3_batch_a100.json # ${gpuFlag}`,
      },
      {
        id: 'fetch',
        step: '03',
        title: 'Download model.cif & summary_confidences.json',
        cmd: `gcloud storage cp "${outputUri}/*_model.cif" "${outputUri}/*_summary_confidences.json" ./af3_results/ --project=${gcpProjectInput}`,
      },
    ];
  }, [cleanJobSlug, gcpBucketInput, gcpProjectInput, gcpRegion, gcpProvisioning, recommendedGpu]);

  const handleCopyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      soundEngine.playTick(760, 0.02);
      setCopiedCmdId(id);
      setTimeout(() => setCopiedCmdId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  // --- ACTIVE HOVERED CHAIN PAIR READOUT ---
  const activePairStats = useMemo(() => {
    const i = hoveredPair?.i ?? 0;
    const j = hoveredPair?.j ?? (confidenceSummary.chainIds.length > 1 ? 1 : 0);
    const cA = confidenceSummary.chainIds[i] || 'A';
    const cB = confidenceSummary.chainIds[j] || 'A';
    const iptmVal = confidenceSummary.chainPairIptm[i]?.[j] ?? 0;
    const paeVal = confidenceSummary.chainPairPaeMin[i]?.[j] ?? 0;
    return { cA, cB, iptmVal, paeVal };
  }, [hoveredPair, confidenceSummary]);

  return (
    <div className="space-y-5 pb-6">
      {/* HEADER + TAB SWITCHER */}
      <LiquidGlassCard padding="md">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-muted)' }}>
              <CirclesThreePlus size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
              02 / AlphaFold 3 Macromolecular Engine
            </div>
            <h1 className="text-xl font-medium tracking-[-0.025em] sm:text-2xl">
              <span style={{ color: 'var(--ink-secondary)' }}>Biomolecular complex studio: </span>
              <span style={{ color: 'var(--ink-primary)' }}>Proteins, nucleic acids, PTMs, and ligands.</span>
            </h1>
          </div>

          {/* 3-Mode Liquid Glass Segmented Switcher */}
          <div
            className="inline-flex flex-wrap lg:flex-nowrap items-center gap-1 rounded-2xl border p-1"
            style={{
              background: 'var(--surface-glass-pill)',
              borderColor: 'var(--hairline-strong)',
            }}
          >
            {(
              [
                { id: 'composer', label: 'Complex Composer (v4)', icon: BracketsCurly },
                { id: 'inspector', label: '3D Complex & CIF', icon: FileCode },
                { id: 'cloud', label: 'GCP Cloud Batch Bridge', icon: Cloud },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playTick(650, 0.02);
                    setActiveTab(tab.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-[11px] whitespace-nowrap transition-all active:scale-[0.98]"
                  style={{
                    background: isActive ? 'var(--accent-cobalt)' : 'transparent',
                    color: isActive ? '#ffffff' : 'var(--ink-secondary)',
                    boxShadow: isActive ? '0 6px 16px var(--accent-cobalt-glow)' : 'none',
                  }}
                >
                  <Icon size={14} weight="regular" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </LiquidGlassCard>

      {/* =================================================================== */}
      {/* MODE 1: COMPLEX COMPOSER (v4 SCHEMA)                                */}
      {/* =================================================================== */}
      {activeTab === 'composer' && (
        <motion.div
          key="tab-composer"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          {/* LEFT PANE (7 cols): Job Header + Entities + PTMs + Covalent Bonds */}
          <div className="space-y-5 lg:col-span-7">
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <label
                      htmlFor="af3-job-name"
                      className="block font-mono text-[10px] uppercase tracking-[0.06em]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      Complex Job Name (Dialect v4)
                    </label>
                    <input
                      id="af3-job-name"
                      type="text"
                      value={jobName}
                      onChange={(e) => setJobName(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                      style={{
                        background: 'var(--surface-glass-pill)',
                        borderColor: 'var(--hairline-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { type: 'protein', label: '+ Protein' },
                        { type: 'dna', label: '+ DNA' },
                        { type: 'rna', label: '+ RNA' },
                        { type: 'ligand', label: '+ Ligand' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.type}
                        type="button"
                        onClick={() => addEntity(btn.type)}
                        className="baseline-chip transition-all hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.97]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="baseline-dashed-rule" />

                {/* Entity List */}
                <div className="space-y-3">
                  {entities.map((ent, idx) => (
                    <div
                      key={ent.id}
                      className="rounded-2xl border p-4 space-y-3"
                      style={{
                        background: 'var(--surface-glass-pill)',
                        borderColor: 'var(--hairline-strong)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className="rounded-md px-2 py-0.5 font-mono text-[10px] uppercase"
                            style={{
                              background:
                                ent.type === 'protein'
                                  ? 'var(--accent-cobalt-soft)'
                                  : 'var(--surface-glass-core)',
                              color:
                                ent.type === 'protein'
                                  ? 'var(--accent-cobalt)'
                                  : 'var(--ink-primary)',
                              border: '1px solid var(--hairline)',
                            }}
                          >
                            {ent.type}
                          </span>

                          <label className="inline-flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                            Chains:
                            <input
                              type="text"
                              value={ent.chainIds.join(', ')}
                              onChange={(e) => {
                                const parsed = e.target.value
                                  .split(',')
                                  .map((s) => s.trim().toUpperCase())
                                  .filter(Boolean);
                                updateEntity(ent.id, { chainIds: parsed.length ? parsed : ['A'] });
                              }}
                              className="w-20 rounded-md border px-2 py-0.5 font-mono text-[11px] outline-none focus:border-[#0055ff]"
                              style={{
                                background: 'var(--surface-glass-core)',
                                borderColor: 'var(--hairline-strong)',
                                color: 'var(--ink-primary)',
                              }}
                            />
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeEntity(ent.id)}
                          className="rounded-lg p-1.5 text-rose-400/80 transition-colors hover:bg-rose-500/10 hover:text-rose-400 active:scale-[0.95]"
                          title="Remove entity"
                          aria-label={`Remove ${ent.type} entity`}
                        >
                          <Trash size={14} weight="regular" />
                        </button>
                      </div>

                      {/* Protein / DNA / RNA Sequence Editor */}
                      {ent.type !== 'ligand' ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between font-mono text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            <span>
                              {ent.type === 'protein'
                                ? 'Amino Acid Sequence (FASTA 1-letter)'
                                : `${ent.type.toUpperCase()} Strand (5' to 3')`}
                            </span>
                            <span className="tabular-nums">
                              {(ent.sequence || '').replace(/\s+/g, '').length} tokens/copy
                            </span>
                          </div>
                          <textarea
                            rows={ent.type === 'protein' ? 3 : 2}
                            value={ent.sequence || ''}
                            onChange={(e) =>
                              updateEntity(ent.id, {
                                sequence: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                              })
                            }
                            className="w-full rounded-xl border p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-[#0055ff]"
                            style={{
                              background: 'var(--surface-glass-core)',
                              borderColor: 'var(--hairline)',
                              color: 'var(--ink-primary)',
                            }}
                          />

                          {/* PTM Modifications for Protein Chains */}
                          {ent.type === 'protein' && (
                            <div className="space-y-2 pt-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-[10px] uppercase tracking-[0.05em]" style={{ color: 'var(--ink-secondary)' }}>
                                  Post-Translational Modifications (1-based index)
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                  {QUICK_PTMS.slice(0, 4).map((ptm) => (
                                    <button
                                      key={ptm.code}
                                      type="button"
                                      onClick={() => addPtmToEntity(ent.id, ptm.code)}
                                      className="baseline-chip text-[10px] hover:border-[#0055ff] active:scale-[0.97]"
                                      title={ptm.label}
                                    >
                                      + {ptm.code}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {(ent.modifications || []).length > 0 && (
                                <div className="space-y-1.5">
                                  {(ent.modifications || []).map((mod, modIdx) => {
                                    const seqChar = (ent.sequence || '')[mod.ptmPosition - 1] || '?';
                                    return (
                                      <div
                                        key={`${ent.id}_mod_${modIdx}`}
                                        className="flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[11px]"
                                        style={{
                                          borderColor: 'var(--hairline)',
                                          background: 'var(--surface-glass-core)',
                                        }}
                                      >
                                        <span style={{ color: 'var(--ink-muted)' }}>CCD</span>
                                        <input
                                          type="text"
                                          value={mod.ptmType}
                                          onChange={(e) =>
                                            updatePtm(ent.id, modIdx, {
                                              ptmType: e.target.value.toUpperCase(),
                                            })
                                          }
                                          className="w-16 rounded border px-1.5 py-0.5 text-center outline-none focus:border-[#0055ff]"
                                          style={{
                                            borderColor: 'var(--hairline-strong)',
                                            background: 'var(--surface-glass-pill)',
                                            color: 'var(--ink-primary)',
                                          }}
                                        />
                                        <span style={{ color: 'var(--ink-muted)' }}>Pos (1-based)</span>
                                        <input
                                          type="number"
                                          min={1}
                                          value={mod.ptmPosition}
                                          onChange={(e) =>
                                            updatePtm(ent.id, modIdx, {
                                              ptmPosition: Math.max(1, parseInt(e.target.value, 10) || 1),
                                            })
                                          }
                                          className="w-16 rounded border px-1.5 py-0.5 tabular-nums outline-none focus:border-[#0055ff]"
                                          style={{
                                            borderColor: 'var(--hairline-strong)',
                                            background: 'var(--surface-glass-pill)',
                                            color: 'var(--ink-primary)',
                                          }}
                                        />
                                        <span className="baseline-chip">
                                          Residue: {seqChar}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => removePtm(ent.id, modIdx)}
                                          className="ml-auto text-rose-400/80 hover:text-rose-400"
                                          aria-label="Remove PTM"
                                        >
                                          <Trash size={13} weight="regular" />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Ligand Editor: CCD Codes OR SMILES */
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateEntity(ent.id, {
                                  ccdCodes: ent.ccdCodes?.length ? ent.ccdCodes : ['ATP'],
                                  smiles: undefined,
                                })
                              }
                              className="rounded-full px-2.5 py-1 font-mono text-[10px] transition-all active:scale-[0.97]"
                              style={{
                                background: !ent.smiles ? 'var(--accent-cobalt)' : 'var(--surface-glass-core)',
                                color: !ent.smiles ? '#ffffff' : 'var(--ink-secondary)',
                                border: '1px solid var(--hairline)',
                              }}
                            >
                              CCD Codes
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateEntity(ent.id, {
                                  smiles: ent.smiles || 'CC(=O)OC1=CC=CC=C1C(=O)O',
                                  ccdCodes: undefined,
                                })
                              }
                              className="rounded-full px-2.5 py-1 font-mono text-[10px] transition-all active:scale-[0.97]"
                              style={{
                                background: ent.smiles !== undefined ? 'var(--accent-cobalt)' : 'var(--surface-glass-core)',
                                color: ent.smiles !== undefined ? '#ffffff' : 'var(--ink-secondary)',
                                border: '1px solid var(--hairline)',
                              }}
                            >
                              SMILES String
                            </button>
                          </div>

                          {ent.smiles !== undefined ? (
                            <input
                              type="text"
                              value={ent.smiles}
                              onChange={(e) => updateEntity(ent.id, { smiles: e.target.value })}
                              placeholder="Enter canonical SMILES string"
                              className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                              style={{
                                background: 'var(--surface-glass-core)',
                                borderColor: 'var(--hairline)',
                                color: 'var(--ink-primary)',
                              }}
                            />
                          ) : (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={(ent.ccdCodes || []).join(', ')}
                                onChange={(e) =>
                                  updateEntity(ent.id, {
                                    ccdCodes: e.target.value
                                      .split(',')
                                      .map((s) => s.trim().toUpperCase())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="CCD codes comma separated (e.g. ATP, MG)"
                                className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                                style={{
                                  background: 'var(--surface-glass-core)',
                                  borderColor: 'var(--hairline)',
                                  color: 'var(--ink-primary)',
                                }}
                              />
                              <div className="flex flex-wrap items-center gap-1.5">
                                {QUICK_CCDS.map((code) => (
                                  <button
                                    key={code}
                                    type="button"
                                    onClick={() => updateEntity(ent.id, { ccdCodes: [code] })}
                                    className="baseline-chip text-[10px] hover:border-[#0055ff] active:scale-[0.97]"
                                  >
                                    {code}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </LiquidGlassCard>

            {/* Covalent bondedAtomPairs Builder */}
            <LiquidGlassCard padding="md">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LinkSimple size={15} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                    <h2 className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                      Covalent & Coordination Bonds (bondedAtomPairs)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={addBond}
                    className="baseline-chip hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.97]"
                  >
                    <Plus size={11} weight="regular" />
                    Add Bond Pair
                  </button>
                </div>

                {bonds.length === 0 ? (
                  <p className="font-mono text-xs" style={{ color: 'var(--ink-muted)' }}>
                    No covalent constraints configured. Add a bond pair for glycans, covalent inhibitors, or metal coordination.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bonds.map((bond, bIdx) => (
                      <div
                        key={`bond_${bIdx}`}
                        className="flex flex-wrap items-center gap-2 rounded-xl border p-2.5 font-mono text-xs"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          Atom 1:
                        </span>
                        <input
                          type="text"
                          value={bond.atom1[0]}
                          onChange={(e) => updateBond(bIdx, 'atom1', 0, e.target.value)}
                          className="w-11 rounded border px-1.5 py-1 text-center outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                          title="Chain ID"
                        />
                        <input
                          type="number"
                          min={1}
                          value={bond.atom1[1]}
                          onChange={(e) => updateBond(bIdx, 'atom1', 1, e.target.value)}
                          className="w-16 rounded border px-1.5 py-1 tabular-nums outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                          title="1-based residue index"
                        />
                        <input
                          type="text"
                          value={bond.atom1[2]}
                          onChange={(e) => updateBond(bIdx, 'atom1', 2, e.target.value)}
                          className="w-14 rounded border px-1.5 py-1 text-center outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                          title="Atom name (e.g. SG)"
                        />

                        <span style={{ color: 'var(--accent-cobalt)' }}>&lt;-&gt;</span>

                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          Atom 2:
                        </span>
                        <input
                          type="text"
                          value={bond.atom2[0]}
                          onChange={(e) => updateBond(bIdx, 'atom2', 0, e.target.value)}
                          className="w-11 rounded border px-1.5 py-1 text-center outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                        />
                        <input
                          type="number"
                          min={1}
                          value={bond.atom2[1]}
                          onChange={(e) => updateBond(bIdx, 'atom2', 1, e.target.value)}
                          className="w-16 rounded border px-1.5 py-1 tabular-nums outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                        />
                        <input
                          type="text"
                          value={bond.atom2[2]}
                          onChange={(e) => updateBond(bIdx, 'atom2', 2, e.target.value)}
                          className="w-14 rounded border px-1.5 py-1 text-center outline-none focus:border-[#0055ff]"
                          style={{
                            borderColor: 'var(--hairline-strong)',
                            background: 'var(--surface-glass-core)',
                            color: 'var(--ink-primary)',
                          }}
                        />

                        <button
                          type="button"
                          onClick={() => removeBond(bIdx)}
                          className="ml-auto text-rose-400/80 hover:text-rose-400"
                          aria-label="Remove bond"
                        >
                          <Trash size={14} weight="regular" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </LiquidGlassCard>
          </div>

          {/* RIGHT PANE (5 cols): Validation Telemetry + GPU Tier Cost + Live fold_input.json */}
          <div className="space-y-5 lg:col-span-5">
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                      Schema v4 Validator & GPU Estimator
                    </h2>
                    <p className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      Checks 1-based PTM/bond indices and VRAM tier.
                    </p>
                  </div>
                  <SplitCurtainButton
                    label={validating ? 'Validating...' : 'Validate Input'}
                    variant="cobalt"
                    disabled={validating}
                    icon={<ShieldCheck size={14} weight="regular" />}
                    onClick={() => {
                      soundEngine.playSuccess();
                      void runValidation();
                    }}
                  />
                </div>

                {/* Validation Result Diagnostics */}
                {validation && (
                  <div className="space-y-3">
                    <div
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2.5"
                      style={{
                        borderColor: validation.ok
                          ? 'rgba(52, 211, 153, 0.35)'
                          : 'rgba(244, 63, 94, 0.4)',
                        background: validation.ok
                          ? 'rgba(16, 185, 129, 0.09)'
                          : 'rgba(244, 63, 94, 0.09)',
                      }}
                    >
                      <div className="flex items-center gap-2 font-mono text-xs">
                        {validation.ok ? (
                          <CheckCircle size={16} weight="regular" className="text-emerald-400" />
                        ) : (
                          <XCircle size={16} weight="regular" className="text-rose-400" />
                        )}
                        <span className={validation.ok ? 'text-emerald-400' : 'text-rose-400'}>
                          {validation.ok ? 'AlphaFold 3 Schema v4 Valid' : 'Schema Errors Found'}
                        </span>
                      </div>
                      <span className="baseline-chip tabular-nums">
                        {validation.tokenCount} tokens
                      </span>
                    </div>

                    {validation.errors.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 font-mono text-[11px] text-rose-300">
                        {validation.errors.map((err, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <XCircle size={13} weight="regular" className="mt-0.5 shrink-0" />
                            <span>{err}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {validation.warnings.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 font-mono text-[11px] text-amber-300">
                        {validation.warnings.map((warn, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <Warning size={13} weight="regular" className="mt-0.5 shrink-0" />
                            <span>{warn}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Compute Tier + Spot vs Standard Cost */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div
                        className="rounded-xl border p-3 sm:col-span-2"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                          <span className="inline-flex items-center gap-1.5">
                            <Cpu size={13} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                            Recommended GPU Tier
                          </span>
                          <span>L4 Limit: 1,280 tokens</span>
                        </div>
                        <div className="mt-1 text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                          {validation.gpuTier}
                        </div>
                        <div
                          className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                          style={{ background: 'var(--hairline)' }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, (validation.tokenCount / 2560) * 100)}%`,
                              background:
                                validation.tokenCount <= 1280
                                  ? 'var(--accent-cobalt)'
                                  : '#f59e0b',
                            }}
                          />
                        </div>
                      </div>

                      <div
                        className="rounded-xl border p-3"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                          Est. SPOT Cost
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-xl font-semibold tabular-nums" style={{ color: '#34d399' }}>
                            ${validation.estimatedSpotUsd.toFixed(2)}
                          </span>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                            USD / run
                          </span>
                        </div>
                      </div>

                      <div
                        className="rounded-xl border p-3"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                          Est. STANDARD Cost
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                            ${validation.estimatedStandardUsd.toFixed(2)}
                          </span>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                            USD / run
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="baseline-dashed-rule" />

                {/* Live fold_input.json Output + Copy / Download */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium" style={{ color: 'var(--ink-primary)' }}>
                      fold_input.json
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="baseline-chip hover:border-[#0055ff] active:scale-[0.97]"
                      >
                        {copiedJson ? (
                          <Check size={12} weight="regular" className="text-emerald-400" />
                        ) : (
                          <Copy size={12} weight="regular" />
                        )}
                        {copiedJson ? 'Copied' : 'Copy JSON'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="baseline-chip hover:border-[#0055ff] active:scale-[0.97]"
                      >
                        {savedJson ? (
                          <Check size={12} weight="regular" className="text-emerald-400" />
                        ) : (
                          <DownloadSimple size={12} weight="regular" />
                        )}
                        {savedJson ? 'Saved' : 'Download .json'}
                      </button>
                    </div>
                  </div>

                  <pre
                    className="max-h-[340px] overflow-auto rounded-xl border p-3.5 font-mono text-[11px] leading-relaxed"
                    style={{
                      background: 'var(--surface-stage)',
                      borderColor: 'var(--hairline-strong)',
                      color: '#cbd5e1',
                    }}
                  >
                    {formattedJson}
                  </pre>
                </div>
              </div>
            </LiquidGlassCard>
          </div>
        </motion.div>
      )}

      {/* =================================================================== */}
      {/* MODE 2: 3D COMPLEX & CIF INSPECTOR + AF3 CONFIDENCE DASHBOARD       */}
      {/* =================================================================== */}
      {activeTab === 'inspector' && (
        <motion.div
          key="tab-inspector"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          {/* LEFT PANE (7 cols): Dropzone + RCSB Presets + 3D Mol3DViewer */}
          <div className="space-y-5 lg:col-span-7">
            {/* Local CIF/PDB + summary_confidences.json Dropzone & RCSB Loader */}
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-dashed p-4 transition-colors sm:flex-row"
                  style={{
                    borderColor: isDragging ? 'var(--accent-cobalt)' : 'var(--hairline-strong)',
                    background: isDragging ? 'var(--accent-cobalt-soft)' : 'var(--surface-glass-pill)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        borderColor: 'var(--hairline-strong)',
                        background: 'var(--surface-glass-core)',
                        color: 'var(--accent-cobalt)',
                      }}
                    >
                      <UploadSimple size={18} weight="regular" />
                    </div>
                    <div>
                      <div className="text-xs font-medium sm:text-[13px]" style={{ color: 'var(--ink-primary)' }}>
                        Drop local AlphaFold 3 .cif / .pdb and *_summary_confidences.json
                      </div>
                      <div className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                        Renders 3D coordinates and live chain_pair_iptm matrix immediately offline.
                      </div>
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".cif,.mmcif,.pdb,.json"
                    onChange={(e) => void handleFiles(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="baseline-chip shrink-0 hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.97]"
                  >
                    Browse Files
                  </button>
                </div>

                {inspectorNotice && (
                  <div
                    className="rounded-xl border px-3 py-2 font-mono text-[11px]"
                    style={{
                      borderColor: 'var(--accent-cobalt)',
                      background: 'var(--accent-cobalt-soft)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {inspectorNotice}
                  </div>
                )}

                {/* One-Click Live RCSB PDB Complex Loader */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                    <span>One-Click Live RCSB PDB Complexes</span>
                    <span>{openApisEnabled ? 'RCSB Live Active' : 'Preview Fallback'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {RCSB_PRESETS.map((preset) => {
                      const active = activePresetId === preset.pdbId;
                      return (
                        <button
                          key={preset.pdbId}
                          type="button"
                          onClick={() => void handleLoadRcsbPreset(preset)}
                          className="rounded-xl border p-2.5 text-left transition-all hover:border-[#0055ff] active:scale-[0.98]"
                          style={{
                            background: active
                              ? 'var(--accent-cobalt)'
                              : 'var(--surface-glass-pill)',
                            borderColor: active
                              ? 'var(--accent-cobalt)'
                              : 'var(--hairline-strong)',
                            color: active ? '#ffffff' : 'var(--ink-primary)',
                          }}
                        >
                          <div className="font-mono text-xs font-semibold">{preset.label}</div>
                          <div
                            className="truncate text-[10px]"
                            style={{ color: active ? 'rgba(255,255,255,0.82)' : 'var(--ink-secondary)' }}
                          >
                            {preset.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </LiquidGlassCard>

            {/* 3D Complex Mol3DViewer Card */}
            <LiquidGlassCard padding="none">
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                      {loadedStructureMeta.label}
                    </span>
                    <span className="baseline-chip">{viewerFormat.toUpperCase()}</span>
                    {loadedStructureMeta.resolution && (
                      <span className="baseline-chip tabular-nums">
                        {loadedStructureMeta.resolution.toFixed(2)} A
                      </span>
                    )}
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                      style={{
                        background:
                          loadedStructureMeta.source === 'local'
                            ? 'var(--accent-cobalt-soft)'
                            : loadedStructureMeta.source === 'live'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'rgba(245, 158, 11, 0.15)',
                        color:
                          loadedStructureMeta.source === 'local'
                            ? 'var(--accent-cobalt)'
                            : loadedStructureMeta.source === 'live'
                            ? '#34d399'
                            : '#f59e0b',
                      }}
                    >
                      {loadedStructureMeta.source.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {loadedStructureMeta.title}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(['chain', 'spectrum', 'ss', 'plddt'] as const).map((cm) => (
                    <button
                      key={cm}
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setViewerColor(cm);
                      }}
                      className="rounded-full px-2.5 py-1 font-mono text-[10px] capitalize transition-all active:scale-[0.97]"
                      style={{
                        background: viewerColor === cm ? 'var(--accent-cobalt)' : 'var(--surface-glass-pill)',
                        color: viewerColor === cm ? '#ffffff' : 'var(--ink-secondary)',
                        border: '1px solid var(--hairline)',
                      }}
                    >
                      {cm}
                    </button>
                  ))}

                  {(['cartoon', 'stick', 'surface', 'sphere'] as const).map((rm) => (
                    <button
                      key={rm}
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setViewerRep(rm);
                      }}
                      className="rounded-md px-2 py-1 font-mono text-[10px] capitalize transition-all active:scale-[0.97]"
                      style={{
                        background: viewerRep === rm ? 'var(--ink-primary)' : 'transparent',
                        color: viewerRep === rm ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                        border: '1px solid var(--hairline)',
                      }}
                    >
                      {rm}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setViewerSpin((s) => !s)}
                    className="flex h-7 w-7 items-center justify-center rounded-full border active:scale-[0.95]"
                    style={{
                      borderColor: 'var(--hairline-strong)',
                      background: 'var(--surface-glass-pill)',
                      color: 'var(--ink-primary)',
                    }}
                    title={viewerSpin ? 'Pause spin' : 'Spin complex'}
                  >
                    {viewerSpin ? <Pause size={12} weight="regular" /> : <Play size={12} weight="regular" />}
                  </button>
                </div>
              </div>

              <div className="relative p-3 sm:p-4">
                <div className="relative overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--hairline-strong)' }}>
                  <Mol3DViewer
                    data={viewerData}
                    format={viewerFormat}
                    colorMode={viewerColor}
                    representation={viewerRep}
                    spinning={viewerSpin}
                    height={460}
                    darkTheme={darkTheme}
                  />
                  {loadingComplex && (
                    <div
                      className="absolute inset-0 z-20 flex items-center justify-center backdrop-blur-sm"
                      style={{ background: 'rgba(5, 7, 12, 0.45)' }}
                    >
                      <div className="liquid-glass-pill rounded-full px-4 py-2 font-mono text-xs text-white">
                        Fetching RCSB complex {activePresetId}...
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </LiquidGlassCard>
          </div>

          {/* RIGHT PANE (5 cols): AF3 Confidence Metrics Dashboard + Interactive chain_pair_iptm SVG Heatmap */}
          <div className="space-y-5 lg:col-span-5">
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkle size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                      <h2 className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                        AF3 Confidence Metrics Dashboard
                      </h2>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {confidenceSummary.name}
                    </p>
                  </div>
                  <span
                    className="baseline-chip"
                    style={{
                      borderColor:
                        summaryOrigin === 'local' ? 'var(--accent-cobalt)' : 'var(--hairline-strong)',
                      color: summaryOrigin === 'local' ? 'var(--accent-cobalt)' : 'var(--ink-secondary)',
                    }}
                  >
                    {summaryOrigin === 'local' ? 'Local AF3 JSON' : 'Reference Profile'}
                  </span>
                </div>

                {/* Primary AF3 KPI Grid */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div
                    className="rounded-xl border p-3"
                    style={{ background: 'var(--surface-glass-pill)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      ranking_score
                    </div>
                    <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--accent-cobalt)' }}>
                      {confidenceSummary.rankingScore.toFixed(2)}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-3"
                    style={{ background: 'var(--surface-glass-pill)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      pTM
                    </div>
                    <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                      {confidenceSummary.ptm.toFixed(2)}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-3"
                    style={{ background: 'var(--surface-glass-pill)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      ipTM
                    </div>
                    <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                      {confidenceSummary.iptm !== null ? confidenceSummary.iptm.toFixed(2) : 'N/A'}
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-3"
                    style={{ background: 'var(--surface-glass-pill)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      Disordered
                    </div>
                    <div className="mt-1 text-lg font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                      {(confidenceSummary.fractionDisordered * 100).toFixed(1)}%
                    </div>
                  </div>

                  <div
                    className="col-span-1 rounded-xl border p-3 sm:col-span-2"
                    style={{ background: 'var(--surface-glass-pill)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      has_clash
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-xs font-semibold">
                      {confidenceSummary.hasClash > 0 ? (
                        <>
                          <Warning size={15} weight="regular" className="text-rose-400" />
                          <span className="text-rose-400">
                            {confidenceSummary.hasClash} (Steric Clash Penalty)
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle size={15} weight="regular" className="text-emerald-400" />
                          <span className="text-emerald-400">0 (Sterically Clean)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Per-Chain pTM Bars */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                    Per-Chain pTM (chain_ptm)
                  </div>
                  <div className="space-y-1.5">
                    {confidenceSummary.chainIds.map((cid, idx) => {
                      const val = confidenceSummary.chainPtm[idx] ?? 0;
                      return (
                        <div key={`${cid}_${idx}`} className="flex items-center gap-2.5 font-mono text-[11px]">
                          <span className="w-10 shrink-0 font-semibold" style={{ color: 'var(--ink-primary)' }}>
                            Ch {cid}
                          </span>
                          <div
                            className="h-2 flex-1 overflow-hidden rounded-full"
                            style={{ background: 'var(--hairline)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, Math.min(100, val * 100))}%`,
                                background: 'var(--accent-cobalt)',
                              }}
                            />
                          </div>
                          <span className="w-10 text-right tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                            {val.toFixed(2)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="baseline-dashed-rule" />

                {/* Interactive chain_pair_iptm SVG Heatmap Grid */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                      Interactive chain_pair_iptm Matrix
                    </span>
                    <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                      {activePairStats.cA} / {activePairStats.cB}: ipTM{' '}
                      <strong style={{ color: 'var(--accent-cobalt)' }}>
                        {activePairStats.iptmVal.toFixed(2)}
                      </strong>{' '}
                      | minPAE {activePairStats.paeVal.toFixed(1)} A
                    </span>
                  </div>

                  {(() => {
                    const n = confidenceSummary.chainIds.length;
                    const labelPad = 34;
                    const cellSize = Math.min(54, Math.max(26, Math.floor(240 / Math.max(1, n))));
                    const gridSize = labelPad + n * cellSize + 8;

                    return (
                      <div
                        className="flex justify-center rounded-2xl border p-3"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline)',
                        }}
                      >
                        <svg
                          viewBox={`0 0 ${gridSize} ${gridSize}`}
                          className="h-auto w-full max-w-[300px]"
                          role="img"
                          aria-label="AlphaFold 3 chain pair ipTM interaction matrix"
                        >
                          {confidenceSummary.chainIds.map((cid, idx) => (
                            <g key={`lbl_${cid}_${idx}`}>
                              <text
                                x={labelPad + idx * cellSize + cellSize / 2}
                                y={20}
                                textAnchor="middle"
                                fontSize="10"
                                fontFamily="var(--font-mono)"
                                fill="var(--ink-secondary)"
                              >
                                {cid}
                              </text>
                              <text
                                x={labelPad - 8}
                                y={labelPad + idx * cellSize + cellSize / 2 + 4}
                                textAnchor="end"
                                fontSize="10"
                                fontFamily="var(--font-mono)"
                                fill="var(--ink-secondary)"
                              >
                                {cid}
                              </text>
                            </g>
                          ))}

                          {confidenceSummary.chainPairIptm.map((row, i) =>
                            row.map((val, j) => {
                              const x = labelPad + j * cellSize;
                              const y = labelPad + i * cellSize;
                              const isHovered = hoveredPair?.i === i && hoveredPair?.j === j;
                              return (
                                <g
                                  key={`cell_${i}_${j}`}
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredPair({ i, j })}
                                  onClick={() => {
                                    soundEngine.playTick(700 + i * 25, 0.018);
                                    setHoveredPair({ i, j });
                                  }}
                                >
                                  <rect
                                    x={x + 2}
                                    y={y + 2}
                                    width={cellSize - 4}
                                    height={cellSize - 4}
                                    rx={6}
                                    fill={iptmColor(val, darkTheme)}
                                    stroke={isHovered ? '#ffffff' : 'var(--hairline)'}
                                    strokeWidth={isHovered ? 1.8 : 1}
                                  />
                                  {n <= 8 && (
                                    <text
                                      x={x + cellSize / 2}
                                      y={y + cellSize / 2 + 3.5}
                                      textAnchor="middle"
                                      fontSize={n <= 5 ? '11' : '9'}
                                      fontWeight="600"
                                      fontFamily="var(--font-mono)"
                                      fill={val > 0.45 ? '#ffffff' : 'var(--ink-primary)'}
                                    >
                                      {val.toFixed(2)}
                                    </text>
                                  )}
                                </g>
                              );
                            })
                          )}
                        </svg>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </LiquidGlassCard>
          </div>
        </motion.div>
      )}

      {/* =================================================================== */}
      {/* MODE 3: GCP CLOUD RUN / BATCH BRIDGE                                */}
      {/* =================================================================== */}
      {activeTab === 'cloud' && (
        <motion.div
          key="tab-cloud"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          {/* LEFT PANE (5 cols): GCP Target Parameters & Architecture Comparison */}
          <div className="space-y-5 lg:col-span-5">
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                      GCP Compute Bridge Settings
                    </h2>
                    <p className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      Generates tailored commands for {cleanJobSlug}_fold_input.json.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenConnections}
                    className="baseline-chip hover:border-[#0055ff] active:scale-[0.97]"
                  >
                    <PlugsConnected size={12} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                    {validation?.gcpProjectConfigured ? 'GCP Linked' : 'Link GCP'}
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      GCP Project ID
                    </label>
                    <input
                      type="text"
                      value={gcpProjectInput}
                      onChange={(e) => setGcpProjectInput(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                      style={{
                        background: 'var(--surface-glass-pill)',
                        borderColor: 'var(--hairline-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                      Cloud Storage Bucket URI
                    </label>
                    <input
                      type="text"
                      value={gcpBucketInput}
                      onChange={(e) => setGcpBucketInput(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                      style={{
                        background: 'var(--surface-glass-pill)',
                        borderColor: 'var(--hairline-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                        Region
                      </label>
                      <select
                        value={gcpRegion}
                        onChange={(e) => setGcpRegion(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 font-mono text-xs outline-none focus:border-[#0055ff]"
                        style={{
                          background: 'var(--surface-glass-pill)',
                          borderColor: 'var(--hairline-strong)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        <option value="us-central1">us-central1</option>
                        <option value="us-east4">us-east4</option>
                        <option value="europe-west4">europe-west4</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                        Provisioning
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['SPOT', 'STANDARD'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setGcpProvisioning(mode)}
                            className="rounded-xl border py-2 font-mono text-[11px] transition-all active:scale-[0.97]"
                            style={{
                              background:
                                gcpProvisioning === mode
                                  ? 'var(--accent-cobalt)'
                                  : 'var(--surface-glass-pill)',
                              borderColor:
                                gcpProvisioning === mode
                                  ? 'var(--accent-cobalt)'
                                  : 'var(--hairline-strong)',
                              color: gcpProvisioning === mode ? '#ffffff' : 'var(--ink-secondary)',
                            }}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="baseline-dashed-rule" />

                {/* GPU Tier Selection Matrix */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                    Hardware Tier Sizing
                  </div>
                  <div className="space-y-2 font-mono text-[11px]">
                    <div
                      className="flex items-center justify-between rounded-xl border px-3 py-2.5"
                      style={{
                        borderColor:
                          recommendedGpu === 'L4' ? 'var(--accent-cobalt)' : 'var(--hairline)',
                        background:
                          recommendedGpu === 'L4'
                            ? 'var(--accent-cobalt-soft)'
                            : 'var(--surface-glass-pill)',
                      }}
                    >
                      <div>
                        <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          Cloud Run NVIDIA L4 (24 GB)
                        </div>
                        <div style={{ color: 'var(--ink-secondary)' }}>Up to 1,280 tokens</div>
                      </div>
                      <span className="tabular-nums" style={{ color: '#34d399' }}>
                        $0.58 SPOT
                      </span>
                    </div>

                    <div
                      className="flex items-center justify-between rounded-xl border px-3 py-2.5"
                      style={{
                        borderColor:
                          recommendedGpu === 'A100' ? 'var(--accent-cobalt)' : 'var(--hairline)',
                        background:
                          recommendedGpu === 'A100'
                            ? 'var(--accent-cobalt-soft)'
                            : 'var(--surface-glass-pill)',
                      }}
                    >
                      <div>
                        <div className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
                          Cloud Batch NVIDIA A100 (40/80 GB)
                        </div>
                        <div style={{ color: 'var(--ink-secondary)' }}>1,281 to 5,120 tokens</div>
                      </div>
                      <span className="tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                        $1.45 SPOT
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </LiquidGlassCard>
          </div>

          {/* RIGHT PANE (7 cols): Ready-to-Run CLI Pipeline */}
          <div className="space-y-5 lg:col-span-7">
            <LiquidGlassCard padding="md">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TerminalWindow size={16} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                    <h2 className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                      End-to-End Execution Pipeline
                    </h2>
                  </div>
                  <span className="baseline-chip tabular-nums">
                    Auto-Tier: NVIDIA {recommendedGpu} ({validation?.tokenCount ?? 0} tokens)
                  </span>
                </div>

                <div className="space-y-3">
                  {gcpCommands.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border p-3.5 space-y-2"
                      style={{
                        background: 'var(--surface-glass-pill)',
                        borderColor: 'var(--hairline-strong)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span style={{ color: 'var(--accent-cobalt)' }}>{item.step}</span>
                          <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                            {item.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCommand(item.id, item.cmd)}
                          className="baseline-chip hover:border-[#0055ff] active:scale-[0.97]"
                        >
                          {copiedCmdId === item.id ? (
                            <Check size={12} weight="regular" className="text-emerald-400" />
                          ) : (
                            <Copy size={12} weight="regular" />
                          )}
                          {copiedCmdId === item.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre
                        className="overflow-x-auto rounded-xl border p-3 font-mono text-[11px] leading-relaxed"
                        style={{
                          background: 'var(--surface-stage)',
                          borderColor: 'var(--hairline)',
                          color: '#cbd5e1',
                        }}
                      >
                        {item.cmd}
                      </pre>
                    </div>
                  ))}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                  style={{
                    borderColor: 'var(--hairline)',
                    background: 'var(--surface-glass-pill)',
                  }}
                >
                  <span className="font-mono text-xs" style={{ color: 'var(--ink-secondary)' }}>
                    Once outputs download, drop model.cif and summary_confidences.json in the Inspector tab.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setActiveTab('inspector');
                    }}
                    className="baseline-chip hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.97]"
                  >
                    Open CIF Inspector
                    <ArrowUpRight size={11} weight="regular" />
                  </button>
                </div>
              </div>
            </LiquidGlassCard>
          </div>
        </motion.div>
      )}

      {/* NON-COMMERCIAL TERMS NOTICE & OFFICIAL ALPHAFOLD SERVER LINKS */}
      <LiquidGlassCard padding="sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Info size={16} weight="regular" className="mt-0.5 shrink-0" style={{ color: 'var(--accent-cobalt)' }} />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              <strong style={{ color: 'var(--ink-primary)' }}>AlphaFold 3 Licensing Notice:</strong>{' '}
              AlphaFold 3 model weights and AlphaFold Server predictions are governed by Google DeepMind non-commercial academic and research terms. Review official usage restrictions before commercial drug discovery deployment.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openExternalSafe('https://alphafoldserver.com/')}
              className="baseline-chip hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.98]"
            >
              AlphaFold Server
              <ArrowUpRight size={11} weight="regular" />
            </button>
            <button
              type="button"
              onClick={() =>
                openExternalSafe(
                  'https://github.com/google-deepmind/alphafold3/blob/main/OUTPUT_TERMS_OF_USE.md'
                )
              }
              className="baseline-chip hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.98]"
            >
              Output Terms
              <ArrowUpRight size={11} weight="regular" />
            </button>
            <button
              type="button"
              onClick={() =>
                openExternalSafe(
                  'https://github.com/google-deepmind/alphafold3/blob/main/WEIGHTS_TERMS_OF_USE.md'
                )
              }
              className="baseline-chip hover:border-[#0055ff] hover:text-[#0055ff] active:scale-[0.98]"
            >
              Weights Terms
              <ArrowUpRight size={11} weight="regular" />
            </button>
          </div>
        </div>
      </LiquidGlassCard>
    </div>
  );
}

export default AlphaFold3Module;
