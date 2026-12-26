import React, { useState } from 'react';
import {
  Atom,
  Dna,
  Cube,
  Flame,
  Waveform,
  IntersectThree,
  Flask,
  Books,
  SidebarSimple,
  CheckCircle,
  WarningCircle,
  PlugsConnected,
} from '@phosphor-icons/react';
import { motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ProvidersResponse } from '../lib/apiClient';
import { getAppEdition } from '../lib/edition';
import { soundEngine } from '../lib/sound';
import type { AppEdition, ModuleId } from '../lib/types';

export interface LabModuleMeta {
  id: ModuleId;
  index: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  keywords: string[];
  icon: React.ComponentType<{ size?: number; weight?: 'light' | 'regular'; className?: string }>;
}

export const LAB_MODULES: LabModuleMeta[] = [
  {
    id: 'overview',
    index: '00',
    label: 'Overview',
    shortLabel: 'Overview',
    subtitle: 'Command Center',
    keywords: ['home', 'dashboard', 'status', 'lab', 'overview'],
    icon: Atom,
  },
  {
    id: 'alphafold2',
    index: '01',
    label: 'AlphaFold 2',
    shortLabel: 'AF2',
    subtitle: 'AFDB 3D + PAE',
    keywords: ['af2', 'afdb', 'pdb', 'structure', 'plddt', 'pae', 'protein', 'folding'],
    icon: Dna,
  },
  {
    id: 'alphafold3',
    index: '02',
    label: 'AlphaFold 3',
    shortLabel: 'AF3',
    subtitle: 'Complex Studio',
    keywords: ['af3', 'complex', 'ligand', 'dna', 'rna', 'ptm', 'cif', 'rcsb', 'gpu'],
    icon: Cube,
  },
  {
    id: 'alphamissense',
    index: '03',
    label: 'AlphaMissense',
    shortLabel: 'AM',
    subtitle: 'Pathogenicity',
    keywords: ['missense', 'mutation', 'variant', 'saturation', 'hotspot', 'heatmap'],
    icon: Flame,
  },
  {
    id: 'alphagenome',
    index: '04',
    label: 'AlphaGenome',
    shortLabel: 'AG',
    subtitle: '1Mb Regulatory',
    keywords: ['genome', 'dna', 'splice', 'rna-seq', 'atac', 'dnase', 'avi', 'ensembl'],
    icon: Waveform,
  },
  {
    id: 'alphaproteo',
    index: '05',
    label: 'AlphaProteo',
    shortLabel: 'Proteo',
    subtitle: 'Foldseek + PPI',
    keywords: ['foldseek', 'binder', 'design', 'string', 'network', '3di', 'homology'],
    icon: IntersectThree,
  },
  {
    id: 'txgemma',
    index: '06',
    label: 'TxGemma',
    shortLabel: 'TxGemma',
    subtitle: 'ADMET + Drugs',
    keywords: ['medgemma', 'gemini', 'compound', 'pubchem', 'chembl', 'opentargets', 'admet', 'smiles'],
    icon: Flask,
  },
  {
    id: 'deepvariant',
    index: '07',
    label: 'DeepVariant',
    shortLabel: 'DV + Lit',
    subtitle: 'VCF + Lit Hub',
    keywords: ['vcf', 'clinvar', 'variant', 'literature', 'papers', 'pubmed', 'europepmc', 'arxiv'],
    icon: Books,
  },
];

const EASE_EXPO = [0.19, 1, 0.22, 1] as const;

export interface NavigationDockProps {
  activeModule: ModuleId;
  onSelectModule: (moduleId: ModuleId) => void;
  providersStatus: ProvidersResponse | null;
  edition?: AppEdition;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onOpenConnections?: () => void;
  className?: string;
}

