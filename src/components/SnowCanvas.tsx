import { useEffect, useRef } from 'react';

interface SnowCanvasProps {
  paused: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
  layer: 0 | 1 | 2;
  crystal: boolean;
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = `rgba(255, 250, 236, ${alpha})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size, 0);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
  ctx.restore();
}

export function SnowCanvas({ paused }: SnowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const flakeCount = width < 640 ? 48 : 88;
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, i) => {
      const layer = (i % 3) as 0 | 1 | 2;
      const r =
        layer === 0
          ? 1.4 + Math.random() * 1.6
          : layer === 1
          ? 2.2 + Math.random() * 2.1
          : 3.4 + Math.random() * 2.8;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r,
        vy: layer === 0 ? 18 + Math.random() * 16 : layer === 1 ? 30 + Math.random() * 22 : 44 + Math.random() * 26,
        vx: -8 + Math.random() * 16,
        swayAmp: 12 + layer * 10 + Math.random() * 10,
        swayFreq: 0.4 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        opacity: layer === 0 ? 0.28 + Math.random() * 0.2 : layer === 1 ? 0.42 + Math.random() * 0.24 : 0.6 + Math.random() * 0.25,
        layer,
        crystal: layer === 2 && i % 6 === 0,
      };
    });

    const renderFrame = (timeSec: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        const drawX = f.x + Math.sin(timeSec * f.swayFreq + f.phase) * f.swayAmp;
        if (f.crystal) {
          drawCrystal(ctx, drawX, f.y, f.r + 1.5, timeSec * 0.35 + f.phase, f.opacity * 0.9);
        } else {
          const grad = ctx.createRadialGradient(drawX, f.y, 0, drawX, f.y, f.r * 1.8);
          grad.addColorStop(0, `rgba(255, 250, 238, ${f.opacity})`);
          grad.addColorStop(0.55, `rgba(246, 236, 212, ${f.opacity * 0.45})`);
          grad.addColorStop(1, 'rgba(255, 250, 238, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(drawX, f.y, f.r * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (paused || prefersReduced) {
      renderFrame(1.5);
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;

      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += f.vx * dt;
        if (f.y > height + 16) {
          f.y = -14;
          f.x = Math.random() * width;
        }
        if (f.x < -30) f.x = width + 20;
        if (f.x > width + 30) f.x = -20;
      }

      renderFrame(t);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [paused]);

  return <canvas ref={canvasRef} className="snow-canvas" aria-hidden="true" />;
}
