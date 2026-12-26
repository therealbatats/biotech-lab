import React from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';

export interface SplitCurtainButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'cobalt';
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}

export function SplitCurtainButton({
  label,
  onClick,
  variant = 'default',
  icon,
  disabled = false,
  className,
  type = 'button',
}: SplitCurtainButtonProps) {
  const trailingIcon = icon ?? <ArrowUpRight size={13} weight="regular" />;

  const variantClass =
    variant === 'primary'
      ? 'split-curtain-primary'
      : variant === 'cobalt'
      ? 'split-curtain-cobalt'
      : '';

  const baseBadgeClass =
    variant === 'cobalt'
      ? 'bg-white/20 text-white border border-white/20'
      : variant === 'primary'
      ? 'bg-[var(--surface-canvas)]/15 text-[var(--surface-canvas)] border border-[var(--surface-canvas)]/20'
      : 'bg-[var(--hairline)] text-[var(--ink-primary)] border border-[var(--hairline-strong)]';

  const revealBadgeClass =
    variant === 'cobalt'
      ? 'bg-[var(--surface-canvas)]/15 text-[var(--surface-canvas)] border border-[var(--surface-canvas)]/20'
      : 'bg-white/20 text-white border border-white/25';

  const handleClick = () => {
    if (disabled) return;
    soundEngine.playTick();
    onClick?.();
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={twMerge(
        clsx(
          'split-curtain-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-canvas)]',
          variantClass,
          disabled && 'opacity-45 pointer-events-none cursor-not-allowed',
          className
        )
      )}
    >
      <span className="split-curtain-layer split-curtain-base">
        <span className="leading-none">{label}</span>
        <span
          className={clsx(
            'w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-transform duration-300',
            baseBadgeClass
          )}
        >
          {trailingIcon}
        </span>
      </span>

      <span className="split-curtain-layer split-curtain-reveal" aria-hidden="true">
        <span className="leading-none">{label}</span>
        <span
          className={clsx(
            'w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0',
            revealBadgeClass
          )}
        >
          {trailingIcon}
        </span>
      </span>
    </button>
  );
}

export default SplitCurtainButton;
