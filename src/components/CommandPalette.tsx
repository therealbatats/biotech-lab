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
        subtitle: 'Toggle Apple Liquid Glass surface polarity',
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
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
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

      {/* Instant Liquid Glass Palette Shell */}
      <div className="relative z-10 w-full max-w-[620px] liquid-glass-shell">
        <div className="liquid-glass-chrome rounded-[21px] overflow-hidden flex flex-col max-h-[72vh]">
          {/* Search Input Bar */}
          <div className="flex items-center gap-3 px-4 h-[54px] border-b border-[var(--hairline)]">
            <MagnifyingGlass
              size={18}
              weight="light"
              className="text-[var(--accent-cobalt)] shrink-0"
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
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X size={14} weight="regular" />
              </button>
            )}
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[5px] border border-[var(--hairline-strong)] text-[var(--ink-muted)]">
              ESC
            </kbd>
          </div>

          {/* Results List */}
          <div className="overflow-y-auto p-2.5 space-y-3">
            {groupedSections.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  No matching modules, proteins, compounds, or actions for "{query}".
                </p>
              </div>
            ) : (
              groupedSections.map((section) => (
                <div key={section.category}>
                  <div className="px-2.5 pb-1.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      {section.category}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
                      {section.entries.length}
                    </span>
                  </div>

                  <div className="space-y-0.5">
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
                            'w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[12px] text-left cursor-pointer border',
                            isSelected
                              ? 'bg-[var(--accent-cobalt-soft)] border-[var(--accent-cobalt)]/40 text-[var(--ink-primary)]'
                              : 'bg-transparent border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={clsx(
                                'w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 border',
                                isSelected
                                  ? 'border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt)] text-white'
                                  : 'border-[var(--hairline)] bg-[var(--surface-glass-outer)] text-[var(--ink-secondary)]'
                              )}
                            >
                              {item.icon}
                            </span>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-medium tracking-[-0.015em] text-[var(--ink-primary)] truncate">
                                  {item.title}
                                </span>
                                {item.active && (
                                  <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded-[4px] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]">
                                    CURRENT
                                  </span>
                                )}
                              </div>
                              <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.badge && (
                              <span className="baseline-chip text-[10px] py-[2px] px-[6px]">
                                {item.badge}
                              </span>
                            )}
                            {isSelected && (
                              <ArrowRight
                                size={13}
                                weight="regular"
                                className="text-[var(--accent-cobalt)]"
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
          <div className="px-4 py-2.5 border-t border-[var(--hairline)] bg-[var(--surface-glass-outer)] flex items-center justify-between text-[11px] font-mono text-[var(--ink-muted)]">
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
