import { ChatMessage, Conversation } from '../types';

/**
 * Conversations are stored as a flat list of message nodes. Every node points at
 * its parent via `parentId`, so multiple nodes can share a parent and form
 * sibling branches. The visible conversation is the path from a root to
 * `activeLeafId`.
 */

export function parentKey(m: ChatMessage): string | null {
  return m.parentId ?? null;
}

export function isCompressionCheckpoint(m: ChatMessage): boolean {
  return Boolean(m.isCheckpoint && (m.compressedCount ?? 0) > 0);
}

/**
 * Rough token estimate (~4 chars per token + per-message overhead) used for
 * context-budget awareness and optional auto-compression.
 */
export function estimateTokens(messages: ChatMessage[]): number {
  let chars = 0;
  for (const m of messages) {
    chars += (m.content?.length ?? 0) + 16;
  }
  return Math.ceil(chars / 4);
}

/**
 * Slices a linear conversation path so the AI only receives messages from the
 * latest compression checkpoint onwards, replacing earlier turns with a
 * standard user/assistant checkpoint pair so the single top-level system
 * prompt (and prompt-cache prefix) stays intact across all providers.
 */
export function buildContextForAI(path: ChatMessage[]): ChatMessage[] {
  let lastCompressionIdx = -1;
  const checkpoints: ChatMessage[] = [];
  for (let i = 0; i < path.length; i++) {
    if (isCompressionCheckpoint(path[i])) {
      lastCompressionIdx = i;
      checkpoints.push(path[i]);
    }
  }
  if (lastCompressionIdx === -1) return path;

  const totalCompressed = checkpoints.reduce(
    (sum, cp) => sum + (cp.compressedCount ?? 0),
    0
  );
  const combinedSummary =
    checkpoints.length === 1
      ? checkpoints[0].content
      : checkpoints
          .map(
            (cp, idx) =>
              `### Checkpoint ${idx + 1} (${cp.compressedCount} messages)\n${cp.content}`
          )
          .join('\n\n');

  const lastCp = checkpoints[checkpoints.length - 1];
  const summaryUser: ChatMessage = {
    id: `${lastCp.id}-ctx-u`,
    role: 'user',
    content: `[Conversation Checkpoint — summary of ${totalCompressed} earlier messages]:\n\n${combinedSummary}`,
    timestamp: lastCp.timestamp,
  };
  const summaryAck: ChatMessage = {
    id: `${lastCp.id}-ctx-a`,
    role: 'assistant',
    content: 'Understood. I have the context from the checkpoint summary and will continue from here.',
    timestamp: lastCp.timestamp,
  };
  return [summaryUser, summaryAck, ...path.slice(lastCompressionIdx + 1)];
}

export function getActivePath(
  messages: ChatMessage[],
  leafId?: string | null
): ChatMessage[] {
  if (!messages || messages.length === 0) return [];
  const byId = new Map(messages.map((m) => [m.id, m]));

  let leaf = leafId ? byId.get(leafId) : undefined;
  if (!leaf) {
    // Fall back to the newest node that has no children.
    const usedAsParent = new Set(
      messages.map((m) => m.parentId).filter((id): id is string => !!id)
    );
    const candidates = messages.filter((m) => !usedAsParent.has(m.id));
    const pool = candidates.length ? candidates : messages;
    leaf = pool[pool.length - 1];
  }
  if (!leaf) return [];

  const path: ChatMessage[] = [];
  const seen = new Set<string>();
  let cur: ChatMessage | undefined = leaf;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.push(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return path.reverse();
}

/**
 * Returns the chain from a root down to `id`, inclusive. Unlike getActivePath
 * this never falls back to another node, so passing null means "no context
 * yet" — the correct context when editing the very first message.
 */
export function getPathTo(
  messages: ChatMessage[],
  id?: string | null
): ChatMessage[] {
  if (!messages || messages.length === 0 || !id) return [];
  const byId = new Map(messages.map((m) => [m.id, m]));

  const path: ChatMessage[] = [];
  const seen = new Set<string>();
  let cur: ChatMessage | undefined = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.push(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return path.reverse();
}

export function getSiblings(messages: ChatMessage[], id: string): ChatMessage[] {
  const node = messages.find((m) => m.id === id);
  if (!node) return [];
  const key = parentKey(node);
  return messages.filter((m) => parentKey(m) === key);
}

export function getSiblingInfo(
  messages: ChatMessage[],
  id: string
): { index: number; total: number } | null {
  const siblings = getSiblings(messages, id);
  if (siblings.length === 0) return null;
  return {
    index: siblings.findIndex((s) => s.id === id),
    total: siblings.length,
  };
}

/** Follows the newest child at every step down from `id`. */
export function deepestLeaf(
  messages: ChatMessage[],
  id: string
): ChatMessage | undefined {
  const byId = new Map(messages.map((m) => [m.id, m]));
  let cur = byId.get(id);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    const kids = messages.filter((m) => m.parentId === cur!.id);
    if (kids.length === 0) return cur;
    cur = kids[kids.length - 1];
  }
  return cur;
}

/** Returns flat rows in tree order with their nesting depth. */export function flattenTree(
  messages: ChatMessage[]
): Array<{ message: ChatMessage; depth: number }> {
  const children = new Map<string | null, ChatMessage[]>();
  for (const m of messages) {
    const key = parentKey(m);
    const list = children.get(key);
    if (list) list.push(m);
    else children.set(key, [m]);
  }

  const rows: Array<{ message: ChatMessage; depth: number }> = [];
  const seen = new Set<string>();

  const walk = (parentId: string | null, depth: number) => {
    for (const m of children.get(parentId) ?? []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      rows.push({ message: m, depth });
      walk(m.id, depth + 1);
    }
  };

  walk(null, 0);
  // Orphans (parent id pointing nowhere) still deserve to show up.
  for (const m of messages) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      rows.push({ message: m, depth: 0 });
    }
  }
  return rows;
}

