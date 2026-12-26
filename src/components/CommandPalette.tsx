import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MagnifyingGlass,
  Dna,
  Flask,
  Sun,
  Moon,
  PlugsConnected,
  SpeakerHigh,
  SpeakerSlash,
  ArrowRight,
  X,
} from '@phosphor-icons/react';
import { clsx } from 'clsx';
import { soundEngine } from '../lib/sound';
import type { ModuleId } from '../lib/types';
import { LAB_MODULES } from './NavigationDock';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  activeModule: ModuleId;
  darkTheme: boolean;
  onSelectModule: (moduleId: ModuleId) => void;
  onSelectProtein: (gene: string, accession: string) => void;
  onSelectCompound: (name: string) => void;
  onToggleTheme: () => void;
  onOpenConnections: () => void;
}

interface QuickProtein {
  gene: string;
  accession: string;
  name: string;
  length: string;
}

interface QuickCompound {
  name: string;
  target: string;
  tag: string;
}

const QUICK_PROTEINS: QuickProtein[] = [
  { gene: 'TP53', accession: 'P04637', name: 'Cellular tumor antigen p53', length: '393 aa' },
  { gene: 'EGFR', accession: 'P00533', name: 'Epidermal growth factor receptor', length: '1210 aa' },
  { gene: 'HBB', accession: 'P68871', name: 'Hemoglobin subunit beta', length: '147 aa' },
  { gene: 'BRCA1', accession: 'P38398', name: 'Breast cancer type 1 susceptibility', length: '1863 aa' },
  { gene: 'INS', accession: 'P01308', name: 'Insulin preproprotein', length: '110 aa' },
];

const QUICK_COMPOUNDS: QuickCompound[] = [
  { name: 'Osimertinib', target: 'EGFR T790M covalent kinase inhibitor', tag: 'PubChem / TxGemma' },
  { name: 'Imatinib', target: 'BCR-ABL / c-KIT tyrosine kinase inhibitor', tag: 'PubChem / TxGemma' },
  { name: 'Sotorasib', target: 'KRAS G12C selective covalent inhibitor', tag: 'PubChem / TxGemma' },
];

type PaletteCategory = 'Modules' | 'Quick Proteins' | 'Small Molecules' | 'Workspace Actions';

interface PaletteItem {
  id: string;
  category: PaletteCategory;
  title: string;
  subtitle: string;
  badge?: string;
  searchText: string;
  icon: React.ReactNode;
  active?: boolean;
  onExecute: () => void;
}

const CATEGORY_ORDER: PaletteCategory[] = [
  'Modules',
  'Quick Proteins',
  'Small Molecules',
  'Workspace Actions',
];

