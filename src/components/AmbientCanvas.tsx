import { useEffect, useRef } from 'react';
import type { AmbientPalette } from '../utils/colorExtract';

interface AmbientCanvasProps {
  palette: AmbientPalette;
  isPlaying: boolean;
  intensity?: 'subtle' | 'cinema';
  showWaves?: boolean;
  className?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = Number.parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function AmbientCanvas({
  palette,
  isPlaying,
  intensity = 'cinema',
  showWaves = true,
  className = '',
}: AmbientCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ palette, isPlaying, intensity, showWaves });
  stateRef.current = { palette, isPlaying, intensity, showWaves };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    // Seeded floating 2D bokeh particles
    const motes = Array.from({ length: intensity === 'cinema' ? 26 : 10 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      r: 1.2 + (i % 4) * 0.9,
      speed: 0.00018 + (i % 5) * 0.00007,
      drift: (i % 7) * 0.8,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const { palette: pal, isPlaying: playing, intensity: mode, showWaves: waves } = stateRef.current;
      const w = canvas.width;
      const h = canvas.height;
      const step = playing ? 0.012 : 0.0025;
      phase += step;

      ctx!.clearRect(0, 0, w, h);

      const alphaMul = mode === 'cinema' ? 1 : 0.45;

      // 3 drifting 2D ambient aurora light orbs
      const orbs = [
        {
          cx: w * (0.28 + Math.sin(phase * 0.7) * 0.14),
          cy: h * (0.22 + Math.cos(phase * 0.5) * 0.1),
          r: Math.max(w, h) * 0.62,
          color: hexToRgba(pal.primary, 0.58 * alphaMul),
        },
        {
          cx: w * (0.76 + Math.cos(phase * 0.6) * 0.12),
          cy: h * (0.34 + Math.sin(phase * 0.8) * 0.12),
          r: Math.max(w, h) * 0.54,
          color: hexToRgba(pal.secondary, 0.52 * alphaMul),
        },
        {
          cx: w * (0.5 + Math.sin(phase * 0.45 + 1.5) * 0.18),
          cy: h * (0.62 + Math.cos(phase * 0.65) * 0.12),
          r: Math.max(w, h) * (playing ? 0.48 : 0.38),
          color: hexToRgba(pal.glow, (playing ? 0.28 : 0.15) * alphaMul),
        },
      ];

      ctx!.globalCompositeOperation = 'screen';
      for (const orb of orbs) {
        const grad = ctx!.createRadialGradient(orb.cx, orb.cy, 0, orb.cx, orb.cy, orb.r);
        grad.addColorStop(0, orb.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx!.fillStyle = grad;
        ctx!.fillRect(0, 0, w, h);
      }

      // Smooth 2D reactive soundwave ribbons when playing in cinema mode
      if (waves && mode === 'cinema') {
        const amp = playing ? h * 0.042 : h * 0.01;
        for (let layer = 0; layer < 2; layer++) {
          ctx!.beginPath();
          const baseY = h * (0.44 + layer * 0.05);
          for (let x = 0; x <= w; x += Math.max(8, Math.floor(w / 70))) {
            const nx = x / w;
            const envelope = Math.sin(nx * Math.PI);
            const y =
              baseY +
              Math.sin(nx * 7 + phase * (1.8 + layer * 0.4) + layer * 2) * amp * envelope +
              Math.cos(nx * 13 - phase * 1.2) * (amp * 0.42) * envelope;
            if (x === 0) ctx!.moveTo(x, y);
            else ctx!.lineTo(x, y);
          }
          ctx!.strokeStyle = hexToRgba(
            layer === 0 ? pal.glow : '#ffffff',
            playing ? 0.16 - layer * 0.05 : 0.05
          );
          ctx!.lineWidth = Math.max(1.5, w * 0.0014);
          ctx!.stroke();
        }
      }

      // Subtle floating 2D bokeh particles
      for (const m of motes) {
        m.y -= m.speed * (playing ? 1.8 : 0.4);
        if (m.y < -0.05) m.y = 1.05;
        const px = (m.x + Math.sin(phase * 0.6 + m.drift) * 0.025) * w;
        const py = m.y * h;
        const pr = m.r * Math.min(window.devicePixelRatio || 1, 2);
        ctx!.beginPath();
        ctx!.arc(px, py, pr, 0, Math.PI * 2);
        ctx!.fillStyle = hexToRgba(pal.glow, (playing ? 0.34 : 0.14) * alphaMul);
        ctx!.fill();
      }

      ctx!.globalCompositeOperation = 'source-over';
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
