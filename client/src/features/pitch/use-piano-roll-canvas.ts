import { useEffect, useRef } from 'react';

import { renderPianoRoll, type PianoRollFrame } from '@/features/pitch/piano-roll-canvas';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';

export function usePianoRollCanvas(frame: PianoRollFrame) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useLatestRef(frame);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let size = { width: container.clientWidth, height: container.clientHeight };
    let lastFrame: PianoRollFrame | null = null;
    let lastDraw = 0;

    const draw = () => {
      const now = performance.now();
      const next = frameRef.current;
      if (next === lastFrame || (motion.matches && now - lastDraw < 250)) {
        return;
      }
      renderPianoRoll(canvas, size, next);
      lastFrame = next;
      lastDraw = now;
    };

    const resize = () => {
      size = { width: container.clientWidth, height: container.clientHeight };
      lastFrame = null;
      lastDraw = 0;
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    window.addEventListener('resize', resize);
    motion.addEventListener('change', resize);
    const timer = window.setInterval(draw, 33);
    draw();

    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      motion.removeEventListener('change', resize);
    };
  }, [frameRef]);

  return { containerRef, canvasRef };
}
