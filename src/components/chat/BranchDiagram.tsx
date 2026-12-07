import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  GitFork,
  CornerDownRight,
  Bookmark,
  Shrink,
  Download,
} from 'lucide-react';
import { ChatMessage } from '../../types';
import { layoutTree, isCompressionCheckpoint } from '../../services/branches';
import {
  allBranches,
  branchToNode,
  exportFileName,
  saveTextFile,
  toJson,
  toMarkdown,
} from '../../services/export';
import { useDismissable } from '../../hooks/useToasts';
import { ForkDialog } from '../common/ForkDialog';

interface BranchDiagramProps {
  isOpen: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  activePathIds: Set<string>;
  conversationTitle?: string;
  onSelectBranch: (messageId: string) => void;
  onForkToNewChat: (messageId: string, customName?: string) => void;
  onToggleCheckpoint?: (messageId: string) => void;
  onNotify?: (type: 'success' | 'info' | 'warn' | 'error', text: string) => void;
}

interface View {
  k: number;
  tx: number;
  ty: number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

const roleLabel = (role: ChatMessage['role']) =>
  role === 'user' ? 'You' : role === 'assistant' ? 'Assistant' : 'System';

export const BranchDiagram: React.FC<BranchDiagramProps> = ({
  isOpen,
  onClose,
  messages,
  activePathIds,
  conversationTitle,
  onSelectBranch,
  onForkToNewChat,
  onToggleCheckpoint,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const [animating, setAnimating] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{
    id: string;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [forkDialog, setForkDialog] = useState<{ messageId: string; defaultName: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'branch' | 'all'>('branch');
  const [exportFormat, setExportFormat] = useState<'json' | 'md'>('json');
  const [exporting, setExporting] = useState(false);
  const exportRef = useDismissable(exportOpen, () => setExportOpen(false));

  // Manual node dragging: offsets are committed per node id so a dragged
  // subtree stays put; the live drag delta lives in dragNode until release.
  const [nodeOffsets, setNodeOffsets] = useState<
    Map<string, { dx: number; dy: number }>
  >(new Map());
  const [dragNode, setDragNode] = useState<{
    id: string;
    dx: number;
    dy: number;
    moved: boolean;
  } | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  // Node/edge glide transitions only arm after the first layout paints, so
  // opening the map doesn't animate every node in from the origin.
  const [layoutSettled, setLayoutSettled] = useState(false);

  const panRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(
    null
  );
  const winDragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null
  );
  // Pointer events can fire faster than the display refreshes; coalesce them
  // into one state update per frame so dragging tracks the cursor smoothly.
  const panFrame = useRef<number | null>(null);
  const pendingPan = useRef<{ tx: number; ty: number } | null>(null);
  const winFrame = useRef<number | null>(null);
  const pendingWin = useRef<{ x: number; y: number } | null>(null);

  useEffect(
    () => () => {
      if (panFrame.current !== null) cancelAnimationFrame(panFrame.current);
      if (winFrame.current !== null) cancelAnimationFrame(winFrame.current);
    },
    []
  );

  const layout = useMemo(() => layoutTree(messages), [messages]);

  // Ids of the dragged node plus every descendant — the "branch" that moves
  // as a unit so edges stay attached.
  const dragId = dragNode?.id ?? null;
  const dragSubtreeIds = useMemo(() => {
    if (!dragId) return null;
    const byId = new Map(messages.map((m) => [m.id, m]));
    const ids = new Set<string>([dragId]);
    for (const m of messages) {
      if (ids.has(m.id)) continue;
      let cur = m.parentId ? byId.get(m.parentId) : undefined;
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        if (cur.id === dragId) {
          ids.add(m.id);
          break;
        }
        seen.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    }
    return ids;
  }, [dragId, messages]);

  // Reset manual positions when the tree structure changes or map reopens.
  const structureKey = useMemo(
    () => messages.map((m) => `${m.id}:${m.parentId ?? ''}`).join('|'),
    [messages]
  );
  useEffect(() => {
    setNodeOffsets(new Map());
    setDragNode(null);
    dragRef.current = null;
  }, [structureKey, isOpen]);

  /** Committed offset + live drag delta for a node id. */
  const offsetFor = (id: string) => {
    const committed = nodeOffsets.get(id);
    const live =
      dragNode && dragSubtreeIds?.has(id) ? dragNode : null;
    return {
      dx: (committed?.dx ?? 0) + (live?.dx ?? 0),
      dy: (committed?.dy ?? 0) + (live?.dy ?? 0),
    };
  };

  const forkIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of messages) {
      if (!m.parentId) continue;
      counts.set(m.parentId, (counts.get(m.parentId) ?? 0) + 1);
    }
    const ids = new Set<string>();
    counts.forEach((n, id) => {
      if (n > 1) ids.add(id);
    });
    return ids;
  }, [messages]);

