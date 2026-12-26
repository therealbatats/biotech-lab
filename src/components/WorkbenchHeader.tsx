import React from 'react';

export interface WorkbenchHeaderProps {
  index?: string;
  kicker: string;
  mutedTitle: string;
  primaryTitle: string;
  subtitle: string;
  chips?: string[];
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Seamless Full-Bleed Architectural Liquid Glass Workbench Hero.
 * Matches Overview's exact edge-to-edge hairline + '+' crosshair design ID
 * with zero numbers and fluid refractive Liquid Glass materiality.
 */
export function WorkbenchHeader({
  kicker,
  mutedTitle,
  primaryTitle,
  subtitle,
  chips = [],
  rightSlot,
  children,
}: WorkbenchHeaderProps) {
  return (
    <section className="relative w-full border-b border-[var(--hairline-strong)] apple-liquid-glass overflow-hidden">
      {/* Subtle architectural vertical crosshair divider on wide viewports */}
      <div
        aria-hidden="true"
        className="hidden xl:block pointer-events-none absolute top-0 bottom-0 right-[34%] w-[1px] bg-[var(--hairline)]"
      />
      <span
        aria-hidden="true"
        className="hidden xl:flex pointer-events-none absolute right-[34%] bottom-0 translate-x-1/2 translate-y-1/2 z-20 w-5 h-5 items-center justify-center font-mono text-[14px] text-[var(--ink-primary)]/60 select-none"
      >
        +
      </span>

      <div className="relative z-10 max-w-[1600px] mx-auto px-6 sm:px-10 py-8 sm:py-10 flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--accent-cobalt)] font-medium">
                {kicker}
              </span>
              {chips.map((c) => (
                <span key={c} className="baseline-chip text-[10.5px]">
                  {c}
                </span>
              ))}
            </div>

            <h1 className="text-[clamp(26px,2.8vw,42px)] font-semibold leading-[1.02] tracking-[-0.04em]">
              <span className="masked-line-wrap">
                <span className="masked-line-inner">
                  <span className="text-[var(--ink-secondary)]">{mutedTitle} </span>
                  <span className="text-[var(--ink-primary)]">{primaryTitle}</span>
                </span>
              </span>
            </h1>

            <p className="text-[14px] leading-[1.5] text-[var(--ink-secondary)] max-w-[66ch]">
              {subtitle}
            </p>
          </div>

          {rightSlot && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">{rightSlot}</div>
          )}
        </div>

        {children && (
          <>
            <div className="baseline-dashed-rule" />
            <div>{children}</div>
          </>
        )}
      </div>
    </section>
  );
}

export default WorkbenchHeader;
