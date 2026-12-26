import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as $3Dmol from '3dmol';
import {
  Camera,
  ArrowCounterClockwise,
  Play,
  Pause,
  WarningCircle,
  Cube,
} from '@phosphor-icons/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';

export type MolColorMode = 'plddt' | 'alphamissense' | 'spectrum' | 'chain' | 'ss';
export type MolRepresentation = 'cartoon' | 'stick' | 'surface' | 'sphere';

export interface Mol3DViewerProps {
  data: string;
  format?: 'pdb' | 'cif' | 'sdf';
  colorMode?: MolColorMode;
  representation?: MolRepresentation;
  residueScores?: Record<number, number>;
  highlightResidue?: number | null;
  spinning?: boolean;
  height?: number | string;
  className?: string;
  onResidueClick?: (resi: number, resn: string, chain: string) => void;
  darkTheme?: boolean;
  showLegend?: boolean;
}

const CHAIN_PALETTE = [
  '#0055ff',
  '#14b8a6',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
  '#84cc16',
  '#f97316',
];

function plddtToHex(score: number): string {
  if (score > 90) return '#0053D6';
  if (score >= 70) return '#65CBF3';
  if (score >= 50) return '#FFDB13';
  return '#FF7D45';
}

function alphaMissenseToHex(score: number | undefined): string {
  if (score === undefined || Number.isNaN(score)) return '#64748b';
  if (score < 0.34) return '#3b82f6';
  if (score < 0.564) return '#94a3b8';
  if (score >= 0.78) return '#ef4444';
  return '#f97316';
}

function secondaryStructureToHex(ss: string | undefined): string {
  if (ss === 'h') return '#0055ff';
  if (ss === 's') return '#06b6d4';
  return '#94a3b8';
}

function chainToHex(chain: string | undefined): string {
  if (!chain) return CHAIN_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < chain.length; i++) {
    hash = (hash * 31 + chain.charCodeAt(i)) >>> 0;
  }
  return CHAIN_PALETTE[hash % CHAIN_PALETTE.length];
}

const REP_OPTIONS: Array<{ id: MolRepresentation; label: string }> = [
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'stick', label: 'Stick' },
  { id: 'surface', label: 'Surface' },
  { id: 'sphere', label: 'Sphere' },
];

const COLOR_OPTIONS: Array<{ id: MolColorMode; label: string }> = [
  { id: 'plddt', label: 'pLDDT' },
  { id: 'alphamissense', label: 'AM' },
  { id: 'spectrum', label: 'Spec' },
  { id: 'chain', label: 'Chain' },
  { id: 'ss', label: 'SS' },
];

