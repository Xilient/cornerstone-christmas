import { useEffect, useRef } from 'react';

interface CelebrationBurstProps {
  burstKey: number;
  origin?: { x: number; y: number } | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'star' | 'ribbon' | 'spark';
}

const COLORS = ['#fae4a6', '#dfb152', '#fff7e0', '#d12e40', '#9b1c2a', '#4fa874'];

function drawStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    const b = a + Math.PI / 4;
    ctx.lineTo(Math.cos(b) * (r * 0.36), Math.sin(b) * (r * 0.36));
  }
  ctx.closePath();
  ctx.fill();
}

export function CelebrationBurst({ burstKey, origin }: CelebrationBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (burstKey === 0) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originX = origin ? origin.x : width / 2;
    const originY = origin ? origin.y : Math.min(height * 0.56, 520);

    const particles: Particle[] = Array.from({ length: 64 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 64 + (Math.random() - 0.5) * 0.25;
      const speed = 130 + Math.random() * 290;
      const shapeRoll = i % 3;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        size: shapeRoll === 0 ? 7 + Math.random() * 5 : 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        color: COLORS[i % COLORS.length],
        life: 0,
        maxLife: 0.95 + Math.random() * 0.65,
        shape: shapeRoll === 0 ? 'star' : shapeRoll === 1 ? 'ribbon' : 'spark',
      };
    });

    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.04);
      last = now;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        alive++;

        p.vy += 320 * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;

        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;

        if (p.shape === 'star') {
          drawStar(ctx, p.size);
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [burstKey]);

  return <canvas ref={canvasRef} className="burst-canvas" aria-hidden="true" />;
}
