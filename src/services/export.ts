import { ChatMessage } from '../types';
import { getPathTo } from './branches';

/**
 * Chat export for the conversation map. Exports carry only conversational
 * context — role + content per message — never model, timestamps, ids or
 * provider metadata.
 */

export interface ExportMessage {
  role: ChatMessage['role'];
  content: string;
}

export interface ExportBranch {
  messages: ExportMessage[];
}

const toExportMessage = (m: ChatMessage): ExportMessage => ({
  role: m.role,
  content: m.content,
});

/** Root → `id` path as an exportable branch. */
export function branchToNode(
  messages: ChatMessage[],
  id: string | null | undefined
): ExportBranch {
  return { messages: getPathTo(messages, id).map(toExportMessage) };
}

/** Every root → leaf path in the tree, in message order. */
export function allBranches(messages: ChatMessage[]): ExportBranch[] {
  if (messages.length === 0) return [];
  const usedAsParent = new Set(
    messages.map((m) => m.parentId).filter((id): id is string => Boolean(id))
  );
  const leaves = messages.filter((m) => !usedAsParent.has(m.id));
  const targets = leaves.length > 0 ? leaves : messages;

  const seen = new Set<string>();
  const branches: ExportBranch[] = [];
  for (const leaf of targets) {
    const path = getPathTo(messages, leaf.id);
    const key = path.map((m) => m.id).join('>');
    if (seen.has(key)) continue;
    seen.add(key);
    branches.push({ messages: path.map(toExportMessage) });
  }
  return branches;
}

export function toJson(
  title: string | undefined,
  branches: ExportBranch[]
): string {
  return JSON.stringify({ title, branches }, null, 2);
}

const ROLE_LABEL: Record<ChatMessage['role'], string> = {
  user: 'You',
  assistant: 'Assistant',
  system: 'System',
};

export function toMarkdown(
  title: string | undefined,
  branches: ExportBranch[]
): string {
  const parts: string[] = [];
  if (title) parts.push(`# ${title}`, '');
  branches.forEach((branch, i) => {
    if (branches.length > 1) parts.push(`## Branch ${i + 1}`, '');
    for (const m of branch.messages) {
      parts.push(`**${ROLE_LABEL[m.role]}**`, '', m.content.trim(), '');
    }
  });
  return parts.join('\n').trimEnd() + '\n';
}

/** Filesystem-safe download name derived from the chat title. */
export function exportFileName(title: string | undefined, ext: string): string {
  const base =
    (title ?? '')
      .replace(/[\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'chat';
  return `${base}.${ext}`;
}

/**
 * Writes text through the native save dialog when running in Electron;
 * falls back to a browser download when the bridge is unavailable (vite dev
 * in a plain browser tab).
 */
export async function saveTextFile(opts: {
  defaultName: string;
  content: string;
  mime: string;
  filters: { name: string; extensions: string[] }[];
}): Promise<{ saved: boolean; path?: string; error?: string }> {
  const api = window.electronAPI?.saveFile;
  if (api) {
    return api({
      defaultName: opts.defaultName,
      content: opts.content,
      filters: opts.filters,
    });
  }
  const blob = new Blob([opts.content], { type: opts.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.defaultName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { saved: true };
}