export function CommandPalette({
  open,
  onClose,
  activeModule,
  darkTheme,
  onSelectModule,
  onSelectProtein,
  onSelectCompound,
  onToggleTheme,
  onOpenConnections,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [sfxEnabled, setSfxEnabled] = useState(() => soundEngine.isEnabled());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setSfxEnabled(soundEngine.isEnabled());
      // Synchronous microtask focus for zero-latency launcher feel
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const moduleItems: PaletteItem[] = LAB_MODULES.map((mod) => {
      const Icon = mod.icon;
      return {
        id: `mod-${mod.id}`,
        category: 'Modules',
        title: mod.label,
        subtitle: mod.subtitle,
        badge: mod.index,
        active: activeModule === mod.id,
        searchText: `${mod.index} ${mod.label} ${mod.subtitle} ${mod.keywords.join(' ')}`.toLowerCase(),
        icon: <Icon size={16} weight="light" />,
        onExecute: () => onSelectModule(mod.id),
      };
    });

    const proteinItems: PaletteItem[] = QUICK_PROTEINS.map((p) => ({
      id: `protein-${p.accession}`,
      category: 'Quick Proteins',
      title: `${p.gene} (${p.accession})`,
      subtitle: p.name,
      badge: p.length,
      searchText: `protein structure uniprot alphafold ${p.gene} ${p.accession} ${p.name}`.toLowerCase(),
      icon: <Dna size={16} weight="light" />,
      onExecute: () => onSelectProtein(p.gene, p.accession),
    }));

    const compoundItems: PaletteItem[] = QUICK_COMPOUNDS.map((c) => ({
      id: `compound-${c.name}`,
      category: 'Small Molecules',
      title: c.name,
      subtitle: c.target,
      badge: c.tag,
      searchText: `compound drug molecule ligand txgemma admet pubchem ${c.name} ${c.target}`.toLowerCase(),
      icon: <Flask size={16} weight="light" />,
      onExecute: () => onSelectCompound(c.name),
    }));

    const actionItems: PaletteItem[] = [
      {
        id: 'action-theme',
        category: 'Workspace Actions',
        title: darkTheme ? 'Switch to Light Frost Theme' : 'Switch to Obsidian Dark Theme',
        subtitle: 'Toggle Liquid Glass surface polarity',
        badge: darkTheme ? 'Light' : 'Dark',
        searchText: 'theme dark light frost obsidian appearance mode toggle'.toLowerCase(),
        icon: darkTheme ? <Sun size={16} weight="light" /> : <Moon size={16} weight="light" />,
        onExecute: () => onToggleTheme(),
      },
      {
        id: 'action-connections',
        category: 'Workspace Actions',
        title: 'Open Connections & API Vault',
        subtitle: 'Configure Open Bio APIs, AlphaGenome, Gemini, HF, and GCP',
        badge: 'Hub',
        searchText: 'connections api keys vault credentials settings alphagenome gemini hf gcp ollama'.toLowerCase(),
        icon: <PlugsConnected size={16} weight="light" />,
        onExecute: () => onOpenConnections(),
      },
      {
        id: 'action-sfx',
        category: 'Workspace Actions',
        title: sfxEnabled ? 'Mute Tactile Audio SFX' : 'Enable Tactile Audio SFX',
        subtitle: 'Web Audio mechanical click feedback',
        badge: sfxEnabled ? 'On' : 'Off',
        searchText: 'audio sound sfx mute click feedback volume'.toLowerCase(),
        icon: sfxEnabled ? <SpeakerSlash size={16} weight="light" /> : <SpeakerHigh size={16} weight="light" />,
        onExecute: () => {
          const next = soundEngine.toggle();
          setSfxEnabled(next);
        },
      },
    ];

    return [...moduleItems, ...proteinItems, ...compoundItems, ...actionItems];
  }, [
    activeModule,
    darkTheme,
    sfxEnabled,
    onSelectModule,
    onSelectProtein,
    onSelectCompound,
    onToggleTheme,
    onOpenConnections,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems.filter((item) => tokens.every((t) => item.searchText.includes(t)));
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, open]);

  // Zero open/close animation per Emil Kowalski's high-frequency launcher rule
  if (!open) return null;

  const executeItem = (item: PaletteItem) => {
    soundEngine.playTick(680, 0.022);
    onClose();
    item.onExecute();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0
          ? (prev - 1 + filteredItems.length) % filteredItems.length
          : 0
      );
      return;
    }
    if (e.key === 'Enter' && filteredItems[selectedIndex]) {
      e.preventDefault();
      executeItem(filteredItems[selectedIndex]);
    }
  };

  // Group filtered items while preserving global flat index for keyboard nav
  const groupedSections: Array<{
    category: PaletteCategory;
    entries: Array<{ item: PaletteItem; flatIndex: number }>;
  }> = [];

  let cursor = 0;
  for (const category of CATEGORY_ORDER) {
    const matching = filteredItems.filter((it) => it.category === category);
    if (matching.length > 0) {
      groupedSections.push({
        category,
        entries: matching.map((item) => ({ item, flatIndex: cursor++ })),
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onKeyDown={handleKeyDown}
    >
      {/* Instant Scrim (No animation) */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[4px]"
      />

      {/* Instant Machined Liquid Glass Shell (14px outer -> 10px refractive inner core) */}
      <div className="liquid-glass-shell relative z-10 w-full max-w-[620px]">
        <div className="liquid-glass-core apple-liquid-glass flex max-h-[72vh] flex-col overflow-hidden">
          {/* Architectural '+' Registration Crosshairs */}
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-1.5 left-2 z-20 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-1.5 right-2 z-20 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
          >
            +
          </span>

          {/* Search Input Bar */}
          <div className="relative z-10 flex h-[54px] shrink-0 items-center gap-3 border-b border-[var(--hairline)] px-4">
            <MagnifyingGlass
              size={18}
              weight="light"
              className="shrink-0 text-[var(--accent-cobalt)]"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to module, load TP53 / EGFR / Osimertinib, or run action..."
              aria-label="Search lab commands"
              className="flex-1 bg-transparent text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTick();
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="glass-btn h-6 w-6 p-0! text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X size={13} weight="regular" />
              </button>
            )}
            <kbd className="baseline-chip px-1.5 py-0.5 text-[10px]">
              ESC
            </kbd>
          </div>

          {/* Results List */}
          <div className="relative z-10 space-y-3 overflow-y-auto p-2.5">
            {groupedSections.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  No matching modules, proteins, compounds, or actions for "{query}".
                </p>
              </div>
            ) : (
              groupedSections.map((section) => (
                <div key={section.category}>
                  <div className="flex items-center justify-between px-2.5 pb-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      {section.category}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
                      {section.entries.length}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {section.entries.map(({ item, flatIndex }) => {
                      const isSelected = flatIndex === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          ref={(el) => {
                            itemRefs.current[flatIndex] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => executeItem(item)}
                          className={clsx(
                            'flex w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-2.5 py-2 text-left transition-colors',
                            isSelected
                              ? 'border-[var(--accent-cobalt)]/45 bg-[var(--accent-cobalt-soft)] text-[var(--ink-primary)]'
                              : 'border-transparent bg-transparent text-[var(--ink-secondary)] hover:border-[var(--hairline)] hover:bg-[var(--surface-glass-outer)] hover:text-[var(--ink-primary)]'
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={clsx(
                                'flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border',
                                isSelected
                                  ? 'border-[var(--accent-cobalt)]/50 bg-[var(--accent-cobalt)] text-white'
                                  : 'border-[var(--hairline)] bg-[var(--surface-glass-outer)] text-[var(--ink-secondary)]'
                              )}
                            >
                              {item.icon}
                            </span>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                                  {item.title}
                                </span>
                                {item.active && (
                                  <span className="baseline-chip border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] px-1.5 py-0.5 text-[9.5px] text-[var(--accent-cobalt)] [.dark_&]:text-sky-300">
                                    CURRENT
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11.5px] text-[var(--ink-muted)]">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {item.badge && (
                              <span className="baseline-chip px-[6px] py-[2px] text-[10px]">
                                {item.badge}
                              </span>
                            )}
                            {isSelected && (
                              <ArrowRight
                                size={13}
                                weight="regular"
                                className="text-[var(--accent-cobalt)] [.dark_&]:text-sky-300"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Bottom Keyboard Hint Footer */}
          <div className="relative z-10 flex shrink-0 items-center justify-between border-t border-[var(--hairline)] bg-[var(--surface-glass-outer)] px-4 py-2.5 font-mono text-[11px] text-[var(--ink-muted)]">
            <div className="flex items-center gap-3">
              <span>UP/DOWN Navigate</span>
              <span>ENTER Select</span>
              <span>ESC Close</span>
            </div>
            <span className="tabular-nums">{filteredItems.length} commands</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
