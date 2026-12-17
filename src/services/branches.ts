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
export function estimateTokens(messages: ChatMessage[], systemPrompt?: string): number {
  let chars = systemPrompt?.length ?? 0;
  for (const m of messages) {
    chars += (m.content?.length ?? 0) + (m.thinkingContent?.length ?? 0) + 16;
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
  // Role must match too: unrelated root nodes (parentId null, e.g. orphaned
  // subtrees from repaired data) would otherwise all count as variants.
  return messages.filter((m) => parentKey(m) === key && m.role === node.role);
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

/**
 * Normalizes parent pointers in an already-tree conversation:
 * - self-parents and parentIds pointing at missing messages become roots;
 * - parent-chain cycles are broken by nulling the edge that closes the loop.
 * Messages are only cloned when their parentId actually changes.
 */
function repairMessageTree(messages: ChatMessage[]): ChatMessage[] {
  const byId = new Set(messages.map((m) => m.id));

  // Effective parent after dropping self/dangling references.
  const parentOf = new Map<string, string | null>();
  for (const m of messages) {
    const p = m.parentId ?? null;
    parentOf.set(m.id, p === m.id || (p !== null && !byId.has(p)) ? null : p);
  }

  // Break cycles: walking ancestors from any node that revisits a node in its
  // own path means the edge into that node closes a loop — cut it.
  for (const m of messages) {
    const seen = new Set<string>();
    let cur: string | null = m.id;
    let prev: string | null = null;
    while (cur !== null) {
      if (seen.has(cur)) {
        if (prev !== null) parentOf.set(prev, null);
        break;
      }
      seen.add(cur);
      prev = cur;
      cur = parentOf.get(cur) ?? null;
    }
  }

  let changed = false;
  const repaired = messages.map((m) => {
    const effective = parentOf.get(m.id) ?? null;
    if ((m.parentId ?? null) === effective) return m;
    changed = true;
    return { ...m, parentId: effective };
  });
  return changed ? repaired : messages;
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
    const repaired = repairMessageTree(msgs);
    let leaf =
      conv.activeLeafId && repaired.some((m) => m.id === conv.activeLeafId)
        ? conv.activeLeafId
        : undefined;
    if (!leaf) {
      // Repair a missing/dangling activeLeafId by picking the newest node
      // that has no children — the same fallback getActivePath uses — so we
      // never land on an internal node and hide part of the conversation.
      const usedAsParent = new Set(
        repaired.map((m) => m.parentId).filter((id): id is string => !!id)
      );
      const candidates = repaired.filter((m) => !usedAsParent.has(m.id));
      leaf = (candidates.length ? candidates : repaired).at(-1)?.id;
    }
    return { ...conv, messages: repaired, activeLeafId: leaf };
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
  /** Node key — the message id for layoutTree, a synthetic turn id for layoutTurns. */
  id: string;
  /** Representative (deepest) message — reply for exchange nodes. */
  message: ChatMessage;
  /** Prompt side of an exchange node (user → assistant pair). */
  prompt?: ChatMessage;
  /** Reply side of an exchange node. */
  reply?: ChatMessage;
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

interface LayoutItem {
  id: string;
  parentId: string | null;
}

/**
 * Tidy vertical tree layout: each level is a row, siblings share a row and
 * parents are centred above their children. Leaves get evenly spaced slots.
 */
function tidyPositions(items: LayoutItem[]) {
  const children = new Map<string | null, LayoutItem[]>();
  for (const it of items) {
    const list = children.get(it.parentId);
    if (list) list.push(it);
    else children.set(it.parentId, [it]);
  }

  const positions = new Map<string, { x: number; y: number; depth: number }>();
  const seen = new Set<string>();
  let cursor = 0;

  const walk = (it: LayoutItem, depth: number): number => {
    const existing = positions.get(it.id);
    if (seen.has(it.id)) return existing ? existing.x : cursor;
    seen.add(it.id);

    const y = depth * LEVEL_SPACING;
    const kids = (children.get(it.id) ?? []).filter((k) => !seen.has(k.id));

    let x: number;
    if (kids.length === 0) {
      x = cursor;
      cursor += LEAF_SPACING;
    } else {
      const centers = kids.map((k) => walk(k, depth + 1));
      x = (centers[0] + centers[centers.length - 1]) / 2;
    }

    positions.set(it.id, { x, y, depth });
    return x;
  };

  for (const root of children.get(null) ?? []) walk(root, 0);
  // Nodes whose parent is missing still need to render.
  for (const it of items) {
    if (!seen.has(it.id)) {
      walk(it, 0);
      cursor += LEAF_SPACING * 0.5;
    }
  }
  return positions;
}

function finishLayout(
  entries: (LayoutItem & {
    message: ChatMessage;
    prompt?: ChatMessage;
    reply?: ChatMessage;
  })[],
  positions: Map<string, { x: number; y: number; depth: number }>
): TreeLayout {
  const nodes: TreeLayoutNode[] = [];
  const edges: TreeLayoutEdge[] = [];

  for (const e of entries) {
    const p = positions.get(e.id);
    if (!p) continue;
    nodes.push({
      id: e.id,
      message: e.message,
      prompt: e.prompt,
      reply: e.reply,
      x: p.x,
      y: p.y,
      depth: p.depth,
    });

    const parent = e.parentId ? positions.get(e.parentId) : undefined;
    if (parent && e.parentId) {
      edges.push({
        id: `${e.parentId}->${e.id}`,
        parentId: e.parentId,
        childId: e.id,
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

export function layoutTree(messages: ChatMessage[]): TreeLayout {
  const items: LayoutItem[] = messages.map((m) => ({
    id: m.id,
    parentId: m.parentId ?? null,
  }));
  const positions = tidyPositions(items);
  const byId = new Map(messages.map((m) => [m.id, m]));
  return finishLayout(
    items.map((it) => ({
      ...it,
      message: byId.get(it.id)!,
    })),
    positions
  );
}

/**
 * Exchange layout: each user prompt and its assistant reply collapse into a
 * single node, so a conversation of N messages renders ~N/2 dots. A prompt
 * with several reply variants produces one sibling node per variant (the
 * branch structure is preserved); prompts without a reply, non-paired
 * messages, and checkpoints stay as solo nodes.
 */
export function layoutTurns(messages: ChatMessage[]): TreeLayout {
  const byId = new Map(messages.map((m) => [m.id, m]));
  const kids = new Map<string, ChatMessage[]>();
  for (const m of messages) {
    if (!m.parentId) continue;
    const list = kids.get(m.parentId);
    if (list) list.push(m);
    else kids.set(m.parentId, [m]);
  }

  // An assistant message merges into a turn node when its parent is a user
  // prompt — the standard prompt → reply edge.
  const isAbsorbed = (m: ChatMessage) =>
    m.role === 'assistant' &&
    !!m.parentId &&
    byId.get(m.parentId)?.role === 'user';

  interface Turn {
    id: string;
    rawParentId: string | null;
    message: ChatMessage;
    prompt?: ChatMessage;
    reply?: ChatMessage;
  }

  const turns: Turn[] = [];
  const turnOfAbsorbed = new Map<string, string>();
  const pairTurnsByUser = new Map<string, string[]>();

  for (const m of messages) {
    if (isAbsorbed(m)) {
      const p = byId.get(m.parentId!)!;
      const id = `${p.id}~${m.id}`;
      turnOfAbsorbed.set(m.id, id);
      const list = pairTurnsByUser.get(p.id);
      if (list) list.push(id);
      else pairTurnsByUser.set(p.id, [id]);
      turns.push({
        id,
        rawParentId: p.parentId ?? null,
        message: m,
        prompt: p,
        reply: m,
      });
    } else if (
      m.role === 'user' &&
      (kids.get(m.id) ?? []).some((k) => isAbsorbed(k))
    ) {
      // The prompt lives inside each of its pair nodes — no solo node.
      continue;
    } else {
      turns.push({
        id: `s:${m.id}`,
        rawParentId: m.parentId ?? null,
        message: m,
      });
    }
  }

  // Map a raw message parentId onto the turn that contains it.
  const resolveParent = (raw: string | null): string | null => {
    if (!raw) return null;
    const pm = byId.get(raw);
    if (!pm) return null;
    if (isAbsorbed(pm)) return turnOfAbsorbed.get(pm.id) ?? null;
    if (pm.role === 'user') {
      const list = pairTurnsByUser.get(pm.id);
      if (list?.length) return list[0];
    }
    return `s:${pm.id}`;
  };

  const items = turns.map((t) => ({
    id: t.id,
    parentId: resolveParent(t.rawParentId),
  }));
  const positions = tidyPositions(items);
  return finishLayout(
    turns.map((t, i) => ({
      id: items[i].id,
      parentId: items[i].parentId,
      message: t.message,
      prompt: t.prompt,
      reply: t.reply,
    })),
    positions
  );
}