export function Mol3DViewer({
  data,
  format = 'pdb',
  colorMode = 'plddt',
  representation,
  residueScores,
  highlightResidue = null,
  spinning = false,
  height = 460,
  className,
  onResidueClick,
  darkTheme = true,
  showLegend = true,
}: Mol3DViewerProps) {
  const defaultRep: MolRepresentation =
    representation ?? (format === 'sdf' ? 'stick' : 'cartoon');

  const [activeRep, setActiveRep] = useState<MolRepresentation>(defaultRep);
  const [activeColor, setActiveColor] = useState<MolColorMode>(colorMode);
  const [isSpinning, setIsSpinning] = useState<boolean>(spinning);
  const [selectedAtomInfo, setSelectedAtomInfo] = useState<{
    resi: number;
    resn: string;
    chain: string;
    metricLabel: string;
  } | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [snapshotFlash, setSnapshotFlash] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<$3Dmol.GLViewer | null>(null);
  const onResidueClickRef = useRef(onResidueClick);
  const isNormalizedBRef = useRef<boolean>(false);
  const prevHighlightRef = useRef<number | null>(null);

  useEffect(() => {
    onResidueClickRef.current = onResidueClick;
  }, [onResidueClick]);

  useEffect(() => {
    if (representation) {
      setActiveRep(representation);
    } else if (format === 'sdf') {
      setActiveRep('stick');
    }
  }, [representation, format]);

  useEffect(() => {
    setActiveColor(colorMode);
  }, [colorMode]);

  useEffect(() => {
    setIsSpinning(spinning);
  }, [spinning]);

  const resolveAtomColor = useCallback(
    (atom: $3Dmol.AtomSpec): string => {
      if (activeColor === 'plddt') {
        const rawB = typeof atom.b === 'number' ? atom.b : 70;
        const score = isNormalizedBRef.current ? rawB * 100 : rawB;
        return plddtToHex(score);
      }
      if (activeColor === 'alphamissense') {
        const resi = atom.resi;
        const am =
          typeof resi === 'number' && residueScores ? residueScores[resi] : undefined;
        return alphaMissenseToHex(am);
      }
      if (activeColor === 'chain') {
        return chainToHex(atom.chain);
      }
      if (activeColor === 'ss') {
        return secondaryStructureToHex(atom.ss);
      }
      return '#65CBF3';
    },
    [activeColor, residueScores]
  );

  // Initialize WebGL viewer once and attach ResizeObserver + cleanup
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    let viewer: $3Dmol.GLViewer | null = null;
    try {
      viewer = $3Dmol.createViewer(el, {
        backgroundColor: darkTheme ? '#05070c' : '#edf1f7',
        antialias: true,
        cartoonQuality: 8,
      });
      viewerRef.current = viewer;
      setViewerError(null);
    } catch (err) {
      setViewerError(
        err instanceof Error ? err.message : 'Unable to initialize WebGL 3Dmol canvas.'
      );
      return;
    }

    const ro = new ResizeObserver(() => {
      if (viewerRef.current) {
        try {
          viewerRef.current.resize();
          viewerRef.current.render();
        } catch {
          // Ignore transient resize errors while hidden
        }
      }
    });

    if (wrapperRef.current) {
      ro.observe(wrapperRef.current);
    }

    return () => {
      ro.disconnect();
      if (viewerRef.current) {
        try {
          viewerRef.current.spin(false);
          viewerRef.current.clear();
        } catch {
          // Ignore cleanup errors on already-disposed context
        }
        viewerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync stage background color on theme changes
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      viewer.setBackgroundColor(darkTheme ? '#05070c' : '#edf1f7', 1);
      viewer.render();
    } catch {
      // Ignore background errors
    }
  }, [darkTheme]);

  // Load model coordinates when data or format changes
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    try {
      viewer.removeAllLabels();
      viewer.removeAllShapes();
      viewer.removeAllSurfaces();
      viewer.removeAllModels();

      if (!data || !data.trim()) {
        viewer.render();
        return;
      }

      const model = viewer.addModel(data, format);
      const atoms = model.selectedAtoms({});
      let maxB = 0;
      for (let i = 0; i < atoms.length; i++) {
        const b = atoms[i].b ?? 0;
        if (b > maxB) maxB = b;
      }
      isNormalizedBRef.current = maxB > 0 && maxB <= 1.05;

      viewer.zoomTo();
      viewer.render();
      setViewerError(null);
    } catch (err) {
      setViewerError(
        err instanceof Error ? err.message : 'Failed to parse molecular structure data.'
      );
    }
  }, [data, format]);

  // Apply style, coloring, surface overlay, and clickable handlers
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !data || !data.trim()) return;

    try {
      viewer.removeAllSurfaces();

      const useSpectrum = activeColor === 'spectrum';
      const isSmallMol = format === 'sdf';

      const colorSpec = useSpectrum
        ? { color: 'spectrum' }
        : { colorfunc: resolveAtomColor };

      // Clear previous styles
      viewer.setStyle({}, {});

      if (isSmallMol) {
        if (activeRep === 'sphere') {
          viewer.setStyle({}, { sphere: { scale: 0.85, colorscheme: 'Jmol' } });
        } else {
          viewer.setStyle(
            {},
            {
              stick: { radius: 0.16, colorscheme: 'Jmol' },
              sphere: { scale: 0.24, colorscheme: 'Jmol' },
            }
          );
        }
      } else if (activeRep === 'cartoon') {
        viewer.setStyle({}, { cartoon: { ...colorSpec, thickness: 0.42 } });
        // Always show heteroatoms / ligands as crisp sticks
        viewer.addStyle(
          { hetflag: true },
          { stick: { radius: 0.18, colorscheme: 'Jmol' } }
        );
      } else if (activeRep === 'stick') {
        viewer.setStyle({}, { stick: { radius: 0.18, ...colorSpec } });
      } else if (activeRep === 'sphere') {
        viewer.setStyle({}, { sphere: { scale: 0.88, ...colorSpec } });
      } else if (activeRep === 'surface') {
        viewer.setStyle(
          {},
          { cartoon: { ...colorSpec, thickness: 0.34, opacity: 0.9 } }
        );
        viewer.addStyle(
          { hetflag: true },
          { stick: { radius: 0.18, colorscheme: 'Jmol' } }
        );

        // Assign per-atom surfaceColor so VDW surface reflects pLDDT / AM / Chain / SS accurately
        const atoms = viewer.selectedAtoms({});
        const total = Math.max(1, atoms.length);
        for (let i = 0; i < atoms.length; i++) {
          const atom = atoms[i];
          if (useSpectrum) {
            const hue = Math.round((1 - i / total) * 240);
            atom.surfaceColor = `hsl(${hue}, 82%, 56%)`;
          } else {
            atom.surfaceColor = resolveAtomColor(atom);
          }
        }
        viewer.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.78 }, {});
      }

      // Clickable atoms for residue inspection
      viewer.setClickable({}, true, (atom: $3Dmol.AtomSpec) => {
        if (typeof atom.resi !== 'number') return;
        const resn = atom.resn || 'RES';
        const chain = atom.chain || 'A';
        soundEngine.playTick(700, 0.02);

        let metricLabel = '';
        if (activeColor === 'alphamissense' && residueScores && atom.resi in residueScores) {
          metricLabel = `AM ${residueScores[atom.resi].toFixed(3)}`;
        } else if (typeof atom.b === 'number') {
          const score = isNormalizedBRef.current ? atom.b * 100 : atom.b;
          metricLabel = `pLDDT ${score.toFixed(1)}`;
        }

        setSelectedAtomInfo({
          resi: atom.resi,
          resn,
          chain,
          metricLabel,
        });
        onResidueClickRef.current?.(atom.resi, resn, chain);
      });

      viewer.render();
    } catch {
      // Ignore transient style errors
    }
  }, [data, format, activeRep, activeColor, residueScores, resolveAtomColor]);

  // Residue highlight halo sphere + floating label
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !data || !data.trim()) return;

    try {
      // Restore base style on previously highlighted residue without recomputing surfaces
      const prevRes = prevHighlightRef.current;
      if (prevRes !== null && prevRes !== highlightResidue && format !== 'sdf') {
        const useSpectrum = activeColor === 'spectrum';
        const colorSpec = useSpectrum
          ? { color: 'spectrum' }
          : { colorfunc: resolveAtomColor };
        if (activeRep === 'cartoon') {
          viewer.setStyle({ resi: prevRes }, { cartoon: { ...colorSpec, thickness: 0.42 } });
        } else if (activeRep === 'stick') {
          viewer.setStyle({ resi: prevRes }, { stick: { radius: 0.18, ...colorSpec } });
        } else if (activeRep === 'sphere') {
          viewer.setStyle({ resi: prevRes }, { sphere: { scale: 0.88, ...colorSpec } });
        } else if (activeRep === 'surface') {
          viewer.setStyle(
            { resi: prevRes },
            { cartoon: { ...colorSpec, thickness: 0.34, opacity: 0.9 } }
          );
        }
      }

      viewer.removeAllShapes();
      viewer.removeAllLabels();

      if (highlightResidue === null || highlightResidue === undefined) {
        prevHighlightRef.current = null;
        viewer.render();
        return;
      }

      prevHighlightRef.current = highlightResidue;

      const caAtoms = viewer.selectedAtoms({ resi: highlightResidue, atom: 'CA' });
      const resAtoms =
        caAtoms.length > 0 ? caAtoms : viewer.selectedAtoms({ resi: highlightResidue });

      if (resAtoms.length > 0) {
        const anchor = resAtoms[0];
        const x = anchor.x ?? 0;
        const y = anchor.y ?? 0;
        const z = anchor.z ?? 0;

        viewer.addStyle(
          { resi: highlightResidue },
          {
            stick: { radius: 0.28, color: '#0055ff' },
            sphere: { scale: 0.36, color: '#0055ff' },
          }
        );

        viewer.addSphere({
          center: { x, y, z },
          radius: 2.0,
          color: '#0055ff',
          opacity: 0.32,
        });

        const resn = anchor.resn || 'RES';
        const chain = anchor.chain || 'A';
        let metricSuffix = '';
        if (residueScores && highlightResidue in residueScores) {
          metricSuffix = ` | AM ${residueScores[highlightResidue].toFixed(2)}`;
        } else if (typeof anchor.b === 'number') {
          const score = isNormalizedBRef.current ? anchor.b * 100 : anchor.b;
          metricSuffix = ` | pLDDT ${score.toFixed(1)}`;
        }

        viewer.addLabel(`${resn} ${highlightResidue} (${chain})${metricSuffix}`, {
          position: { x, y, z },
          font: 'Geist Mono Variable, ui-monospace, monospace',
          fontSize: 11,
          fontColor: '#ffffff',
          backgroundColor: '#0055ff',
          backgroundOpacity: 0.9,
          showBackground: true,
          borderThickness: 0,
          inFront: true,
        });

        setSelectedAtomInfo({
          resi: highlightResidue,
          resn,
          chain,
          metricLabel: metricSuffix.replace(' | ', ''),
        });
      }

      viewer.render();
    } catch {
      // Ignore highlight errors
    }
  }, [highlightResidue, data, format, residueScores, activeRep, activeColor, resolveAtomColor]);

  // Continuous spin control
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      if (isSpinning) {
        viewer.spin('y', 0.45);
      } else {
        viewer.spin(false);
      }
    } catch {
      // Ignore spin errors
    }
  }, [isSpinning]);

  const handleResetZoom = () => {
    soundEngine.playTick(560, 0.022);
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.zoomTo();
    viewer.render();
  };

  const handleSnapshot = () => {
    soundEngine.playTick(760, 0.03);
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      viewer.render();
      const uri = viewer.pngURI();
      const link = document.createElement('a');
      link.href = uri;
      link.download = `biotech-lab-structure-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setSnapshotFlash(true);
      window.setTimeout(() => setSnapshotFlash(false), 320);
    } catch {
      // Ignore export errors
    }
  };

  const stageHeightStyle = typeof height === 'number' ? `${height}px` : height;
  const hasData = Boolean(data && data.trim().length > 0);

  return (
    <div
      ref={wrapperRef}
      style={{ height: stageHeightStyle }}
      className={twMerge(
        clsx(
          'relative w-full rounded-[10px] overflow-hidden border border-[var(--hairline)] select-none',
          darkTheme ? 'bg-[#05070c]' : 'bg-[#edf1f7]',
          className
        )
      )}
    >
      {/* Dedicated WebGL Mount Container (No React children inside) */}
      <div
        ref={stageRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive 3D molecular structure viewer"
      />

      {/* Camera Snapshot Flash Feedback */}
      {snapshotFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 bg-white/25"
        />
      )}

      {/* Top-Left Legend & Active Residue Readout */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2">
        {/* Color Legend Pill */}
        {showLegend && format !== 'sdf' && (activeColor === 'plddt' || activeColor === 'alphamissense') && (
          <div className="pointer-events-auto liquid-glass-pill rounded-full px-3 py-1.5 flex items-center gap-2.5 text-[10.5px] font-mono">
            {activeColor === 'plddt' ? (
              <>
                <span className="text-[var(--ink-muted)] uppercase">pLDDT</span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#0053D6]" />
                  &gt;90
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#65CBF3]" />
                  70-90
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#FFDB13]" />
                  50-70
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#FF7D45]" />
                  &lt;50
                </span>
              </>
            ) : (
              <>
                <span className="text-[var(--ink-muted)] uppercase">AM Score</span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#3b82f6]" />
                  &lt;0.34
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#94a3b8]" />
                  0.34-0.56
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#f97316]" />
                  &gt;=0.56
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--ink-primary)]">
                  <span className="w-2 h-2 rounded-full bg-[#ef4444]" />
                  &gt;=0.78
                </span>
              </>
            )}
          </div>
        )}

        {/* Selected Residue Pill */}
        {selectedAtomInfo && (
          <div className="pointer-events-auto liquid-glass-pill rounded-full px-3 py-1.5 flex items-center gap-2 font-mono text-[11px] text-[var(--ink-primary)] ml-auto">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-cobalt)]" />
            <span>
              {selectedAtomInfo.resn} {selectedAtomInfo.resi}
            </span>
            <span className="text-[var(--ink-muted)]">Chain {selectedAtomInfo.chain}</span>
            {selectedAtomInfo.metricLabel && (
              <span className="text-[var(--accent-cobalt)]">{selectedAtomInfo.metricLabel}</span>
            )}
          </div>
        )}
      </div>

      {/* Empty State or WebGL Error Overlay */}
      {(!hasData || viewerError) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-[var(--surface-glass-core)]/80 backdrop-blur-sm">
          {viewerError ? (
            <>
              <WarningCircle size={28} weight="light" className="text-amber-500 mb-2" />
              <p className="text-[13px] font-medium text-[var(--ink-primary)]">
                WebGL Molecular Stage Unavailable
              </p>
              <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)] max-w-[340px]">
                {viewerError}
              </p>
            </>
          ) : (
            <>
              <Cube size={28} weight="light" className="text-[var(--ink-muted)] mb-2" />
              <p className="text-[13px] font-medium text-[var(--ink-primary)]">
                Awaiting 3D Structure Coordinates
              </p>
              <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)]">
                Load a UniProt accession, RCSB PDB ID, or SDF conformer to inspect in WebGL.
              </p>
            </>
          )}
        </div>
      )}

      {/* Top-Right Floating Camera & Spin Micro-Actions (Strictly Anchored Top-Right) */}
      <div className="pointer-events-none absolute top-3 right-3 z-20">
        <div
          className={clsx(
            'pointer-events-auto rounded-full p-1 flex items-center gap-1 border backdrop-blur-2xl',
            darkTheme
              ? 'border-white/25 bg-[#12151e]/80 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
              : 'liquid-glass-chrome'
          )}
        >
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick();
              setIsSpinning((prev) => !prev);
            }}
            title={isSpinning ? 'Pause rotation' : 'Spin structure'}
            aria-label={isSpinning ? 'Pause rotation' : 'Spin structure'}
            className={clsx(
              'w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer active:scale-[0.95]',
              isSpinning
                ? 'bg-[var(--accent-cobalt)] text-white'
                : darkTheme
                ? 'text-white/75 hover:text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            {isSpinning ? <Pause size={12} weight="regular" /> : <Play size={12} weight="regular" />}
          </button>

          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset camera zoom"
            aria-label="Reset camera zoom"
            className={clsx(
              'w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer active:scale-[0.95]',
              darkTheme
                ? 'text-white/75 hover:text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            <ArrowCounterClockwise size={12} weight="regular" />
          </button>

          <button
            type="button"
            onClick={handleSnapshot}
            title="Download PNG snapshot"
            aria-label="Download PNG snapshot"
            className={clsx(
              'w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer active:scale-[0.95]',
              darkTheme
                ? 'text-white/75 hover:text-[#60a5fa]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--accent-cobalt)]'
            )}
          >
            <Camera size={12} weight="regular" />
          </button>
        </div>
      </div>

      {/* Bottom Floating Liquid Glass HUD Toolbar (Compact, Zero Horizontal Scrollbar) */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex items-center justify-center">
        <div className="pointer-events-auto max-w-full liquid-glass-chrome rounded-full px-1.5 py-1 flex flex-wrap items-center justify-center gap-1">
          {/* Style Switcher (hide Cartoon for small-molecule SDF) */}
          <div className="flex items-center gap-0.5 pr-1 border-r border-[var(--hairline)] last:border-r-0 last:pr-0">
            {REP_OPTIONS.filter((opt) => (format === 'sdf' ? opt.id !== 'cartoon' : true)).map((opt) => {
              const active = activeRep === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playTick(600, 0.018);
                    setActiveRep(opt.id);
                  }}
                  className={clsx(
                    'px-2 py-0.5 rounded-full font-mono text-[10px] tracking-[-0.01em] whitespace-nowrap transition-colors cursor-pointer active:scale-[0.97]',
                    active
                      ? 'bg-[var(--accent-cobalt)] text-white'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Color Mode Switcher (Hidden for small-molecule SDFs which use Jmol element colors) */}
          {format !== 'sdf' && (
            <div className="flex items-center gap-0.5">
              {COLOR_OPTIONS.map((opt) => {
                const active = activeColor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playTick(640, 0.018);
                      setActiveColor(opt.id);
                    }}
                    className={clsx(
                      'px-1.5 py-0.5 rounded-full font-mono text-[10px] tracking-[-0.01em] whitespace-nowrap transition-colors cursor-pointer active:scale-[0.97]',
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--surface-canvas)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Mol3DViewer;
