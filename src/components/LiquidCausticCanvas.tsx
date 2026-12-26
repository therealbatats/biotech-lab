import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

export interface LiquidCausticCanvasProps {
  darkTheme: boolean;
}

/**
 * Subtle 60fps procedural refractive caustic light field behind the Liquid Glass surfaces.
 * Gives every translucent panel, header, dock, and card genuine depth and moving optical
 * highlights to refract — inspired by flagship AI model launch motion aesthetics.
 */
export function LiquidCausticCanvas({ darkTheme }: LiquidCausticCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let pointerX = 0.5;
    let pointerY = 0.35;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX / Math.max(1, window.innerWidth);
      pointerY = e.clientY / Math.max(1, window.innerHeight);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const orbs = [
      { bx: 0.16, by: 0.18, r: 0.42, spx: 0.28, spy: 0.21, phase: 0.2, kind: 'cobalt' },
      { bx: 0.82, by: 0.24, r: 0.38, spx: 0.22, spy: 0.31, phase: 1.8, kind: 'ice' },
      { bx: 0.62, by: 0.80, r: 0.44, spx: 0.19, spy: 0.25, phase: 3.4, kind: 'cobalt' },
      { bx: 0.28, by: 0.74, r: 0.34, spx: 0.25, spy: 0.18, phase: 5.0, kind: 'pearl' },
    ] as const;

    const render = (ts: number) => {
      const t = reducedMotion ? 0 : ts * 0.00032;
      ctx.clearRect(0, 0, width, height);

      const minDim = Math.min(width, height);

      for (const orb of orbs) {
        const cx =
          (orb.bx + Math.sin(t * orb.spx + orb.phase) * 0.08 + (pointerX - 0.5) * 0.04) * width;
        const cy =
          (orb.by + Math.cos(t * orb.spy + orb.phase) * 0.07 + (pointerY - 0.5) * 0.04) * height;
        const radius = orb.r * minDim * 1.15;

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        if (darkTheme) {
          if (orb.kind === 'cobalt') {
            grad.addColorStop(0, 'rgba(0, 85, 255, 0.22)');
            grad.addColorStop(0.45, 'rgba(56, 139, 253, 0.08)');
            grad.addColorStop(1, 'rgba(0, 85, 255, 0)');
          } else if (orb.kind === 'ice') {
            grad.addColorStop(0, 'rgba(186, 224, 255, 0.13)');
            grad.addColorStop(0.5, 'rgba(120, 175, 255, 0.04)');
            grad.addColorStop(1, 'rgba(186, 224, 255, 0)');
          } else {
            grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          }
        } else {
          if (orb.kind === 'cobalt') {
            grad.addColorStop(0, 'rgba(0, 85, 255, 0.14)');
            grad.addColorStop(0.48, 'rgba(59, 130, 246, 0.05)');
            grad.addColorStop(1, 'rgba(0, 85, 255, 0)');
          } else if (orb.kind === 'ice') {
            grad.addColorStop(0, 'rgba(255, 255, 255, 0.82)');
            grad.addColorStop(0.55, 'rgba(219, 234, 254, 0.28)');
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          } else {
            grad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          }
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle architectural specular light ribbon (launch-film kinetic optical sweep)
      const sweepY = height * (0.36 + Math.sin(t * 0.7) * 0.12);
      const ribbon = ctx.createLinearGradient(0, sweepY - 80, width, sweepY + 80);
      if (darkTheme) {
        ribbon.addColorStop(0, 'rgba(255,255,255,0)');
        ribbon.addColorStop(0.5, 'rgba(147,197,253,0.055)');
        ribbon.addColorStop(1, 'rgba(255,255,255,0)');
      } else {
        ribbon.addColorStop(0, 'rgba(255,255,255,0)');
        ribbon.addColorStop(0.5, 'rgba(255,255,255,0.42)');
        ribbon.addColorStop(1, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = ribbon;
      ctx.fillRect(0, sweepY - 90, width, 180);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [darkTheme, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}

export default LiquidCausticCanvas;
