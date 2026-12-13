import React, { useEffect, useState } from 'react';
import { Brain, ChevronRight } from 'lucide-react';
import { renderBlocks } from './blocks';

interface MarkdownContentProps {
  content: string;
  className?: string;
  /** True while tokens are still streaming in — tolerant inline parsing
   *  plus a blinking caret at the end of the text. */
  streaming?: boolean;
  collapseThinking?: boolean;
  thinkingContent?: string;
}

type ContentPart = { type: 'text' | 'thinking'; content: string; closed?: boolean };

function splitThinking(content: string): ContentPart[] {
  const parts: ContentPart[] = [];
  const pattern = /<(think|thinking)\s*>([\s\S]*?)(?:<\/\1\s*>|$)/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content))) {
    if (match.index > cursor) parts.push({ type: 'text', content: content.slice(cursor, match.index) });
    const tag = match[1];
    parts.push({
      type: 'thinking',
      content: match[2],
      closed: new RegExp(`<\\/${tag}\\s*>$`, 'i').test(match[0]),
    });
    cursor = pattern.lastIndex;
  }
  if (cursor < content.length) parts.push({ type: 'text', content: content.slice(cursor) });
  return parts.length ? parts : [{ type: 'text', content }];
}

const ThinkingBlock: React.FC<{
  content: string;
  collapsed: boolean;
  streaming: boolean;
}> = ({ content, collapsed, streaming }) => {
  const [expanded, setExpanded] = useState(streaming || !collapsed);
  useEffect(() => setExpanded(streaming || !collapsed), [collapsed, streaming]);
  return (
    <section className="my-2">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex items-center gap-2 py-1 text-left text-xs text-th-muted hover:text-th-text transition-colors cursor-pointer"
      >
        <ChevronRight
          className={`w-3.5 h-3.5 transition-transform duration-200 ease-out motion-reduce:transition-none ${expanded ? 'rotate-90' : ''}`}
        />
        <Brain className="w-3.5 h-3.5" />
        <span className="font-medium">{streaming ? 'Thinking…' : 'Thought process'}</span>
        {!expanded && <span className="ml-auto text-[10px] text-th-faint">Show</span>}
      </button>
      <div
        aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="min-h-0 overflow-hidden pl-[1.375rem] pt-1 text-inherit leading-[inherit]">
          {renderBlocks(content, streaming)}
          {streaming && content.trim().length > 0 && (
            <span className="stream-caret" aria-hidden="true" />
          )}
        </div>
      </div>
    </section>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = React.memo(
  ({ content, className, streaming = false, collapseThinking = true, thinkingContent = '' }) => {
    const parts = splitThinking(content);
    // Separate provider reasoning is complete once user-facing answer text
    // begins. Collapse it then, even though the answer may keep streaming.
    const thinkingStreaming = streaming && !content.trim();
    return (
      <div className={`space-y-1 ${className || ''}`}>
        {thinkingContent.trim() && (
          <ThinkingBlock
            content={thinkingContent}
            collapsed={collapseThinking}
            streaming={thinkingStreaming}
          />
        )}
        {parts.map((part, index) => part.type === 'thinking' ? (
          <ThinkingBlock
            key={`thinking-${index}`}
            content={part.content}
            collapsed={collapseThinking}
            streaming={streaming && !part.closed}
          />
        ) : (
          <React.Fragment key={`text-${index}`}>
            {renderBlocks(part.content, streaming)}
          </React.Fragment>
        ))}
        {streaming && content.trim().length > 0 && (
          <span className="stream-caret" aria-hidden="true" />
        )}
      </div>
    );
  }
);
