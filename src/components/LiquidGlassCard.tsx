import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface LiquidGlassCardProps {
  children: React.ReactNode;
  className?: string;
  coreClassName?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  crosshairs?: boolean;
}

const PAD_MAP = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-6 sm:p-8',
} as const;

/**
 * Unified Biotech Lab Machined Liquid Glass Double-Bezel container.
 * Uses consistent 14px outer tray -> 10px refractive inner core with pointer-tracked
 * optical sheen and subtle architectural '+' corner registration crosshairs.
 */
export function LiquidGlassCard({
  children,
  className,
  coreClassName,
  padding = 'md',
  interactive = false,
  crosshairs = true,
}: LiquidGlassCardProps) {
  return (
    <div
      className={twMerge(
        clsx(
          'liquid-glass-shell',
          interactive && 'hover:border-[var(--accent-cobalt)]/60 hover:-translate-y-[1px] cursor-pointer',
          className
        )
      )}
    >
      <div
        className={twMerge(
          clsx(
            'liquid-glass-core apple-liquid-glass h-full w-full overflow-hidden',
            PAD_MAP[padding],
            coreClassName
          )
        )}
      >
        {crosshairs && (
          <>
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
          </>
        )}
        <div className="relative z-10 h-full w-full">{children}</div>
      </div>
    </div>
  );
}

export default LiquidGlassCard;
