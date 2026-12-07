import React, { useEffect, useRef, useState } from 'react';

/**
 * Neovide-style cursor: a small dot + ring that eases toward the real
 * pointer instead of snapping to it. Rendered only while the
 * `smoothCursor` setting is on; the native cursor is hidden via CSS.
 */
export const SmoothCursor: React.FC = () => {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);
  const [hoverable, setHoverable] = useState(false);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const k = 1 - Math.exp(-dt * 18); // ~55ms settle — smooth but responsive
      current.current.x += (target.current.x - current.current.x) * k;
      current.current.y += (target.current.y - current.current.y) * k;
      setPos({ ...current.current });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onMove = (e: MouseEvent) => {
      target.current = { x: e.clientX, y: e.clientY };
      setActive(true);
      const t = e.target as HTMLElement | null;
      setHoverable(
        !!t?.closest?.(
          'a, button, input, textarea, select, [role="button"], [data-cursor-hover]'
        )
      );
    };
    const onLeave = () => setActive(false);

    window.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  if (!pos) return null;

  return (
    <div
      className="fixed top-0 left-0 z-[9999] pointer-events-none transition-opacity duration-150"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        opacity: active ? 1 : 0,
      }}
    >
      <div
        className={`-translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-150 ${
          hoverable
            ? 'w-7 h-7 border-th-accent/70 bg-th-accent/10'
            : 'w-4 h-4 border-th-accent/50 bg-transparent'
        }`}
        style={{ transitionProperty: 'width,height,background-color,border-color' }}
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-th-accent" />
    </div>
  );
};
