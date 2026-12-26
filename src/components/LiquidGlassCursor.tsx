import React, { useEffect } from 'react';
import { motion, useMotionValue, useSpring, useReducedMotion } from 'motion/react';

/**
 * Subtle Baseline-inspired spring-physics Liquid Glass cursor ring on fine desktop pointers.
 * Driven exclusively via Motion values (zero React re-renders per frame).
 */
export function LiquidGlassCursor() {
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const scale = useMotionValue(1);
  const opacity = useMotionValue(0);

  const smoothX = useSpring(x, { stiffness: 460, damping: 36, mass: 0.4 });
  const smoothY = useSpring(y, { stiffness: 460, damping: 36, mass: 0.4 });
  const smoothScale = useSpring(scale, { stiffness: 320, damping: 24 });

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const onMove = (e: PointerEvent) => {
      x.set(e.clientX - 16);
      y.set(e.clientY - 16);
      opacity.set(1);

      const el = e.target as HTMLElement | null;
      const interactive = el?.closest('button, a, [role="button"], [role="tab"]');
      const isCanvas = el?.tagName === 'CANVAS';
      if (isCanvas) {
        opacity.set(0);
      } else if (interactive) {
        scale.set(1.45);
      } else {
        scale.set(1);
      }
    };

    const onLeave = () => opacity.set(0);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [opacity, reducedMotion, scale, x, y]);

  if (reducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: smoothX,
        y: smoothY,
        scale: smoothScale,
        opacity,
      }}
      className="pointer-events-none fixed top-0 left-0 z-50 w-7 h-7 rounded-full border border-[var(--accent-cobalt)]/55 bg-transparent hidden lg:block"
    />
  );
}

export default LiquidGlassCursor;
