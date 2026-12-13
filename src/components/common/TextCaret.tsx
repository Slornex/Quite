import React, { useEffect, useRef } from 'react';

/**
 * Neovide-style text caret: a smooth caret that glides toward the real
 * insertion point and stretches ("jelly") with movement speed. The native
 * caret is hidden via `caret-color: transparent` while this is enabled.
 *
 * Caret position is measured with a hidden mirror div that replicates the
 * input's typography, so it works for any font/size/padding. Only single-
 * line inputs and textareas are supported (collapsed selections only).
 */

const MIRROR_PROPS = [
  'boxSizing', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
  'borderLeftWidth', 'paddingTop', 'paddingRight', 'paddingBottom',
  'paddingLeft', 'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch',
  'fontSize', 'lineHeight', 'fontFamily', 'letterSpacing', 'wordSpacing',
  'textIndent', 'textTransform', 'tabSize', 'textAlign', 'direction',
  'overflowWrap', 'wordBreak', 'fontFeatureSettings',
] as const;

/** Rendered caret height as a fraction of the line height. */
const CARET_HEIGHT_RATIO = 0.7;

interface CaretTarget {
  x: number;
  y: number;
  h: number;
}

/** Measures the caret rectangle for a focused input/textarea. */
function measureCaret(el: HTMLInputElement | HTMLTextAreaElement): CaretTarget | null {
  const sel = el.selectionStart;
  if (sel === null || el.selectionEnd !== sel) return null;
  const value = el.value;
  // Skip absurdly large fields — the mirror measurement would be costly and
  // caret tracking there is imperceptible anyway.
  if (value.length > 20000) return null;
  // Detached or hidden (display:none) fields measure as all-zero rects,
  // which used to fling the caret to a bogus position (e.g. during theme
  // switches that re-render the focused input).
  if (!el.isConnected) return null;
  const hostRect = el.getBoundingClientRect();
  if (hostRect.width === 0 && hostRect.height === 0) return null;
  if (value.length === 0 && sel === 0) {
    // Empty field: caret sits at the content origin.
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const left =
      rect.left +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.paddingLeft);
    const top =
      rect.top +
      parseFloat(style.borderTopWidth) +
      parseFloat(style.paddingTop);
    const h = caretHeight(style);
    // Center the shorter caret within the line box.
    const y = top - el.scrollTop + (h * (1 - CARET_HEIGHT_RATIO)) / 2;
    return { x: left - el.scrollLeft, y, h };
  }

  const style = getComputedStyle(el);
  const div = document.createElement('div');
  div.style.position = 'fixed';
  div.style.top = '0px';
  div.style.left = '0px';
  div.style.visibility = 'hidden';
  div.style.pointerEvents = 'none';
  for (const p of MIRROR_PROPS) {
    (div.style as unknown as Record<string, string>)[p] =
      (style as unknown as Record<string, string>)[p];
  }
  div.style.boxSizing = 'border-box';
  div.style.borderStyle = 'solid';
  div.style.borderColor = 'transparent';
  div.style.overflow = 'hidden';
  div.style.whiteSpace = el instanceof HTMLTextAreaElement ? 'pre-wrap' : 'pre';
  div.style.wordWrap = 'break-word';
  div.style.height = 'auto';

  const rect = el.getBoundingClientRect();
  // Border-box width matching the element's padding box (clientWidth +
  // borders). Scrollbar width is excluded via clientWidth already.
  const bw =
    parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
  div.style.left = `${rect.left}px`;
  div.style.top = `${rect.top}px`;
  div.style.width = `${el.clientWidth + bw}px`;

  const before = value.slice(0, sel);
  const after = value.slice(sel);
  div.textContent = before;
  const marker = document.createElement('span');
  marker.textContent = after.length > 0 ? after[0] : '\u200b';
  div.appendChild(marker);

  document.body.appendChild(div);
  const divRect = div.getBoundingClientRect();
  const markerRect = marker.getBoundingClientRect();
  document.body.removeChild(div);

  const h = caretHeight(style);
  const x = rect.left + (markerRect.left - divRect.left) - el.scrollLeft;
  // Center the shorter caret within the marker's line box.
  const y =
    rect.top +
    (markerRect.top - divRect.top) +
    (markerRect.height - h * CARET_HEIGHT_RATIO) / 2 -
    el.scrollTop;
  return { x, y, h };
}

