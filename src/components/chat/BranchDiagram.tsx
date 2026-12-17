import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  GitFork,
  CornerDownRight,
  ChevronUp,
  ChevronDown,
  Search,
  Bookmark,
  Shrink,
  Download,
} from 'lucide-react';
import { ChatMessage } from '../../types';
import {
  layoutTurns,
  isCompressionCheckpoint,
  type TreeLayoutNode,
  type TreeLayoutEdge,
} from '../../services/branches';
import {
  allBranches,
  branchToNode,
  exportFileName,
  saveTextFile,
  toJson,
  toMarkdown,
} from '../../services/export';
import { useDismissable } from '../../hooks/useToasts';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { matchShortcut } from '../../services/shortcuts';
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
  /** Rebindable shortcut that focuses the map search box. */
  searchShortcut?: string;
}

interface View {
  k: number;
  tx: number;
  ty: number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

// Minimap overlay: fixed pixel size, world scaled to fit inside.
const MINIMAP_W = 190;
const MINIMAP_H = 128;
const MINIMAP_PAD = 12;

const roleLabel = (role: ChatMessage['role']) =>
  role === 'user' ? 'You' : role === 'assistant' ? 'Assistant' : 'System';

type DragNodeState = { id: string; dx: number; dy: number; moved: boolean } | null;

/** Committed node offset + live drag delta, shared by edges and nodes. */
const offsetDelta = (
  id: string,
  nodeOffsets: Map<string, { dx: number; dy: number }>,
  dragNode: DragNodeState,
  dragSubtreeIds: Set<string> | null
) => {
  const committed = nodeOffsets.get(id);
  const live = dragNode && dragSubtreeIds?.has(id) ? dragNode : null;
  return {
    dx: (committed?.dx ?? 0) + (live?.dx ?? 0),
    dy: (committed?.dy ?? 0) + (live?.dy ?? 0),
  };
};

interface MapLayerProps {
  /** Turn-node ids lying on the active path. */
  activeIds: Set<string>;
  nodeOffsets: Map<string, { dx: number; dy: number }>;
  dragNode: DragNodeState;
  dragSubtreeIds: Set<string> | null;
  layoutSettled: boolean;
}

// Memoized so pan/zoom frames (which only change `view`) skip re-rendering
// every edge and node — by far the heaviest part of the SVG.
const MapEdges = React.memo(function MapEdges({
  edges,
  activeIds,
  nodeOffsets,
  dragNode,
  dragSubtreeIds,
  layoutSettled,
}: MapLayerProps & { edges: TreeLayoutEdge[] }) {
  // During a node drag the `d` transition would make connectors trail the
  // nodes — drop it so edges track 1:1 and only glide on layout changes.
  const liveDragging = Boolean(dragNode?.moved);
  return (
    <>
      {edges.map((edge) => {
        const active =
          activeIds.has(edge.parentId) && activeIds.has(edge.childId);
        // Endpoints follow any committed/live node offsets so connectors
        // stay attached while branches are dragged.
        const pOff = offsetDelta(edge.parentId, nodeOffsets, dragNode, dragSubtreeIds);
        const cOff = offsetDelta(edge.childId, nodeOffsets, dragNode, dragSubtreeIds);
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
              // CSS `d` transitions the curve geometry itself, so edges
              // glide along with their nodes on layout changes.
              d: `path("${d}")`,
              transition: liveDragging || !layoutSettled
                ? 'stroke 160ms ease, stroke-width 160ms ease, opacity 160ms ease'
                : 'd 340ms cubic-bezier(0.22, 1, 0.36, 1), stroke 160ms ease, stroke-width 160ms ease, opacity 160ms ease',
            }}
          />
        );
      })}
    </>
  );
});

