import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ArrowsClockwise,
  Atom,
  Check,
  Crosshair,
  Cube,
  DownloadSimple,
  MagnifyingGlass,
  Pause,
  Play,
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

type ColorMode = 'plddt' | 'spectrum' | 'ss' | 'chain';
type RepresentationMode = 'cartoon' | 'surface' | 'stick' | 'sphere';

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

const COLOR_MODES: Array<{ id: ColorMode; label: string }> = [
  { id: 'plddt', label: 'pLDDT' },
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'ss', label: 'Secondary Structure' },
  { id: 'chain', label: 'Chain' },
];

const REPRESENTATIONS: Array<{ id: RepresentationMode; label: string }> = [
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'surface', label: 'Surface' },
  { id: 'stick', label: 'Stick' },
  { id: 'sphere', label: 'Sphere' },
];

const UNIPROT_ACCESSION_RE =
  /^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/i;

function classifyPlddt(score: number): { label: string; color: string; bg: string } {
  if (score >= 90) {
    return { label: 'Very High', color: '#0055ff', bg: 'rgba(0, 85, 255, 0.14)' };
  }
  if (score >= 70) {
    return { label: 'Confident', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' };
  }
  if (score >= 50) {
    return { label: 'Low', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' };
  }
  return { label: 'Very Low (IDR)', color: '#f97316', bg: 'rgba(249, 115, 22, 0.16)' };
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

  const [colorMode, setColorMode] = useState<ColorMode>('plddt');
  const [representation, setRepresentation] = useState<RepresentationMode>('cartoon');
  const [spinning, setSpinning] = useState<boolean>(false);
  const [selectedResidue, setSelectedResidue] = useState<number | null>(null);
  const [downloadedPdb, setDownloadedPdb] = useState<boolean>(false);

  useEffect(() => {
    if (initialAccession && initialAccession !== accession) {
      setAccession(initialAccession);
      setSearchInput(initialAccession);
    }
  }, [initialAccession]);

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
    loadAccession(accession, !openApisEnabled);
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

  return (
    <div className="space-y-5 pb-6">
      {/* HEADER + UNIPROT SEARCH BAR + CURATED PILLS */}
      <LiquidGlassCard padding="md">
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-muted)' }}>
                <Atom size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                01 / AlphaFold 2 & AFDB EBI
              </div>
              <h1 className="text-xl font-medium tracking-[-0.025em] sm:text-2xl">
                <span style={{ color: 'var(--ink-secondary)' }}>Protein fold explorer: </span>
                <span style={{ color: 'var(--ink-primary)' }}>
                  {result ? `${result.gene} (${result.uniprotAccession})` : accession}
                </span>
              </h1>
              {result && (
                <p className="text-xs sm:text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                  {result.proteinName} / <span className="font-editorial italic">{result.organism}</span>
                </p>
              )}
            </div>

            {/* Live UniProtKB Search Form */}
            <div className="relative w-full lg:max-w-md">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div
                  className="flex flex-1 items-center gap-2 rounded-full border px-3.5 py-2 transition-colors focus-within:border-[#0055ff]"
                  style={{
                    background: 'var(--surface-glass-pill)',
                    borderColor: 'var(--hairline-strong)',
                  }}
                >
                  <MagnifyingGlass size={15} weight="regular" style={{ color: 'var(--ink-secondary)' }} />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onFocus={() => {
                      if (searchHits.length > 0) setShowDropdown(true);
                    }}
                    placeholder="Gene, protein, or UniProt ID (e.g. TP53, P00533)"
                    className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--ink-muted)] sm:text-[13px]"
                    style={{ color: 'var(--ink-primary)' }}
                  />
                  {searchLoading && (
                    <ArrowsClockwise
                      size={14}
                      weight="regular"
                      className="animate-spin"
                      style={{ color: 'var(--accent-cobalt)' }}
                    />
                  )}
                </div>

                <SplitCurtainButton
                  type="submit"
                  label="Search"
                  variant="cobalt"
                  icon={<ArrowRight size={14} weight="regular" />}
                />
              </form>

              {/* UniProtKB Results Dropdown */}
              <AnimatePresence>
                {showDropdown && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
                    className="liquid-glass-chrome absolute right-0 top-full z-40 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl p-2"
                  >
                    <div className="mb-1 flex items-center justify-between px-2.5 py-1">
                      <span className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                        UniProtKB Reviewed Hits ({searchHits.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDropdown(false)}
                        className="font-mono text-[10px] hover:underline"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Close
                      </button>
                    </div>
                    {searchHits.length === 0 && !searchLoading ? (
                      <div className="px-3 py-4 text-center font-mono text-xs" style={{ color: 'var(--ink-secondary)' }}>
                        No reviewed UniProtKB matches found. Try an exact accession like P04637.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {searchHits.map((hit) => (
                          <button
                            key={hit.accession}
                            type="button"
                            onClick={() => handleSelectUniProtHit(hit)}
                            className="flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--accent-cobalt-soft)] active:scale-[0.99]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                                  {hit.geneName || hit.id}
                                </span>
                                <span className="baseline-chip">{hit.accession}</span>
                              </div>
                              <p className="truncate text-xs" style={{ color: 'var(--ink-secondary)' }}>
                                {hit.proteinName}
                              </p>
                            </div>
                            <div className="shrink-0 text-right font-mono text-[10px]" style={{ color: 'var(--ink-muted)' }}>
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
          </div>

          <div className="baseline-dashed-rule" />

          {/* Curated Quick-Select Target Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
              Curated Targets:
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
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] transition-all active:scale-[0.98]"
                  style={{
                    background: active ? 'var(--accent-cobalt)' : 'var(--surface-glass-pill)',
                    color: active ? '#ffffff' : 'var(--ink-primary)',
                    border: active
                      ? '1px solid var(--accent-cobalt)'
                      : '1px solid var(--hairline-strong)',
                    boxShadow: active ? '0 6px 18px var(--accent-cobalt-glow)' : 'none',
                  }}
                >
                  <span style={{ opacity: active ? 0.85 : 0.6 }}>{target.accession}</span>
                  <span className="font-semibold">{target.gene}</span>
                </button>
              );
            })}
          </div>
        </div>
      </LiquidGlassCard>

      {/* ERROR BANNER */}
      {error && (
        <LiquidGlassCard padding="sm" coreClassName="border-rose-500/35">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-rose-400">
              <XCircle size={18} weight="regular" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadAccession(accession, !openApisEnabled)}
                className="baseline-chip hover:border-[#0055ff] active:scale-[0.98]"
              >
                Retry Live
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setResult(PREVIEW_ALPHAFOLD2);
                }}
                className="baseline-chip hover:border-[#0055ff] active:scale-[0.98]"
              >
                Load Preview Snapshot
              </button>
            </div>
          </div>
        </LiquidGlassCard>
      )}

      {/* TOP METRICS BAR (7 Precision Telemetry Readouts) */}
      <LiquidGlassCard padding="none">
        {loading && !result ? (
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="space-y-2 animate-pulse">
                <div className="h-3 w-16 rounded" style={{ background: 'var(--hairline)' }} />
                <div className="h-6 w-20 rounded" style={{ background: 'var(--hairline-strong)' }} />
              </div>
            ))}
          </div>
        ) : result ? (
          <div className="grid grid-cols-2 divide-y sm:grid-cols-4 lg:grid-cols-7 lg:divide-x lg:divide-y-0" style={{ borderColor: 'var(--hairline)' }}>
            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Global pLDDT
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                  {result.globalPlddt.toFixed(1)}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                  style={{ background: globalTier.bg, color: globalTier.color }}
                >
                  {globalTier.label}
                </span>
              </div>
            </div>

            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Very High (&gt;90)
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: '#0055ff' }}>
                {(result.fractionVeryHigh * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Confident (70-90)
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                {(result.fractionConfident * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Disordered (&lt;50)
              </div>
              <div
                className="mt-1 text-xl font-semibold tabular-nums"
                style={{ color: result.fractionVeryLow > 0.35 ? '#f97316' : 'var(--ink-primary)' }}
              >
                {(result.fractionVeryLow * 100).toFixed(1)}%
              </div>
            </div>

            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Model Version
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                  v{result.modelVersion}
                </span>
                <span className="font-editorial text-xs italic" style={{ color: 'var(--ink-secondary)' }}>
                  AFDB
                </span>
              </div>
            </div>

            <div className="p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Sequence Length
              </div>
              <div className="mt-1 text-xl font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                {result.sequenceLength}{' '}
                <span className="font-mono text-xs font-normal" style={{ color: 'var(--ink-secondary)' }}>
                  aa
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-center p-4" style={{ borderColor: 'var(--hairline)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--ink-muted)' }}>
                Data Source
              </div>
              {result.source === 'live' ? (
                <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-xs text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
                  Live EBI API
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenConnections}
                  className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-xs text-amber-400 hover:underline active:scale-[0.98]"
                >
                  <PlugsConnected size={13} weight="regular" />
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
            className="liquid-glass-shell"
            style={{ borderColor: 'rgba(249, 115, 22, 0.42)' }}
          >
            <div
              className="liquid-glass-core flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              style={{
                background:
                  'linear-gradient(125deg, rgba(249, 115, 22, 0.14) 0%, rgba(245, 158, 11, 0.05) 55%, var(--surface-glass-core) 100%)',
              }}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Warning size={20} weight="regular" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-amber-400">
                      Intrinsically Disordered Protein (IDR) Caution
                    </span>
                    <span className="baseline-chip border-amber-500/40 text-amber-400">
                      {(result.fractionVeryLow * 100).toFixed(1)}% pLDDT &lt; 50
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    Low-pLDDT ribbon segments represent predicted intrinsic disorder rather than fixed atomic coordinates. Restrict docking, RMSD comparison, and mutagenesis focus to the high-confidence rigid domain blocks identified by the PAE matrix.
                  </p>
                </div>
              </div>
              <span className="baseline-chip shrink-0">AFDB Best Practice</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN VISUAL STAGE: 7-col 3D WebGL Viewer + 5-col PAE & Rigid Domains */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PRIMARY (7 cols): Interactive Mol3DViewer + Controls + Handoffs */}
        <div className="lg:col-span-7">
          <LiquidGlassCard padding="none" className="h-full" coreClassName="flex h-full flex-col">
            {/* Viewer Control Toolbar */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {COLOR_MODES.map((m) => {
                  const active = colorMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setColorMode(m.id);
                      }}
                      className="rounded-full px-2.5 py-1 font-mono text-[11px] transition-all active:scale-[0.97]"
                      style={{
                        background: active ? 'var(--accent-cobalt)' : 'var(--surface-glass-pill)',
                        color: active ? '#ffffff' : 'var(--ink-secondary)',
                        border: active
                          ? '1px solid var(--accent-cobalt)'
                          : '1px solid var(--hairline)',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {REPRESENTATIONS.map((rep) => {
                  const active = representation === rep.id;
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setRepresentation(rep.id);
                      }}
                      className="rounded-md px-2 py-1 font-mono text-[11px] transition-all active:scale-[0.97]"
                      style={{
                        background: active ? 'var(--ink-primary)' : 'transparent',
                        color: active ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                        border: '1px solid var(--hairline)',
                      }}
                    >
                      {rep.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    setSpinning((s) => !s);
                  }}
                  className="ml-1 flex h-7 w-7 items-center justify-center rounded-full border transition-transform active:scale-[0.95]"
                  style={{
                    borderColor: 'var(--hairline-strong)',
                    background: 'var(--surface-glass-pill)',
                    color: 'var(--ink-primary)',
                  }}
                  title={spinning ? 'Pause spin' : 'Spin structure'}
                >
                  {spinning ? <Pause size={13} weight="regular" /> : <Play size={13} weight="regular" />}
                </button>
              </div>
            </div>

            {/* 3D WebGL Viewport */}
            <div className="relative flex-1 p-3 sm:p-4">
              <div
                className="relative overflow-hidden rounded-[16px] border"
                style={{ borderColor: 'var(--hairline-strong)' }}
              >
                {result ? (
                  <Mol3DViewer
                    data={result.pdbText}
                    format="pdb"
                    colorMode={colorMode}
                    representation={representation}
                    highlightResidue={selectedResidue ?? undefined}
                    spinning={spinning}
                    height={480}
                    onResidueClick={(resi: number) => {
                      soundEngine.playTick(760, 0.02);
                      setSelectedResidue(resi);
                    }}
                    darkTheme={darkTheme}
                  />
                ) : (
                  <div
                    className="flex h-[480px] items-center justify-center font-mono text-xs"
                    style={{ background: 'var(--surface-stage)', color: 'var(--ink-secondary)' }}
                  >
                    Loading 3D atomic coordinates...
                  </div>
                )}

                {loading && result && (
                  <div
                    className="absolute inset-0 z-30 flex items-center justify-center backdrop-blur-sm"
                    style={{ background: 'rgba(5, 7, 12, 0.45)' }}
                  >
                    <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 font-mono text-xs text-white">
                      <ArrowsClockwise size={14} weight="regular" className="animate-spin text-[#0055ff]" />
                      Fetching {accession} from AlphaFold DB...
                    </div>
                  </div>
                )}
              </div>

              {/* Dedicated Selected Residue Inspector Strip (unobstructed below WebGL stage) */}
              <AnimatePresence>
                {selectedResidueInfo && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
                    className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2"
                    style={{
                      background: 'var(--surface-glass-pill)',
                      borderColor: 'var(--accent-cobalt)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
                      <Crosshair size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                      <span className="font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                        Residue {selectedResidueInfo.aa}
                        {selectedResidueInfo.position}
                      </span>
                      <span style={{ color: 'var(--hairline-strong)' }}>|</span>
                      <span style={{ color: 'var(--ink-secondary)' }}>
                        pLDDT{' '}
                        <strong className="tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                          {selectedResidueInfo.plddt.toFixed(1)}
                        </strong>
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px]"
                        style={{
                          background: selectedResidueInfo.tier.bg,
                          color: selectedResidueInfo.tier.color,
                        }}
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
                      onClick={() => setSelectedResidue(null)}
                      className="font-mono text-[11px] hover:underline"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      Clear
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Action & Cross-Module Handoff Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <button
                type="button"
                disabled={!result?.pdbText}
                onClick={handleDownloadPdb}
                className="inline-flex items-center gap-2 rounded-full border px-3.5 py-2 font-mono text-xs transition-all hover:border-[#0055ff] active:scale-[0.98] disabled:opacity-45"
                style={{
                  background: 'var(--surface-glass-pill)',
                  borderColor: 'var(--hairline-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                {downloadedPdb ? (
                  <Check size={14} weight="regular" className="text-emerald-400" />
                ) : (
                  <DownloadSimple size={14} weight="regular" />
                )}
                {downloadedPdb ? 'Saved .pdb' : 'Download .pdb'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {onSendToAlphaMissense && result && (
                  <SplitCurtainButton
                    label="Inspect AlphaMissense"
                    variant="default"
                    icon={<ShieldCheck size={14} weight="regular" />}
                    onClick={() => {
                      soundEngine.playTick();
                      onSendToAlphaMissense(result.uniprotAccession);
                    }}
                  />
                )}
                {onSendToFoldseek && result && (
                  <SplitCurtainButton
                    label="Run Foldseek 3D Search"
                    variant="cobalt"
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
          <LiquidGlassCard padding="md">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium tracking-[-0.015em]" style={{ color: 'var(--ink-primary)' }}>
                    Predicted Aligned Error (PAE)
                  </h2>
                  <p className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    Expected position error (Angstroms). Click matrix to focus residue.
                  </p>
                </div>
                <span className="baseline-chip tabular-nums">
                  {result ? `${result.paeMatrix.length}x${result.paeMatrix.length}` : 'PAE'}
                </span>
              </div>

              {result && result.paeMatrix.length > 0 ? (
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
              ) : (
                <div
                  className="flex h-64 items-center justify-center rounded-xl border font-mono text-xs"
                  style={{
                    borderColor: 'var(--hairline)',
                    background: 'var(--surface-glass-pill)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {loading ? 'Decoding PAE matrix...' : 'PAE matrix unavailable for this entry.'}
                </div>
              )}
            </div>
          </LiquidGlassCard>

          {/* Rigid Domain Boundaries Cards */}
          <LiquidGlassCard padding="md" className="flex-1">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkle size={14} weight="regular" style={{ color: 'var(--accent-cobalt)' }} />
                  <h2 className="text-sm font-medium tracking-[-0.015em]" style={{ color: 'var(--ink-primary)' }}>
                    Detected Rigid Domain Boundaries
                  </h2>
                </div>
                <span className="baseline-chip tabular-nums">
                  {result?.domains.length ?? 0} {result?.domains.length === 1 ? 'Domain' : 'Domains'}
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
                        className="w-full rounded-xl border p-3 text-left transition-all hover:border-[#0055ff] active:scale-[0.98]"
                        style={{
                          background: isFocused
                            ? 'var(--accent-cobalt-soft)'
                            : 'var(--surface-glass-pill)',
                          borderColor: isFocused
                            ? 'var(--accent-cobalt)'
                            : 'var(--hairline-strong)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-mono text-xs font-semibold"
                              style={{ color: 'var(--ink-primary)' }}
                            >
                              Domain {dom.domain}
                            </span>
                            <span className="baseline-chip tabular-nums">
                              aa {dom.start}-{dom.end}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                            {dom.length} res
                          </span>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                          <div style={{ color: 'var(--ink-secondary)' }}>
                            Mean pLDDT:{' '}
                            <span className="font-semibold tabular-nums" style={{ color: 'var(--ink-primary)' }}>
                              {dom.meanPlddt.toFixed(1)}
                            </span>
                          </div>
                          <div style={{ color: 'var(--ink-secondary)' }}>
                            Intra-PAE:{' '}
                            <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-cobalt)' }}>
                              {dom.meanIntraPae.toFixed(1)} A
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="rounded-xl border p-4 font-mono text-xs leading-relaxed"
                  style={{
                    borderColor: 'var(--hairline)',
                    background: 'var(--surface-glass-pill)',
                    color: 'var(--ink-secondary)',
                  }}
                >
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
      <LiquidGlassCard padding="md">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium tracking-[-0.015em]" style={{ color: 'var(--ink-primary)' }}>
                Per-Residue pLDDT Confidence Track
              </h2>
              <p className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                Click any residue position along the sequence to highlight its exact 3D coordinates above.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0055ff]" />
                &gt;90 Very High
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                70-90 Confident
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                50-70 Low
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                &lt;50 Disordered
              </span>
            </div>
          </div>

          {result && result.perResiduePlddt.length > 0 ? (
            <PlddtTrackChart
              values={result.perResiduePlddt}
              domains={result.domains}
              selectedResidue={selectedResidue ?? undefined}
              onSelectResidue={(res: number) => {
                soundEngine.playTick(740, 0.02);
                setSelectedResidue(res);
              }}
            />
          ) : (
            <div
              className="flex h-32 items-center justify-center rounded-xl border font-mono text-xs"
              style={{
                borderColor: 'var(--hairline)',
                background: 'var(--surface-glass-pill)',
                color: 'var(--ink-secondary)',
              }}
            >
              {loading ? 'Extracting per-residue pLDDT profile...' : 'No pLDDT track available.'}
            </div>
          )}
        </div>
      </LiquidGlassCard>
    </div>
  );
}

export default AlphaFold2Module;
