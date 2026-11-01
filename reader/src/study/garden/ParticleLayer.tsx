import { useEffect, useRef } from 'react';

import type { Season } from '@/utils/garden';

import type { Weather } from './life';

/**
 * Seasonal particles and rain on a canvas over the scroll (docs/pc-garden.md 3.6): petals in spring, maple leaves in
 * autumn, snow in winter, rain on a rainy day; the wind pushes them sideways. Screen-space and cheap (under 130 shapes,
 * one rAF loop that stops while the tab is hidden); nothing at all with Reduce Motion.
 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  tone: number;
}

const COUNT: Record<Season, number> = { spring: 30, summer: 0, autumn: 22, winter: 80 };
const TONES: Record<Season, string[]> = {
  spring: ['#F6DCE2', '#F2CBD3', '#FBEFF2'],
  summer: [],
  autumn: ['#E9B45A', '#D7783F', '#A8422F'],
  winter: ['#FFFFFF', '#F4F6F7', '#EAF0F4'],
};

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function spawn(season: Season, width: number, height: number, anywhere: boolean): Particle {
  const fall = season === 'winter' ? 22 + Math.random() * 18 : season === 'autumn' ? 30 + Math.random() * 20 : 20 + Math.random() * 14;
  return {
    x: Math.random() * (width + 80) - 40,
    y: anywhere ? Math.random() * height : -12,
    vx: (season === 'winter' ? -4 : 8) + Math.random() * 12,
    vy: fall,
    r: season === 'winter' ? 1.2 + Math.random() * 1.8 : 3 + Math.random() * 2.4,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 2.4,
    tone: Math.floor(Math.random() * 3),
  };
}

export function ParticleLayer({ season, weather, width, height }: { season: Season; weather: Weather; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const raining = weather === 'rain' && season !== 'winter';
  const windy = weather === 'wind' ? 2.4 : 1;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || width === 0 || reducedMotion()) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = width * dpr;
    el.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = COUNT[season] + (weather === 'rain' && season === 'winter' ? 30 : 0);
    const parts = Array.from({ length: count }, () => spawn(season, width, height, true));
    const drops = raining ? Array.from({ length: 110 }, () => ({ x: Math.random() * width, y: Math.random() * height, v: 420 + Math.random() * 160 })) : [];
    const tones = TONES[season];
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);
      for (const p of parts) {
        p.x += p.vx * windy * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y > height + 12 || p.x > width + 50) Object.assign(p, spawn(season, width, height, false));
        ctx.fillStyle = tones[p.tone] ?? '#fff';
        ctx.globalAlpha = 0.85;
        ctx.save();
        ctx.translate(p.x + Math.sin(p.y / 28 + p.tone) * 6, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        if (season === 'winter') ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        else ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (drops.length > 0) {
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#8CA3B8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const d of drops) {
          d.y += d.v * dt;
          d.x += 40 * windy * dt;
          if (d.y > height) {
            d.y = -10;
            d.x = Math.random() * width;
          }
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + 2.5, d.y + 11);
        }
        ctx.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === 'visible') start();
    };
    if (count > 0 || drops.length > 0) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [season, weather, width, height, raining, windy]);

  return <canvas ref={canvas} className="garden-particles" style={{ width, height }} aria-hidden="true" />;
}
