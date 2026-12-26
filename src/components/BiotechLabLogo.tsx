import React from 'react';
import { clsx } from 'clsx';

export interface BiotechLabLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Stacked 3-bar architectural wordmark inspired by Baseline Agency's top-left mark:
 *   Biotech  ████
 *   █████████████
 *   Lab      ████
 */
export function BiotechLabLogo({ compact = false, className }: BiotechLabLogoProps) {
  return (
    <div
      className={clsx(
        'inline-flex flex-col select-none leading-none font-sans',
        compact ? 'gap-[3px]' : 'gap-[4px]',
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={clsx(
            'font-semibold tracking-[-0.04em]',
            compact ? 'text-[12.5px]' : 'text-[14px]'
          )}
        >
          Biotech
        </span>
        <span
          aria-hidden="true"
          className={clsx(
            'block bg-current',
            compact ? 'h-[6px] w-[30px]' : 'h-[7px] w-[38px]'
          )}
        />
      </div>
      <span
        aria-hidden="true"
        className={clsx(
          'block bg-current w-full',
          compact ? 'h-[6px]' : 'h-[7px]'
        )}
      />
      <div className="flex items-center gap-1.5">
        <span
          className={clsx(
            'font-semibold tracking-[-0.04em]',
            compact ? 'text-[12.5px]' : 'text-[14px]'
          )}
        >
          Lab
        </span>
        <span
          aria-hidden="true"
          className={clsx(
            'block bg-current flex-1',
            compact ? 'h-[6px]' : 'h-[7px]'
          )}
        />
      </div>
    </div>
  );
}

export default BiotechLabLogo;
