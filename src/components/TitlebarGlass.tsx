import React, { useEffect, useState } from 'react';
import {
  Atom,
  MagnifyingGlass,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  Moon,
  PlugsConnected,
  Plugs,
} from '@phosphor-icons/react';
import { clsx } from 'clsx';
import type { ProvidersResponse } from '../lib/apiClient';
import { getAppEdition, isDesktopApp } from '../lib/edition';
import { soundEngine } from '../lib/sound';
import type { AppEdition, ModuleId } from '../lib/types';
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
    const id = window.setInterval(() => {
      setClock(formatLocalTime(new Date()));
    }, 1000);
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
        'sticky top-0 z-30 h-[56px] w-full liquid-glass-chrome app-drag-region border-x-0 border-t-0 border-b border-[var(--hairline)] flex items-center justify-between gap-3 pr-4 sm:pr-5',
        isMacDesktop ? 'pl-[84px]' : 'pl-5'
      )}
    >
      {/* Left: Brand mark + Active Module Breadcrumb + Edition Badge */}
      <div className="flex items-center gap-2.5 min-w-0 app-no-drag">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick();
            onSelectModule?.('overview');
          }}
          className="flex items-center gap-2 text-left group cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] rounded-lg py-1 pr-1"
        >
          <span className="relative w-7 h-7 rounded-[9px] liquid-glass-pill flex items-center justify-center text-[var(--ink-primary)] shrink-0">
            <Atom size={16} weight="regular" className="text-[var(--accent-cobalt)]" />
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[var(--accent-cobalt)]"
            />
          </span>
          <span className="text-[13px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] whitespace-nowrap">
            Biotech Google Lab
          </span>
        </button>

        {/* Swiss Breadcrumb Separator */}
        <span
          aria-hidden="true"
          className="hidden sm:inline-block font-mono text-[12px] text-[var(--ink-muted)] select-none"
        >
          /
        </span>

        {/* Active Module Breadcrumb */}
        <div className="hidden sm:flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[11px] tabular-nums text-[var(--accent-cobalt)]">
            {currentModuleMeta.index}
          </span>
          <span className="text-[12.5px] font-medium tracking-[-0.01em] text-[var(--ink-secondary)] truncate">
            {currentModuleMeta.label}
          </span>
        </div>

        {/* Edition Tag */}
        <span
          className={clsx(
            'hidden lg:inline-flex baseline-chip ml-1',
            isPersonal
              ? 'border-[#3b82f6]/45 text-[#60a5fa] bg-[#0055ff]/15 dark:text-[#93c5fd] dark:bg-[#0055ff]/25'
              : 'text-[var(--ink-secondary)]'
          )}
        >
          <span
            aria-hidden="true"
            className={clsx(
              'w-1.5 h-1.5 rounded-full',
              isPersonal ? 'bg-[var(--accent-cobalt)]' : 'bg-[var(--ink-muted)]'
            )}
          />
          {isPersonal ? 'Personal Live' : 'Public Interface'}
        </span>
      </div>

      {/* Center / Right: Cmd+K, Live Clock, Audio SFX Toggle, Theme Toggle, Connections */}
      <div className="flex items-center gap-2 shrink-0 app-no-drag">
        {/* Cmd+K Search Pill */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick(660, 0.02);
            onOpenCommandPalette();
          }}
          aria-label="Open command palette"
          className="h-[32px] px-2.5 sm:px-3 rounded-full liquid-glass-pill flex items-center gap-2 text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--hairline-strong)] active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
        >
          <MagnifyingGlass size={14} weight="light" className="shrink-0" />
          <span className="hidden md:inline tracking-[-0.01em]">
            Search proteins, tools, compounds...
          </span>
          <span className="hidden sm:inline md:hidden">Search</span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[5px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] text-[var(--ink-muted)] leading-none">
            Cmd+K
          </kbd>
        </button>

        {/* Live Ticking Local Time */}
        <div
          className="hidden xl:flex items-center gap-1.5 h-[32px] px-2.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-glass-outer)]"
          title="Local workstation time"
        >
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[var(--ink-muted)]"
          />
          <span className="font-mono text-[11px] tabular-nums tracking-[-0.01em] text-[var(--ink-secondary)]">
            {clock}
          </span>
        </div>

        {/* Audio SFX 40x32 Waveform Toggle Pill */}
        <button
          type="button"
          onClick={handleToggleSfx}
          title={sfxEnabled ? 'Mute tactile audio SFX' : 'Enable tactile audio SFX'}
          aria-label={sfxEnabled ? 'Mute tactile audio SFX' : 'Enable tactile audio SFX'}
          aria-pressed={sfxEnabled}
          className={clsx(
            'w-[40px] h-[32px] rounded-full liquid-glass-pill inline-flex items-center justify-center relative active:scale-[0.96] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]',
            sfxEnabled
              ? 'text-[var(--accent-cobalt)] border-[var(--accent-cobalt)]/45'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          )}
        >
          {sfxEnabled ? (
            <SpeakerHigh size={15} weight="regular" />
          ) : (
            <SpeakerSlash size={15} weight="light" />
          )}
          {sfxEnabled && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-1 h-1 rounded-full bg-[var(--accent-cobalt)]"
            />
          )}
        </button>

        {/* Light/Dark Liquid Glass Theme Toggle */}
        <button
          type="button"
          onClick={handleToggleTheme}
          title={darkTheme ? 'Switch to Light Frost Liquid Glass' : 'Switch to Obsidian Dark Liquid Glass'}
          aria-label={darkTheme ? 'Switch to Light Frost theme' : 'Switch to Obsidian Dark theme'}
          className="w-[32px] h-[32px] rounded-full liquid-glass-pill inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--hairline-strong)] active:scale-[0.96] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
        >
          {darkTheme ? (
            <Sun size={15} weight="light" />
          ) : (
            <Moon size={15} weight="light" />
          )}
        </button>

        {/* Connections Status Button */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playTick();
            onOpenConnections();
          }}
          className={clsx(
            'h-[32px] px-3 rounded-full liquid-glass-pill inline-flex items-center gap-2 text-[12px] font-medium tracking-[-0.01em] active:scale-[0.98] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]',
            hasAnyLive
              ? 'text-[var(--ink-primary)] border-[var(--hairline-strong)]'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          )}
        >
          {hasAnyLive ? (
            <PlugsConnected size={14} weight="regular" className="text-[var(--accent-cobalt)] shrink-0" />
          ) : (
            <Plugs size={14} weight="light" className="text-[var(--ink-muted)] shrink-0" />
          )}
          <span className="hidden sm:inline">Connections</span>
          <span
            className={clsx(
              'font-mono text-[10.5px] tabular-nums px-1.5 py-0.5 rounded-[5px] leading-none font-medium',
              hasAnyLive
                ? darkTheme
                  ? 'bg-[#0055ff]/35 text-[#dbeafe] border border-[#60a5fa]/35'
                  : 'bg-[#0055ff]/12 text-[#0044cc] border border-[#0055ff]/25'
                : 'bg-[var(--surface-glass-outer)] text-[var(--ink-muted)]'
            )}
          >
            {liveCount}/{totalCount} Live
          </span>
        </button>
      </div>
    </header>
  );
}

export default TitlebarGlass;