function caretHeight(style: CSSStyleDeclaration): number {
  const lh = parseFloat(style.lineHeight);
  if (Number.isFinite(lh) && lh > 0) return lh;
  const fs = parseFloat(style.fontSize) || 14;
  return fs * 1.2;
}

/** Hide the overlay when its insertion point is clipped or covered by UI. */
function isCaretVisible(
  el: HTMLInputElement | HTMLTextAreaElement,
  caret: CaretTarget
): boolean {
  const x = caret.x + 1;
  const y = caret.y + caret.h * CARET_HEIGHT_RATIO * 0.5;
  const host = el.getBoundingClientRect();
  const hostLeft = host.left + el.clientLeft;
  const hostTop = host.top + el.clientTop;
  if (
    x < hostLeft || x > hostLeft + el.clientWidth ||
    y < hostTop || y > hostTop + el.clientHeight
  ) return false;

  let ancestor = el.parentElement;
  while (ancestor && ancestor !== document.body) {
    const style = getComputedStyle(ancestor);
    const rect = ancestor.getBoundingClientRect();
    const clipsX = /^(auto|scroll|hidden|clip)$/.test(style.overflowX);
    const clipsY = /^(auto|scroll|hidden|clip)$/.test(style.overflowY);
    if (
      (clipsX && (x < rect.left + ancestor.clientLeft || x > rect.left + ancestor.clientLeft + ancestor.clientWidth)) ||
      (clipsY && (y < rect.top + ancestor.clientTop || y > rect.top + ancestor.clientTop + ancestor.clientHeight))
    ) return false;
    ancestor = ancestor.parentElement;
  }

  const hit = document.elementFromPoint(x, y);
  return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
}

/** True for editable elements the caret can track. */
function isCaretEditable(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement))
    return false;
  if (el.hasAttribute('data-native-caret')) return false;
  if (el instanceof HTMLInputElement) {
    const t = el.type;
    if (
      t === 'checkbox' || t === 'radio' || t === 'range' || t === 'color' ||
      t === 'file' || t === 'button' || t === 'submit' || t === 'reset' ||
      t === 'image' || t === 'hidden'
    )
      return false;
  }
  return !el.disabled && !el.readOnly;
}

