import React from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitFork,
  Pencil,
  RefreshCw,
  Shrink,
} from 'lucide-react';
import { ChatMessage } from '../../types';
import { isCompressionCheckpoint } from '../../services/branches';
import { MarkdownContent } from '../markdown/MarkdownContent';
import { CopiedCheck } from '../common/CopiedCheck';

const ActionButton: React.FC<{
  onClick: () => void;
  title: string;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, disabled, children }) => (
  <button
    onClick={onClick}
    title={title}
    disabled={disabled}
    className="p-1.5 rounded-md text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed no-drag"
  >
    {children}
  </button>
);

export interface MessageRowProps {
  m: ChatMessage;
  /** Position among same-parent siblings; null when the message is an only child. */
  siblingIndex: number | null;
  siblingTotal: number;
  isStreaming: boolean;
  isLoading: boolean;
  isEditing: boolean;
  editText: string;
  isCopied: boolean;
  textSizeScale: number;
  messageWidthScale: number;
  collapseThinking?: boolean;
  onEditTextChange: (value: string) => void;
  onStartEdit: (m: ChatMessage) => void;
  onCancelEdit: () => void;
  onCommitEdit: (m: ChatMessage) => void;
  onCopy: (id: string, text: string) => void;
  onOpenFork: (messageId: string) => void;
  onChangeVariant?: (messageId: string, dir: 1 | -1) => void;
  onRegenerate?: (messageId: string) => void;
  onToggleCheckpoint?: (messageId: string) => void;
  onContextMenu: (e: React.MouseEvent, m: ChatMessage) => void;
}

/**
 * A single chat message row. Memoized so streamed tokens only re-render the
 * row they belong to — every other row's props (message object identity,
 * sibling position, stable callbacks) stay referentially equal.
 */
