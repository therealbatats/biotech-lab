import React from 'react';
import { LiquidGlassCard } from './LiquidGlassCard';

export interface WorkbenchHeaderProps {
  index: string;
  kicker: string;
  mutedTitle: string;
  primaryTitle: string;
  subtitle: string;
  chips?: string[];
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Shared Biotech Lab Architectural Workbench Header used across modules 01-07.
 * Enforces one unified design ID: machined Liquid Glass frame, '+' registration crosshairs,
 * Swiss numeral index, two-tone masked-rise display title, and 5px taxonomy chips.
 */
export function WorkbenchHeader({
  index,
  kicker,
  mutedTitle,
  primaryTitle,
  subtitle,
  chips = [],
  rightSlot,
  children,
}: WorkbenchHeaderProps) {
  return (
    <LiquidGlassCard padding="md" className="w-full" crosshairs>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <span
              aria-hidden="true"
              className="hidden sm:block font-mono text-[42px] leading-none font-light tracking-[-0.05em] text-[var(--ink-muted)]/55 select-none pt-0.5"
            >
              {index}
            </span>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--accent-cobalt)] font-medium">
                  ({index}) {kicker}
                </span>
                {chips.map((c) => (
                  <span key={c} className="baseline-chip text-[10px]">
                    {c}
                  </span>
                ))}
              </div>

              <h1 className="text-[clamp(22px,2.3vw,32px)] font-semibold leading-[1.06] tracking-[-0.035em]">
                <span className="masked-line-wrap">
                  <span className="masked-line-inner">
                    <span className="text-[var(--ink-secondary)]">{mutedTitle} </span>
                    <span className="text-[var(--ink-primary)]">{primaryTitle}</span>
                  </span>
                </span>
              </h1>

              <p className="text-[13.5px] leading-[1.45] text-[var(--ink-secondary)] max-w-[68ch]">
                {subtitle}
              </p>
            </div>
          </div>

          {rightSlot && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{rightSlot}</div>
          )}
        </div>

        {children && (
          <>
            <div className="baseline-dashed-rule" />
            <div>{children}</div>
          </>
        )}
      </div>
    </LiquidGlassCard>
  );
}

export default WorkbenchHeader;
