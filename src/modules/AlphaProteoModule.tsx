import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsDownUp,
  Check,
  Copy,
  Crosshair,
  Cube,
  DownloadSimple,
  Graph,
  IntersectThree,
  MagnifyingGlass,
  PlugsConnected,
  Aperture,
  SlidersHorizontal,
  Sparkle,
  Target,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { fetchAlphaFold2, fetchStringNetwork, runFoldseekSearch } from '../lib/apiClient';
import {
  PREVIEW_ALPHAFOLD2,
  PREVIEW_FOLDSEEK_HITS,
  PREVIEW_STRING_NETWORK,
} from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaFold2Result, FoldseekHit, StringInteraction } from '../lib/types';

export interface AlphaProteoModuleProps {
  initialPdb?: string;
  initialLabel?: string;
  initialTab?: StudioTab;
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

type StudioTab = 'binder' | 'foldseek' | 'string';
type ScaffoldTopology = 'three_helix' | 'miniprotein_ab' | 'beta_hairpin' | 'unconstrained';
type TargetPipeline = 'alphaproteo' | 'boltzgen' | 'rfdiffusion' | 'colabdesign';
type FoldseekSortKey = 'target' | 'database' | 'prob' | 'qCov' | 'evalue' | 'seqIdentity' | 'alnLength';

interface HotspotResidue {
  chain: string;
  resi: number;
  resn: string;
}

interface CaAtom {
  chain: string;
  resi: number;
  resn: string;
  x: number;
  y: number;
  z: number;
  plddt: number;
}

interface TargetPreset {
  accession: string;
  gene: string;
  label: string;
  role: string;
  suggestedHotspots: HotspotResidue[];
}

const EASE_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_QUINT = [0.23, 1, 0.32, 1] as const;

const TARGET_PRESETS: TargetPreset[] = [
  {
    accession: 'P15692',
    gene: 'VEGFA',
    label: 'P15692 VEGF-A',
    role: 'Angiogenesis receptor interface',
    suggestedHotspots: [
      { chain: 'A', resi: 44, resn: 'ILE' },
      { chain: 'A', resi: 46, resn: 'TYR' },
      { chain: 'A', resi: 83, resn: 'ILE' },
      { chain: 'A', resi: 89, resn: 'GLN' },
    ],
  },
  {
    accession: 'Q9NZQ7',
    gene: 'CD274',
    label: 'Q9NZQ7 PD-L1',
    role: 'Immune checkpoint IgV surface',
    suggestedHotspots: [
      { chain: 'A', resi: 56, resn: 'TYR' },
      { chain: 'A', resi: 66, resn: 'GLN' },
      { chain: 'A', resi: 115, resn: 'MET' },
      { chain: 'A', resi: 123, resn: 'TYR' },
    ],
  },
  {
    accession: 'P04637',
    gene: 'TP53',
    label: 'P04637 TP53',
    role: 'Tumor suppressor core interface',
    suggestedHotspots: [
      { chain: 'A', resi: 19, resn: 'PHE' },
      { chain: 'A', resi: 23, resn: 'TRP' },
      { chain: 'A', resi: 26, resn: 'LEU' },
    ],
  },
  {
    accession: 'P00533',
    gene: 'EGFR',
    label: 'P00533 EGFR',
    role: 'Receptor tyrosine kinase ectodomain',
    suggestedHotspots: [
      { chain: 'A', resi: 355, resn: 'ASP' },
      { chain: 'A', resi: 384, resn: 'PHE' },
      { chain: 'A', resi: 409, resn: 'HIS' },
    ],
  },
];

const FOLDSEEK_DATABASES = [
  { id: 'afdb-swissprot', label: 'afdb-swissprot', desc: 'Reviewed AlphaFold Swiss-Prot', color: '#0055ff' },
  { id: 'pdb100', label: 'pdb100', desc: 'Experimental RCSB PDB100', color: '#10b981' },
  { id: 'afdb50', label: 'afdb50', desc: 'Clustered AlphaFold 50%', color: '#8b5cf6' },
  { id: 'cath50', label: 'cath50', desc: 'CATH structural domains', color: '#f59e0b' },
] as const;

const STRING_PRESETS = ['TP53', 'VEGFA', 'EGFR', 'CD274', 'KRAS', 'BRCA1'] as const;

function parseCaAtomsFromPdb(pdbText: string): CaAtom[] {
  const atoms: CaAtom[] = [];
  const seen = new Set<string>();
  const lines = pdbText.split('\n');
  for (const line of lines) {
    if (!line.startsWith('ATOM  ')) continue;
    const atomName = line.slice(12, 16).trim();
    if (atomName !== 'CA') continue;
    const resn = line.slice(17, 20).trim() || 'RES';
    const chain = line.slice(21, 22).trim() || 'A';
    const resi = parseInt(line.slice(22, 26).trim(), 10);
    const x = parseFloat(line.slice(30, 38).trim());
    const y = parseFloat(line.slice(38, 46).trim());
    const z = parseFloat(line.slice(46, 54).trim());
    const plddt = parseFloat(line.slice(60, 66).trim());
    if (Number.isNaN(resi) || Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) continue;
    const key = `${chain}:${resi}`;
    if (seen.has(key)) continue;
    seen.add(key);
    atoms.push({
      chain,
      resi,
      resn,
      x,
      y,
      z,
      plddt: Number.isNaN(plddt) ? 80 : plddt <= 1.05 ? plddt * 100 : plddt,
    });
  }
  return atoms;
}

function parseEvalueNum(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 1e9;
}

function dbColor(db: string): string {
  const found = FOLDSEEK_DATABASES.find((d) => db.toLowerCase().includes(d.id));
  return found ? found.color : '#0055ff';
}

export function AlphaProteoModule({
  initialPdb,
  initialLabel,
  initialTab,
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: AlphaProteoModuleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab || 'binder');

  // Binder Studio state
  const [targetAccession, setTargetAccession] = useState<string>(
    initialPdb ? 'CUSTOM' : openApisEnabled ? 'P15692' : 'P04637'
  );
  const [customAccInput, setCustomAccInput] = useState<string>('');
  const [structureLabel, setStructureLabel] = useState<string>(
    initialLabel || 'TP53 Preview Snapshot (Connect AFDB for live target)'
  );
  const [structureGene, setStructureGene] = useState<string>('TP53');
  const [pdbText, setPdbText] = useState<string>(initialPdb || PREVIEW_ALPHAFOLD2.pdbText);
  const [targetMeta, setTargetMeta] = useState<AlphaFold2Result | null>(initialPdb ? null : PREVIEW_ALPHAFOLD2);
  const [loadingTarget, setLoadingTarget] = useState<boolean>(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [viewerRep, setViewerRep] = useState<'surface' | 'cartoon'>('surface');

  const [hotspots, setHotspots] = useState<HotspotResidue[]>([
    { chain: 'A', resi: 19, resn: 'PHE' },
    { chain: 'A', resi: 23, resn: 'TRP' },
    { chain: 'A', resi: 26, resn: 'LEU' },
  ]);
  const [focusedResidue, setFocusedResidue] = useState<number | null>(23);

  // Binder generation controls
  const [binderLength, setBinderLength] = useState<number>(88);
  const [numDesigns, setNumDesigns] = useState<number>(32);
  const [diffusionSteps, setDiffusionSteps] = useState<number>(50);
  const [scaffoldTopology, setScaffoldTopology] = useState<ScaffoldTopology>('three_helix');
  const [targetPipeline, setTargetPipeline] = useState<TargetPipeline>('alphaproteo');
  const [copiedSpec, setCopiedSpec] = useState<boolean>(false);
  const [exportedMsg, setExportedMsg] = useState<string | null>(null);

  // Foldseek state
  const [selectedDbs, setSelectedDbs] = useState<string[]>(['afdb-swissprot', 'pdb100']);
  const [foldseekHits, setFoldseekHits] = useState<FoldseekHit[]>(PREVIEW_FOLDSEEK_HITS);
  const [foldseekSource, setFoldseekSource] = useState<'live' | 'preview'>('preview');
  const [foldseekTicket, setFoldseekTicket] = useState<string | null>(null);
  const [loadingFoldseek, setLoadingFoldseek] = useState<boolean>(false);
  const [foldseekProgress, setFoldseekProgress] = useState<number>(0);
  const [foldseekError, setFoldseekError] = useState<string | null>(null);
  const [fsSortKey, setFsSortKey] = useState<FoldseekSortKey>('prob');
  const [fsSortAsc, setFsSortAsc] = useState<boolean>(false);
  const [selectedHitTarget, setSelectedHitTarget] = useState<string | null>(PREVIEW_FOLDSEEK_HITS[0]?.target ?? null);
  const [hoveredHitTarget, setHoveredHitTarget] = useState<string | null>(null);

  // STRING PPI state
  const [stringGeneInput, setStringGeneInput] = useState<string>('TP53');
  const [stringFocalGene, setStringFocalGene] = useState<string>('TP53');
  const [stringInteractions, setStringInteractions] = useState<StringInteraction[]>(PREVIEW_STRING_NETWORK);
  const [stringSource, setStringSource] = useState<'live' | 'preview'>('preview');
  const [loadingString, setLoadingString] = useState<boolean>(false);
  const [stringError, setStringError] = useState<string | null>(null);
  const [minScoreCutoff, setMinScoreCutoff] = useState<number>(0.7);
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(0);
  const [hoveredEdgeIdx, setHoveredEdgeIdx] = useState<number | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>('MDM2');

  // Sync incoming initialPdb prop if provided dynamically
  useEffect(() => {
    if (initialPdb) {
      setPdbText(initialPdb);
      setStructureLabel(initialLabel || 'Imported 3D Structure');
      setTargetAccession('CUSTOM');
    }
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialLabel, initialPdb, initialTab]);

  const loadAfdbTarget = useCallback(
    async (accession: string, preset?: TargetPreset) => {
      const cleanAcc = accession.trim().toUpperCase();
      if (!cleanAcc) return;
      setLoadingTarget(true);
      setTargetError(null);
      setTargetAccession(cleanAcc);
      try {
        const res = await fetchAlphaFold2(cleanAcc, !openApisEnabled);
        setTargetMeta(res);
        setPdbText(res.pdbText);
        setStructureLabel(`${res.gene} (${res.uniprotAccession}) - ${res.proteinName}`);
        setStructureGene(res.gene || preset?.gene || cleanAcc);

        const caAtoms = parseCaAtomsFromPdb(res.pdbText);
        const caMap = new Map(caAtoms.map((a) => [`${a.chain}:${a.resi}`, a]));

        if (preset) {
          const validSuggested = preset.suggestedHotspots
            .map((h) => {
              const found = caMap.get(`${h.chain}:${h.resi}`);
              return found ? { chain: found.chain, resi: found.resi, resn: found.resn } : null;
            })
            .filter((x): x is HotspotResidue => Boolean(x));

          if (validSuggested.length > 0) {
            setHotspots(validSuggested);
            setFocusedResidue(validSuggested[0].resi);
          } else if (caAtoms.length > 10) {
            const mid = Math.floor(caAtoms.length * 0.45);
            const auto = [caAtoms[mid - 3], caAtoms[mid], caAtoms[mid + 4]]
              .filter(Boolean)
              .map((a) => ({ chain: a.chain, resi: a.resi, resn: a.resn }));
            setHotspots(auto);
            setFocusedResidue(auto[0]?.resi ?? null);
          }
        } else if (caAtoms.length > 10) {
          const mid = Math.floor(caAtoms.length * 0.5);
          const auto = [caAtoms[mid - 4], caAtoms[mid], caAtoms[mid + 4]]
            .filter(Boolean)
            .map((a) => ({ chain: a.chain, resi: a.resi, resn: a.resn }));
          setHotspots(auto);
          setFocusedResidue(auto[0]?.resi ?? null);
        }

        soundEngine.playSuccess();
      } catch (err) {
        setTargetError(err instanceof Error ? err.message : `Failed to fetch ${cleanAcc} from AlphaFold DB.`);
      } finally {
        setLoadingTarget(false);
      }
    },
    [openApisEnabled]
  );

  // Hydrate initial VEGF-A target once when openApisEnabled is on and no initialPdb was provided
  const initialTargetLoadedRef = useRef(false);
  useEffect(() => {
    if (!initialPdb && openApisEnabled && !initialTargetLoadedRef.current) {
      initialTargetLoadedRef.current = true;
      void loadAfdbTarget(TARGET_PRESETS[0].accession, TARGET_PRESETS[0]);
    }
  }, [initialPdb, loadAfdbTarget, openApisEnabled]);

  const caAtoms = useMemo(() => parseCaAtomsFromPdb(pdbText), [pdbText]);
  const caLookup = useMemo(
    () => new Map(caAtoms.map((a) => [`${a.chain}:${a.resi}`, a])),
    [caAtoms]
  );

  const handleResidueClick = useCallback((resi: number, resn: string, chain: string) => {
    const cleanChain = chain || 'A';
    const cleanResn = resn || 'RES';
    setFocusedResidue(resi);
    setHotspots((prev) => {
      const exists = prev.some((h) => h.chain === cleanChain && h.resi === resi);
      if (exists) {
        return prev.filter((h) => !(h.chain === cleanChain && h.resi === resi));
      }
      return [...prev, { chain: cleanChain, resi, resn: cleanResn }].sort((a, b) => a.resi - b.resi);
    });
  }, []);

  const handleSuggestPatch = useCallback(() => {
    soundEngine.playTick();
    if (caAtoms.length < 6) return;
    // Select 4 high-pLDDT spatially clustered residues near core
    const ordered = caAtoms.filter((a) => a.plddt >= 75);
    const pool = ordered.length >= 6 ? ordered : caAtoms;
    const anchor = pool[Math.floor(pool.length * 0.48)];
    const neighbors = pool
      .map((a) => ({
        atom: a,
        dist: Math.hypot(a.x - anchor.x, a.y - anchor.y, a.z - anchor.z),
      }))
      .filter((x) => x.dist >= 4.5 && x.dist <= 13.5)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3)
      .map((x) => x.atom);

    const patch = [anchor, ...neighbors]
      .map((a) => ({ chain: a.chain, resi: a.resi, resn: a.resn }))
      .sort((a, b) => a.resi - b.resi);
    setHotspots(patch);
    setFocusedResidue(anchor.resi);
  }, [caAtoms]);

  // Real 3D geometric patch summary from CA coordinates
  const hotspotGeometry = useMemo(() => {
    const coords = hotspots
      .map((h) => caLookup.get(`${h.chain}:${h.resi}`) || caAtoms.find((a) => a.resi === h.resi))
      .filter((a): a is CaAtom => Boolean(a));

    if (coords.length === 0) {
      return {
        matchedCount: 0,
        centroid: null as [number, number, number] | null,
        maxSpanA: 0,
        meanPairwiseA: 0,
        approxAreaA2: 0,
        meanPlddt: 0,
        verdict: 'Select 3 to 6 surface residues',
      };
    }

    const cx = coords.reduce((s, a) => s + a.x, 0) / coords.length;
    const cy = coords.reduce((s, a) => s + a.y, 0) / coords.length;
    const cz = coords.reduce((s, a) => s + a.z, 0) / coords.length;
    const meanPlddt = coords.reduce((s, a) => s + a.plddt, 0) / coords.length;

    let maxSpan = 0;
    let distSum = 0;
    let pairCount = 0;
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const d = Math.hypot(
          coords[i].x - coords[j].x,
          coords[i].y - coords[j].y,
          coords[i].z - coords[j].z
        );
        if (d > maxSpan) maxSpan = d;
        distSum += d;
        pairCount++;
      }
    }

    const meanPairwise = pairCount ? distSum / pairCount : 0;
    const radius = maxSpan > 0 ? maxSpan / 2 + 2.8 : 4.2;
    const approxArea = Math.round(Math.PI * radius * radius);

    let verdict = 'Optimal compact epitope patch';
    if (coords.length < 3) verdict = 'Add at least 3 hotspot residues';
    else if (maxSpan > 26) verdict = 'Wide patch (>26 A): consider tightening';
    else if (maxSpan < 6) verdict = 'Tight cluster (<6 A): add flanking contact';

    return {
      matchedCount: coords.length,
      centroid: [Number(cx.toFixed(2)), Number(cy.toFixed(2)), Number(cz.toFixed(2))] as [number, number, number],
      maxSpanA: Number(maxSpan.toFixed(1)),
      meanPairwiseA: Number(meanPairwise.toFixed(1)),
      approxAreaA2: approxArea,
      meanPlddt: Number(meanPlddt.toFixed(1)),
      verdict,
    };
  }, [caAtoms, caLookup, hotspots]);

  const pipelineSpecJson = useMemo(() => {
    const topoMap: Record<ScaffoldTopology, string> = {
      three_helix: '3-helix_bundle',
      miniprotein_ab: 'alpha_beta_miniprotein',
      beta_hairpin: 'beta_hairpin_scaffold',
      unconstrained: 'unconstrained_backbone_diffusion',
    };
    const frameworkLabelMap: Record<TargetPipeline, string> = {
      alphaproteo: 'Google DeepMind AlphaProteo (Trusted Tester Spec)',
      boltzgen: 'BoltzGen / Boltz-1 De Novo Binder Pipeline',
      rfdiffusion: 'RFdiffusion + ProteinMPNN + AF2-InitialGuess',
      colabdesign: 'ColabDesign / BindCraft Hallucination Pipeline',
    };

    return JSON.stringify(
      {
        schema: 'biotech-google-lab.binder-design.v1',
        framework: targetPipeline,
        framework_label: frameworkLabelMap[targetPipeline],
        target: {
          accession: targetAccession,
          gene: structureGene,
          label: structureLabel,
          residue_count: caAtoms.length,
          source: targetMeta?.source || 'imported',
        },
        hotspots: {
          residues: hotspots.map((h) => `${h.chain}${h.resi}`),
          detailed: hotspots.map((h) => ({ chain: h.chain, resi: h.resi, resn: h.resn })),
          geometry_angstrom: {
            centroid_xyz: hotspotGeometry.centroid,
            max_span_A: hotspotGeometry.maxSpanA,
            mean_pairwise_A: hotspotGeometry.meanPairwiseA,
            estimated_interface_area_A2: hotspotGeometry.approxAreaA2,
            mean_hotspot_plddt: hotspotGeometry.meanPlddt,
          },
        },
        sampling: {
          binder_length_aa: binderLength,
          num_designs: numDesigns,
          diffusion_steps: diffusionSteps,
          scaffold_topology: topoMap[scaffoldTopology],
          contig_spec: `[A1-${Math.max(1, caAtoms.length)}/0 ${binderLength}-${binderLength}]`,
        },
        in_silico_filters: {
          min_binder_plddt: 85.0,
          max_interface_pae_A: 7.0,
          max_sc_rmsd_A: 1.5,
          min_shape_complementarity: 0.62,
        },
      },
      null,
      2
    );
  }, [
    binderLength,
    caAtoms.length,
    diffusionSteps,
    hotspotGeometry,
    hotspots,
    numDesigns,
    scaffoldTopology,
    structureGene,
    structureLabel,
    targetAccession,
    targetMeta?.source,
    targetPipeline,
  ]);

  const handleCopySpec = useCallback(() => {
    navigator.clipboard?.writeText(pipelineSpecJson).catch(() => {});
    setCopiedSpec(true);
    soundEngine.playSuccess();
    setTimeout(() => setCopiedSpec(false), 2000);
  }, [pipelineSpecJson]);

  const handleExportSpec = useCallback(async () => {
    const filename = `${(structureGene || 'target').toLowerCase()}_${targetPipeline}_spec.json`;
    try {
      if (window.biotechDesktop?.saveFileDialog) {
        const res = await window.biotechDesktop.saveFileDialog(filename, pipelineSpecJson);
        if (res.saved) {
          setExportedMsg('Saved Spec');
          soundEngine.playSuccess();
          setTimeout(() => setExportedMsg(null), 2200);
        }
        return;
      }
      const blob = new Blob([pipelineSpecJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setExportedMsg('Downloaded JSON');
      soundEngine.playSuccess();
      setTimeout(() => setExportedMsg(null), 2200);
    } catch {
      setExportedMsg('Export failed');
      setTimeout(() => setExportedMsg(null), 2200);
    }
  }, [pipelineSpecJson, structureGene, targetPipeline]);

  // Foldseek execution with smooth progress bar
  const handleRunFoldseek = useCallback(async () => {
    if (!selectedDbs.length) {
      setFoldseekError('Select at least one structural database before submitting.');
      return;
    }
    setLoadingFoldseek(true);
    setFoldseekError(null);
    setFoldseekProgress(12);

    const timer = window.setInterval(() => {
      setFoldseekProgress((p) => (p < 88 ? p + Math.max(2, Math.round((90 - p) * 0.14)) : p));
    }, 850);

    try {
      const res = await runFoldseekSearch(pdbText, selectedDbs, !openApisEnabled);
      setFoldseekHits(res.hits);
      setFoldseekSource(res.source);
      setFoldseekTicket(res.ticketId || null);
      setSelectedHitTarget(res.hits[0]?.target ?? null);
      setFoldseekProgress(100);
      soundEngine.playSuccess();
    } catch (err) {
      setFoldseekError(err instanceof Error ? err.message : 'Foldseek 3Di search failed.');
    } finally {
      window.clearInterval(timer);
      setTimeout(() => {
        setLoadingFoldseek(false);
        setFoldseekProgress(0);
      }, 280);
    }
  }, [openApisEnabled, pdbText, selectedDbs]);

  const sortedFoldseekHits = useMemo(() => {
    return foldseekHits.slice().sort((a, b) => {
      let delta = 0;
      if (fsSortKey === 'target') delta = a.target.localeCompare(b.target);
      else if (fsSortKey === 'database') delta = a.database.localeCompare(b.database);
      else if (fsSortKey === 'evalue') delta = parseEvalueNum(a.evalue) - parseEvalueNum(b.evalue);
      else delta = a[fsSortKey] - b[fsSortKey];
      return fsSortAsc ? delta : -delta;
    });
  }, [foldseekHits, fsSortAsc, fsSortKey]);

  const activeFoldseekHit = useMemo(() => {
    const key = hoveredHitTarget || selectedHitTarget;
    return foldseekHits.find((h) => h.target === key) || null;
  }, [foldseekHits, hoveredHitTarget, selectedHitTarget]);

  const toggleFsSort = (key: FoldseekSortKey) => {
    soundEngine.playTick();
    if (fsSortKey === key) setFsSortAsc((p) => !p);
    else {
      setFsSortKey(key);
      setFsSortAsc(key === 'evalue' || key === 'target');
    }
  };

  // STRING PPI search
  const handleRunString = useCallback(
    async (geneQuery: string) => {
      const g = geneQuery.trim().toUpperCase();
      if (!g) return;
      setLoadingString(true);
      setStringError(null);
      setStringGeneInput(g);
      setStringFocalGene(g);
      try {
        const res = await fetchStringNetwork(g, !openApisEnabled);
        setStringInteractions(res.interactions);
        setStringSource(res.source);
        setSelectedEdgeIdx(0);
        const firstOther = res.interactions[0]
          ? res.interactions[0].proteinA.toUpperCase() === g
            ? res.interactions[0].proteinB
            : res.interactions[0].proteinA
          : null;
        setSelectedNode(firstOther);
        soundEngine.playSuccess();
      } catch (err) {
        setStringError(err instanceof Error ? err.message : 'STRING network fetch failed.');
      } finally {
        setLoadingString(false);
      }
    },
    [openApisEnabled]
  );

  // Hydrate STRING once on tab visit when live APIs are enabled
  const stringHydratedRef = useRef(false);
  useEffect(() => {
    if (activeTab === 'string' && openApisEnabled && !stringHydratedRef.current) {
      stringHydratedRef.current = true;
      void handleRunString(structureGene || 'TP53');
    }
  }, [activeTab, handleRunString, openApisEnabled, structureGene]);

  // STRING radial graph layout
  const stringGraph = useMemo(() => {
    const filtered = stringInteractions.filter((e) => e.score >= minScoreCutoff);
    const nodeDegree = new Map<string, number>();
    const scoreToFocal = new Map<string, number>();

    for (const edge of filtered) {
      nodeDegree.set(edge.proteinA, (nodeDegree.get(edge.proteinA) || 0) + 1);
      nodeDegree.set(edge.proteinB, (nodeDegree.get(edge.proteinB) || 0) + 1);
      if (edge.proteinA.toUpperCase() === stringFocalGene.toUpperCase()) {
        scoreToFocal.set(edge.proteinB, Math.max(scoreToFocal.get(edge.proteinB) || 0, edge.score));
      } else if (edge.proteinB.toUpperCase() === stringFocalGene.toUpperCase()) {
        scoreToFocal.set(edge.proteinA, Math.max(scoreToFocal.get(edge.proteinA) || 0, edge.score));
      }
    }

    const allNames = Array.from(nodeDegree.keys());
    const normalizedFocal = stringFocalGene.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const focalName =
      allNames.find((n) => n.toUpperCase().replace(/[^A-Z0-9]/g, '') === normalizedFocal) ||
      allNames.find((n) => n.toUpperCase().startsWith(normalizedFocal.slice(0, 4))) ||
      stringFocalGene;

    const others = allNames
      .filter((n) => n !== focalName)
      .sort((a, b) => (scoreToFocal.get(b) || 0) - (scoreToFocal.get(a) || 0));

    const cx = 310;
    const cy = 205;
    const nodes: Array<{
      id: string;
      x: number;
      y: number;
      isFocal: boolean;
      degree: number;
      scoreToFocal: number;
    }> = [
      {
        id: focalName,
        x: cx,
        y: cy,
        isFocal: true,
        degree: nodeDegree.get(focalName) || 0,
        scoreToFocal: 1.0,
      },
    ];

    others.forEach((name, idx) => {
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
      const conf = scoreToFocal.get(name) ?? 0.72;
      // Higher confidence -> tighter radius around focal protein
      const baseRadius = 116 + (1 - Math.min(1, conf)) * 62 + (idx % 2 === 0 ? 0 : 18);
      const rx = Math.min(242, baseRadius * 1.28);
      const ry = Math.min(156, baseRadius * 0.88);
      nodes.push({
        id: name,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        isFocal: false,
        degree: nodeDegree.get(name) || 1,
        scoreToFocal: conf,
      });
    });

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return { focalName, nodes, nodeMap, edges: filtered };
  }, [minScoreCutoff, stringFocalGene, stringInteractions]);

  const activeEdge = useMemo(() => {
    const idx = hoveredEdgeIdx !== null ? hoveredEdgeIdx : selectedEdgeIdx;
    if (idx === null) return null;
    return stringGraph.edges[idx] || null;
  }, [hoveredEdgeIdx, selectedEdgeIdx, stringGraph.edges]);

  const selectedNodeEdges = useMemo(() => {
    if (!selectedNode) return [];
    return stringGraph.edges.filter(
      (e) => e.proteinA === selectedNode || e.proteinB === selectedNode
    );
  }, [selectedNode, stringGraph.edges]);

  // Foldseek scatter dimensions
  const fsW = 580;
  const fsH = 270;
  const fsPadL = 50;
  const fsPadR = 24;
  const fsPadT = 22;
  const fsPadB = 42;
  const fsPlotW = fsW - fsPadL - fsPadR;
  const fsPlotH = fsH - fsPadT - fsPadB;

  return (
    <div className="space-y-6 pb-10">
      {/* Module Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4">
          <span
            className="font-mono text-5xl sm:text-6xl font-light tracking-[-0.05em] leading-none select-none text-[var(--ink-muted)]/45"
            aria-hidden="true"
          >
            05
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="baseline-chip">
                <IntersectThree size={12} weight="regular" />
                AlphaProteo + Foldseek + STRING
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
                {openApisEnabled ? 'Live EBI / Foldseek / STRING' : 'Preview Snapshot'}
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
              <span className="text-[var(--ink-secondary)]">De novo binder design and 3D structural search: </span>
              <span className="text-[var(--ink-primary)]">
                pick surface hotspots directly in 3D, search Foldseek homologs, and map STRING PPIs.
              </span>
            </h1>
          </div>
        </div>

        {/* Segmented Liquid Glass Pill Tabs */}
        <div
          role="tablist"
          aria-label="AlphaProteo module workspaces"
          className="liquid-glass-pill inline-flex flex-wrap lg:flex-nowrap p-1 rounded-full self-start lg:self-auto"
        >
          {(
            [
              { id: 'binder', label: 'Binder Studio', icon: Target },
              { id: 'foldseek', label: 'Foldseek 3D', icon: Aperture },
              { id: 'string', label: 'STRING PPI', icon: Graph },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => {
                  soundEngine.playTick();
                  setActiveTab(tab.id);
                }}
                className={clsx(
                  'relative px-3.5 py-2 rounded-full text-xs font-medium tracking-[-0.01em] whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98]',
                  isActive ? 'text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="ap-active-tab-pill"
                    transition={{ duration: prefersReducedMotion ? 0 : 0.34, ease: EASE_EXPO }}
                    className="absolute inset-0 rounded-full bg-[var(--accent-cobalt)] shadow-[0_6px_20px_rgba(0,85,255,0.35)]"
                  />
                )}
                <Icon size={14} weight="regular" className="relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="baseline-dashed-rule" />

      <AnimatePresence mode="wait">
        {/* WORKSPACE 1: ALPHAPROTEO BINDER STUDIO */}
        {activeTab === 'binder' && (
          <motion.div
            key="ws-binder"
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: EASE_EXPO }}
            className="space-y-5"
          >
            {/* Target Selection Bar */}
            <LiquidGlassCard padding="md">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] mr-1">
                    AFDB Target Presets:
                  </span>
                  {TARGET_PRESETS.map((preset) => {
                    const isCurrent = targetAccession === preset.accession;
                    return (
                      <button
                        key={preset.accession}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          void loadAfdbTarget(preset.accession, preset);
                        }}
                        className={clsx(
                          'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                          isCurrent
                            ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                            : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customAccInput.trim()) void loadAfdbTarget(customAccInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative">
                    <MagnifyingGlass
                      size={13}
                      weight="regular"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                    />
                    <input
                      type="text"
                      value={customAccInput}
                      onChange={(e) => setCustomAccInput(e.target.value)}
                      placeholder="UniProt ID (e.g. P01375)"
                      className="pl-8 pr-3 py-1.5 rounded-full text-xs font-mono bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-cobalt)] w-44"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingTarget || !customAccInput.trim()}
                    className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] disabled:opacity-40 active:scale-[0.98]"
                  >
                    Load AFDB
                  </button>
                </form>
              </div>

              {targetError && (
                <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400 flex items-center gap-2">
                  <WarningCircle size={15} weight="regular" />
                  {targetError}
                </div>
              )}
            </LiquidGlassCard>

            {/* 3D Target Surface + Hotspot Controls */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Left: 3D Mol3DViewer + Hotspot Chips + Geometric Summary */}
              <div className="xl:col-span-7 space-y-5">
                <LiquidGlassCard padding="md">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[var(--ink-muted)]">STAGE 05.A</span>
                        <h2 className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {structureLabel}
                        </h2>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        Click any target residue in the 3D viewport to add or remove a binder contact hotspot.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="baseline-chip tabular-nums">{caAtoms.length} AA</span>
                      {targetMeta && (
                        <span className="baseline-chip tabular-nums">
                          pLDDT {targetMeta.globalPlddt.toFixed(1)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          setViewerRep((r) => (r === 'surface' ? 'cartoon' : 'surface'));
                        }}
                        className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] active:scale-[0.98]"
                      >
                        <Cube size={11} weight="regular" />
                        {viewerRep === 'surface' ? 'Surface' : 'Cartoon'}
                      </button>
                    </div>
                  </div>

                  {loadingTarget ? (
                    <div className="h-[440px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface-stage)] animate-pulse flex items-center justify-center">
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        Fetching AlphaFold DB structure coordinates for {targetAccession}...
                      </span>
                    </div>
                  ) : (
                    <Mol3DViewer
                      data={pdbText}
                      format="pdb"
                      representation={viewerRep}
                      colorMode="plddt"
                      highlightResidue={focusedResidue}
                      height={440}
                      darkTheme={darkTheme}
                      onResidueClick={handleResidueClick}
                    />
                  )}

                  {/* Surface Hotspot Chip Strip */}
                  <div className="mt-4 pt-3.5 border-t border-[var(--hairline)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <Crosshair size={14} weight="regular" className="text-[var(--accent-cobalt)]" />
                        <span className="text-xs font-medium text-[var(--ink-primary)]">
                          Selected Surface Hotspots ({hotspots.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSuggestPatch}
                          className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] active:scale-[0.98]"
                        >
                          <Sparkle size={11} weight="regular" />
                          Suggest Patch
                        </button>
                        {hotspots.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playTick();
                              setHotspots([]);
                              setFocusedResidue(null);
                            }}
                            className="baseline-chip cursor-pointer hover:border-rose-500/60 hover:text-rose-400 active:scale-[0.98]"
                          >
                            <Trash size={11} weight="regular" />
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {hotspots.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--hairline-strong)] px-3.5 py-3 text-xs text-[var(--ink-muted)] font-mono">
                        No hotspot residues selected. Click residues on the 3D surface above or use Suggest Patch.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {hotspots.map((h) => {
                          const isFocused = focusedResidue === h.resi;
                          return (
                            <span
                              key={`${h.chain}:${h.resi}`}
                              className={clsx(
                                'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 font-mono text-[11px] transition-colors',
                                isFocused
                                  ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--ink-primary)]'
                                  : 'border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)]'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playTick();
                                  setFocusedResidue(h.resi);
                                }}
                                className="cursor-pointer hover:text-[var(--ink-primary)]"
                              >
                                {h.chain}:{h.resi} {h.resn}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove hotspot ${h.chain}:${h.resi}`}
                                onClick={() => {
                                  soundEngine.playTick();
                                  setHotspots((prev) =>
                                    prev.filter((x) => !(x.chain === h.chain && x.resi === h.resi))
                                  );
                                }}
                                className="text-[var(--ink-muted)] hover:text-rose-400 cursor-pointer"
                              >
                                <X size={11} weight="regular" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </LiquidGlassCard>

                {/* Hotspot Geometric Summary */}
                <LiquidGlassCard padding="md">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">+</span>
                      <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                        Hotspot Patch Geometric Summary (CA Coordinates)
                      </h3>
                    </div>
                    <span className="baseline-chip border-[var(--accent-cobalt)]/40 text-[var(--accent-cobalt)]">
                      {hotspotGeometry.verdict}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">Max Patch Span</div>
                      <div className="mt-1 font-editorial text-2xl text-[var(--ink-primary)] tabular-nums">
                        {hotspotGeometry.maxSpanA.toFixed(1)} A
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">Mean Pairwise</div>
                      <div className="mt-1 font-editorial text-2xl text-[var(--ink-primary)] tabular-nums">
                        {hotspotGeometry.meanPairwiseA.toFixed(1)} A
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">Est. Area</div>
                      <div className="mt-1 font-editorial text-2xl text-[var(--ink-primary)] tabular-nums">
                        {hotspotGeometry.approxAreaA2} A^2
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">Patch pLDDT</div>
                      <div className="mt-1 font-editorial text-2xl text-[var(--accent-cobalt)] tabular-nums">
                        {hotspotGeometry.meanPlddt.toFixed(1)}
                      </div>
                    </div>
                  </div>

                  {hotspotGeometry.centroid && (
                    <div className="mt-3 font-mono text-[11px] text-[var(--ink-secondary)] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        3D Centroid (A): [{hotspotGeometry.centroid.join(', ')}]
                      </span>
                      <span className="text-[var(--ink-muted)]">
                        Matched {hotspotGeometry.matchedCount} / {hotspots.length} CA atoms
                      </span>
                    </div>
                  )}
                </LiquidGlassCard>
              </div>

              {/* Right: Binder Design Controls & Exportable Pipeline Spec */}
              <div className="xl:col-span-5 space-y-5">
                <LiquidGlassCard padding="md">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal size={15} weight="regular" className="text-[var(--accent-cobalt)]" />
                      <h2 className="text-sm font-medium text-[var(--ink-primary)]">
                        De Novo Binder Parameters
                      </h2>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">DIFFUSION SPEC</span>
                  </div>

                  <div className="space-y-4">
                    {/* Target Binder Length */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="binder-len" className="text-[var(--ink-secondary)]">
                          Target Binder Length
                        </label>
                        <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                          {binderLength} AA
                        </span>
                      </div>
                      <input
                        id="binder-len"
                        type="range"
                        min={60}
                        max={140}
                        step={2}
                        value={binderLength}
                        onChange={(e) => setBinderLength(Number(e.target.value))}
                        className="w-full accent-[var(--accent-cobalt)] cursor-pointer"
                      />
                      <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                        <span>60 AA (Miniprotein)</span>
                        <span>100 AA</span>
                        <span>140 AA (Domain)</span>
                      </div>
                    </div>

                    {/* Number of Designs */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="num-designs" className="text-[var(--ink-secondary)]">
                          Number of Designs
                        </label>
                        <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                          {numDesigns} candidates
                        </span>
                      </div>
                      <input
                        id="num-designs"
                        type="range"
                        min={8}
                        max={128}
                        step={8}
                        value={numDesigns}
                        onChange={(e) => setNumDesigns(Number(e.target.value))}
                        className="w-full accent-[var(--accent-cobalt)] cursor-pointer"
                      />
                      <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                        <span>8</span>
                        <span>64</span>
                        <span>128</span>
                      </div>
                    </div>

                    {/* Diffusion Steps */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="diff-steps" className="text-[var(--ink-secondary)]">
                          Reverse Diffusion Steps (T)
                        </label>
                        <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                          {diffusionSteps} steps
                        </span>
                      </div>
                      <input
                        id="diff-steps"
                        type="range"
                        min={20}
                        max={200}
                        step={10}
                        value={diffusionSteps}
                        onChange={(e) => setDiffusionSteps(Number(e.target.value))}
                        className="w-full accent-[var(--accent-cobalt)] cursor-pointer"
                      />
                      <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                        <span>20 (Fast)</span>
                        <span>100</span>
                        <span>200 (High fidelity)</span>
                      </div>
                    </div>

                    <div className="baseline-dashed-rule" />

                    {/* Scaffold Topology */}
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        Scaffold Topology
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'three_helix', label: '3-Helix Bundle' },
                            { id: 'miniprotein_ab', label: 'Alpha/Beta Miniprotein' },
                            { id: 'beta_hairpin', label: 'Beta-Hairpin' },
                            { id: 'unconstrained', label: 'Unconstrained' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playTick();
                              setScaffoldTopology(opt.id);
                            }}
                            className={clsx(
                              'px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer active:scale-[0.98]',
                              scaffoldTopology === opt.id
                                ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--ink-primary)]'
                                : 'border-[var(--hairline)] bg-[var(--surface-canvas)]/35 text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)]'
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Target Pipeline Format */}
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        Export Pipeline Target
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'alphaproteo', label: 'AlphaProteo' },
                            { id: 'boltzgen', label: 'Boltz' },
                            { id: 'rfdiffusion', label: 'RFdiffusion' },
                            { id: 'colabdesign', label: 'ColabDesign' },
                          ] as const
                        ).map((fw) => (
                          <button
                            key={fw.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playTick();
                              setTargetPipeline(fw.id);
                            }}
                            className={clsx(
                              'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                              targetPipeline === fw.id
                                ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                                : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                            )}
                          >
                            {fw.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </LiquidGlassCard>

                {/* Live JSON Spec Preview + Export */}
                <LiquidGlassCard padding="md">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      Pipeline Specification JSON
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySpec}
                      className={clsx(
                        'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                        copiedSpec
                          ? 'border-emerald-500/50 text-emerald-500'
                          : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                      )}
                    >
                      {copiedSpec ? <Check size={11} weight="regular" /> : <Copy size={11} weight="regular" />}
                      {copiedSpec ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                  </div>

                  <pre className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/55 p-3 font-mono text-[10.5px] leading-relaxed text-[var(--ink-secondary)] max-h-56 overflow-auto">
                    {pipelineSpecJson}
                  </pre>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <SplitCurtainButton
                      label={exportedMsg || 'Export Pipeline JSON'}
                      variant="cobalt"
                      icon={<DownloadSimple size={13} weight="regular" />}
                      onClick={handleExportSpec}
                    />
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {hotspots.length} hotspots locked
                    </span>
                  </div>
                </LiquidGlassCard>
              </div>
            </div>
          </motion.div>
        )}

        {/* WORKSPACE 2: FOLDSEEK 3D STRUCTURAL SEARCH */}
        {activeTab === 'foldseek' && (
          <motion.div
            key="ws-foldseek"
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: EASE_EXPO }}
            className="space-y-5"
          >
            {/* Database Selector & Query Submission */}
            <LiquidGlassCard padding="md">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">QUERY STRUCTURE</span>
                    <span className="baseline-chip text-[var(--ink-primary)]">{structureLabel}</span>
                    <span className="baseline-chip tabular-nums">{caAtoms.length} CA atoms</span>
                    {foldseekTicket && (
                      <span className="baseline-chip font-mono">Ticket {foldseekTicket.slice(0, 8)}</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] mr-1">
                      Target Databases:
                    </span>
                    {FOLDSEEK_DATABASES.map((db) => {
                      const active = selectedDbs.includes(db.id);
                      return (
                        <button
                          key={db.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playTick();
                            setSelectedDbs((prev) =>
                              prev.includes(db.id) ? prev.filter((x) => x !== db.id) : [...prev, db.id]
                            );
                          }}
                          className={clsx(
                            'inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer active:scale-[0.98]',
                            active
                              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--ink-primary)]'
                              : 'border-[var(--hairline-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          )}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: db.color }} />
                          {db.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <SplitCurtainButton
                  label={loadingFoldseek ? 'Searching 3Di Space...' : 'Run Foldseek 3D Search'}
                  variant="cobalt"
                  disabled={loadingFoldseek || selectedDbs.length === 0}
                  icon={<Aperture size={13} weight="regular" />}
                  onClick={handleRunFoldseek}
                />
              </div>

              {loadingFoldseek && (
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-secondary)]">
                    <span>
                      {foldseekProgress < 30
                        ? 'Uploading query PDB to search.foldseek.com...'
                        : foldseekProgress < 75
                        ? 'Computing 3Di structural alphabet alignments...'
                        : 'Ranking homologous folds and computing E-values...'}
                    </span>
                    <span className="tabular-nums text-[var(--accent-cobalt)]">{foldseekProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-cobalt)] transition-all duration-300"
                      style={{ width: `${foldseekProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {foldseekError && (
                <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <WarningCircle size={15} weight="regular" />
                    {foldseekError}
                  </span>
                  <button
                    type="button"
                    onClick={handleRunFoldseek}
                    className="font-mono underline cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}
            </LiquidGlassCard>

            {/* Probability vs Query Coverage SVG Scatter Plot */}
            <LiquidGlassCard padding="md">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">FIG 05.B</span>
                    <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                      Alignment Probability vs Query Coverage
                    </h3>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    High-probability structural homologs cluster in the upper-right quadrant; radius reflects aligned length.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="baseline-chip">
                    {foldseekSource === 'live' ? 'Foldseek Live' : 'Curated Preview'}
                  </span>
                  {FOLDSEEK_DATABASES.map((db) => (
                    <span key={db.id} className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-secondary)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: db.color }} />
                      {db.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-2.5">
                <svg
                  viewBox={`0 0 ${fsW} ${fsH}`}
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="Foldseek alignment probability versus query coverage scatter plot"
                >
                  {/* Y grid (Prob 0.0 -> 1.0) */}
                  {[0, 0.25, 0.5, 0.75, 0.9, 1.0].map((val) => {
                    const y = fsPadT + fsPlotH * (1 - val);
                    const isThresh = val === 0.9;
                    return (
                      <g key={`fy-${val}`}>
                        <line
                          x1={fsPadL}
                          x2={fsPadL + fsPlotW}
                          y1={y}
                          y2={y}
                          stroke={isThresh ? 'var(--accent-cobalt)' : 'var(--hairline)'}
                          strokeOpacity={isThresh ? 0.5 : 1}
                          strokeDasharray={isThresh ? '4 4' : undefined}
                        />
                        <text
                          x={fsPadL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          fill={isThresh ? 'var(--accent-cobalt)' : 'var(--ink-muted)'}
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {val.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}

                  {/* X grid (Q-Cov 0% -> 100%) */}
                  {[0, 25, 50, 75, 100].map((cov) => {
                    const x = fsPadL + (cov / 100) * fsPlotW;
                    return (
                      <g key={`fx-${cov}`}>
                        <line
                          x1={x}
                          x2={x}
                          y1={fsPadT}
                          y2={fsPadT + fsPlotH}
                          stroke="var(--hairline)"
                        />
                        <text
                          x={x}
                          y={fsPadT + fsPlotH + 16}
                          textAnchor="middle"
                          fill="var(--ink-muted)"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {cov}%
                        </text>
                      </g>
                    );
                  })}

                  <text
                    x={fsPadL + fsPlotW / 2}
                    y={fsH - 6}
                    textAnchor="middle"
                    fill="var(--ink-secondary)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    Query Coverage (%)
                  </text>
                  <text
                    x={14}
                    y={fsPadT + fsPlotH / 2}
                    textAnchor="middle"
                    fill="var(--ink-secondary)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    transform={`rotate(-90 14 ${fsPadT + fsPlotH / 2})`}
                  >
                    Foldseek Probability
                  </text>

                  {/* Points */}
                  {sortedFoldseekHits.map((hit, idx) => {
                    const cx = fsPadL + (Math.min(100, Math.max(0, hit.qCov)) / 100) * fsPlotW;
                    const cy = fsPadT + fsPlotH * (1 - Math.min(1, Math.max(0, hit.prob)));
                    const r = Math.min(13, Math.max(5.5, Math.sqrt(Math.max(25, hit.alnLength)) * 0.55));
                    const fill = dbColor(hit.database);
                    const isSelected = selectedHitTarget === hit.target;
                    const isHovered = hoveredHitTarget === hit.target;
                    return (
                      <g
                        key={`${hit.target}-${idx}`}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredHitTarget(hit.target)}
                        onMouseLeave={() => setHoveredHitTarget(null)}
                        onClick={() => {
                          soundEngine.playTick();
                          setSelectedHitTarget(hit.target);
                        }}
                      >
                        {(isSelected || isHovered) && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r + 5}
                            fill="none"
                            stroke={fill}
                            strokeWidth={1.5}
                            strokeOpacity={0.6}
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={fill}
                          fillOpacity={isSelected || isHovered ? 0.94 : 0.72}
                          stroke={darkTheme ? '#f5f7fb' : '#0b0d12'}
                          strokeOpacity={isSelected ? 0.9 : 0.25}
                          strokeWidth={isSelected ? 1.5 : 1}
                        />
                      </g>
                    );
                  })}
                </svg>

                {activeFoldseekHit && (
                  <div className="mt-2 pt-2.5 border-t border-[var(--hairline)] px-2 pb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dbColor(activeFoldseekHit.database) }}
                      />
                      <span className="font-mono font-medium text-[var(--ink-primary)]">
                        {activeFoldseekHit.target}
                      </span>
                      <span className="text-[var(--ink-secondary)] truncate max-w-md">
                        {activeFoldseekHit.description}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      <span>Prob {activeFoldseekHit.prob.toFixed(3)}</span>
                      <span>Q-Cov {activeFoldseekHit.qCov.toFixed(1)}%</span>
                      <span>Seq ID {activeFoldseekHit.seqIdentity.toFixed(1)}%</span>
                      <span>E {activeFoldseekHit.evalue}</span>
                    </div>
                  </div>
                )}
              </div>
            </LiquidGlassCard>

            {/* Sortable Foldseek Results Table */}
            <LiquidGlassCard padding="md">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">+</span>
                  <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                    3Di Structural Homolog Alignments
                  </h3>
                  <span className="baseline-chip tabular-nums">{sortedFoldseekHits.length} hits</span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[var(--hairline)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] bg-[var(--surface-canvas)]/45 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      {(
                        [
                          { key: 'target', label: 'Target ID' },
                          { key: 'database', label: 'Database' },
                          { key: 'prob', label: 'Prob' },
                          { key: 'qCov', label: 'Q-Cov %' },
                          { key: 'evalue', label: 'E-value' },
                          { key: 'seqIdentity', label: 'Seq ID %' },
                          { key: 'alnLength', label: 'Aln Len' },
                        ] as const
                      ).map((col) => (
                        <th key={col.key} className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => toggleFsSort(col.key)}
                            className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer whitespace-nowrap"
                          >
                            {col.label}
                            <ArrowsDownUp size={11} weight="light" />
                          </button>
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)] text-xs">
                    {sortedFoldseekHits.map((hit, idx) => {
                      const isSelected = selectedHitTarget === hit.target;
                      const afMatch = hit.target.match(/^AF-([A-Z0-9]+)-F\d/i);
                      return (
                        <tr
                          key={`${hit.target}-${idx}`}
                          onClick={() => {
                            soundEngine.playTick();
                            setSelectedHitTarget(hit.target);
                          }}
                          className={clsx(
                            'cursor-pointer transition-colors',
                            isSelected ? 'bg-[var(--accent-cobalt-soft)]' : 'hover:bg-[var(--surface-glass-pill)]/50'
                          )}
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                              {hit.target}
                            </div>
                            <div className="text-[11px] text-[var(--ink-secondary)] line-clamp-1 max-w-xs">
                              {hit.description}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="baseline-chip">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: dbColor(hit.database) }}
                              />
                              {hit.database}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--accent-cobalt)] font-medium tabular-nums">
                            {hit.prob.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-primary)] tabular-nums">
                            {hit.qCov.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                            {hit.evalue}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                            {hit.seqIdentity.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                            {hit.alnLength}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {afMatch ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playTick();
                                  setActiveTab('binder');
                                  void loadAfdbTarget(afMatch[1]);
                                }}
                                className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] active:scale-[0.98]"
                              >
                                Load 3D
                              </button>
                            ) : (
                              <span className="font-mono text-[10px] text-[var(--ink-muted)]">PDB</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </LiquidGlassCard>
          </motion.div>
        )}

        {/* WORKSPACE 3: STRING PPI NETWORK */}
        {activeTab === 'string' && (
          <motion.div
            key="ws-string"
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: EASE_EXPO }}
            className="space-y-5"
          >
            {/* Gene Search & Confidence Threshold Bar */}
            <LiquidGlassCard padding="md">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRunString(stringGeneInput);
                  }}
                  className="flex flex-wrap items-center gap-2.5"
                >
                  <div className="relative">
                    <MagnifyingGlass
                      size={14}
                      weight="regular"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                    />
                    <input
                      type="text"
                      value={stringGeneInput}
                      onChange={(e) => setStringGeneInput(e.target.value)}
                      placeholder="Human gene symbol (e.g. TP53)"
                      className="pl-9 pr-3.5 py-2 rounded-full text-xs font-mono uppercase bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-cobalt)] w-52"
                    />
                  </div>
                  <SplitCurtainButton
                    type="submit"
                    variant="cobalt"
                    disabled={loadingString}
                    label={loadingString ? 'Fetching STRING...' : 'Map Interactome'}
                    icon={<Graph size={13} weight="regular" />}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {STRING_PRESETS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          void handleRunString(g);
                        }}
                        className={clsx(
                          'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                          stringFocalGene.toUpperCase() === g
                            ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                            : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </form>

                <div className="flex items-center gap-3">
                  <label htmlFor="string-cutoff" className="font-mono text-[10px] uppercase text-[var(--ink-muted)] whitespace-nowrap">
                    Min Score: {minScoreCutoff.toFixed(2)}
                  </label>
                  <input
                    id="string-cutoff"
                    type="range"
                    min={0.4}
                    max={0.95}
                    step={0.05}
                    value={minScoreCutoff}
                    onChange={(e) => setMinScoreCutoff(Number(e.target.value))}
                    className="w-28 accent-[var(--accent-cobalt)] cursor-pointer"
                  />
                  <span className="baseline-chip">
                    {stringSource === 'live' ? 'STRING Live' : 'Curated Preview'}
                  </span>
                </div>
              </div>

              {stringError && (
                <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400 flex items-center gap-2">
                  <WarningCircle size={15} weight="regular" />
                  {stringError}
                </div>
              )}
            </LiquidGlassCard>

            {/* Radial Interactive SVG Graph + Evidence Inspector */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Interactive Network SVG */}
              <LiquidGlassCard className="xl:col-span-8" padding="md">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">FIG 05.C</span>
                      <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                        {stringGraph.focalName} Human Interactome (Homo sapiens / 9606)
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      Edge thickness scales with STRING combined confidence (0.40 to 0.999). Hover edges or click nodes to inspect.
                    </p>
                  </div>
                  <span className="baseline-chip tabular-nums">
                    {stringGraph.nodes.length} nodes / {stringGraph.edges.length} edges
                  </span>
                </div>

                {loadingString ? (
                  <div className="h-[410px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 animate-pulse flex items-center justify-center">
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      Querying STRING DB v12 interaction network for {stringFocalGene}...
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-2">
                    <svg
                      viewBox="0 0 620 410"
                      className="w-full h-auto block select-none"
                      role="img"
                      aria-label={`STRING protein-protein interaction network for ${stringGraph.focalName}`}
                    >
                      {/* Subtle orbital reference rings */}
                      <ellipse
                        cx="310"
                        cy="205"
                        rx="155"
                        ry="108"
                        fill="none"
                        stroke="var(--hairline)"
                        strokeDasharray="3 5"
                      />
                      <ellipse
                        cx="310"
                        cy="205"
                        rx="235"
                        ry="158"
                        fill="none"
                        stroke="var(--hairline)"
                        strokeOpacity={0.65}
                        strokeDasharray="2 6"
                      />

                      {/* Edges */}
                      {stringGraph.edges.map((edge, idx) => {
                        const a = stringGraph.nodeMap.get(edge.proteinA);
                        const b = stringGraph.nodeMap.get(edge.proteinB);
                        if (!a || !b) return null;

                        const norm = Math.max(0, Math.min(1, (edge.score - 0.4) / 0.6));
                        const strokeW = 1.2 + norm * 3.8;
                        const isActive = hoveredEdgeIdx === idx || selectedEdgeIdx === idx;
                        const isNodeLinked =
                          selectedNode && (edge.proteinA === selectedNode || edge.proteinB === selectedNode);

                        return (
                          <g
                            key={`${edge.proteinA}-${edge.proteinB}-${idx}`}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredEdgeIdx(idx)}
                            onMouseLeave={() => setHoveredEdgeIdx(null)}
                            onClick={() => {
                              soundEngine.playTick();
                              setSelectedEdgeIdx(idx);
                            }}
                          >
                            {/* Wide invisible hit target for easy hover/click */}
                            <line
                              x1={a.x}
                              y1={a.y}
                              x2={b.x}
                              y2={b.y}
                              stroke="transparent"
                              strokeWidth={14}
                            />
                            <line
                              x1={a.x}
                              y1={a.y}
                              x2={b.x}
                              y2={b.y}
                              stroke={isActive || isNodeLinked ? 'var(--accent-cobalt)' : 'var(--ink-secondary)'}
                              strokeWidth={isActive ? strokeW + 1.4 : strokeW}
                              strokeOpacity={isActive ? 0.96 : isNodeLinked ? 0.72 : 0.28 + norm * 0.35}
                              strokeLinecap="round"
                            />
                          </g>
                        );
                      })}

                      {/* Nodes */}
                      {stringGraph.nodes.map((node) => {
                        const isSelected = selectedNode === node.id;
                        const radius = node.isFocal ? 28 : Math.min(22, 15 + node.degree * 1.1);
                        return (
                          <g
                            key={node.id}
                            className="cursor-pointer"
                            onClick={() => {
                              soundEngine.playTick();
                              setSelectedNode(node.id);
                            }}
                          >
                            {(node.isFocal || isSelected) && (
                              <circle
                                cx={node.x}
                                cy={node.y}
                                r={radius + 6}
                                fill="none"
                                stroke="var(--accent-cobalt)"
                                strokeOpacity={0.45}
                                strokeWidth={1.5}
                              />
                            )}
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r={radius}
                              fill={
                                node.isFocal
                                  ? 'var(--accent-cobalt)'
                                  : isSelected
                                  ? darkTheme
                                    ? '#162340'
                                    : '#dbeafe'
                                  : darkTheme
                                  ? '#111622'
                                  : '#ffffff'
                              }
                              stroke={
                                node.isFocal || isSelected
                                  ? 'var(--accent-cobalt)'
                                  : 'var(--hairline-strong)'
                              }
                              strokeWidth={node.isFocal ? 2 : 1.4}
                            />
                            <text
                              x={node.x}
                              y={node.y + 3.5}
                              textAnchor="middle"
                              fill={node.isFocal ? '#ffffff' : 'var(--ink-primary)'}
                              fontSize={node.isFocal ? '11' : '9.5'}
                              fontFamily="var(--font-mono)"
                              fontWeight={node.isFocal || isSelected ? '600' : '500'}
                            >
                              {node.id}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </LiquidGlassCard>

              {/* Right: Edge Evidence Breakdown & Clickable Neighbor Panel */}
              <div className="xl:col-span-4 space-y-5">
                <LiquidGlassCard padding="md">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      Edge Evidence Channels
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">+</span>
                  </div>

                  {activeEdge ? (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-mono text-sm font-medium text-[var(--ink-primary)]">
                          {activeEdge.proteinA} / {activeEdge.proteinB}
                        </div>
                        <span className="baseline-chip border-[var(--accent-cobalt)]/50 text-[var(--accent-cobalt)] tabular-nums">
                          Score {activeEdge.score.toFixed(3)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          { label: 'Experimental Evidence', value: activeEdge.experimental, color: '#0055ff' },
                          { label: 'Curated Databases', value: activeEdge.database, color: '#10b981' },
                          { label: 'Literature Textmining', value: activeEdge.textmining, color: '#f59e0b' },
                        ].map((ch) => (
                          <div key={ch.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[var(--ink-secondary)]">{ch.label}</span>
                              <span className="font-mono text-[11px] text-[var(--ink-primary)] tabular-nums">
                                {ch.value.toFixed(3)}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(4, Math.min(100, ch.value * 100))}%`,
                                  backgroundColor: ch.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Hover or click any edge in the graph to inspect experimental, database, and textmining evidence.
                    </p>
                  )}
                </LiquidGlassCard>

                {/* Selected Neighbor Inspector */}
                <LiquidGlassCard padding="md">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      Selected Interactor
                    </span>
                    {selectedNode && selectedNode !== stringGraph.focalName && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          void handleRunString(selectedNode);
                        }}
                        className="baseline-chip cursor-pointer border-[var(--accent-cobalt)]/50 text-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)] active:scale-[0.98]"
                      >
                        Recenter on {selectedNode}
                      </button>
                    )}
                  </div>

                  {selectedNode ? (
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="font-editorial text-2xl text-[var(--ink-primary)]">{selectedNode}</span>
                        <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                          {selectedNodeEdges.length} visible links
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {selectedNodeEdges.map((e, idx) => {
                          const partner = e.proteinA === selectedNode ? e.proteinB : e.proteinA;
                          return (
                            <button
                              key={`${partner}-${idx}`}
                              type="button"
                              onClick={() => {
                                soundEngine.playTick();
                                setSelectedNode(partner);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--surface-canvas)]/40 hover:border-[var(--accent-cobalt)] text-xs transition-colors cursor-pointer active:scale-[0.98]"
                            >
                              <span className="font-mono text-[11px] text-[var(--ink-primary)]">{partner}</span>
                              <span className="font-mono text-[11px] text-[var(--accent-cobalt)] tabular-nums">
                                {e.score.toFixed(3)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Click any protein node in the interactome to inspect its neighbors or recenter the graph.
                    </p>
                  )}
                </LiquidGlassCard>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AlphaProteoModule;
