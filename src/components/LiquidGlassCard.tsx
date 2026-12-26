import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface LiquidGlassCardProps {
  children: React.ReactNode;
  className?: string;
  coreClassName?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onClick?: () => void;
  id?: string;
  'aria-label'?: string;
}

const PADDING_MAP: Record<NonNullable<LiquidGlassCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6 sm:p-7',
};

export function LiquidGlassCard({
  children,
  className,
  coreClassName,
  padding = 'md',
  interactive = false,
  onClick,
  id,
  'aria-label': ariaLabel,
}: LiquidGlassCardProps) {
  const isClickable = interactive || Boolean(onClick);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      id={id}
      aria-label={ariaLabel}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      className={twMerge(
        clsx(
          'liquid-glass-shell',
          isClickable &&
            'cursor-pointer hover:border-[var(--hairline-strong)] hover:-translate-y-[1px] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-canvas)]',
          className
        )
      )}
    >
      <div
        className={twMerge(
          clsx('liquid-glass-core h-full w-full overflow-hidden', PADDING_MAP[padding], coreClassName)
        )}
      >
        {children}
      </div>
    </div>
  );
}

export default LiquidGlassCard;