/**
 * Converts pre-tree conversations (a linear list, optionally with `variants`)
 * into branchable nodes. Old variants become sibling nodes so they survive as
 * real branches instead of disappearing.
 */
export function migrateConversation(conv: Conversation): Conversation {
  const msgs = conv.messages ?? [];
  if (msgs.length === 0) {
    return { ...conv, messages: [], activeLeafId: conv.activeLeafId };
  }

  const alreadyTree = msgs.some((m) => m.parentId !== undefined);
  if (alreadyTree) {
    const leaf =
      conv.activeLeafId && msgs.some((m) => m.id === conv.activeLeafId)
        ? conv.activeLeafId
        : msgs[msgs.length - 1].id;
    return { ...conv, activeLeafId: leaf };
  }

  const out: ChatMessage[] = [];
  let parent: string | null = null;

  for (const m of msgs) {
    const variants =
      m.variants && m.variants.length > 0 ? m.variants : [m.content];
    const activeVariant = Math.min(
      Math.max(m.activeVariant ?? 0, 0),
      variants.length - 1
    );

    let activeId = m.id;
    variants.forEach((text, i) => {
      const id = i === activeVariant ? m.id : `${m.id}-v${i}`;
      if (i === activeVariant) activeId = id;
      out.push({
        ...m,
        id,
        content: text,
        parentId: parent,
        variants: undefined,
        activeVariant: undefined,
      });
    });

    parent = activeId;
  }

  return { ...conv, messages: out, activeLeafId: parent ?? undefined };
}

/* ------------------------------------------------------------------ */
/* Diagram layout                                                      */
/* ------------------------------------------------------------------ */

export interface TreeLayoutNode {
  message: ChatMessage;
  x: number;
  y: number;
  depth: number;
}

export interface TreeLayoutEdge {
  id: string;
  parentId: string;
  childId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TreeLayout {
  nodes: TreeLayoutNode[];
  edges: TreeLayoutEdge[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

export const LEVEL_SPACING = 120;
export const LEAF_SPACING = 80;

/**
 * Tidy vertical tree layout: each level is a row, siblings share a row and
 * parents are centred above their children. Leaves get evenly spaced slots.
 */
export function layoutTree(messages: ChatMessage[]): TreeLayout {
  const children = new Map<string | null, ChatMessage[]>();
  for (const m of messages) {
    const key = m.parentId ?? null;
    const list = children.get(key);
    if (list) list.push(m);
    else children.set(key, [m]);
  }

  const positions = new Map<string, { x: number; y: number; depth: number }>();
  const seen = new Set<string>();
  let cursor = 0;

  const walk = (m: ChatMessage, depth: number): number => {
    const existing = positions.get(m.id);
    if (seen.has(m.id)) return existing ? existing.x : cursor;
    seen.add(m.id);

    const y = depth * LEVEL_SPACING;
    const kids = (children.get(m.id) ?? []).filter((k) => !seen.has(k.id));

    let x: number;
    if (kids.length === 0) {
      x = cursor;
      cursor += LEAF_SPACING;
    } else {
      const centers = kids.map((k) => walk(k, depth + 1));
      x = (centers[0] + centers[centers.length - 1]) / 2;
    }

    positions.set(m.id, { x, y, depth });
    return x;
  };

  for (const root of children.get(null) ?? []) walk(root, 0);
  // Nodes whose parent is missing still need to render.
  for (const m of messages) {
    if (!seen.has(m.id)) {
      walk(m, 0);
      cursor += LEAF_SPACING * 0.5;
    }
  }

  const nodes: TreeLayoutNode[] = [];
  const edges: TreeLayoutEdge[] = [];

  for (const m of messages) {
    const p = positions.get(m.id);
    if (!p) continue;
    nodes.push({ message: m, x: p.x, y: p.y, depth: p.depth });

    const parent = m.parentId ? positions.get(m.parentId) : undefined;
    if (parent) {
      edges.push({
        id: `${m.parentId}->${m.id}`,
        parentId: m.parentId as string,
        childId: m.id,
        x1: parent.x,
        y1: parent.y,
        x2: p.x,
        y2: p.y,
      });
    }
  }

  if (nodes.length === 0) {
    return { nodes, edges, minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
  }

  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    nodes,
    edges,
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}
