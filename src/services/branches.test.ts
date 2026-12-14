import { describe, expect, it } from 'vitest';
import {
  buildContextForAI,
  deepestLeaf,
  estimateTokens,
  getActivePath,
  getPathTo,
  getSiblings,
  isCompressionCheckpoint,
  layoutTree,
  migrateConversation,
} from './branches';
import { ChatMessage, Conversation } from '../types';

let seq = 0;
function msg(
  role: ChatMessage['role'],
  content: string,
  parentId: string | null = null,
  extra: Partial<ChatMessage> = {}
): ChatMessage {
  seq += 1;
  return {
    id: extra.id ?? `m${seq}`,
    role,
    content,
    timestamp: seq,
    parentId,
    ...extra,
  };
}

/** root -> a1 -> a2 (active leaf) */
function linearTree() {
  const root = msg('user', 'hello');
  const a1 = msg('assistant', 'hi', root.id);
  const a2 = msg('user', 'more', a1.id);
  return { root, a1, a2, messages: [root, a1, a2] };
}

describe('getActivePath', () => {
  it('returns the ordered path from root to the active leaf', () => {
    const { root, a1, a2, messages } = linearTree();
    expect(getActivePath(messages, a2.id).map((m) => m.id)).toEqual([
      root.id,
      a1.id,
      a2.id,
    ]);
  });

  it('falls back to the newest leaf when leafId is missing', () => {
    const { root, a1, a2, messages } = linearTree();
    expect(getActivePath(messages, undefined).map((m) => m.id)).toEqual([
      root.id,
      a1.id,
      a2.id,
    ]);
  });

  it('returns [] for empty input', () => {
    expect(getActivePath([], 'x')).toEqual([]);
  });

  it('survives a parentId cycle without looping forever', () => {
    const a = msg('user', 'a', 'b');
    const b = msg('assistant', 'b', 'a');
    const path = getActivePath([a, b], 'a');
    expect(path.length).toBeLessThanOrEqual(2);
  });
});

describe('getPathTo', () => {
  it('returns path to an arbitrary node without fallback', () => {
    const { root, a1, a2, messages } = linearTree();
    expect(getPathTo(messages, a1.id).map((m) => m.id)).toEqual([root.id, a1.id]);
    expect(getPathTo(messages, null)).toEqual([]);
    expect(getPathTo(messages, 'missing')).toEqual([]);
  });
});

describe('getSiblings / deepestLeaf', () => {
  it('groups children of the same parent', () => {
    const { a1, messages } = linearTree();
    const sib = msg('assistant', 'alt', a1.parentId);
    const all = [...messages, sib];
    const sibs = getSiblings(all, a1.id);
    expect(sibs).toHaveLength(2);
    expect(sibs.map((s) => s.id)).toContain(sib.id);
  });

  it('does not group unrelated roots of different roles as siblings', () => {
    const u1 = msg('user', 'first');
    const aOrphan = msg('assistant', 'orphan root');
    const u2 = msg('user', 'edited first');
    const sibs = getSiblings([u1, aOrphan, u2], u1.id);
    expect(sibs.map((s) => s.id)).toEqual([u1.id, u2.id]);
  });

  it('deepestLeaf follows the last child chain', () => {
    const { root, a1, messages } = linearTree();
    const leaf = deepestLeaf(messages, root.id);
    expect(leaf?.id).toBe(a1.id ? messages[messages.length - 1].id : '');
  });
});

describe('isCompressionCheckpoint / estimateTokens', () => {
  it('only counts checkpoints with compressedCount > 0', () => {
    expect(isCompressionCheckpoint(msg('assistant', 'x', null, { isCheckpoint: true }))).toBe(false);
    expect(
      isCompressionCheckpoint(
        msg('assistant', 'x', null, { isCheckpoint: true, compressedCount: 3 })
      )
    ).toBe(true);
  });

  it('estimates ~4 chars per token plus overhead', () => {
    const m = [msg('user', 'a'.repeat(40))];
    // 40 chars + 16 overhead = 56 -> ceil(56/4) = 14
    expect(estimateTokens(m)).toBe(14);
  });
});

describe('buildContextForAI', () => {
  it('returns the path unchanged without checkpoints', () => {
    const { messages } = linearTree();
    expect(buildContextForAI(messages)).toBe(messages);
  });

  it('replaces history before the last compression checkpoint with a summary pair', () => {
    const root = msg('user', 'old question');
    const a1 = msg('assistant', 'old answer', root.id);
    const cp = msg('assistant', 'summary of 2 messages', a1.id, {
      isCheckpoint: true,
      compressedCount: 2,
    });
    const u2 = msg('user', 'new question', cp.id);
    const path = [root, a1, cp, u2];

    const ctx = buildContextForAI(path);
    expect(ctx).toHaveLength(3);
    expect(ctx[0].role).toBe('user');
    expect(ctx[0].content).toContain('Conversation Checkpoint');
    expect(ctx[0].content).toContain('summary of 2 messages');
    expect(ctx[1].role).toBe('assistant');
    expect(ctx[2].id).toBe(u2.id);
  });
});