  const fit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (!cw || !ch || layout.nodes.length === 0) return;

    const pad = 90;
    const k = Math.min(
      (cw - pad) / Math.max(layout.width + 70, 1),
      (ch - pad) / Math.max(layout.height + 70, 1),
      1.4
    );
    const cx = layout.minX + layout.width / 2;
    const cy = layout.minY + layout.height / 2;

    setAnimating(true);
    setView({ k, tx: cw / 2 - cx * k, ty: ch / 2 - cy * k });
  }, [layout]);

  // Fit whenever the window opens or the tree changes size.
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, fit]);

  // Refit when the container is resized.
  useEffect(() => {
    if (!isOpen) return;
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [isOpen, fit]);

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    if (!isOpen) return;
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setAnimating(false);
      setView((v) => {
        const k = clamp(v.k * Math.exp(-e.deltaY * 0.0015), 0.15, 4);
        const r = k / v.k;
        return { k, tx: px - (px - v.tx) * r, ty: py - (py - v.ty) * r };
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isOpen]);

  // Reset window offset and selection on open.
  useEffect(() => {
    if (!isOpen) return;
    setPos({ x: 0, y: 0 });
    setLayoutSettled(false);
    // Arm glide transitions one frame after the first fit so nodes don't
    // animate in from (0,0) on open — they pop instead.
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => setLayoutSettled(true))
    );
    const lastActive = [...messages].reverse().find((m) => activePathIds.has(m.id));
    setSelectedId(lastActive ? lastActive.id : messages.length ? messages[messages.length - 1].id : null);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const openForkDialog = (messageId: string) => {
    const msg = messages.find((m) => m.id === messageId);
    const snippet =
      (msg?.role === 'user' ? msg.content : undefined) ||
      conversationTitle ||
      'Forked chat';
    const defaultName = snippet.replace(/\s+/g, ' ').trim().slice(0, 40) + ' (fork)';
    setForkDialog({ messageId, defaultName });
  };

  const doExport = async () => {
    if (exporting || messages.length === 0) return;
    setExporting(true);
    try {
      const branches =
        exportScope === 'all'
          ? allBranches(messages)
          : [
              branchToNode(
                messages,
                selectedId ?? messages[messages.length - 1]?.id
              ),
            ];
      const ext = exportFormat === 'json' ? 'json' : 'md';
      const content =
        exportFormat === 'json'
          ? toJson(conversationTitle, branches)
          : toMarkdown(conversationTitle, branches);
      const res = await saveTextFile({
        defaultName: exportFileName(conversationTitle, ext),
        content,
        mime: ext === 'json' ? 'application/json' : 'text/markdown',
        filters: [
          {
            name: ext === 'json' ? 'JSON' : 'Markdown',
            extensions: [ext],
          },
        ],
      });
      setExportOpen(false);
      if (res.saved) {
        onNotify?.(
          'success',
          `Exported ${branches.length} branch${branches.length === 1 ? '' : 'es'}.`
        );
      } else if (res.error) {
        onNotify?.('error', `Export failed: ${res.error}`);
      }
    } finally {
      setExporting(false);
    }
  };

  // Keyboard pan: arrows or WASD glide the canvas while held. A rAF loop
  // integrates velocity so motion is smooth and framerate-independent;
  // Shift doubles the speed. Glide transitions are disabled while a key is
  // held so the pan tracks 1:1.
  const heldPanKeys = useRef(new Set<string>());

  useEffect(() => {
    if (!isOpen) return;
    heldPanKeys.current.clear();

    const SPEED = 900; // screen px / second

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const held = heldPanKeys.current;
      if (held.size && !panRef.current) {
        const boost = held.has('shift') ? 2.2 : 1;
        let dx = 0;
        let dy = 0;
        if (held.has('ArrowLeft') || held.has('a') || held.has('A')) dx -= 1;
        if (held.has('ArrowRight') || held.has('d') || held.has('D')) dx += 1;
        if (held.has('ArrowUp') || held.has('w') || held.has('W')) dy -= 1;
        if (held.has('ArrowDown') || held.has('s') || held.has('S')) dy += 1;
        const len = Math.hypot(dx, dy) || 1;
        const step = SPEED * boost * dt;
        setAnimating(false);
        setView((v) => ({
          ...v,
          tx: v.tx + (dx / len) * step,
          ty: v.ty + (dy / len) * step,
        }));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const PAN_KEYS = new Set([
      'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
      'a', 'A', 'd', 'D', 'w', 'W', 's', 'S',
    ]);
    const isPanKey = (key: string) => PAN_KEYS.has(key) || key === 'Shift';
    const keyName = (key: string) => (key === 'Shift' ? 'shift' : key);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Let the export popover consume Escape first.
        if (!exportOpen) onClose();
        return;
      }
      if (!isPanKey(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      e.preventDefault();
      heldPanKeys.current.add(keyName(e.key));
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldPanKeys.current.delete(keyName(e.key));
    };
    const clear = () => heldPanKeys.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(raf);
      clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
    };
  }, [isOpen, onClose, exportOpen]);

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    setAnimating(true);
    setView((v) => {
      const k = clamp(v.k * factor, 0.15, 4);
      const r = k / v.k;
      return { k, tx: cx - (cx - v.tx) * r, ty: cy - (cy - v.ty) * r };
    });
  };

  const onPanDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    panRef.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
    setAnimating(false);
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPanMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = panRef.current;
    if (!d) return;
    pendingPan.current = {
      tx: d.tx + (e.clientX - d.x),
      ty: d.ty + (e.clientY - d.y),
    };
    if (panFrame.current === null) {
      panFrame.current = requestAnimationFrame(() => {
        panFrame.current = null;
        const p = pendingPan.current;
        pendingPan.current = null;
        if (p) setView((v) => ({ ...v, tx: p.tx, ty: p.ty }));
      });
    }
  };

  const onPanUp = () => {
    panRef.current = null;
    if (panFrame.current !== null) {
      cancelAnimationFrame(panFrame.current);
      panFrame.current = null;
    }
    const p = pendingPan.current;
    pendingPan.current = null;
    if (p) setView((v) => ({ ...v, tx: p.tx, ty: p.ty }));
    setDragging(false);
  };

  const onHeaderDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    winDragRef.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHeaderMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = winDragRef.current;
    if (!d) return;
    pendingWin.current = {
      x: d.px + (e.clientX - d.x),
      y: d.py + (e.clientY - d.y),
    };
    if (winFrame.current === null) {
      winFrame.current = requestAnimationFrame(() => {
        winFrame.current = null;
        const p = pendingWin.current;
        pendingWin.current = null;
        if (p) setPos(p);
      });
    }
  };

  const onHeaderUp = () => {
    winDragRef.current = null;
    if (winFrame.current !== null) {
      cancelAnimationFrame(winFrame.current);
      winFrame.current = null;
    }
    const p = pendingWin.current;
    pendingWin.current = null;
    if (p) setPos(p);
  };

  const selected = selectedId
    ? messages.find((m) => m.id === selectedId) ?? null
    : null;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex flex-col w-[min(1080px,94vw)] h-[min(720px,88vh)] rounded-2xl border border-th-border bg-th-panel shadow-2xl overflow-hidden window-enter"
        style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      >
        {/* Window header (drag handle) */}
        <div
          onPointerDown={onHeaderDown}
          onPointerMove={onHeaderMove}
          onPointerUp={onHeaderUp}
          onPointerCancel={onHeaderUp}
          className="h-11 px-4 flex items-center gap-3 border-b border-th-border-subtle bg-th-sidebar cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <GitFork className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="text-xs font-semibold text-th-text shrink-0">
            Conversation map
          </span>
          {conversationTitle && (
            <span className="text-[11px] text-th-muted truncate min-w-0">
              {conversationTitle}
            </span>
          )}

          <div
            className="ml-auto flex items-center gap-0.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Export */}
            <div className="relative" ref={exportRef}>
              <button
                onClick={() => setExportOpen((o) => !o)}
                disabled={messages.length === 0}
                title="Export chat"
                aria-label="Export chat"
                className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
              </button>
              {exportOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-th-border bg-th-panel shadow-xl z-50 p-3 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-th-faint mb-2 select-none">
                    Export chat
                  </div>

                  <div className="text-[10px] text-th-muted mb-1 select-none">Scope</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-th-surface mb-3">
                    {(
                      [
                        ['branch', 'This branch'],
                        ['all', 'All branches'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        onClick={() => setExportScope(value)}
                        className={`px-2 py-1.5 text-[11px] rounded-md transition-colors cursor-pointer ${
                          exportScope === value
                            ? 'bg-th-elevated text-th-text font-medium shadow-sm'
                            : 'text-th-muted hover:text-th-text'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="text-[10px] text-th-muted mb-1 select-none">Format</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-th-surface mb-3">
                    {(
                      [
                        ['json', 'JSON'],
                        ['md', 'Markdown'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        onClick={() => setExportFormat(value)}
                        className={`px-2 py-1.5 text-[11px] rounded-md transition-colors cursor-pointer ${
                          exportFormat === value
                            ? 'bg-th-elevated text-th-text font-medium shadow-sm'
                            : 'text-th-muted hover:text-th-text'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => void doExport()}
                    disabled={exporting}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-medium rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exporting
                      ? 'Exporting…'
                      : `Export ${exportScope === 'all' ? `all ${allBranches(messages).length} branches` : 'branch'}`}
                  </button>
                  <p className="mt-2 text-[10px] leading-4 text-th-faint select-none">
                    Includes only message roles and content — no model, time, or
                    provider data. "This branch" follows the selected node.
                  </p>
                </div>
              )}
            </div>
            <div className="w-px h-4 bg-th-border mx-1" />
            <button
              onClick={() => zoomBy(0.8)}
              title="Zoom out"
              aria-label="Zoom out"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="w-11 text-center text-[10px] font-mono text-th-muted tabular-nums select-none">
              {Math.round(view.k * 100)}%
            </span>
            <button
              onClick={() => zoomBy(1.25)}
              title="Zoom in"
              aria-label="Zoom in"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={fit}
              title="Fit to window"
              aria-label="Fit to window"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <div className="w-px h-4 bg-th-border mx-1" />
            <button
              onClick={onClose}
              title="Close"
              aria-label="Close conversation map"
              className="flex items-center justify-center w-8 h-8 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Graph */}
        <div ref={containerRef} className="flex-1 relative overflow-hidden bg-th-main map-dot-grid">
          {layout.nodes.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-th-faint">
              No messages yet.
            </div>
          ) : (
            <svg
              className="w-full h-full select-none"
              style={{ cursor: dragging || dragNode?.moved ? 'grabbing' : 'grab', touchAction: 'none' }}
              onPointerDown={onPanDown}
              onPointerMove={onPanMove}
              onPointerUp={onPanUp}
              onPointerCancel={onPanUp}
            >
              <g
                style={{
                  transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.k})`,
                  transformOrigin: '0 0',
                  willChange: 'transform',
                  transition: animating
                    ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : 'none',
                }}
              >
                {layout.edges.map((edge) => {
                  const active =
                    activePathIds.has(edge.parentId) &&
                    activePathIds.has(edge.childId);
                  // Endpoints follow any committed/live node offsets so
                  // connectors stay attached while branches are dragged.
                  const pOff = offsetFor(edge.parentId);
                  const cOff = offsetFor(edge.childId);
                  const x1 = edge.x1 + pOff.dx;
                  const y1 = edge.y1 + pOff.dy;
                  const x2 = edge.x2 + cOff.dx;
                  const y2 = edge.y2 + cOff.dy;
                  const dy = y2 - y1;
                  const cp1y = y1 + dy * 0.35;
                  const cp2y = y2 - dy * 0.35;
                  const d = `M ${x1} ${y1 + 9} C ${x1} ${cp1y}, ${x2} ${cp2y}, ${x2} ${y2 - 9}`;
                  return (
                    <path
                      key={edge.id}
                      d={d}
                      fill="none"
                      stroke={active ? 'var(--th-accent)' : 'var(--th-border-strong)'}
                      strokeWidth={active ? 2 : 1.5}
                      strokeLinecap="round"
                      opacity={active ? 0.95 : 0.65}
                      style={{
                        // CSS `d` transitions the curve geometry itself, so
                        // edges glide along with their nodes on layout changes.
                        d: `path("${d}")`,
                        transition: layoutSettled
                          ? 'd 340ms cubic-bezier(0.22, 1, 0.36, 1), stroke 160ms ease, stroke-width 160ms ease, opacity 160ms ease'
                          : 'stroke 160ms ease, stroke-width 160ms ease, opacity 160ms ease',
                      }}
                    />
                  );
                })}

                {layout.nodes.map((node) => {
                  const active = activePathIds.has(node.message.id);
                  const isSelected = selectedId === node.message.id;
                  const isHovered = hovered?.id === node.message.id;
                  const isFork = forkIds.has(node.message.id);
                  const isCompressed = isCompressionCheckpoint(node.message);
                  const isCheckpoint = Boolean(node.message.isCheckpoint && !isCompressed);
                  const nodeOff = offsetFor(node.message.id);
                  const liveDragging = Boolean(
                    dragNode?.moved && dragSubtreeIds?.has(node.message.id)
                  );

                  return (
                    <g
                      key={node.message.id}
                      // CSS transform (not the attribute) so positions glide
                      // smoothly when the layout reflows — e.g. a new reply
                      // pushes sibling branches apart. Manual drag offsets are
                      // added on top; live drags disable the transition so the
                      // node tracks the pointer 1:1.
                      style={{
                        transform: `translate(${node.x + nodeOff.dx}px, ${node.y + nodeOff.dy}px)`,
                        transition:
                          liveDragging || !layoutSettled
                            ? 'none'
                            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                      className={liveDragging ? 'cursor-grabbing' : 'cursor-pointer'}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        suppressClickRef.current = false;
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        dragRef.current = {
                          id: node.message.id,
                          pointerId: e.pointerId,
                          startX: e.clientX,
                          startY: e.clientY,
                          dx: 0,
                          dy: 0,
                          moved: false,
                        };
                      }}
                      onPointerMove={(e) => {
                        setHovered((h) =>
                          h && h.id === node.message.id
                            ? { ...h, clientX: e.clientX, clientY: e.clientY }
                            : h
                        );
                        const d = dragRef.current;
                        if (!d || d.id !== node.message.id || e.pointerId !== d.pointerId) return;
                        const dx = (e.clientX - d.startX) / view.k;
                        const dy = (e.clientY - d.startY) / view.k;
                        const moved =
                          d.moved ||
                          Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 3;
                        dragRef.current = { ...d, dx, dy, moved };
                        setDragNode({ id: d.id, dx, dy, moved });
                      }}
                      onPointerUp={(e) => {
                        const d = dragRef.current;
                        if (!d || e.pointerId !== d.pointerId) return;
                        dragRef.current = null;
                        if (d.moved) {
                          // Commit the live delta into permanent offsets for
                          // every node in the dragged subtree.
                          suppressClickRef.current = true;
                          const live = { dx: d.dx, dy: d.dy };
                          const ids = dragSubtreeIds ?? new Set([d.id]);
                          setNodeOffsets((prev) => {
                            const next = new Map(prev);
                            for (const id of ids) {
                              const o = next.get(id) ?? { dx: 0, dy: 0 };
                              next.set(id, { dx: o.dx + live.dx, dy: o.dy + live.dy });
                            }
                            return next;
                          });
                        }
                        setDragNode(null);
                      }}
                      onPointerCancel={() => {
                        dragRef.current = null;
                        setDragNode(null);
                      }}
                      onClick={() => {
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false;
                          return;
                        }
                        setSelectedId(node.message.id);
                      }}
                      onPointerEnter={(e) =>
                        setHovered({
                          id: node.message.id,
                          clientX: e.clientX,
                          clientY: e.clientY,
                        })
                      }
                      onPointerLeave={() => setHovered(null)}
                    >
                      {/* Pop-in wrapper: scales around the node center without
                          touching the positioned outer group. */}
                      <g
                        className="map-node-pop"
                        style={{ animationDelay: `${Math.min(node.depth * 45, 450)}ms` }}
                      >
                      {/* hit target */}
                      <circle r={14} fill="transparent" />

                      {isSelected && (
                        <circle
                          className="map-node-ping"
                          r={isCompressed ? 12 : 10}
                          fill="none"
                          stroke={isCompressed ? '#fbbf24' : '#34d399'}
                          strokeWidth={1.5}
                        />
                      )}

                      {isFork && (
                        <circle
                          r={13}
                          fill="none"
                          stroke={active ? '#10b981' : '#52525b'}
                          strokeWidth={1}
                          strokeDasharray="2 3"
                          opacity={0.7}
                        />
                      )}

                      {isCompressed ? (
                        <>
                          {/* Distinct diamond shape for compression checkpoints */}
                          <rect
                            x={isHovered || isSelected ? -8.5 : -7}
                            y={isHovered || isSelected ? -8.5 : -7}
                            width={isHovered || isSelected ? 17 : 14}
                            height={isHovered || isSelected ? 17 : 14}
                            rx={3}
                            transform="rotate(45)"
                            fill={active ? '#f59e0b' : '#78350f'}
                            stroke={active ? '#fde68a' : '#d97706'}
                            strokeWidth={1.6}
                          />
                          <circle
                            r={2}
                            fill={active ? '#fef3c7' : '#fbbf24'}
                          />
                          {isSelected && (
                            <rect
                              x={-11.5}
                              y={-11.5}
                              width={23}
                              height={23}
                              rx={4}
                              transform="rotate(45)"
                              fill="none"
                              stroke="#fbbf24"
                              strokeWidth={1.5}
                              opacity={0.85}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          {isCheckpoint && (
                            <circle
                              r={10.5}
                              fill="none"
                              stroke="#38bdf8"
                              strokeWidth={1.5}
                              opacity={0.9}
                            />
                          )}

                          <circle
                            r={isHovered || isSelected ? 8.5 : 6.5}
                            fill={active ? '#10b981' : '#52525b'}
                            stroke={active ? '#6ee7b7' : '#3f3f46'}
                            strokeWidth={1.5}
                            style={{ transition: 'r 140ms ease, fill 160ms ease' }}
                          />

                          {isSelected && (
                            <circle
                              r={13.5}
                              fill="none"
                              stroke="#34d399"
                              strokeWidth={1.5}
                              opacity={0.85}
                            />
                          )}
                        </>
                      )}
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Hover tooltip */}
          {hovered &&
            (() => {
              const m = messages.find((x) => x.id === hovered.id);
              if (!m) return null;
              const left = Math.max(
                8,
                Math.min(hovered.clientX + 16, window.innerWidth - 292)
              );
              const placeAbove = hovered.clientY > 210;
              const top = placeAbove
                ? hovered.clientY - 18
                : hovered.clientY + 18;
              return createPortal(
                <div
                  className="fixed z-[70] w-[276px] rounded-xl border border-th-border bg-th-panel/95 backdrop-blur px-3 py-2 shadow-xl pointer-events-none"
                  style={{
                    left,
                    top,
                    transform: placeAbove ? 'translateY(-100%)' : undefined,
                  }}
                >
                  <div className="text-[10px] uppercase tracking-wide text-th-muted mb-1 flex items-center gap-1.5">
                    {isCompressionCheckpoint(m) ? (
                      <span className="text-amber-500 font-semibold">
                        Compression Checkpoint · {m.compressedCount} msgs
                      </span>
                    ) : (
                      <>
                        <span>{roleLabel(m.role)}</span>
                        {m.isCheckpoint && (
                          <span className="text-sky-500 font-semibold">· Checkpoint</span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="text-[11px] leading-4 text-th-text max-h-36 overflow-hidden whitespace-pre-wrap break-words">
                    {m.content || '(empty message)'}
                  </p>
                </div>,
                document.body
              );
            })()}
          {/* Map legend */}
          {layout.nodes.length > 0 && (
            <div className="absolute bottom-3 left-3 flex items-center gap-3 px-2.5 py-1.5 rounded-lg bg-th-panel/90 border border-th-border text-[10px] text-th-muted pointer-events-none select-none">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Active
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-sky-400" />
                Checkpoint
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rotate-45 rounded-[1px] bg-amber-500" />
                Compressed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-dashed border-zinc-500" />
                Branch point
              </span>
            </div>
          )}
        </div>

        {/* Footer: selected node actions */}
        <div className="h-[76px] px-4 flex items-center gap-3 border-t border-th-border-subtle bg-th-sidebar shrink-0">
          {selected ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] uppercase tracking-wide text-th-muted mb-0.5 flex items-center gap-1.5">
                  {isCompressionCheckpoint(selected) ? (
                    <span className="text-amber-500 font-semibold flex items-center gap-1">
                      <Shrink className="w-3 h-3" />
                      Compression Checkpoint · {selected.compressedCount} messages
                    </span>
                  ) : (
                    <>
                      <span>{roleLabel(selected.role)}</span>
                      {selected.isCheckpoint && (
                        <span className="text-sky-500 font-semibold">· Checkpoint</span>
                      )}
                    </>
                  )}
                </div>
                <p className="text-xs leading-5 text-th-text-2 truncate">
                  {selected.content || '(empty message)'}
                </p>
              </div>
              {onToggleCheckpoint && !isCompressionCheckpoint(selected) && (
                <button
                  onClick={() => onToggleCheckpoint(selected.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg transition-colors cursor-pointer shrink-0 ${
                    selected.isCheckpoint
                      ? 'bg-sky-500/15 text-sky-500 hover:bg-sky-500/25'
                      : 'text-th-text-2 bg-th-surface hover:bg-th-elevated'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${selected.isCheckpoint ? 'fill-current' : ''}`} />
                  {selected.isCheckpoint ? 'Checkpoint saved' : 'Set checkpoint'}
                </button>
              )}
              <button
                onClick={() => onSelectBranch(selected.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg text-th-text-2 bg-th-surface hover:bg-th-elevated transition-colors cursor-pointer shrink-0"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                Jump to branch
              </button>
              <button
                onClick={() => openForkDialog(selected.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors cursor-pointer shrink-0"
              >
                <GitFork className="w-3.5 h-3.5" />
                Fork to new chat
              </button>
            </>
          ) : (
            <p className="text-[11px] text-th-faint">
              Hover a dot to read its message · drag a dot to move its branch · scroll to zoom · drag canvas to pan
            </p>
          )}
        </div>
      </div>

      {/* Fork confirmation dialog */}
      {forkDialog && (
        <ForkDialog
          defaultName={forkDialog.defaultName}
          onConfirm={(name) => {
            onForkToNewChat(forkDialog.messageId, name);
            setForkDialog(null);
          }}
          onCancel={() => setForkDialog(null)}
        />
      )}
    </div>
  );
};
