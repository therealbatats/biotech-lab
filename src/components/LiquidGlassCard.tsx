import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface LiquidGlassCardProps {
  children: React.ReactNode;
  className?: string;
  coreClassName?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PAD_MAP = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-6 sm:p-8',
} as const;

/**
 * Apple Liquid Glass Double-Bezel container with pointer-tracked specular rim highlight.
 */
export function LiquidGlassCard({
  children,
  className,
  coreClassName,
  padding = 'md',
  interactive = false,
}: LiquidGlassCardProps) {
  return (
    <div
      className={twMerge(
        clsx(
          'liquid-glass-shell',
          interactive && 'hover:border-[var(--hairline-strong)] hover:-translate-y-[1px] cursor-pointer',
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
        <div className="relative z-10 h-full w-full">{children}</div>
      </div>
    </div>
  );
}

export default LiquidGlassCard;