export const MessageRow = React.memo(function MessageRow({
  m,
  siblingIndex,
  siblingTotal,
  isStreaming,
  isLoading,
  isEditing,
  editText,
  isCopied,
  textSizeScale,
  messageWidthScale,
  collapseThinking = true,
  onEditTextChange,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onCopy,
  onOpenFork,
  onChangeVariant,
  onRegenerate,
  onToggleCheckpoint,
  onContextMenu,
}: MessageRowProps) {
  const isCompressed = isCompressionCheckpoint(m);
  const isUser = m.role === 'user' && !isCompressed;
  const canSwap = siblingIndex !== null && siblingTotal > 1;

  return (
    <>
      {isCompressed && (
        <div className="flex items-center gap-3 w-full my-3">
          <div className="flex-1 h-px bg-amber-500/30" />
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-400/90 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 shrink-0">
            <Shrink className="w-3 h-3" />
            Compressed · {m.compressedCount} messages
          </span>
          <div className="flex-1 h-px bg-amber-500/30" />
        </div>
      )}
      <div
        data-message-id={m.id}
        className={`group flex gap-4 items-start w-full min-w-0 ${
          isUser ? 'justify-end' : 'justify-start'
        }`}
        onContextMenu={(e) => {
          if (isEditing) return;
          e.preventDefault();
          onContextMenu(e, m);
        }}
      >
        <div
          className={`relative flex flex-col items-start min-w-0 max-w-full ${isUser ? '' : 'w-full'}`}
          style={{
            width: isEditing ? '100%' : undefined,
            maxWidth: isEditing
              ? '90%'
              : `${Math.min(messageWidthScale, 1) * 100}%`,
          }}
        >
          {m.isCheckpoint && !isCompressed && (
            <div className={`flex items-center gap-1 text-[10px] font-medium text-sky-400 mb-1 ${isUser ? 'self-end mr-1' : 'self-center'}`}>
              <Bookmark className="w-3 h-3 fill-current" />
              <span>{m.checkpointLabel || 'Checkpoint'}</span>
            </div>
          )}
          {isEditing ? (
            <div className="edit-pop-in w-full max-w-full rounded-2xl px-4 py-3 bg-th-surface border border-th-border-strong">
              <textarea
                data-native-caret="true"
                value={editText}
                onChange={(e) => onEditTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onCancelEdit();
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    onCommitEdit(m);
                  }
                }}
                rows={3}
                autoFocus
                className="w-full min-w-0 min-h-[4.5rem] max-h-64 overflow-y-auto bg-transparent text-th-text text-sm leading-relaxed resize-none focus:outline-none"
              />
              <div className="flex justify-end gap-2 mt-2">
                <button
                  onClick={onCancelEdit}
                  className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer no-drag"
                >
                  Cancel
                </button>
                <button
                  onClick={() => onCommitEdit(m)}
                  className="px-3 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors cursor-pointer no-drag"
                >
                  Save &amp; Submit
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={
                isUser
                  ? () => {
                      if (isLoading) return;
                      // Let a text selection finish instead of
                      // treating the release as an edit click.
                      const selection = window.getSelection();
                      if (selection && !selection.isCollapsed) return;
                      onStartEdit(m);
                    }
                  : undefined
              }
              title={isUser ? 'Click to edit' : undefined}
              className={`selectable-text whitespace-pre-wrap break-words max-w-full transition-all duration-150 ${
                isUser
                  ? 'bg-th-user text-th-user-text rounded-3xl px-4 py-2.5 pr-5 leading-relaxed shadow-sm cursor-pointer hover:brightness-110'
                  : isCompressed
                    ? 'w-full bg-th-surface/45 border border-th-border-subtle rounded-2xl px-4 py-3 text-th-text leading-[1.7] shadow-xs'
                    : 'w-full text-th-text leading-[1.75] min-h-[44px]'
              }`}
              style={{
                fontSize: isUser ? undefined : `calc(0.875rem * ${textSizeScale})`,
              }}
            >
              {isUser ? (
                m.content
              ) : (
                <MarkdownContent
                  content={m.content}
                  className="break-words"
                  streaming={isStreaming}
                  collapseThinking={collapseThinking}
                  thinkingContent={m.thinkingContent}
                />
              )}
            </div>
          )}

          {/* Hover actions */}
          {!isEditing && m.content && (
            <div
              className={`absolute top-full mt-1.5 flex items-center gap-0.5 opacity-0 translate-y-0.5 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 ease-out ${isUser ? 'right-1' : 'left-1'}`}
            >
              {canSwap && (
                <div className="flex items-center gap-0.5 mr-1 pr-1.5 border-r border-th-border">
                  <ActionButton
                    onClick={() => onChangeVariant?.(m.id, -1)}
                    title="Previous branch"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </ActionButton>
                  <span className="text-[11px] font-mono text-th-muted px-0.5 select-none">
                    {siblingIndex! + 1}/{siblingTotal}
                  </span>
                  <ActionButton
                    onClick={() => onChangeVariant?.(m.id, 1)}
                    title="Next branch"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </ActionButton>
                </div>
              )}

              <ActionButton
                onClick={() => onCopy(m.id, m.content)}
                title={isCopied ? 'Copied' : 'Copy'}
              >
                {isCopied ? (
                  <CopiedCheck className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </ActionButton>

              {isUser ? (
                <ActionButton onClick={() => onStartEdit(m)} title="Edit">
                  <Pencil className="w-3.5 h-3.5" />
                </ActionButton>
              ) : !isCompressed ? (
                <ActionButton
                  onClick={() => onRegenerate?.(m.id)}
                  title="Regenerate (creates a branch)"
                  disabled={isLoading}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </ActionButton>
              ) : null}

              <ActionButton
                onClick={() => onOpenFork(m.id)}
                title="Fork to new chat"
                disabled={isLoading}
              >
                <GitFork className="w-3.5 h-3.5" />
              </ActionButton>

              {!isCompressed && (
                <ActionButton
                  onClick={() => onToggleCheckpoint?.(m.id)}
                  title={m.isCheckpoint ? 'Remove checkpoint' : 'Save checkpoint'}
                  disabled={isLoading}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${m.isCheckpoint ? 'text-sky-400 fill-current' : ''}`}
                  />
                </ActionButton>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
});
