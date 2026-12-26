import React, { useEffect, useState } from 'react';
import {
  MagnifyingGlass,
  Sun,
  Moon,
  Waveform,
  ArrowUpRight,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { clsx } from 'clsx';
import type { ProvidersResponse } from '../lib/apiClient';
import { getAppEdition, isDesktopApp } from '../lib/edition';
import { soundEngine } from '../lib/sound';
import type { AppEdition, ModuleId } from '../lib/types';
import { BiotechLabLogo } from './BiotechLabLogo';
import { LAB_MODULES } from './NavigationDock';

export interface TitlebarGlassProps {
  activeModule: ModuleId;
  edition?: AppEdition;
  providersStatus: ProvidersResponse | null;
  darkTheme: boolean;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onOpenConnections: () => void;
  onSelectModule?: (moduleId: ModuleId) => void;
}

function formatLocalTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function TitlebarGlass({
  activeModule,
  edition,
  providersStatus,
  darkTheme,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenConnections,
  onSelectModule,
}: TitlebarGlassProps) {
  const [clock, setClock] = useState<string>(() => formatLocalTime(new Date()));
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => soundEngine.isEnabled());

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatLocalTime(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isMacDesktop =
    isDesktopApp() &&
    (typeof window === 'undefined' ||
      !window.biotechDesktop?.platform ||
      window.biotechDesktop.platform === 'darwin');

  const resolvedEdition = edition ?? providersStatus?.edition ?? getAppEdition();
  const isPersonal = resolvedEdition === 'personal';

  const currentModuleMeta =
    LAB_MODULES.find((m) => m.id === activeModule) ?? LAB_MODULES[0];

  const providersList = providersStatus?.providers ?? [];
  const totalCount = providersList.length > 0 ? providersList.length : 7;
  const liveCount = providersList.filter(
    (p) => p.state === 'connected' || p.state === 'ready'
  ).length;
  const hasAnyLive = liveCount > 0;

  const handleToggleSfx = () => {
    const next = soundEngine.toggle();
    setSfxEnabled(next);
  };

  const handleToggleTheme = () => {
    soundEngine.playTick(darkTheme ? 700 : 480, 0.024);
    onToggleTheme();
  };

  return (
    <header
      className={clsx(
        'sticky top-0 z-30 h-[58px] w-full liquid-glass-chrome apple-liquid-glass app-drag-region border-x-0 border-t-0 border-b border-[var(--hairline)] flex items-center justify-between gap-3 pr-4 sm:pr-6',
        isMacDesktop ? 'pl-[86px]' : 'pl-5 sm:pl-6'
      )}
    >
      {/* Left: Stacked Baseline-style Biotech Lab wordmark + Swiss index breadcrumb */}
      <div className="flex items-center gap-4 min-w-0 app-no-drag">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick();
            onSelectModule?.('overview');
          }}
          className="text-[var(--ink-primary)] hover:opacity-80 active:scale-[0.98] transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] rounded-[4px]"
          aria-label="Return to Biotech Lab Overview"
        >
          <BiotechLabLogo compact />
        </button>

        {activeModule !== 'overview' && (
          <div className="hidden sm:flex items-center gap-2 min-w-0 pl-3 border-l border-[var(--hairline)]">
            <span className="font-mono text-[11px] tabular-nums text-[var(--accent-cobalt)]">
              ({currentModuleMeta.index})
            </span>
            <span className="text-[13px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] truncate">
              {currentModuleMeta.label}
            </span>
            <span className="hidden lg:inline text-[12px] text-[var(--ink-secondary)] truncate">
              / {currentModuleMeta.subtitle}
            </span>
          </div>
        )}
      </div>

      {/* Center: Baseline-style live telemetry pulse + live clock */}
      <div className="hidden xl:flex items-center gap-3 app-no-drag">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick();
            onOpenConnections();
          }}
          className="inline-flex items-center gap-2 text-[12px] tracking-[-0.015em] text-[var(--ink-primary)] hover:text-[var(--accent-cobalt)] transition-colors cursor-pointer"
        >
          <span
            aria-hidden="true"
            className={clsx(
              'w-1.5 h-1.5 rounded-full',
              hasAnyLive ? 'bg-[var(--accent-cobalt)]' : 'bg-[var(--ink-muted)]'
            )}
          />
          <span className="font-medium">
            {isPersonal
              ? `${liveCount}/${totalCount} Scientific Engines Live`
              : hasAnyLive
              ? `${liveCount}/${totalCount} Connected`
              : 'Interface Ready (Connect APIs)'}
          </span>
        </button>
        <span className="text-[var(--ink-muted)] font-mono text-[11px]">/</span>
        <span className="font-mono text-[11.5px] tabular-nums text-[var(--ink-secondary)]">
          {clock}
        </span>
      </div>

      {/* Right: Cmd+K Glass Search, Connections Link, Theme Toggle, Baseline 36x36 Waveform Audio Toggle */}
      <div className="flex items-center gap-2 shrink-0 app-no-drag">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick(660, 0.02);
            onOpenCommandPalette();
          }}
          aria-label="Open command palette"
          className="h-[34px] px-3 rounded-full liquid-glass-pill inline-flex items-center gap-2 text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98] transition-colors cursor-pointer"
        >
          <MagnifyingGlass size={14} weight="light" className="shrink-0" />
          <span className="hidden md:inline tracking-[-0.01em]">Search lab...</span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[5px] border border-[var(--hairline)] text-[var(--ink-muted)] leading-none">
            Cmd+K
          </kbd>
        </button>

        {/* Baseline-style Connections trigger */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick();
            onOpenConnections();
          }}
          className="h-[34px] px-3 rounded-full liquid-glass-pill inline-flex items-center gap-1.5 text-[12px] font-medium tracking-[-0.015em] text-[var(--ink-primary)] hover:border-[var(--hairline-strong)] active:scale-[0.98] transition-colors cursor-pointer"
        >
          <span>Connect APIs</span>
          <span
            className={clsx(
              'font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-[4px] leading-none',
              hasAnyLive
                ? darkTheme
                  ? 'bg-[#0055ff]/35 text-[#dbeafe]'
                  : 'bg-[#0055ff]/14 text-[#0044cc]'
                : 'bg-[var(--surface-glass-outer)] text-[var(--ink-secondary)]'
            )}
          >
            {liveCount}/{totalCount}
          </span>
          <ArrowUpRight size={13} weight="regular" className="opacity-70" />
        </button>

        {/* Light Silver Frost / Obsidian Dark Toggle */}
        <button
          type="button"
          onClick={handleToggleTheme}
          title={darkTheme ? 'Switch to Architectural Silver Liquid Glass' : 'Switch to Obsidian Liquid Glass'}
          aria-label={darkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
          className="w-[34px] h-[34px] rounded-full liquid-glass-pill inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.96] transition-colors cursor-pointer"
        >
          {darkTheme ? <Sun size={15} weight="regular" /> : <Moon size={15} weight="regular" />}
        </button>

        {/* Baseline Agency Iconic Square Waveform Audio Toggle */}
        <button
          type="button"
          onClick={handleToggleSfx}
          title={sfxEnabled ? 'Mute sound effects' : 'Enable subtle sound effects'}
          aria-label={sfxEnabled ? 'Mute sound effects' : 'Enable subtle sound effects'}
          aria-pressed={sfxEnabled}
          className={clsx(
            'w-[34px] h-[34px] rounded-[4px] border inline-flex items-center justify-center active:scale-[0.96] transition-colors cursor-pointer',
            sfxEnabled
              ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white'
              : 'border-[var(--hairline-strong)] bg-[var(--surface-glass-pill)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          )}
        >
          {sfxEnabled ? <Waveform size={15} weight="regular" /> : <SpeakerSlash size={15} weight="light" />}
        </button>
      </div>
    </header>
  );
}

export default TitlebarGlass;