describe('migrateConversation', () => {
  it('passes through conversations that already have parentIds', () => {
    const { messages } = linearTree();
    const leafId = messages[messages.length - 1].id;
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages,
      activeLeafId: leafId,
    };
    const out = migrateConversation(conv);
    expect(out.activeLeafId).toBe(leafId);
  });

  it('falls back to the last message when activeLeafId is dangling', () => {
    const { messages } = linearTree();
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages,
      activeLeafId: 'missing',
    };
    const out = migrateConversation(conv);
    expect(out.activeLeafId).toBe(messages[messages.length - 1].id);
  });

  it('repairs a dangling activeLeafId to a leaf, not an internal node', () => {
    // Array order puts internal node x last; naive "last message" fallback
    // would hide y (x's child) and z from the active path.
    const r = msg('user', 'root');
    const x = msg('assistant', 'x', r.id);
    const y = msg('assistant', 'y', x.id);
    const z = msg('assistant', 'z', r.id);
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages: [r, z, y, x],
      activeLeafId: 'missing',
    };
    const out = migrateConversation(conv);
    expect(out.activeLeafId).not.toBe(x.id);
    expect(getActivePath(out.messages, out.activeLeafId).map((m) => m.id)).toEqual([
      r.id,
      x.id,
      y.id,
    ]);
  });

  it('nulls parentIds that reference missing messages', () => {
    const root = msg('user', 'root');
    const orphan = msg('assistant', 'orphan', 'does-not-exist');
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages: [root, orphan],
    };
    const out = migrateConversation(conv);
    expect(out.messages.find((m) => m.id === orphan.id)?.parentId).toBeNull();
  });

  it('breaks parentId cycles', () => {
    const a = msg('user', 'a');
    const b = msg('assistant', 'b');
    a.parentId = b.id;
    b.parentId = a.id;
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages: [a, b],
      activeLeafId: b.id,
    };
    const out = migrateConversation(conv);
    // Exactly one edge of the cycle is cut; both messages survive.
    const parents = out.messages.map((m) => m.parentId ?? null);
    expect(parents.filter((p) => p !== null)).toHaveLength(1);
    expect(getActivePath(out.messages, out.activeLeafId).length).toBeGreaterThan(0);
  });

  it('nulls self-referencing parentIds', () => {
    const a = msg('user', 'a');
    a.parentId = a.id;
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages: [a],
    };
    const out = migrateConversation(conv);
    expect(out.messages[0].parentId).toBeNull();
  });

  it('expands legacy variants into sibling nodes', () => {
    const legacy: ChatMessage = {
      id: 'v0',
      role: 'assistant',
      content: 'first',
      timestamp: 1,
      variants: ['first', 'second'],
      activeVariant: 1,
    };
    const conv: Conversation = {
      id: 'c1',
      title: 't',
      createdAt: 1,
      updatedAt: 1,
      messages: [legacy],
    };
    const out = migrateConversation(conv);
    expect(out.messages).toHaveLength(2);
    // activeVariant=1 -> 'second' keeps the original id
    const active = out.messages.find((m) => m.id === 'v0');
    expect(active?.content).toBe('second');
    expect(out.activeLeafId).toBe('v0');
  });
});

describe('layoutTree', () => {
  it('lays out a branching tree with nodes and edges', () => {
    const root = msg('user', 'root');
    const a = msg('assistant', 'a', root.id);
    const b = msg('assistant', 'b', root.id);
    const layout = layoutTree([root, a, b]);
    expect(layout.nodes).toHaveLength(3);
    expect(layout.edges).toHaveLength(2);
    // Two leaves get distinct x positions.
    const xs = layout.nodes.filter((n) => n.depth === 1).map((n) => n.x);
    expect(new Set(xs).size).toBe(2);
    // Parent is centred between children.
    const rootNode = layout.nodes.find((n) => n.message.id === root.id)!;
    expect(rootNode.x).toBeCloseTo((xs[0] + xs[1]) / 2);
  });

  it('handles an empty message list', () => {
    const layout = layoutTree([]);
    expect(layout.nodes).toHaveLength(0);
    expect(layout.width).toBe(0);
  });
});
