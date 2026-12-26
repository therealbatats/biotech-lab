import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CommandPalette } from './components/CommandPalette';
import { ConnectionsDrawer } from './components/ConnectionsDrawer';
import { NavigationDock } from './components/NavigationDock';
import { TitlebarGlass } from './components/TitlebarGlass';
import { fetchProvidersStatus, type ProvidersResponse } from './lib/apiClient';
import { getAppEdition } from './lib/edition';
import { soundEngine } from './lib/sound';
import type { ModuleId } from './lib/types';
import { AlphaFold2Module } from './modules/AlphaFold2Module';
import { AlphaFold3Module } from './modules/AlphaFold3Module';
import { AlphaGenomeModule } from './modules/AlphaGenomeModule';
import { AlphaMissenseModule } from './modules/AlphaMissenseModule';
import { AlphaProteoModule } from './modules/AlphaProteoModule';
import { DeepVariantModule } from './modules/DeepVariantModule';
import { OverviewModule } from './modules/OverviewModule';
import { TxGemmaModule } from './modules/TxGemmaModule';

const EASE_OUT_EXPO = [0.19, 1, 0.22, 1] as const;

export function App() {
  const prefersReducedMotion = useReducedMotion();

  // Root theme state: Obsidian Sapphire Liquid Glass (default) vs Light Frost Liquid Glass
  const [darkTheme, setDarkTheme] = useState<boolean>(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  // Providers & Connectors state
  const [providersStatus, setProvidersStatus] = useState<ProvidersResponse | null>(null);
  const [connectionsOpen, setConnectionsOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);

  // Cross-module handoff state
  const [af2Accession, setAf2Accession] = useState<string>('P04637');
  const [amAccession, setAmAccession] = useState<string>('P04637');
  const [foldseekPayload, setFoldseekPayload] = useState<{
    pdbText?: string;
    label?: string;
    tab?: 'binder' | 'foldseek' | 'string';
  }>({});
  const [txCompound, setTxCompound] = useState<string | undefined>(undefined);

  const edition = providersStatus?.edition ?? getAppEdition();
  const openApisEnabled = Boolean(providersStatus?.openApisEnabled);

  // Sync root <html> dark class for Obsidian / Light Frost CSS variables
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkTheme);
  }, [darkTheme]);

  // Fetch initial provider & local Python SDK status on mount
  useEffect(() => {
    let cancelled = false;
    fetchProvidersStatus()
      .then((status) => {
        if (!cancelled) {
          setProvidersStatus(status);
        }
      })
      .catch(() => {
        // Fallback already handled inside fetchProvidersStatus
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for instant zero-animation CommandPalette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        soundEngine.playTick(660, 0.02);
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Scroll to top when switching modules so each workbench opens cleanly
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeModule]);

  const handleToggleTheme = useCallback(() => {
    setDarkTheme((prev) => !prev);
  }, []);

  const handleSelectModule = useCallback((moduleId: ModuleId) => {
    if (moduleId === 'alphaproteo') {
      setFoldseekPayload((prev) => ({ ...prev, tab: undefined }));
    }
    setActiveModule(moduleId);
  }, []);

  const handleOpenConnections = useCallback(() => {
    setConnectionsOpen(true);
  }, []);

  // Cross-module handoff: Overview protein -> AlphaFold 2
  const handleOverviewSelectProtein = useCallback((accession: string) => {
    setAf2Accession(accession);
    setActiveModule('alphafold2');
  }, []);

  // Cross-module handoff: Command Palette protein -> AlphaFold 2
  const handlePaletteSelectProtein = useCallback((_gene: string, accession: string) => {
    setAf2Accession(accession);
    setActiveModule('alphafold2');
  }, []);

  // Cross-module handoff: Command Palette compound -> TxGemma
  const handlePaletteSelectCompound = useCallback((name: string) => {
    setTxCompound(name);
    setActiveModule('txgemma');
  }, []);

  // Cross-module handoff: AlphaFold 2 -> AlphaMissense
  const handleSendToAlphaMissense = useCallback((accession: string) => {
    setAmAccession(accession);
    setActiveModule('alphamissense');
  }, []);

  // Cross-module handoff: AlphaFold 2 -> AlphaProteo / Foldseek 3D Search
  const handleSendToFoldseek = useCallback((pdbText: string, label: string) => {
    setFoldseekPayload({ pdbText, label, tab: 'foldseek' });
    setActiveModule('alphaproteo');
  }, []);

  const renderActiveModule = () => {
    switch (activeModule) {
      case 'overview':
        return (
          <OverviewModule
            onNavigate={handleSelectModule}
            onOpenConnections={handleOpenConnections}
            providers={providersStatus}
            darkTheme={darkTheme}
            onSelectProtein={handleOverviewSelectProtein}
          />
        );
      case 'alphafold2':
        return (
          <AlphaFold2Module
            initialAccession={af2Accession}
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
            onSendToAlphaMissense={handleSendToAlphaMissense}
            onSendToFoldseek={handleSendToFoldseek}
          />
        );
      case 'alphafold3':
        return (
          <AlphaFold3Module
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      case 'alphamissense':
        return (
          <AlphaMissenseModule
            initialAccession={amAccession}
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      case 'alphagenome':
        return (
          <AlphaGenomeModule
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      case 'alphaproteo':
        return (
          <AlphaProteoModule
            initialPdb={foldseekPayload.pdbText}
            initialLabel={foldseekPayload.label}
            initialTab={foldseekPayload.tab}
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      case 'txgemma':
        return (
          <TxGemmaModule
            initialCompound={txCompound}
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      case 'deepvariant':
        return (
          <DeepVariantModule
            darkTheme={darkTheme}
            openApisEnabled={openApisEnabled}
            onOpenConnections={handleOpenConnections}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="relative min-h-screen w-full text-[var(--ink-primary)]">
      {/* Fixed Liquid Glass Ambient Backdrop & Subtle Analog Grain Layers */}
      <div className="liquid-canvas-backdrop" aria-hidden="true" />
      <div className="liquid-grain-overlay" aria-hidden="true" />

      {/* Main Application Shell above Backdrop */}
      <div className="relative z-10 flex min-h-screen flex-col">
        <TitlebarGlass
          activeModule={activeModule}
          edition={edition}
          providersStatus={providersStatus}
          darkTheme={darkTheme}
          onToggleTheme={handleToggleTheme}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenConnections={handleOpenConnections}
          onSelectModule={handleSelectModule}
        />

        <div className="mx-auto flex w-full max-w-[1720px] flex-1 items-start gap-4 px-3 pt-4 pb-6 sm:px-5 lg:gap-5">
          <NavigationDock
            activeModule={activeModule}
            onSelectModule={handleSelectModule}
            providersStatus={providersStatus}
            edition={edition}
            collapsed={dockCollapsed}
            onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
            onOpenConnections={handleOpenConnections}
          />

          <main className="min-w-0 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.01 }
                    : { duration: 0.22, ease: EASE_OUT_EXPO }
                }
              >
                {renderActiveModule()}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Slide-Over Scientific Connections & API Vault Drawer */}
      <ConnectionsDrawer
        open={connectionsOpen}
        onClose={() => setConnectionsOpen(false)}
        providersStatus={providersStatus}
        onUpdated={(next) => setProvidersStatus(next)}
      />

      {/* Instant Zero-Animation Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        activeModule={activeModule}
        darkTheme={darkTheme}
        onSelectModule={handleSelectModule}
        onSelectProtein={handlePaletteSelectProtein}
        onSelectCompound={handlePaletteSelectCompound}
        onToggleTheme={handleToggleTheme}
        onOpenConnections={handleOpenConnections}
      />
    </div>
  );
}

export default App;