interface MapNodesProps extends MapLayerProps {
  nodes: TreeLayoutNode[];
  selectedId: string | null;
  hoveredId: string | null;
  forkIds: Set<string>;
  matchIds: Set<string>;
  onNodeDown: (id: string, e: React.PointerEvent<SVGGElement>) => void;
  onNodeMove: (id: string, e: React.PointerEvent<SVGGElement>) => void;
  onNodeUp: (e: React.PointerEvent<SVGGElement>) => void;
  onNodeCancel: () => void;
  onNodeClick: (id: string) => void;
  onNodeEnter: (id: string, e: React.PointerEvent<SVGGElement>) => void;
  onNodeLeave: () => void;
}

const MapNodes = React.memo(function MapNodes({
  nodes,
  activeIds,
  selectedId,
  hoveredId,
  forkIds,
  matchIds,
  nodeOffsets,
  dragNode,
  dragSubtreeIds,
  layoutSettled,
  onNodeDown,
  onNodeMove,
  onNodeUp,
  onNodeCancel,
  onNodeClick,
  onNodeEnter,
  onNodeLeave,
}: MapNodesProps) {
  return (
    <>
      {nodes.map((node) => {
        const id = node.id;
        const active = activeIds.has(id);
        const isSelected = selectedId === id;
        const isHovered = hoveredId === id;
        const isFork = forkIds.has(id);
        const isMatch = matchIds.has(id);
        const flagMsgs = [node.prompt, node.reply, node.message].filter(
          (m): m is ChatMessage => Boolean(m)
        );
        const isCompressed = flagMsgs.some((m) => isCompressionCheckpoint(m));
        const isCheckpoint =
          !isCompressed && flagMsgs.some((m) => Boolean(m.isCheckpoint));
        const nodeOff = offsetDelta(id, nodeOffsets, dragNode, dragSubtreeIds);
        const liveDragging = Boolean(dragNode?.moved && dragSubtreeIds?.has(id));

        return (
          <g
            key={id}
            // CSS transform (not the attribute) so positions glide smoothly
            // when the layout reflows — e.g. a new reply pushes sibling
            // branches apart. Manual drag offsets are added on top; live
            // drags disable the transition so the node tracks the pointer.
            style={{
              transform: `translate(${node.x + nodeOff.dx}px, ${node.y + nodeOff.dy}px)`,
              transition:
                liveDragging || !layoutSettled
                  ? 'none'
                  : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className={liveDragging ? 'cursor-grabbing' : 'cursor-pointer'}
            onPointerDown={(e) => onNodeDown(id, e)}
            onPointerMove={(e) => onNodeMove(id, e)}
            onPointerUp={onNodeUp}
            onPointerCancel={onNodeCancel}
            onClick={() => onNodeClick(id)}
            onPointerEnter={(e) => onNodeEnter(id, e)}
            onPointerLeave={onNodeLeave}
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

            {isMatch && (
              <>
                <circle
                  r={18}
                  fill="none"
                  stroke="var(--th-accent)"
                  strokeWidth={1.2}
                  opacity={0.35}
                  className="map-node-glow"
                />
                <circle
                  r={13.5}
                  fill="none"
                  stroke="var(--th-accent-hover)"
                  strokeWidth={2}
                  opacity={0.95}
                  className="map-node-glow"
                />
              </>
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
    </>
  );
});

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
  searchShortcut = '/',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const [viewSize, setViewSize] = useState({ w: 0, h: 0 });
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
  const [query, setQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'branch' | 'all'>('branch');
  const [exportFormat, setExportFormat] = useState<'json' | 'md'>('json');
  const [exporting, setExporting] = useState(false);
  const exportRef = useDismissable(exportOpen, () => setExportOpen(false));

  // Escape closes the map via the shared stack; the export popover registers
  // later so it consumes the key first. Text fields keep their own Escape.
  useEscapeClose(isOpen, (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
    onClose();
  });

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
  const miniSvgRef = useRef<SVGSVGElement | null>(null);
  const minimapDrag = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  // Latest-value mirrors so the memoized node callbacks stay referentially
  // stable (and MapNodes doesn't re-render on every pan frame).
  const viewKRef = useRef(view.k);
  const dragSubtreeIdsRef = useRef<Set<string> | null>(null);

  useEffect(
    () => () => {
      if (panFrame.current !== null) cancelAnimationFrame(panFrame.current);
      if (winFrame.current !== null) cancelAnimationFrame(winFrame.current);
    },
    []
  );

  const layout = useMemo(() => layoutTurns(messages), [messages]);

  // Node ids (turn ids) whose representative message is on the active path.
  const activeNodeIds = useMemo(
    () =>
      new Set(
        layout.nodes
          .filter((n) => activePathIds.has(n.message.id))
          .map((n) => n.id)
      ),
    [layout, activePathIds]
  );

  // Message id → containing turn-node id (first wins for shared prompts).
  const turnIdByMsg = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of layout.nodes) {
      for (const m of [n.message, n.prompt, n.reply]) {
        if (m && !map.has(m.id)) map.set(m.id, n.id);
      }
    }
    return map;
  }, [layout]);

  const selectedNode = selectedId
    ? (layout.nodes.find((n) => n.id === selectedId) ?? null)
    : null;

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

  viewKRef.current = view.k;
  dragSubtreeIdsRef.current = dragSubtreeIds;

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

  // Branch points in turn space: a node with more than one child turn.
  const forkIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of layout.edges) {
      counts.set(e.parentId, (counts.get(e.parentId) ?? 0) + 1);
    }
    const ids = new Set<string>();
    counts.forEach((n, id) => {
      if (n > 1) ids.add(id);
    });
    return ids;
  }, [layout]);

  // Matching messages in conversation order — powers both the node glow and
  // the prev/next result navigation.
  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [] as ChatMessage[];
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [query, messages]);

  // Turn nodes containing a matching message (prompt or reply side).
  const matchIds = useMemo(() => {
    const msgIds = new Set(searchMatches.map((m) => m.id));
    const ids = new Set<string>();
    for (const n of layout.nodes) {
      if (
        msgIds.has(n.message.id) ||
        (n.prompt && msgIds.has(n.prompt.id)) ||
        (n.reply && msgIds.has(n.reply.id))
      ) {
        ids.add(n.id);
      }
    }
    return ids;
  }, [searchMatches, layout]);

  useEffect(() => setMatchIndex(0), [query]);

  // Dot grid is an SVG <pattern> filled over the visible world rect — the
  // browser tiles it on the GPU, so panning/zooming costs nothing per frame
  // and offscreen dots are culled natively.
  const dotRect = useMemo(() => {
    const k = view.k || 1;
    const m = 60; // world-unit overscan so dots never pop in at edges
    return {
      x: (-view.tx - m) / k,
      y: (-view.ty - m) / k,
      w: (viewSize.w + m * 2) / k,
      h: (viewSize.h + m * 2) / k,
    };
  }, [view, viewSize]);

  // Rough whole-graph overview for the minimap: world bounds scaled into a
  // small fixed box plus a world→mini coordinate helper. Static paths are
  // memoized WITHOUT `view` so pan/zoom frames only recompute the tiny
  // viewport rectangle below instead of rebuilding every path string.
  const minimap = useMemo(() => {
    if (!viewSize.w || !viewSize.h || layout.nodes.length === 0) return null;
    const pad = 50;
    const worldX = layout.minX - pad;
    const worldY = layout.minY - pad;
    const worldW = Math.max(layout.width + pad * 2, 1);
    const worldH = Math.max(layout.height + pad * 2, 1);
    const availW = MINIMAP_W - MINIMAP_PAD * 2;
    const availH = MINIMAP_H - MINIMAP_PAD * 2;
    const s = Math.min(availW / worldW, availH / worldH);
    const ox = MINIMAP_PAD + (availW - worldW * s) / 2;
    const oy = MINIMAP_PAD + (availH - worldH * s) / 2;
    const toX = (wx: number) => ox + (wx - worldX) * s;
    const toY = (wy: number) => oy + (wy - worldY) * s;
    const toWorld = (mx: number, my: number) => ({
      x: worldX + (mx - ox) / s,
      y: worldY + (my - oy) / s,
    });

    let edges = '';
    for (const e of layout.edges) {
      edges += `M${toX(e.x1)} ${toY(e.y1)}L${toX(e.x2)} ${toY(e.y2)}`;
    }

    const r = 2;
    const dot = `m ${-r} 0a ${r} ${r} 0 0 1 ${r * 2} 0a ${r} ${r} 0 0 1 ${-r * 2} 0`;
    let nodesActive = '';
    let nodesIdle = '';
    for (const n of layout.nodes) {
      const d = `M${toX(n.x)} ${toY(n.y)}${dot}`;
      if (activeNodeIds.has(n.id)) nodesActive += d;
      else nodesIdle += d;
    }

    return {
      edges,
      nodesActive,
      nodesIdle,
      toWorld,
      toX,
      toY,
    };
  }, [layout, viewSize, activeNodeIds]);

  // Viewport rectangle inside the minimap — the only part that changes
  // during pan/zoom, and it's just a few clamp() calls.
  const minimapVp = useMemo(() => {
    if (!minimap) return null;
    const k = view.k;
    const vx0 = clamp(minimap.toX(-view.tx / k), 0, MINIMAP_W);
    const vx1 = clamp(minimap.toX((viewSize.w - view.tx) / k), 0, MINIMAP_W);
    const vy0 = clamp(minimap.toY(-view.ty / k), 0, MINIMAP_H);
    const vy1 = clamp(minimap.toY((viewSize.h - view.ty) / k), 0, MINIMAP_H);
    return {
      x: Math.min(vx0, vx1),
      y: Math.min(vy0, vy1),
      w: Math.abs(vx1 - vx0),
      h: Math.abs(vy1 - vy0),
    };
  }, [minimap, view, viewSize]);

  const centerOnMini = (clientX: number, clientY: number) => {
    const el = miniSvgRef.current;
    if (!el || !minimap || !viewSize.w || !viewSize.h) return;
    const rect = el.getBoundingClientRect();
    const wpt = minimap.toWorld(clientX - rect.left, clientY - rect.top);
    setAnimating(false);
    setView((v) => ({
      ...v,
      tx: viewSize.w / 2 - wpt.x * v.k,
      ty: viewSize.h / 2 - wpt.y * v.k,
    }));
  };

  const onMiniDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !minimap) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    minimapDrag.current = e.pointerId;
    centerOnMini(e.clientX, e.clientY);
  };

  const onMiniMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (minimapDrag.current !== e.pointerId) return;
    centerOnMini(e.clientX, e.clientY);
  };

  const onMiniUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (minimapDrag.current === e.pointerId) minimapDrag.current = null;
  };

  // Center the main view on a node (used by search result navigation).
  const centerOnNode = (id: string) => {
    const node = layout.nodes.find((n) => n.id === id);
    if (!node || !viewSize.w || !viewSize.h) return;
    const off = offsetFor(id);
    const wx = node.x + off.dx;
    const wy = node.y + off.dy;
    setAnimating(true);
    setSelectedId(id);
    setView((v) => ({
      ...v,
      tx: viewSize.w / 2 - wx * v.k,
      ty: viewSize.h / 2 - wy * v.k,
    }));
  };

  const gotoMatch = (dir: 1 | -1) => {
    const len = searchMatches.length;
    if (!len) return;
    const next = (((matchIndex + dir) % len) + len) % len;
    setMatchIndex(next);
    const turnId = turnIdByMsg.get(searchMatches[next].id);
    if (turnId) centerOnNode(turnId);
  };

  // Stable node interaction callbacks — kept referentially constant so the
  // memoized MapNodes layer only re-renders when its data props change.
  const handleNodeDown = useCallback(
    (_id: string, e: React.PointerEvent<SVGGElement>) => {
      // Nodes aren't draggable — just keep the press from starting a canvas
      // pan and reset the click-suppression flag.
      e.stopPropagation();
      suppressClickRef.current = false;
    },
    []
  );

  const handleNodeMove = useCallback(
    (id: string, e: React.PointerEvent<SVGGElement>) => {
      setHovered((h) =>
        h && h.id === id ? { ...h, clientX: e.clientX, clientY: e.clientY } : h
      );
      const d = dragRef.current;
      if (!d || d.id !== id || e.pointerId !== d.pointerId) return;
      const k = viewKRef.current;
      const dx = (e.clientX - d.startX) / k;
      const dy = (e.clientY - d.startY) / k;
      const moved =
        d.moved ||
        Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 3;
      dragRef.current = { ...d, dx, dy, moved };
      setDragNode({ id: d.id, dx, dy, moved });
    },
    []
  );

  const handleNodeUp = useCallback((e: React.PointerEvent<SVGGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    dragRef.current = null;
    if (d.moved) {
      // Commit the live delta into permanent offsets for every node in the
      // dragged subtree.
      suppressClickRef.current = true;
      const live = { dx: d.dx, dy: d.dy };
      const ids = dragSubtreeIdsRef.current ?? new Set([d.id]);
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
  }, []);

  const handleNodeCancel = useCallback(() => {
    dragRef.current = null;
    setDragNode(null);
  }, []);

  const handleNodeClick = useCallback((id: string) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setSelectedId(id);
  }, []);

  const handleNodeEnter = useCallback(
    (id: string, e: React.PointerEvent<SVGGElement>) => {
      setHovered({ id, clientX: e.clientX, clientY: e.clientY });
    },
    []
  );

  const handleNodeLeave = useCallback(() => setHovered(null), []);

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
      frame = requestAnimationFrame(() => {
        const el = containerRef.current;
        if (el) setViewSize({ w: el.clientWidth, h: el.clientHeight });
        fit();
      });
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

  const openForkDialog = (messageId: string, snippetOverride?: string) => {
    const msg = messages.find((m) => m.id === messageId);
    const snippet =
      snippetOverride ||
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
                selectedNode?.message.id ??
                  messages[messages.length - 1]?.id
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
        let dx = 0;
        let dy = 0;
        if (held.has('ArrowLeft') || held.has('a') || held.has('A')) dx += 1;
        if (held.has('ArrowRight') || held.has('d') || held.has('D')) dx -= 1;
        if (held.has('ArrowUp') || held.has('w') || held.has('W')) dy += 1;
        if (held.has('ArrowDown') || held.has('s') || held.has('S')) dy -= 1;
        const len = Math.hypot(dx, dy) || 1;
        const step = SPEED * dt;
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
    const isPanKey = (key: string) => PAN_KEYS.has(key);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target?.closest(
        'input, textarea, select, [contenteditable="true"]'
      );
      // Space zooms in, Shift zooms out — one step per keypress, holding the
      // key repeats via keydown auto-repeat.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !typing) {
        if (e.key === ' ') {
          e.preventDefault();
          zoomBy(1.15);
          return;
        }
        if (e.key === 'Shift') {
          e.preventDefault();
          zoomBy(0.87);
          return;
        }
      }
      // The map's own search shortcut (default "/") focuses the search box.
      // It only exists while the map is open, and App skips its composer
      // shortcut while the map is open, so the two never conflict.
      if (matchShortcut(e, searchShortcut)) {
        const el = searchInputRef.current;
        if (!el) return;
        // Typing inside any field (including this search box) must insert the
        // character — the shortcut only fires from outside inputs.
        if (target?.closest('input, textarea, select, [contenteditable="true"]'))
          return;
        e.preventDefault();
        el.focus();
        el.select();
        return;
      }
      if (!isPanKey(e.key) || e.ctrlKey || e.metaKey || e.altKey || typing)
        return;
      e.preventDefault();
      heldPanKeys.current.add(e.key);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldPanKeys.current.delete(e.key);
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
  }, [isOpen, onClose, searchShortcut]);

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
    if ((e.target as HTMLElement).closest('button, input, textarea, select')) return;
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

  const selected = selectedNode?.message ?? null;
  // Message carrying the checkpoint/compression flags for the selected node.
  const selectedFlagMsg = selectedNode
    ? ([selectedNode.prompt, selectedNode.reply, selectedNode.message].find(
        (m): m is ChatMessage =>
          Boolean(m && (m.isCheckpoint || isCompressionCheckpoint(m)))
      ) ?? selectedNode.message)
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
          className="h-12 px-4 flex items-center gap-3 border-b border-th-border-subtle bg-th-sidebar cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <GitFork className="w-4 h-4 text-emerald-500 shrink-0" />

          {/* Search across every branch; matches glow on the map.
              Arrows on the right cycle through results. */}
          <div className="flex items-center gap-1 ml-3 flex-1 min-w-0 rounded-xl border border-th-border bg-th-surface px-2 py-1 no-drag">
            <Search className="w-4 h-4 text-th-muted shrink-0" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setQuery('');
                }
                if (e.key === 'Enter' && searchMatches.length) {
                  e.preventDefault();
                  gotoMatch(e.shiftKey ? -1 : 1);
                }
              }}
              placeholder='Search — press "/"'
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-[13px] text-th-text placeholder:text-th-faint focus:outline-none"
            />
            {query.trim() !== '' && (
              <span className="text-[10px] font-mono text-th-muted shrink-0 tabular-nums">
                {searchMatches.length
                  ? `${Math.min(matchIndex, searchMatches.length - 1) + 1}/${searchMatches.length}`
                  : '0'}
              </span>
            )}
            <div className="flex flex-col shrink-0">
              <button
                onClick={() => gotoMatch(-1)}
                disabled={!searchMatches.length}
                title="Previous match"
                aria-label="Previous match"
                className="flex items-center justify-center w-5 h-3.5 rounded text-th-muted hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => gotoMatch(1)}
                disabled={!searchMatches.length}
                title="Next match"
                aria-label="Next match"
                className="flex items-center justify-center w-5 h-3.5 rounded text-th-muted hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="ml-auto flex items-center gap-1"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Export */}
            <div className="relative" ref={exportRef}>
              <button
                onClick={() => setExportOpen((o) => !o)}
                disabled={messages.length === 0}
                title="Export chat"
                aria-label="Export chat"
                className="flex items-center justify-center w-9 h-9 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
              className="flex items-center justify-center w-9 h-9 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="w-12 text-center text-[10px] font-mono text-th-muted tabular-nums select-none">
              {Math.round(view.k * 100)}%
            </span>
            <button
              onClick={() => zoomBy(1.25)}
              title="Zoom in"
              aria-label="Zoom in"
              className="flex items-center justify-center w-9 h-9 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={fit}
              title="Fit to window"
              aria-label="Fit to window"
              className="flex items-center justify-center w-9 h-9 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <div className="w-px h-4 bg-th-border mx-1" />
            <button
              onClick={onClose}
              title="Close"
              aria-label="Close conversation map"
              className="flex items-center justify-center w-9 h-9 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Graph */}
        <div ref={containerRef} className="flex-1 relative overflow-hidden bg-th-main">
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
                    ? 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : 'none',
                }}
              >
                {/* Dot grid: SVG pattern tiled by the GPU over the visible
                    world rect — pans/zooms with the graph for free. */}
                <defs>
                  <pattern
                    id="quite-map-dots"
                    width="26"
                    height="26"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="1.4"
                      cy="1.4"
                      r="1.4"
                      style={{ fill: 'var(--th-border-strong)' }}
                    />
                  </pattern>
                </defs>
                <rect
                  x={dotRect.x}
                  y={dotRect.y}
                  width={dotRect.w}
                  height={dotRect.h}
                  fill="url(#quite-map-dots)"
                  opacity={0.65}
                />

                <MapEdges
                  edges={layout.edges}
                  activeIds={activeNodeIds}
                  nodeOffsets={nodeOffsets}
                  dragNode={dragNode}
                  dragSubtreeIds={dragSubtreeIds}
                  layoutSettled={layoutSettled}
                />
                <MapNodes
                  nodes={layout.nodes}
                  activeIds={activeNodeIds}
                  selectedId={selectedId}
                  hoveredId={hovered?.id ?? null}
                  forkIds={forkIds}
                  matchIds={matchIds}
                  nodeOffsets={nodeOffsets}
                  dragNode={dragNode}
                  dragSubtreeIds={dragSubtreeIds}
                  layoutSettled={layoutSettled}
                  onNodeDown={handleNodeDown}
                  onNodeMove={handleNodeMove}
                  onNodeUp={handleNodeUp}
                  onNodeCancel={handleNodeCancel}
                  onNodeClick={handleNodeClick}
                  onNodeEnter={handleNodeEnter}
                  onNodeLeave={handleNodeLeave}
                />
              </g>
            </svg>
          )}

          {/* Hover tooltip */}
          {hovered &&
            (() => {
              const node = layout.nodes.find((n) => n.id === hovered.id);
              if (!node) return null;
              const flagMsg =
                ([node.prompt, node.reply, node.message].find(
                  (m): m is ChatMessage =>
                    Boolean(m && (m.isCheckpoint || isCompressionCheckpoint(m)))
                ) as ChatMessage | undefined) ?? node.message;
              const isPair = Boolean(node.reply);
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
                  {(isCompressionCheckpoint(flagMsg) ||
                    flagMsg.isCheckpoint ||
                    !isPair) && (
                    <div className="text-[10px] uppercase tracking-wide text-th-muted mb-1 flex items-center gap-1.5">
                      {isCompressionCheckpoint(flagMsg) ? (
                        <span className="text-amber-500 font-semibold">
                          Compression Checkpoint · {flagMsg.compressedCount} msgs
                        </span>
                      ) : (
                        <>
                          {!isPair && (
                            <span>{roleLabel(node.message.role)}</span>
                          )}
                          {flagMsg.isCheckpoint && (
                            <span className="text-sky-500 font-semibold">· Checkpoint</span>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {isPair ? (
                    <div className="space-y-1.5">
                      <div>
                        <div className="text-[9px] uppercase tracking-wide text-th-faint mb-0.5">
                          {roleLabel(node.prompt!.role)}
                        </div>
                        <p className="text-[11px] leading-4 text-th-text max-h-24 overflow-hidden whitespace-pre-wrap break-words">
                          {node.prompt!.content || '(empty message)'}
                        </p>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase tracking-wide text-th-faint mb-0.5">
                          {roleLabel(node.reply!.role)}
                        </div>
                        <p className="text-[11px] leading-4 text-th-text max-h-24 overflow-hidden whitespace-pre-wrap break-words">
                          {node.reply!.content || '(empty message)'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] leading-4 text-th-text max-h-36 overflow-hidden whitespace-pre-wrap break-words">
                      {node.message.content || '(empty message)'}
                    </p>
                  )}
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

          {/* Minimap: rough whole-graph overview with the live viewport.
              Drag/click to pan the main view. */}
          {minimap && minimapVp && (
            <div className="absolute top-3 right-3 z-10 rounded-xl border border-th-border bg-th-panel/90 backdrop-blur-sm shadow-lg p-1.5">
              <svg
                ref={miniSvgRef}
                width={MINIMAP_W}
                height={MINIMAP_H}
                viewBox={`0 0 ${MINIMAP_W} ${MINIMAP_H}`}
                className="block rounded-lg cursor-crosshair"
                style={{ touchAction: 'none' }}
                onPointerDown={onMiniDown}
                onPointerMove={onMiniMove}
                onPointerUp={onMiniUp}
                onPointerCancel={onMiniUp}
              >
                <path
                  d={minimap.edges}
                  fill="none"
                  stroke="var(--th-border-strong)"
                  strokeWidth={0.6}
                  opacity={0.7}
                />
                <path d={minimap.nodesIdle} fill="var(--th-muted)" opacity={0.75} />
                <path d={minimap.nodesActive} fill="var(--th-accent)" opacity={0.95} />
                <rect
                  x={minimapVp.x}
                  y={minimapVp.y}
                  width={minimapVp.w}
                  height={minimapVp.h}
                  rx={2}
                  fill="var(--th-accent-soft)"
                  stroke="var(--th-accent)"
                  strokeWidth={1}
                  opacity={0.9}
                  pointerEvents="none"
                />
              </svg>
            </div>
          )}
        </div>

        {/* Footer: selected node actions */}
        <div className="h-[76px] px-4 flex items-center gap-3 border-t border-th-border-subtle bg-th-sidebar shrink-0">
          {selectedNode ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] uppercase tracking-wide text-th-muted mb-0.5 flex items-center gap-1.5">
                  {selectedFlagMsg && isCompressionCheckpoint(selectedFlagMsg) ? (
                    <span className="text-amber-500 font-semibold flex items-center gap-1">
                      <Shrink className="w-3 h-3" />
                      Compression Checkpoint · {selectedFlagMsg.compressedCount} messages
                    </span>
                  ) : (
                    <>
                      <span>
                        {selectedNode.reply
                          ? `${roleLabel(selectedNode.prompt!.role)} → ${roleLabel(selectedNode.reply.role)}`
                          : roleLabel(selected!.role)}
                      </span>
                      {selectedFlagMsg?.isCheckpoint && (
                        <span className="text-sky-500 font-semibold">· Checkpoint</span>
                      )}
                    </>
                  )}
                </div>
                {selectedNode.reply ? (
                  <div className="space-y-0.5">
                    <p className="text-xs leading-5 text-th-text-2 truncate">
                      <span className="text-th-faint">You: </span>
                      {selectedNode.prompt?.content || '(empty message)'}
                    </p>
                    <p className="text-xs leading-5 text-th-text-2 truncate">
                      <span className="text-th-faint">Assistant: </span>
                      {selectedNode.reply.content || '(empty message)'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs leading-5 text-th-text-2 truncate">
                    {selected?.content || '(empty message)'}
                  </p>
                )}
              </div>
              {onToggleCheckpoint &&
                selectedFlagMsg &&
                !isCompressionCheckpoint(selectedFlagMsg) && (
                <button
                  onClick={() => onToggleCheckpoint(selectedFlagMsg.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg transition-colors cursor-pointer shrink-0 ${
                    selectedFlagMsg.isCheckpoint
                      ? 'bg-sky-500/15 text-sky-500 hover:bg-sky-500/25'
                      : 'text-th-text-2 bg-th-surface hover:bg-th-elevated'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${selectedFlagMsg.isCheckpoint ? 'fill-current' : ''}`} />
                  {selectedFlagMsg.isCheckpoint ? 'Checkpoint saved' : 'Set checkpoint'}
                </button>
              )}
              <button
                onClick={() => onSelectBranch(selected!.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg text-th-text-2 bg-th-surface hover:bg-th-elevated transition-colors cursor-pointer shrink-0"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                Jump to branch
              </button>
              <button
                onClick={() =>
                  openForkDialog(selected!.id, selectedNode.prompt?.content)
                }
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition-colors cursor-pointer shrink-0"
              >
                <GitFork className="w-3.5 h-3.5" />
                Fork to new chat
              </button>
            </>
          ) : (
            <p className="text-[11px] text-th-faint">
              Hover a dot to read its message · scroll, Space, or Shift to zoom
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
