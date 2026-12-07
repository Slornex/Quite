import React from 'react';
import { renderBlocks } from './blocks';

interface MarkdownContentProps {
  content: string;
  className?: string;
  /** True while tokens are still streaming in — tolerant inline parsing
   *  plus a blinking caret at the end of the text. */
  streaming?: boolean;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = React.memo(
  ({ content, className, streaming = false }) => {
    return (
      <div className={`space-y-1 ${className || ''}`}>
        {renderBlocks(content, streaming)}
        {streaming && content.trim().length > 0 && (
          <span className="stream-caret" aria-hidden="true" />
        )}
      </div>
    );
  }
);
