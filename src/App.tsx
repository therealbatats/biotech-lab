import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CommandPalette } from './components/CommandPalette';
import { ConnectionsDrawer } from './components/ConnectionsDrawer';
import { FloatingLiquidDock } from './components/FloatingLiquidDock';
import { LiquidCausticCanvas } from './components/LiquidCausticCanvas';
import { LiquidGlassCursor } from './components/LiquidGlassCursor';
import { LiquidGlassDefs } from './components/LiquidGlassDefs';
import { TitlebarGlass } from './components/TitlebarGlass';
import { fetchProvidersStatus, type ProvidersResponse } from './lib/apiClient';
import { getAppEdition } from './lib/edition';
import type { ModuleId } from './lib/types';
import { AlphaFold2Module } from './modules/AlphaFold2Module';
import { AlphaFold3Module } from './modules/AlphaFold3Module';
import { AlphaGenomeModule } from './modules/AlphaGenomeModule';
import { AlphaMissenseModule } from './modules/AlphaMissenseModule';
import { AlphaProteoModule } from './modules/AlphaProteoModule';
import { DeepVariantModule } from './modules/DeepVariantModule';
import { OverviewModule } from './modules/OverviewModule';
import { TxGemmaModule } from './modules/TxGemmaModule';

const EASE_EXPO = [0.19, 1, 0.22, 1] as const;

export function App() {
  const reducedMotion = useReducedMotion();
  const edition = getAppEdition();

  // Default to Baseline-faithful Architectural Silver Liquid Glass (false) with instant 1-click switch to Obsidian Dark Liquid Glass (true)
  const [darkTheme, setDarkTheme] = useState<boolean>(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('overview');
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [connectionsOpen, setConnectionsOpen] = useState<boolean>(false);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);

  // Cross-module scientific handoff states
  const [af2Accession, setAf2Accession] = useState<string>('P04637');
  const [amAccession, setAmAccession] = useState<string>('P04637');
  const [proteoHandoff, setProteoHandoff] = useState<{
    pdb?: string;
    label?: string;
    tab?: 'binder' | 'foldseek' | 'string';
    key: number;
  }>({ key: 0 });
  const [txCompound, setTxCompound] = useState<string | undefined>(undefined);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkTheme);
  }, [darkTheme]);

  useEffect(() => {
    let active = true;
    fetchProvidersStatus()
      .then((res) => {
        if (active) setProviders(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut (instant open/close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openApisEnabled = Boolean(providers?.openApisEnabled);

  const handleNavigate = useCallback((mod: ModuleId) => {
    setActiveModule(mod);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleSelectProtein = useCallback((accession: string) => {
    setAf2Accession(accession);
    setActiveModule('alphafold2');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleSendToAlphaMissense = useCallback((accession: string) => {
    setAmAccession(accession);
    setActiveModule('alphamissense');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleSendToFoldseek = useCallback((pdbText: string, label: string) => {
    setProteoHandoff((prev) => ({
      pdb: pdbText,
      label,
      tab: 'foldseek',
      key: prev.key + 1,
    }));
    setActiveModule('alphaproteo');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleSelectCompound = useCallback((compoundName: string) => {
    setTxCompound(compoundName);
    setActiveModule('txgemma');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const isOverview = activeModule === 'overview';

  return (
    <div className="relative min-h-[100dvh] w-full text-[var(--ink-primary)]">
      {/* Global SVG Optical Refraction Defs & Pointer Sheen Tracker */}
      <LiquidGlassDefs />

      {/* Atmospheric Liquid Backdrop, Live Refractive Caustic Field & Optical Film Grain */}
      <div aria-hidden="true" className="liquid-canvas-backdrop" />
      <LiquidCausticCanvas darkTheme={darkTheme} />
      <div aria-hidden="true" className="liquid-grain-overlay" />

      {/* Subtle Spring Liquid Glass Cursor Ring */}
      <LiquidGlassCursor />

      {/* Floating Native macOS Apple Liquid Glass Top Header */}
      <TitlebarGlass
        activeModule={activeModule}
        edition={edition}
        providersStatus={providers}
        darkTheme={darkTheme}
        onToggleTheme={() => setDarkTheme((prev) => !prev)}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenConnections={() => setConnectionsOpen(true)}
        onSelectModule={handleNavigate}
      />

      {/* Full-Bleed Seamless Architectural Workspace Across ALL Views */}
      <main className="relative z-10 w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeModule}
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.24, ease: EASE_EXPO }}
            className={isOverview ? 'w-full' : 'w-full pb-28 [&>*]:max-w-none [&>*>section:first-child]:mb-6 [&>*>:not(section:first-child)]:max-w-[1600px] [&>*>:not(section:first-child)]:mx-auto [&>*>:not(section:first-child)]:px-5 sm:[&>*>:not(section:first-child)]:px-8'}
          >
            {activeModule === 'overview' && (
              <OverviewModule
                onNavigate={handleNavigate}
                onOpenConnections={() => setConnectionsOpen(true)}
                providers={providers}
                darkTheme={darkTheme}
                onSelectProtein={handleSelectProtein}
              />
            )}

            {activeModule === 'alphafold2' && (
              <AlphaFold2Module
                initialAccession={af2Accession}
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
                onSendToFoldseek={handleSendToFoldseek}
                onSendToAlphaMissense={handleSendToAlphaMissense}
              />
            )}

            {activeModule === 'alphafold3' && (
              <AlphaFold3Module
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}

            {activeModule === 'alphamissense' && (
              <AlphaMissenseModule
                initialAccession={amAccession}
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}

            {activeModule === 'alphagenome' && (
              <AlphaGenomeModule
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}

            {activeModule === 'alphaproteo' && (
              <AlphaProteoModule
                key={proteoHandoff.key}
                initialPdb={proteoHandoff.pdb}
                initialLabel={proteoHandoff.label}
                initialTab={proteoHandoff.tab}
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}

            {activeModule === 'txgemma' && (
              <TxGemmaModule
                initialCompound={txCompound}
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}

            {activeModule === 'deepvariant' && (
              <DeepVariantModule
                darkTheme={darkTheme}
                openApisEnabled={openApisEnabled}
                onOpenConnections={() => setConnectionsOpen(true)}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Seamless Attribution Footer Strip on All Scientific Workbenches */}
        {!isOverview && (
          <footer className="mt-10 w-full border-t border-[var(--hairline)] px-6 sm:px-10 py-6 pb-24 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-[var(--ink-muted)] apple-liquid-glass">
            <span>Biotech Lab · Built by Ali Ahmed Fadel</span>
            <span>MIT License · All rights reserved to Ali Ahmed Fadel</span>
          </footer>
        )}
      </main>

      {/* Apple macOS Tahoe / visionOS Floating Refractive Liquid Glass Bottom Dock */}
      <FloatingLiquidDock activeModule={activeModule} onSelectModule={handleNavigate} />

      {/* Baseline-style Right Slide-Over Connections Drawer */}
      <ConnectionsDrawer
        open={connectionsOpen}
        onClose={() => setConnectionsOpen(false)}
        providersStatus={providers}
        onUpdated={(next) => setProviders(next)}
      />

      {/* Instant Zero-Animation Cmd+K Launcher */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        activeModule={activeModule}
        darkTheme={darkTheme}
        onSelectModule={handleNavigate}
        onSelectProtein={handleSelectProtein}
        onSelectCompound={handleSelectCompound}
        onToggleTheme={() => setDarkTheme((prev) => !prev)}
        onOpenConnections={() => setConnectionsOpen(true)}
      />
    </div>
  );
}

export default App;
