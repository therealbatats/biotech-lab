import React, { useEffect, useState } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from 'motion/react';

type CursorVariant = 'default' | 'pointer' | 'text' | 'stage3d';

interface Ripple {
  id: number;
  x: number;
  y: number;
}

/**
 * Unmistakable Refractive Liquid Glass Mouse Cursor.
 * - Activates automatically on desktop pointer movement (never blocks touch).
 * - Hides the native OS pointer (`html.liquid-cursor-active`) and renders a luminous,
 *   velocity-stretching Liquid Glass water-droplet lens with specular crescent highlight,
 *   chromatic rim refraction, precision center dot, and click water-ripple rings.
 */
export function LiquidGlassCursor() {
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(false);
  const [variant, setVariant] = useState<CursorVariant>('default');
  const [label, setLabel] = useState<string>('');
  const [pressed, setPressed] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const mouseX = useMotionValue(-150);
  const mouseY = useMotionValue(-150);
  const visible = useMotionValue(0);

  const stretchX = useMotionValue(1);
  const stretchY = useMotionValue(1);
  const angleDeg = useMotionValue(0);

  const outerX = useSpring(mouseX, { stiffness: 380, damping: 28, mass: 0.42 });
  const outerY = useSpring(mouseY, { stiffness: 380, damping: 28, mass: 0.42 });
  const smoothStretchX = useSpring(stretchX, { stiffness: 280, damping: 20 });
  const smoothStretchY = useSpring(stretchY, { stiffness: 280, damping: 20 });

  const dotX = useTransform(mouseX, (v) => v - 3);
  const dotY = useTransform(mouseY, (v) => v - 3);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;

    let lastX = -150;
    let lastY = -150;
    let lastTime = performance.now();
    let idleTimer: number | null = null;
    let activated = false;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;

      if (!activated) {
        activated = true;
        setActive(true);
        document.documentElement.classList.add('liquid-cursor-active');
      }

      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const speed = Math.hypot(dx, dy) / dt;

      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      visible.set(1);

      if (speed > 0.14) {
        const clamped = Math.min(0.34, speed * 0.16);
        stretchX.set(1 + clamped);
        stretchY.set(1 - clamped * 0.52);
        angleDeg.set((Math.atan2(dy, dx) * 180) / Math.PI);
      }

      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        stretchX.set(1);
        stretchY.set(1);
      }, 85);

      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = now;

      const el = e.target as HTMLElement | null;
      if (!el) return;

      if (el.closest('input, textarea, select, [contenteditable="true"]')) {
        setVariant('text');
        setLabel('');
        return;
      }

      if (el.tagName === 'CANVAS' || el.closest('[aria-label*="3D molecular"]')) {
        setVariant('stage3d');
        setLabel('3D');
        return;
      }

      if (el.closest('button, a, [role="button"], [role="tab"]')) {
        setVariant('pointer');
        setLabel('');
        return;
      }

      setVariant('default');
      setLabel('');
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      setPressed(true);
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 540);
    };

    const onUp = () => setPressed(false);
    const onLeave = () => visible.set(0);
    const onEnter = () => visible.set(1);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    document.addEventListener('mouseenter', onEnter);

    return () => {
      document.documentElement.classList.remove('liquid-cursor-active');
      if (idleTimer) window.clearTimeout(idleTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('mouseenter', onEnter);
    };
  }, [angleDeg, mouseX, mouseY, reducedMotion, stretchX, stretchY, visible]);

  if (!active || reducedMotion) return null;

  const size =
    variant === 'text'
      ? 24
      : variant === 'stage3d'
      ? 54
      : variant === 'pointer'
      ? 52
      : 34;

  const half = size / 2;

  return (
    <>
      {/* Tactile Click Water-Glass Ripple */}
      {ripples.map((r) => (
        <motion.div
          key={r.id}
          aria-hidden="true"
          initial={{ scale: 0.35, opacity: 0.8 }}
          animate={{ scale: 2.5, opacity: 0 }}
          transition={{ duration: 0.52, ease: [0.19, 1, 0.22, 1] }}
          style={{ left: r.x - 20, top: r.y - 20 }}
          className="pointer-events-none fixed z-[9998] w-10 h-10 rounded-full border-2 border-[#0055ff]/60"
        />
      ))}

      {/* Refractive Liquid Glass Droplet Lens */}
      <motion.div
        aria-hidden="true"
        style={{
          x: outerX,
          y: outerY,
          opacity: visible,
          marginLeft: -half,
          marginTop: -half,
          rotate: variant === 'default' ? angleDeg : 0,
          scaleX: variant === 'default' ? smoothStretchX : 1,
          scaleY: variant === 'default' ? smoothStretchY : 1,
        }}
        animate={{
          width: variant === 'text' ? 3 : size,
          height: variant === 'text' ? 26 : size,
          scale: pressed ? 0.78 : 1,
        }}
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className="pointer-events-none fixed top-0 left-0 z-[9999] rounded-full flex items-center justify-center liquid-cursor-lens"
      >
        {/* Top optical specular crescent reflection */}
        {variant !== 'text' && (
          <span
            className="pointer-events-none absolute top-[10%] left-[16%] right-[16%] h-[32%] rounded-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0) 100%)',
            }}
          />
        )}

        {/* Bottom subtle chromatic caustic crescent */}
        {variant !== 'text' && (
          <span
            className="pointer-events-none absolute bottom-[8%] left-[22%] right-[22%] h-[18%] rounded-full"
            style={{
              background:
                'linear-gradient(0deg, rgba(0,85,255,0.34) 0%, rgba(0,85,255,0) 100%)',
            }}
          />
        )}

        {label && (
          <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-primary)] select-none">
            {label}
          </span>
        )}
      </motion.div>

      {/* Precision Center Optical Nucleus (zero lag) */}
      {variant !== 'text' && !label && (
        <motion.div
          aria-hidden="true"
          style={{
            x: dotX,
            y: dotY,
            opacity: visible,
          }}
          animate={{
            scale: pressed ? 1.6 : variant === 'pointer' ? 0.6 : 1,
          }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed top-0 left-0 z-[10000] w-[6px] h-[6px] rounded-full bg-[#0055ff] shadow-[0_0_10px_rgba(0,85,255,0.85)]"
        />
      )}
    </>
  );
}

export default LiquidGlassCursor;
