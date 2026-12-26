import React from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';

export interface SplitCurtainButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'cobalt';
  shape?: 'machined' | 'sharp' | 'pill';
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}

/**
 * Biotech Lab Dual-Layer Vertical Split-Curtain Action Button.
 * Combines machined Liquid Glass edges, tactile scale(0.96) push feedback,
 * and vertical center-split clip-path reveal on hover.
 */
export function SplitCurtainButton({
  label,
  onClick,
  variant = 'primary',
  shape = 'machined',
  icon,
  disabled = false,
  className,
  type = 'button',
}: SplitCurtainButtonProps) {
  const glyph = icon ?? <ArrowUpRight size={14} weight="regular" />;

  const handleClick = () => {
    if (disabled) return;
    soundEngine.playTick(620, 0.022);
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
          variant === 'primary' && 'split-curtain-primary',
          variant === 'cobalt' && 'split-curtain-cobalt',
          shape === 'sharp' && 'split-curtain-sharp',
          shape === 'pill' && 'split-curtain-pill',
          disabled && 'opacity-50 pointer-events-none',
          className
        )
      )}
    >
      <span className="split-curtain-layer split-curtain-base">
        <span>{label}</span>
        <span className="inline-flex items-center justify-center shrink-0 opacity-80">
          {glyph}
        </span>
      </span>

      <span aria-hidden="true" className="split-curtain-layer split-curtain-reveal">
        <span>{label}</span>
        <span className="inline-flex items-center justify-center shrink-0">
          {glyph}
        </span>
      </span>
    </button>
  );
}

export default SplitCurtainButton;
