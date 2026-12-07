import React, { useEffect, useRef, useState } from 'react';

/**
 * App-themed replacement for native `title` tooltips. It watches for
 * elements with a `title` attribute, temporarily removes the attribute
 * (which suppresses the native tooltip), and shows a themed bubble that
 * follows the cursor after a short delay.
 */
export const ThemedTooltip: React.FC = () => {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const active = useRef<{ el: HTMLElement; title: string; timer: number } | null>(null);
  const pos = useRef({ x: 0, y: 0 });
  const raf = useRef(0);

  useEffect(() => {
    const restore = () => {
      const s = active.current;
      if (!s) return;
      s.el.setAttribute('title', s.title);
      window.clearTimeout(s.timer);
      active.current = null;
    };

    const hide = () => {
      restore();
      setTip(null);
    };

    const scheduleRender = () => {
      if (raf.current) return;
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        setTip((t) => (t ? { ...t, x: pos.current.x, y: pos.current.y } : t));
      });
    };

    const onMove = (e: MouseEvent) => {
      pos.current = { x: e.clientX, y: e.clientY };
      const el = (e.target as HTMLElement | null)?.closest?.('[title]') as
        | HTMLElement
        | null;
      const titled = el && el.title ? el : null;
      const s = active.current;

      if (titled && titled !== s?.el) {
        restore();
        const title = titled.getAttribute('title') ?? '';
        titled.removeAttribute('title');
        const timer = window.setTimeout(() => {
          setTip({ text: title, x: pos.current.x, y: pos.current.y });
        }, 400);
        active.current = { el: titled, title, timer };
      } else if (titled === s?.el) {
        scheduleRender();
      } else if (s && !s.el.contains(e.target as Node)) {
        hide();
      }
    };

    const onScroll = () => hide();
    const onDown = () => hide();

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('blur', hide);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('blur', hide);
      if (raf.current) cancelAnimationFrame(raf.current);
      restore();
    };
  }, []);

  if (!tip) return null;

  const left = Math.min(tip.x + 14, window.innerWidth - 280);
  const top = Math.min(tip.y + 18, window.innerHeight - 60);

  return (
    <div
      className="fixed z-[9998] max-w-[260px] px-2.5 py-1.5 rounded-lg border border-th-border bg-th-panel/95 backdrop-blur-md shadow-xl text-[11px] leading-4 text-th-text-2 pointer-events-none select-none animate-in fade-in duration-100"
      style={{ left, top }}
    >
      {tip.text}
    </div>
  );
};
