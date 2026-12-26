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
 * True Apple Liquid Glass Refractive Mouse Cursor.
 * - Replaces the default desktop cursor on fine pointers (`html.liquid-cursor-active`).
 * - Features velocity-reactive liquid droplet stretch, specular top crescent reflection,
 *   chromatic rim refraction, precision center aim dot, contextual hover badge,
 *   and tactile click water-ripple feedback.
 * - Driven via Motion values (zero per-frame React state updates for movement).
 */
export function LiquidGlassCursor() {
  const reducedMotion = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [variant, setVariant] = useState<CursorVariant>('default');
  const [label, setLabel] = useState<string>('');
  const [pressed, setPressed] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  // Raw pointer coordinates
  const mouseX = useMotionValue(-120);
  const mouseY = useMotionValue(-120);
  const visible = useMotionValue(0);

  // Velocity-reactive liquid stretch values
  const stretchX = useMotionValue(1);
  const stretchY = useMotionValue(1);
  const angleDeg = useMotionValue(0);

  // Smooth spring-tracked outer Liquid Glass droplet
  const outerX = useSpring(mouseX, { stiffness: 360, damping: 28, mass: 0.45 });
  const outerY = useSpring(mouseY, { stiffness: 360, damping: 28, mass: 0.45 });
  const smoothStretchX = useSpring(stretchX, { stiffness: 280, damping: 22 });
  const smoothStretchY = useSpring(stretchY, { stiffness: 280, damping: 22 });

  // Instant crisp inner core dot (zero lag for razor-accurate clicking)
  const dotX = useTransform(mouseX, (v) => v - 2.5);
  const dotY = useTransform(mouseY, (v) => v - 2.5);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer) return;

    setEnabled(true);
    document.documentElement.classList.add('liquid-cursor-active');

    let lastX = -120;
    let lastY = -120;
    let lastTime = performance.now();
    let idleTimer: number | null = null;

    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - lastTime);
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const speed = Math.hypot(dx, dy) / dt;

      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      visible.set(1);

      // Subtle liquid droplet elongation along movement vector
      if (speed > 0.18) {
        const clamped = Math.min(0.28, speed * 0.14);
        stretchX.set(1 + clamped);
        stretchY.set(1 - clamped * 0.55);
        angleDeg.set((Math.atan2(dy, dx) * 180) / Math.PI);
      }

      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        stretchX.set(1);
        stretchY.set(1);
      }, 90);

      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = now;

      // Contextual cursor morphing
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

      const customLabelEl = el.closest('[data-cursor-label]') as HTMLElement | null;
      if (customLabelEl?.dataset.cursorLabel) {
        setVariant('pointer');
        setLabel(customLabelEl.dataset.cursorLabel);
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
      setPressed(true);
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 520);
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

  if (!enabled || reducedMotion) return null;

  const size =
    variant === 'text'
      ? 22
      : variant === 'stage3d'
      ? 48
      : variant === 'pointer'
      ? label
        ? 56
        : 44
      : 28;

  const half = size / 2;

  return (
    <>
      {/* Click Water-Glass Ripple Rings */}
      {ripples.map((r) => (
        <motion.div
          key={r.id}
          aria-hidden="true"
          initial={{ scale: 0.4, opacity: 0.65 }}
          animate={{ scale: 2.2, opacity: 0 }}
          transition={{ duration: 0.48, ease: [0.19, 1, 0.22, 1] }}
          style={{ left: r.x - 18, top: r.y - 18 }}
          className="pointer-events-none fixed z-[9998] w-9 h-9 rounded-full border border-[#0055ff]/55"
        />
      ))}

      {/* Outer Refractive Liquid Glass Droplet Lens */}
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
          width: variant === 'text' ? 4 : size,
          height: variant === 'text' ? 24 : size,
          scale: pressed ? 0.8 : 1,
        }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className="pointer-events-none fixed top-0 left-0 z-[9999] rounded-full flex items-center justify-center liquid-cursor-lens"
      >
        {/* Top optical specular crescent reflection */}
        {variant !== 'text' && (
          <span
            className="pointer-events-none absolute top-[12%] left-[18%] right-[18%] h-[28%] rounded-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0) 100%)',
            }}
          />
        )}

        {/* Contextual micro-label (e.g., 3D) */}
        {label && (
          <span className="font-mono text-[9.5px] font-semibold tracking-[0.04em] text-[var(--ink-primary)] select-none">
            {label}
          </span>
        )}
      </motion.div>

      {/* Razor-Sharp Precision Center Aim Dot (zero spring lag) */}
      {variant !== 'text' && !label && (
        <motion.div
          aria-hidden="true"
          style={{
            x: dotX,
            y: dotY,
            opacity: visible,
          }}
          animate={{
            scale: pressed ? 1.5 : variant === 'pointer' ? 0.65 : 1,
          }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed top-0 left-0 z-[10000] w-[5px] h-[5px] rounded-full bg-[#0055ff] shadow-[0_0_8px_rgba(0,85,255,0.75)]"
        />
      )}
    </>
  );
}

export default LiquidGlassCursor;
