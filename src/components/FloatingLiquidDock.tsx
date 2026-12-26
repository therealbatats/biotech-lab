import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { soundEngine } from '../lib/sound';
import type { ModuleId } from '../lib/types';
import { LAB_MODULES } from './NavigationDock';

export interface FloatingLiquidDockProps {
  activeModule: ModuleId;
  onSelectModule: (moduleId: ModuleId) => void;
}

/**
 * Apple macOS Tahoe / visionOS Floating Liquid Glass Bottom Dock.
 * Replaces bulky left sidebars so every Baseline editorial section and
 * scientific visualizer gets 100% edge-to-edge architectural width.
 */
export function FloatingLiquidDock({
  activeModule,
  onSelectModule,
}: FloatingLiquidDockProps) {
  const reducedMotion = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<ModuleId | null>(null);

  return (
    <nav
      aria-label="Biotech Lab Engines Dock"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)]"
    >
      <div className="liquid-lens-dock apple-liquid-glass px-2 py-1.5 flex items-center gap-1 overflow-x-auto">
        {LAB_MODULES.map((mod) => {
          const Icon = mod.icon;
          const isActive = activeModule === mod.id;
          const isHovered = hoveredId === mod.id;

          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                soundEngine.playTick(610, 0.022);
                onSelectModule(mod.id);
              }}
              onMouseEnter={() => setHoveredId(mod.id)}
              onMouseLeave={() => setHoveredId(null)}
              aria-current={isActive ? 'page' : undefined}
              title={`${mod.index} · ${mod.label} (${mod.subtitle})`}
              className={clsx(
                'relative flex items-center gap-1.5 rounded-full transition-colors cursor-pointer select-none whitespace-nowrap active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]',
                isActive ? 'px-3.5 py-2' : 'px-2.5 py-2'
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="liquid-dock-active-lens"
                  transition={
                    reducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 360, damping: 32 }
                  }
                  className="absolute inset-0 rounded-full bg-[var(--ink-primary)] shadow-[0_6px_20px_rgba(0,0,0,0.22)]"
                />
              )}

              {!isActive && isHovered && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[var(--ink-primary)]/8"
                />
              )}

              <span
                className={clsx(
                  'relative z-10 inline-flex items-center justify-center transition-transform duration-200',
                  isActive
                    ? 'text-[var(--surface-canvas)]'
                    : 'text-[var(--ink-primary)]/75',
                  isHovered && !isActive && 'scale-110 text-[var(--ink-primary)]'
                )}
              >
                <Icon size={16} weight={isActive ? 'regular' : 'light'} />
              </span>

              <span
                className={clsx(
                  'relative z-10 text-[12px] tracking-[-0.02em] font-medium transition-colors',
                  isActive
                    ? 'text-[var(--surface-canvas)] inline-flex items-center gap-1.5'
                    : 'hidden xl:inline-flex items-center gap-1 text-[var(--ink-secondary)]'
                )}
              >
                <span>{mod.shortLabel}</span>
                {isActive && (
                  <span className="font-mono text-[10px] opacity-65 tabular-nums">
                    {mod.index}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default FloatingLiquidDock;
