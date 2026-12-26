import React from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { soundEngine } from '../lib/sound';

export interface SplitCurtainButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'cobalt';
  shape?: 'sharp' | 'pill';
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}

/**
 * Authentic Baseline Agency dual-layer vertical split-curtain button (.UwedmG_button).
 * Base layer compresses scale(1 -> 0.94) while inverted reveal layer snaps open
 * vertically from horizontal center (0.45s cubic-bezier(0.19, 1, 0.22, 1)).
 */
export function SplitCurtainButton({
  label,
  onClick,
  variant = 'primary',
  shape = 'sharp',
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
          shape === 'pill' && 'split-curtain-pill',
          disabled && 'opacity-50 pointer-events-none',
          className
        )
      )}
    >
      {/* Base resting layer */}
      <span className="split-curtain-layer split-curtain-base">
        <span>{label}</span>
        <span className="inline-flex items-center justify-center shrink-0 opacity-80">
          {glyph}
        </span>
      </span>

      {/* Inverted vertical-split curtain reveal layer */}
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