export const TextCaret: React.FC = () => {
  const caretRef = useRef<HTMLDivElement>(null);
  const target = useRef<CaretTarget | null>(null);
  const current = useRef<CaretTarget | null>(null);
  const stretch = useRef(0);
  const measureQueued = useRef(false);
  const hostRect = useRef<DOMRect | null>(null);

  useEffect(() => {
    const measure = () => {
      measureQueued.current = false;
      const el = document.activeElement;
      if (!isCaretEditable(el)) {
        target.current = null;
        return;
      }
      try {
        const m = measureCaret(el);
        target.current =
          m &&
          Number.isFinite(m.x) &&
          Number.isFinite(m.y) &&
          Number.isFinite(m.h)
            ? m
            : null;
      } catch {
        target.current = null;
      }
    };
    const queueMeasure = () => {
      if (measureQueued.current) return;
      measureQueued.current = true;
      requestAnimationFrame(measure);
    };

    // selectionchange covers typing, arrow keys, clicks and drag selections
    // in every input/textarea at once.
    document.addEventListener('selectionchange', queueMeasure);
    document.addEventListener('focusin', queueMeasure);
    document.addEventListener('focusout', queueMeasure);
    document.addEventListener('input', queueMeasure, true);
    document.addEventListener('keydown', queueMeasure, true);
    document.addEventListener('keyup', queueMeasure, true);
    document.addEventListener('click', queueMeasure, true);
    // Scrolling a textarea moves its caret relative to the viewport.
    document.addEventListener('scroll', queueMeasure, true);
    window.addEventListener('resize', queueMeasure);
    window.visualViewport?.addEventListener('resize', queueMeasure);
    window.visualViewport?.addEventListener('scroll', queueMeasure);
    window.addEventListener('blur', () => {
      target.current = null;
    });

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const el = caretRef.current;

      // The caret's target goes stale whenever the focused field moves
      // without an input event — sidebar collapse, window drag, modal
      // transitions, layout shifts. A rect read per frame is cheap; only
      // re-run the full mirror measurement when it actually changed.
      const active = document.activeElement;
      if (isCaretEditable(active)) {
        const r = active.getBoundingClientRect();
        const prev = hostRect.current;
        if (
          !prev ||
          r.left !== prev.left ||
          r.top !== prev.top ||
          r.width !== prev.width ||
          r.height !== prev.height
        ) {
          // Keep the caret anchored to the field while its surrounding UI is
          // moving (for example, during a sidebar or editor transition). The
          // next measurement corrects for wrapping and selection changes, but
          // shifting both points now prevents the overlay from trailing behind.
          if (prev) {
            const dx = r.left - prev.left;
            const dy = r.top - prev.top;
            if (dx || dy) {
              if (target.current) {
                target.current = {
                  ...target.current,
                  x: target.current.x + dx,
                  y: target.current.y + dy,
                };
              }
              if (current.current) {
                current.current = {
                  ...current.current,
                  x: current.current.x + dx,
                  y: current.current.y + dy,
                };
              }
            }
          }
          hostRect.current = r;
          queueMeasure();
        }
      } else {
        hostRect.current = null;
      }

      const tgt = target.current;
      if (el) {
        if (tgt) {
          const cur = current.current;
          if (!cur) {
            // First appearance: snap into place, no glide from nowhere.
            current.current = { ...tgt };
            stretch.current = 0;
          } else {
            const k = 1 - Math.exp(-dt * 34); // ~30ms settle — snappy
            const nx = cur.x + (tgt.x - cur.x) * k;
            const ny = cur.y + (tgt.y - cur.y) * k;
            const dist = Math.hypot(nx - cur.x, ny - cur.y);
            const speed = dt > 0 ? dist / dt : 0;
            current.current = { x: nx, y: ny, h: tgt.h };
            // Jelly: stretch vertically with speed, ease back when slow.
            const targetStretch = Math.min(speed / 900, 1.6);
            const ks = 1 - Math.exp(-dt * (targetStretch > stretch.current ? 50 : 18));
            stretch.current += (targetStretch - stretch.current) * ks;
          }
          const c = current.current!;
          // Never draw outside the window — a stale/glitched measurement
          // (theme swap, hidden field) must not leave a stray line behind.
          const onScreen =
            c.x >= 0 &&
            c.x < window.innerWidth &&
            c.y >= 0 &&
            c.y < window.innerHeight &&
            isCaretEditable(active) &&
            isCaretVisible(active, c);
          if (!onScreen) {
            current.current = null;
            stretch.current = 0;
            el.style.opacity = '0';
          } else {
          const s = 1 + stretch.current;
          const sx = 1 + stretch.current * 0.4;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scaleX(${sx.toFixed(3)}) scaleY(${s.toFixed(3)})`;
          el.style.height = `${c.h * CARET_HEIGHT_RATIO}px`;
          }
        } else {
          current.current = null;
          stretch.current = 0;
          el.style.opacity = '0';
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('selectionchange', queueMeasure);
      document.removeEventListener('focusin', queueMeasure);
      document.removeEventListener('focusout', queueMeasure);
      document.removeEventListener('input', queueMeasure, true);
      document.removeEventListener('keydown', queueMeasure, true);
      document.removeEventListener('keyup', queueMeasure, true);
      document.removeEventListener('click', queueMeasure, true);
      document.removeEventListener('scroll', queueMeasure, true);
      window.removeEventListener('resize', queueMeasure);
      window.visualViewport?.removeEventListener('resize', queueMeasure);
      window.visualViewport?.removeEventListener('scroll', queueMeasure);
    };
  }, []);

  return (
    <div
      ref={caretRef}
      className="fixed top-0 left-0 z-[9999] pointer-events-none opacity-0 transition-opacity duration-150"
      style={{
        width: 2,
        marginLeft: -1,
        borderRadius: 1,
        backgroundColor: 'currentColor',
        transformOrigin: '50% 50%',
        willChange: 'transform',
      }}
    />
  );
};
