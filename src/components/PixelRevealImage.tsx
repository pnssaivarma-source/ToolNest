import { useEffect, useRef, useState, type CSSProperties } from 'react';

interface Particle {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  color: string;
  size: number;
  delay: number;
}

export interface PixelRevealImageProps {
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  isProcessing?: boolean;
  /** Real progress 0-100 when available; omit/null for indeterminate animation. */
  progress?: number | null;
}

const REVEAL_DURATION_MS = 950;
const GRID_COLS = 44;

export function PixelRevealImage({
  src,
  alt,
  className = '',
  style,
  isProcessing = false,
  progress = null,
}: PixelRevealImageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'animating' | 'revealed'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'revealed';
    }
    return 'animating';
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPhase('revealed');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    setPhase('animating');

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas || !img.naturalWidth || !img.naturalHeight) {
        setPhase('revealed');
        return;
      }

      const aspect = img.naturalHeight / img.naturalWidth;
      const displayW = Math.min(420, Math.max(200, img.naturalWidth));
      const displayH = Math.round(displayW * aspect);
      canvas.width = displayW;
      canvas.height = displayH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setPhase('revealed');
        return;
      }

      // Downsample onto a small offscreen grid so large images never block the UI thread
      const cols = GRID_COLS;
      const rows = Math.max(12, Math.round(cols * aspect));
      const offscreen = document.createElement('canvas');
      offscreen.width = cols;
      offscreen.height = rows;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) {
        setPhase('revealed');
        return;
      }

      offCtx.drawImage(img, 0, 0, cols, rows);
      let data: Uint8ClampedArray;
      try {
        data = offCtx.getImageData(0, 0, cols, rows).data;
      } catch {
        setPhase('revealed');
        return;
      }

      const cellW = displayW / cols;
      const cellH = displayH / rows;
      const particles: Particle[] = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = (r * cols + c) * 4;
          const a = data[idx + 3];
          if (a < 20) continue;
          const tx = c * cellW;
          const ty = r * cellH;
          const angle = ((r * 31 + c * 17) % 360) * (Math.PI / 180);
          const dist = 36 + ((r * 13 + c * 7) % 64);
          particles.push({
            sx: tx + Math.cos(angle) * dist,
            sy: ty + Math.sin(angle) * dist,
            tx,
            ty,
            color: `rgba(${data[idx]}, ${data[idx + 1]}, ${data[idx + 2]}, ${(a / 255).toFixed(2)})`,
            size: Math.max(cellW, cellH) * 1.08,
            delay: ((r + c) / (rows + cols)) * 0.28,
          });
        }
      }

      const startTime = performance.now();

      function frame(now: number) {
        if (cancelled || !ctx) return;
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / REVEAL_DURATION_MS);

        ctx.clearRect(0, 0, displayW, displayH);

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const localT = Math.max(0, Math.min(1, (rawT - p.delay) / (1 - p.delay)));
          // Ease-out cubic
          const ease = 1 - Math.pow(1 - localT, 3);
          const x = p.sx + (p.tx - p.sx) * ease;
          const y = p.sy + (p.ty - p.sy) * ease;
          ctx.globalAlpha = 0.25 + 0.75 * ease;
          ctx.fillStyle = p.color;
          ctx.fillRect(x, y, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        if (rawT < 1) {
          rafId = requestAnimationFrame(frame);
        } else {
          setPhase('revealed');
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    img.onerror = () => {
      if (!cancelled) setPhase('revealed');
    };

    img.src = src;

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  const hasNumericProgress = typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = hasNumericProgress ? Math.max(0, Math.min(100, Math.round(progress))) : null;

  return (
    <div className="pixel-reveal-wrap">
      {phase === 'animating' && (
        <canvas
          ref={canvasRef}
          className="pixel-reveal-canvas"
          aria-hidden="true"
        />
      )}
      <img
        src={src}
        alt={alt}
        className={`${className} pixel-reveal-img ${phase === 'revealed' ? 'is-revealed' : 'is-hidden'}`.trim()}
        style={style}
      />
      {(phase === 'animating' || isProcessing) && (
        <div className="pixel-reveal-status" role="status" aria-live="polite">
          <div className="pixel-reveal-bar-track">
            {clampedProgress !== null ? (
              <div
                className="pixel-reveal-bar-fill"
                style={{ width: `${clampedProgress}%` }}
              />
            ) : (
              <div className="pixel-reveal-bar-indeterminate" />
            )}
          </div>
          <span className="pixel-reveal-label">
            {clampedProgress !== null ? `Processing ${clampedProgress}%` : 'Preparing preview…'}
          </span>
        </div>
      )}
    </div>
  );
}