export function NavigationDock({
  activeModule,
  onSelectModule,
  providersStatus,
  edition,
  collapsed: controlledCollapsed,
  onToggleCollapsed,
  onOpenConnections,
  className,
}: NavigationDockProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const reducedMotion = useReducedMotion();

  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const resolvedEdition = edition ?? providersStatus?.edition ?? getAppEdition();
  const isPersonal = resolvedEdition === 'personal';

  const pythonInfo = providersStatus?.python;
  const packagesObj = pythonInfo?.packages ?? {};
  const packageKeys = Object.keys(packagesObj);
  const installedCount = packageKeys.filter((k) => packagesObj[k]).length;
  const pythonReady = Boolean(pythonInfo?.ok);

  const connectedCount =
    providersStatus?.providers.filter((p) => p.state === 'connected' || p.state === 'ready').length ?? 0;
  const totalProviders = providersStatus?.providers.length ?? 7;

  const handleToggleCollapse = () => {
    soundEngine.playTick(540, 0.02);
    if (onToggleCollapsed) {
      onToggleCollapsed();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const handleSelect = (moduleId: ModuleId) => {
    soundEngine.playTick(600, 0.022);
    onSelectModule(moduleId);
  };

  return (
    <aside
      aria-label="Lab Modules Navigation"
      className={twMerge(
        clsx(
          'shrink-0 select-none z-20',
          isCollapsed ? 'w-[72px]' : 'w-[72px] lg:w-[228px]',
          className
        )
      )}
    >
      <div className="sticky top-[70px] max-h-[calc(100vh-84px)] flex flex-col liquid-glass-chrome rounded-[24px] p-2 overflow-hidden">
        {/* Top Swiss index header & collapse button */}
        <div
          className={clsx(
            'flex items-center px-1.5 pt-0.5 pb-1.5 shrink-0',
            isCollapsed ? 'justify-center' : 'justify-center lg:justify-between'
          )}
        >
          <div className={clsx('items-center gap-2', isCollapsed ? 'hidden' : 'hidden lg:flex')}>
            <span className="font-mono text-[10px] tracking-[0.06em] uppercase text-[var(--ink-muted)]">
              MODULES / 00-07
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleCollapse}
            title={isCollapsed ? 'Expand navigation dock' : 'Collapse navigation dock'}
            aria-label={isCollapsed ? 'Expand navigation dock' : 'Collapse navigation dock'}
            className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-[20px] border border-[var(--hairline)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--hairline-strong)] active:scale-[0.96] transition-transform cursor-pointer"
          >
            <SidebarSimple size={15} weight="light" />
          </button>
        </div>

        <div className="baseline-dashed-rule mb-1.5 shrink-0" />

        {/* Module Navigation List */}
        <nav className="flex-1 min-h-0 overflow-y-auto space-y-0.5 pr-0.5">
          {LAB_MODULES.map((mod) => {
            const Icon = mod.icon;
            const isActive = activeModule === mod.id;

            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSelect(mod.id)}
                title={`${mod.index} ${mod.label} - ${mod.subtitle}`}
                aria-current={isActive ? 'page' : undefined}
                className={clsx(
                  'group relative w-full flex items-center rounded-[13px] transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]',
                  isCollapsed
                    ? 'justify-center p-2'
                    : 'justify-center lg:justify-start gap-2.5 px-2.5 py-2'
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="dock-active-pill"
                    transition={
                      reducedMotion
                        ? { duration: 0.01 }
                        : { duration: 0.36, ease: EASE_EXPO }
                    }
                    className="absolute inset-0 rounded-[14px] liquid-glass-pill border-[var(--hairline-strong)]"
                    style={{
                      boxShadow:
                        'inset 0 1px 0 var(--glass-specular-top), 0 6px 20px rgba(0, 85, 255, 0.10)',
                    }}
                  />
                )}

                {/* Left surgical cobalt indicator bar on active item */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="relative z-10 hidden lg:block w-[2.5px] h-5 rounded-full bg-[var(--accent-cobalt)] shrink-0"
                  />
                )}

                {/* Icon Container */}
                <span
                  className={clsx(
                    'relative z-10 w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 transition-colors',
                    isActive
                      ? 'text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                      : 'text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)] bg-transparent'
                  )}
                >
                  <Icon size={17} weight={isActive ? 'regular' : 'light'} />
                </span>

                {/* Text Stack (Hidden when collapsed or compact icon rail) */}
                <span
                  className={clsx(
                    'relative z-10 flex-1 min-w-0 text-left',
                    isCollapsed ? 'hidden' : 'hidden lg:flex lg:flex-col'
                  )}
                >
                  <span className="flex items-center justify-between gap-1.5">
                    <span
                      className={clsx(
                        'text-[13px] font-medium tracking-[-0.015em] truncate',
                        isActive
                          ? 'text-[var(--ink-primary)]'
                          : 'text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]'
                      )}
                    >
                      {mod.label}
                    </span>
                    <span
                      className={clsx(
                        'font-mono text-[10px] tabular-nums shrink-0',
                        isActive ? 'text-[var(--accent-cobalt)]' : 'text-[var(--ink-muted)]'
                      )}
                    >
                      {mod.index}
                    </span>
                  </span>
                  <span className="text-[11px] leading-tight text-[var(--ink-muted)] truncate mt-0.5">
                    {mod.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Status Footer Card */}
        <div className="pt-2 mt-1.5 shrink-0">
          <div className="baseline-dashed-rule mb-2" />

          {/* Expanded Footer Card */}
          <div
            className={clsx(
              'rounded-[15px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] px-2.5 py-2 relative',
              isCollapsed ? 'hidden' : 'hidden lg:block'
            )}
          >
            {/* 2x2 Swiss hairline corner crosshairs */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 left-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]"
            >
              +
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 right-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]"
            >
              +
            </span>

            <div className="flex items-center justify-between gap-2 pt-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">
                Edition
              </span>
              <span
                className={clsx(
                  'baseline-chip text-[10px] py-[3px] px-[6px]',
                  isPersonal
                    ? 'border-[var(--accent-cobalt)]/40 text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                    : 'text-[var(--ink-secondary)]'
                )}
              >
                {isPersonal ? 'Personal Live' : 'Public UI'}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                {pythonReady ? (
                  <CheckCircle size={13} weight="regular" className="text-emerald-500 shrink-0" />
                ) : (
                  <WarningCircle size={13} weight="light" className="text-[var(--ink-muted)] shrink-0" />
                )}
                <span className="truncate">Python SDK</span>
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[var(--ink-primary)]">
                {pythonReady
                  ? packageKeys.length > 0
                    ? `${installedCount}/${packageKeys.length} Ready`
                    : 'Ready'
                  : 'REST Mode'}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                <PlugsConnected size={13} weight="light" className="text-[var(--accent-cobalt)] shrink-0" />
                <span>Endpoints</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTick();
                  onOpenConnections?.();
                }}
                className="font-mono text-[10px] tabular-nums text-[var(--ink-primary)] hover:text-[var(--accent-cobalt)] transition-colors cursor-pointer"
              >
                {connectedCount}/{totalProviders} Live
              </button>
            </div>
          </div>

          {/* Compact Icon-Only Status Pill */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTick();
              onOpenConnections?.();
            }}
            title={`${isPersonal ? 'Personal Live' : 'Public Interface'} | Python SDK: ${
              pythonReady ? 'Ready' : 'REST Mode'
            } | ${connectedCount}/${totalProviders} Live`}
            className={clsx(
              'w-full flex flex-col items-center justify-center gap-1 rounded-[14px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] py-2.5 text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] active:scale-[0.98] cursor-pointer',
              isCollapsed ? 'flex' : 'flex lg:hidden'
            )}
          >
            <span
              className={clsx(
                'w-2 h-2 rounded-full',
                pythonReady ? 'bg-emerald-500' : 'bg-[var(--accent-cobalt)]'
              )}
            />
            <span className="font-mono text-[9px] tabular-nums">
              {connectedCount}/{totalProviders}
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}

export default NavigationDock;
