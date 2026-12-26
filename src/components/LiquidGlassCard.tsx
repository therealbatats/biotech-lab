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
  sm: 'p-4 sm:p-5',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

/**
 * Seamless Organic Apple Liquid Glass Surface.
 * Eliminates harsh square corners in favor of fluid 28px/23px concentric refractive glass,
 * specular edge refraction, and pointer-tracked caustic light sheen.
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
          interactive && 'hover:border-[var(--accent-cobalt)]/60 cursor-pointer',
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
              className="pointer-events-none select-none absolute top-2 left-2.5 z-20 font-mono text-[10px] leading-none text-[var(--ink-muted)]/60"
            >
              +
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none select-none absolute top-2 right-2.5 z-20 font-mono text-[10px] leading-none text-[var(--ink-muted)]/60"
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
