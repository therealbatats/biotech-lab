import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import {
  ArrowRight,
  ArrowsClockwise,
  Check,
  Crosshair,
  Cube,
  DownloadSimple,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  PlugsConnected,
  ShieldCheck,
  Sparkle,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import { fetchAlphaFold2, searchUniProt } from '../lib/apiClient';
import { PREVIEW_ALPHAFOLD2 } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { AlphaFold2Result, DomainSegment, UniProtHit } from '../lib/types';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { Mol3DViewer } from '../components/Mol3DViewer';
import { PaeHeatmapCanvas } from '../components/PaeHeatmapCanvas';
import { PlddtTrackChart } from '../components/PlddtTrackChart';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { WorkbenchHeader } from '../components/WorkbenchHeader';

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

export interface AlphaFold2ModuleProps {
  initialAccession?: string;
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
  onSendToFoldseek?: (pdbText: string, label: string) => void;
  onSendToAlphaMissense?: (acc: string) => void;
}

interface CuratedTarget {
  accession: string;
  gene: string;
  note: string;
}

const CURATED_TARGETS: CuratedTarget[] = [
  { accession: 'P04637', gene: 'TP53', note: 'Tumor suppressor p53' },
  { accession: 'P00533', gene: 'EGFR', note: 'Tyrosine kinase receptor' },
  { accession: 'P68871', gene: 'HBB', note: 'Hemoglobin beta' },
  { accession: 'P01308', gene: 'INS', note: 'Preproinsulin' },
  { accession: 'P01116', gene: 'KRAS', note: 'GTPase KRas' },
  { accession: 'P38398', gene: 'BRCA1', note: 'DNA repair / large IDR' },
];

const UNIPROT_ACCESSION_RE =
  /^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/i;

function classifyPlddt(score: number): { label: string; badgeClass: string } {
  if (score >= 90) {
    return {
      label: 'Very High',
      badgeClass:
        'border-[#0055ff]/30 bg-[#0055ff]/12 text-[#0044cc] [.dark_&]:border-sky-400/35 [.dark_&]:bg-sky-500/15 [.dark_&]:text-sky-300',
    };
  }
  if (score >= 70) {
    return {
      label: 'Confident',
      badgeClass:
        'border-sky-600/30 bg-sky-500/12 text-sky-800 [.dark_&]:border-sky-400/35 [.dark_&]:bg-sky-500/15 [.dark_&]:text-sky-300',
    };
  }
  if (score >= 50) {
    return {
      label: 'Low',
      badgeClass:
        'border-amber-600/35 bg-amber-500/14 text-amber-800 [.dark_&]:border-amber-400/35 [.dark_&]:bg-amber-500/15 [.dark_&]:text-amber-300',
    };
  }
  return {
    label: 'Very Low (IDR)',
    badgeClass:
      'border-orange-600/35 bg-orange-500/14 text-orange-800 [.dark_&]:border-orange-400/35 [.dark_&]:bg-orange-500/15 [.dark_&]:text-orange-300',
  };
}

export function AlphaFold2Module({
  initialAccession,
  darkTheme,
  openApisEnabled,
  onOpenConnections,
  onSendToFoldseek,
  onSendToAlphaMissense,
}: AlphaFold2ModuleProps) {
  const prefersReducedMotion = useReducedMotion();

  const [accession, setAccession] = useState<string>(initialAccession || 'P04637');
  const [result, setResult] = useState<AlphaFold2Result | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState<string>(initialAccession || 'TP53');
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchHits, setSearchHits] = useState<UniProtHit[]>([]);
  const [showDropdown, setShowDropdown] = useState<boolean>(false);

  const [showLegend, setShowLegend] = useState<boolean>(true);
  const [selectedResidue, setSelectedResidue] = useState<number | null>(null);
  const [downloadedPdb, setDownloadedPdb] = useState<boolean>(false);

  useEffect(() => {
    if (initialAccession && initialAccession !== accession) {
      setAccession(initialAccession);
      setSearchInput(initialAccession);
    }
  }, [initialAccession, accession]);

  const loadAccession = useCallback(
    async (targetAcc: string, forcePreviewFlag = !openApisEnabled) => {
      const normalized = targetAcc.trim().toUpperCase();
      if (!normalized) return;
      setLoading(true);
      setError(null);
      setSelectedResidue(null);

      try {
        const data = await fetchAlphaFold2(normalized, forcePreviewFlag);
        setResult(data);
        setAccession(data.uniprotAccession || normalized);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to fetch ${normalized} from AFDB`);
      } finally {
        setLoading(false);
      }
    },
    [openApisEnabled]
  );

  useEffect(() => {
    void loadAccession(accession, !openApisEnabled);
  }, [accession, openApisEnabled, loadAccession]);

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    soundEngine.playTick(640, 0.025);

    if (UNIPROT_ACCESSION_RE.test(trimmed)) {
      setShowDropdown(false);
      setSearchHits([]);
      setAccession(trimmed.toUpperCase());
      return;
    }

    setSearchLoading(true);
    setShowDropdown(true);
    try {
      const resp = await searchUniProt(trimmed);
      setSearchHits(resp.results);
    } catch {
      setSearchHits([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSelectUniProtHit = (hit: UniProtHit) => {
    soundEngine.playSuccess();
    setShowDropdown(false);
    setSearchInput(`${hit.geneName || hit.accession} (${hit.accession})`);
    setAccession(hit.accession);
  };

  const handleDownloadPdb = async () => {
    if (!result?.pdbText) return;
    soundEngine.playSuccess();
    const filename = `${result.entryId || result.uniprotAccession}_AFDB_v${result.modelVersion}.pdb`;

    if (typeof window !== 'undefined' && window.biotechDesktop?.saveFileDialog) {
      try {
        const saved = await window.biotechDesktop.saveFileDialog(filename, result.pdbText);
        if (saved?.saved) {
          setDownloadedPdb(true);
          setTimeout(() => setDownloadedPdb(false), 2200);
        }
        return;
      } catch {
        // Fall through to browser blob download
      }
    }

    const blob = new Blob([result.pdbText], { type: 'chemical/x-pdb' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedPdb(true);
    setTimeout(() => setDownloadedPdb(false), 2200);
  };

  const selectedResidueInfo = useMemo(() => {
    if (!result || selectedResidue === null) return null;
    const idx = selectedResidue - 1;
    const plddt = result.perResiduePlddt[idx] ?? result.globalPlddt;
    const aa = result.sequence?.[idx] || '-';
    const domain = result.domains.find(
      (d) => selectedResidue >= d.start && selectedResidue <= d.end
    );
    return {
      position: selectedResidue,
      aa,
      plddt,
      tier: classifyPlddt(plddt),
      domain,
    };
  }, [result, selectedResidue]);

  const handleFocusDomain = (seg: DomainSegment) => {
    soundEngine.playTick(700, 0.022);
    const mid = Math.round((seg.start + seg.end) / 2);
    setSelectedResidue(mid);
  };

  const globalTier = classifyPlddt(result?.globalPlddt ?? 0);

  const headerChips = result
    ? [
        `AFDB v${result.modelVersion}`,
        `${result.sequenceLength} aa`,
        result.source === 'live' ? 'Live EBI API' : 'Preview Snapshot',
      ]
    : ['PDB / mmCIF', 'PAE Matrix', 'UniProtKB Live'];

  return (
    <div className="space-y-5 pb-6">
      {/* UNIFIED ARCHITECTURAL WORKBENCH HEADER + LIVE UNIPROT SEARCH + CURATED TARGETS */}
      <WorkbenchHeader
        index="01"
        kicker="AlphaFold 2 / AFDB EBI"
        mutedTitle="Protein fold explorer:"
        primaryTitle={result ? `${result.gene} (${result.uniprotAccession})` : accession}
        subtitle={
          result
            ? `${result.proteinName} / ${result.organism}`
            : 'Query UniProtKB live, render atomic 3D structures colored by pLDDT confidence, and segment rigid domains from PAE matrices.'
        }
        chips={headerChips}
        rightSlot={
          result?.source === 'live' ? (
            <span className="baseline-chip border-emerald-600/35 bg-emerald-500/12 text-emerald-700 [.dark_&]:border-emerald-400/35 [.dark_&]:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-600 [.dark_&]:bg-emerald-400" />
              Live EBI API
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundEngine.playTick();
                onOpenConnections();
              }}
              className="glass-btn px-3 py-1.5 font-mono text-[11px] text-amber-800 [.dark_&]:text-amber-300"
            >
              <PlugsConnected size={13} weight="regular" />
              Preview Mode (Connect)
            </button>
          )
        }
      >
        <div className="space-y-3.5">
          {/* Live UniProtKB Search Bar + Curated Target Chips */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <form onSubmit={handleSearchSubmit} className="flex w-full items-center gap-2 xl:max-w-lg">
              <div className="liquid-glass-pill flex flex-1 items-center gap-2 rounded-[8px] border border-[var(--hairline-strong)] px-3 py-2 transition-colors focus-within:border-[var(--accent-cobalt)]">
                <MagnifyingGlass
                  size={15}
                  weight="regular"
                  className="shrink-0 text-[var(--ink-secondary)]"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onFocus={() => {
                    if (searchHits.length > 0) setShowDropdown(true);
                  }}
                  placeholder="Gene, protein, or UniProt ID (e.g. TP53, P00533)"
                  aria-label="Search UniProtKB or enter UniProt accession"
                  className="w-full bg-transparent text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] sm:text-[13px]"
                />
                {searchLoading && (
                  <ArrowsClockwise
                    size={14}
                    weight="regular"
                    className="shrink-0 animate-spin text-[var(--accent-cobalt)]"
                  />
                )}
              </div>

              <SplitCurtainButton
                type="submit"
                label="Search"
                variant="cobalt"
                shape="machined"
                icon={<ArrowRight size={14} weight="regular" />}
              />
            </form>

            {/* Curated Quick-Select Target Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Targets:
              </span>
              {CURATED_TARGETS.map((target) => {
                const active = (result?.uniprotAccession || accession) === target.accession;
                return (
                  <button
                    key={target.accession}
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(660, 0.02);
                      setSearchInput(target.gene);
                      setShowDropdown(false);
                      setAccession(target.accession);
                    }}
                    title={target.note}
                    className={clsx(
                      'glass-btn px-2.5 py-1.5 font-mono text-[11px]',
                      active &&
                        'border-[var(--accent-cobalt)]! bg-none! bg-[var(--accent-cobalt)]! text-white! shadow-[0_6px_18px_var(--accent-cobalt-glow)]'
                    )}
                  >
                    <span className={active ? 'opacity-85' : 'text-[var(--ink-muted)]'}>
                      {target.accession}
                    </span>
                    <span className="font-semibold">{target.gene}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Expandable UniProtKB Results Tray (avoids overflow-hidden clipping) */}
          <AnimatePresence>
            {showDropdown && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
                className="rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--surface-glass-outer)] p-2.5"
              >
                <div className="mb-2 flex items-center justify-between px-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    UniProtKB Reviewed Hits ({searchHits.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setShowDropdown(false);
                    }}
                    className="glass-btn px-2 py-0.5 font-mono text-[10px]"
                  >
                    Close
                  </button>
                </div>

                {searchHits.length === 0 && !searchLoading ? (
                  <div className="px-3 py-3 text-center font-mono text-xs text-[var(--ink-secondary)]">
                    No reviewed UniProtKB matches found. Try an exact accession like P04637.
                  </div>
                ) : (
                  <div className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {searchHits.map((hit) => (
                      <button
                        key={hit.accession}
                        type="button"
                        onClick={() => handleSelectUniProtHit(hit)}
                        className="flex w-full items-start justify-between gap-3 rounded-[8px] border border-[var(--hairline)] bg-[var(--surface-glass-core)] px-3 py-2 text-left transition-colors hover:border-[var(--accent-cobalt)] hover:bg-[var(--accent-cobalt-soft)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                              {hit.geneName || hit.id}
                            </span>
                            <span className="baseline-chip">{hit.accession}</span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                            {hit.proteinName}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[10px] text-[var(--ink-muted)]">
                          <div className="tabular-nums">{hit.length} aa</div>
                          <div className="max-w-[110px] truncate">{hit.organism}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </WorkbenchHeader>

      {/* ERROR BANNER */}
      {error && (
        <LiquidGlassCard padding="sm" coreClassName="border-rose-600/35 [.dark_&]:border-rose-400/35" crosshairs>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-rose-700 [.dark_&]:text-rose-300">
              <XCircle size={18} weight="regular" className="shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTick();
                  void loadAccession(accession, !openApisEnabled);
                }}
                className="glass-btn px-3 py-1.5 font-mono text-[11px]"
              >
                Retry Live
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTick();
                  setError(null);
                  setResult(PREVIEW_ALPHAFOLD2);
                }}
                className="glass-btn px-3 py-1.5 font-mono text-[11px]"
              >
                Load Preview Snapshot
              </button>
            </div>
          </div>
        </LiquidGlassCard>
      )}

      {/* TOP METRICS BAR (7 Precision Telemetry Readouts) */}
      <LiquidGlassCard padding="none" crosshairs>
        {loading && !result ? (
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="animate-pulse space-y-2">
                <div className="h-3 w-16 rounded-[5px] bg-[var(--hairline)]" />
                <div className="h-6 w-20 rounded-[6px] bg-[var(--hairline-strong)]" />
              </div>
            ))}
          </div>
        ) : result ? (
          <div className="grid grid-cols-2 divide-y divide-[var(--hairline)] sm:grid-cols-4 lg:grid-cols-7 lg:divide-x lg:divide-y-0">
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Global pLDDT
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {result.globalPlddt.toFixed(1)}
                </span>
                <span className={clsx('baseline-chip text-[10px]', globalTier.badgeClass)}>
                  {globalTier.label}
                </span>
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Very High (&gt;90)
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--accent-cobalt)] [.dark_&]:text-sky-300">
                {(result.fractionVeryHigh * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Confident (70-90)
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {(result.fractionConfident * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Disordered (&lt;50)
              </div>
              <div
                className={clsx(
                  'mt-1 text-xl font-semibold tabular-nums',
                  result.fractionVeryLow > 0.35
                    ? 'text-orange-700 [.dark_&]:text-orange-300'
                    : 'text-[var(--ink-primary)]'
                )}
              >
                {(result.fractionVeryLow * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Model Version
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  v{result.modelVersion}
                </span>
                <span className="font-editorial text-xs italic text-[var(--ink-secondary)]">
                  AFDB
                </span>
              </div>
            </div>

            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Sequence Length
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {result.sequenceLength}{' '}
                <span className="font-mono text-xs font-normal text-[var(--ink-secondary)]">
                  aa
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-center p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Data Source
              </div>
              {result.source === 'live' ? (
                <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-700 [.dark_&]:text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-600 [.dark_&]:bg-emerald-400" />
                  Live EBI API
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                  className="glass-btn mt-1.5 w-fit px-2.5 py-1 font-mono text-[11px] text-amber-800 [.dark_&]:text-amber-300"
                >
                  <PlugsConnected size={12} weight="regular" />
                  Preview (Connect)
                </button>
              )}
            </div>
          </div>
        ) : null}
      </LiquidGlassCard>

      {/* PROMINENT DISORDER WARNING BANNER (AFDB Scientific Guardrail) */}
      <AnimatePresence>
        {result?.disorderWarning && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          >
            <LiquidGlassCard
              padding="sm"
              crosshairs
              className="border-orange-600/40 [.dark_&]:border-orange-400/40"
              coreClassName="bg-gradient-to-br from-orange-500/12 via-amber-500/6 to-transparent"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-amber-600/30 bg-amber-500/15 text-amber-800 [.dark_&]:border-amber-400/35 [.dark_&]:text-amber-300">
                    <Warning size={19} weight="regular" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-amber-800 [.dark_&]:text-amber-300">
                        Intrinsically Disordered Protein (IDR) Caution
                      </span>
                      <span className="baseline-chip border-amber-600/40 bg-amber-500/12 text-amber-800 [.dark_&]:border-amber-400/40 [.dark_&]:text-amber-300">
                        {(result.fractionVeryLow * 100).toFixed(1)}% pLDDT &lt; 50
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      Low-pLDDT ribbon segments represent predicted intrinsic disorder rather than fixed atomic coordinates. Restrict docking, RMSD comparison, and mutagenesis focus to the high-confidence rigid domain blocks identified by the PAE matrix.
                    </p>
                  </div>
                </div>
                <span className="baseline-chip shrink-0">AFDB Best Practice</span>
              </div>
            </LiquidGlassCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN VISUAL STAGE: 7-col 3D WebGL Viewer + 5-col PAE & Rigid Domains */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PRIMARY (7 cols): Interactive Mol3DViewer + Stage Bar + Handoffs */}
        <div className="lg:col-span-7">
          <LiquidGlassCard padding="none" className="h-full" coreClassName="flex h-full flex-col" crosshairs>
            {/* Sleek Architectural Stage Bar (Mol3DViewer owns Style/Color/Spin HUD cleanly with zero duplication) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--hairline)] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Cube size={15} weight="regular" className="shrink-0 text-[var(--accent-cobalt)]" />
                <span className="text-xs font-medium tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[13px]">
                  3D Atomic Structure Stage
                </span>
                {result && (
                  <span className="baseline-chip">
                    {result.entryId || result.uniprotAccession}
                  </span>
                )}
                <span className="baseline-chip">PDB</span>
              </div>

              <div className="flex items-center gap-2">
                {selectedResidue !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setSelectedResidue(null);
                    }}
                    className="glass-btn px-2.5 py-1 font-mono text-[11px]"
                  >
                    Clear Selection
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    setShowLegend((v) => !v);
                  }}
                  className={clsx(
                    'glass-btn px-2.5 py-1 font-mono text-[11px]',
                    showLegend && 'border-[var(--accent-cobalt)]/50'
                  )}
                  aria-pressed={showLegend}
                >
                  {showLegend ? (
                    <Eye size={13} weight="regular" className="text-[var(--accent-cobalt)]" />
                  ) : (
                    <EyeSlash size={13} weight="regular" className="text-[var(--ink-muted)]" />
                  )}
                  Legend
                </button>
              </div>
            </div>

            {/* 3D WebGL Viewport */}
            <div className="relative flex-1 p-3 sm:p-4">
              <div className="relative overflow-hidden rounded-[10px] border border-[var(--hairline-strong)]">
                {result ? (
                  <Mol3DViewer
                    data={result.pdbText}
                    format="pdb"
                    colorMode="plddt"
                    representation="cartoon"
                    highlightResidue={selectedResidue ?? undefined}
                    showLegend={showLegend}
                    height={480}
                    onResidueClick={(resi: number) => {
                      soundEngine.playTick(760, 0.02);
                      setSelectedResidue(resi);
                    }}
                    darkTheme={darkTheme}
                  />
                ) : (
                  <div className="flex h-[480px] items-center justify-center bg-[var(--surface-stage)] font-mono text-xs text-slate-300">
                    Loading 3D atomic coordinates...
                  </div>
                )}

                {loading && result && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-sm">
                    <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-[8px] px-4 py-2 font-mono text-xs text-[var(--ink-primary)]">
                      <ArrowsClockwise
                        size={14}
                        weight="regular"
                        className="animate-spin text-[var(--accent-cobalt)]"
                      />
                      Fetching {accession} from AlphaFold DB...
                    </div>
                  </div>
                )}
              </div>

              {/* Dedicated Selected Residue Inspector Strip */}
              <AnimatePresence>
                {selectedResidueInfo && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
                    className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--accent-cobalt)] bg-[var(--surface-glass-outer)] px-3.5 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
                      <Crosshair
                        size={14}
                        weight="regular"
                        className="shrink-0 text-[var(--accent-cobalt)]"
                      />
                      <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                        Residue {selectedResidueInfo.aa}
                        {selectedResidueInfo.position}
                      </span>
                      <span className="text-[var(--hairline-strong)]">|</span>
                      <span className="text-[var(--ink-secondary)]">
                        pLDDT{' '}
                        <strong className="tabular-nums text-[var(--ink-primary)]">
                          {selectedResidueInfo.plddt.toFixed(1)}
                        </strong>
                      </span>
                      <span
                        className={clsx(
                          'baseline-chip text-[10px]',
                          selectedResidueInfo.tier.badgeClass
                        )}
                      >
                        {selectedResidueInfo.tier.label}
                      </span>
                      {selectedResidueInfo.domain && (
                        <span className="baseline-chip">
                          Domain {selectedResidueInfo.domain.domain}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setSelectedResidue(null);
                      }}
                      className="glass-btn px-2.5 py-1 font-mono text-[11px]"
                    >
                      Clear
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Action & Cross-Module Handoff Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] px-4 py-3 sm:px-5">
              <button
                type="button"
                disabled={!result?.pdbText}
                onClick={handleDownloadPdb}
                className="glass-btn px-3.5 py-2 font-mono text-xs disabled:pointer-events-none disabled:opacity-45"
              >
                {downloadedPdb ? (
                  <Check size={14} weight="regular" className="text-emerald-700 [.dark_&]:text-emerald-300" />
                ) : (
                  <DownloadSimple size={14} weight="regular" />
                )}
                {downloadedPdb ? 'Saved .pdb' : 'Download PDB'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {onSendToAlphaMissense && result && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      onSendToAlphaMissense(result.uniprotAccession);
                    }}
                    className="glass-btn px-3.5 py-2 font-mono text-xs"
                  >
                    <ShieldCheck size={14} weight="regular" className="text-[var(--accent-cobalt)]" />
                    Inspect AlphaMissense
                  </button>
                )}
                {onSendToFoldseek && result && (
                  <SplitCurtainButton
                    label="Run Foldseek 3D"
                    variant="cobalt"
                    shape="machined"
                    icon={<Cube size={14} weight="regular" />}
                    onClick={() => {
                      soundEngine.playSuccess();
                      onSendToFoldseek(
                        result.pdbText,
                        `${result.gene} (${result.uniprotAccession})`
                      );
                    }}
                  />
                )}
              </div>
            </div>
          </LiquidGlassCard>
        </div>

        {/* RIGHT COLUMN (5 cols): Interactive PAE Heatmap + Rigid Domain Boundary Cards */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* PAE Heatmap Panel */}
          <LiquidGlassCard padding="md" crosshairs>
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                    Predicted Aligned Error (PAE)
                  </h2>
                  <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
                    Expected position error (Angstroms). Click matrix to focus residue.
                  </p>
                </div>
                <span className="baseline-chip tabular-nums">
                  {result ? `${result.paeMatrix.length}x${result.paeMatrix.length}` : 'PAE'}
                </span>
              </div>

              {result && result.paeMatrix.length > 0 ? (
                <div className="overflow-hidden rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-2">
                  <PaeHeatmapCanvas
                    matrix={result.paeMatrix}
                    step={result.paeStep}
                    domains={result.domains}
                    selectedResidue={selectedResidue}
                    onSelectResidue={(res: number) => {
                      soundEngine.playTick(720, 0.02);
                      setSelectedResidue(res);
                    }}
                  />
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] font-mono text-xs text-[var(--ink-secondary)]">
                  {loading ? 'Decoding PAE matrix...' : 'PAE matrix unavailable for this entry.'}
                </div>
              )}
            </div>
          </LiquidGlassCard>

          {/* Rigid Domain Boundaries Cards */}
          <LiquidGlassCard padding="md" className="flex-1" crosshairs>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkle size={14} weight="regular" className="text-[var(--accent-cobalt)]" />
                  <h2 className="text-sm font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                    Detected Rigid Domain Boundaries
                  </h2>
                </div>
                <span className="baseline-chip tabular-nums">
                  {result?.domains.length ?? 0}{' '}
                  {result?.domains.length === 1 ? 'Domain' : 'Domains'}
                </span>
              </div>

              {result && result.domains.length > 0 ? (
                <div className="space-y-2.5">
                  {result.domains.map((dom) => {
                    const isFocused =
                      selectedResidue !== null &&
                      selectedResidue >= dom.start &&
                      selectedResidue <= dom.end;
                    return (
                      <button
                        key={dom.domain}
                        type="button"
                        onClick={() => handleFocusDomain(dom)}
                        className={clsx(
                          'w-full rounded-[10px] border p-3 text-left transition-all hover:border-[var(--accent-cobalt)] active:scale-[0.985]',
                          isFocused
                            ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                            : 'border-[var(--hairline)] bg-[var(--surface-glass-outer)]'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                              Domain {dom.domain}
                            </span>
                            <span className="baseline-chip tabular-nums">
                              aa {dom.start}-{dom.end}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
                            {dom.length} res
                          </span>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                          <div className="text-[var(--ink-secondary)]">
                            Mean pLDDT:{' '}
                            <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                              {dom.meanPlddt.toFixed(1)}
                            </span>
                          </div>
                          <div className="text-[var(--ink-secondary)]">
                            Intra-PAE:{' '}
                            <span className="font-semibold tabular-nums text-[var(--accent-cobalt)] [.dark_&]:text-sky-300">
                              {dom.meanIntraPae.toFixed(1)} A
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {loading
                    ? 'Segmenting low-PAE rigid blocks...'
                    : 'No rigid domain exceeded the minimum 22-residue low-PAE threshold. This occurs in predominantly disordered chains or short flexible peptides.'}
                </div>
              )}
            </div>
          </LiquidGlassCard>
        </div>
      </div>

      {/* BOTTOM FULL-WIDTH PANEL: Interactive Per-Residue pLDDT Track Chart */}
      <LiquidGlassCard padding="md" crosshairs>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Per-Residue pLDDT Confidence Track
              </h2>
              <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
                Click any residue position along the sequence to highlight its exact 3D coordinates above.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0055ff]" />
                &gt;90 Very High
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                70-90 Confident
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                50-70 Low
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                &lt;50 Disordered
              </span>
            </div>
          </div>

          {result && result.perResiduePlddt.length > 0 ? (
            <div className="overflow-hidden rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-2.5">
              <PlddtTrackChart
                values={result.perResiduePlddt}
                domains={result.domains}
                selectedResidue={selectedResidue ?? undefined}
                onSelectResidue={(res: number) => {
                  soundEngine.playTick(740, 0.02);
                  setSelectedResidue(res);
                }}
              />
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] font-mono text-xs text-[var(--ink-secondary)]">
              {loading ? 'Extracting per-residue pLDDT profile...' : 'No pLDDT track available.'}
            </div>
          )}
        </div>
      </LiquidGlassCard>
    </div>
  );
}

export default AlphaFold2Module;
