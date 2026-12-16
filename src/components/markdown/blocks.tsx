import React, { useState, useMemo, useRef } from 'react';
import { Copy, Info, AlertTriangle, AlertCircle, CheckCircle2, FileCode, Eye, Code2 } from 'lucide-react';
import { highlightCode } from './highlight';
import { parseInline } from './inline';
import { copyText } from '../../services/clipboard';
import { CopiedCheck } from '../common/CopiedCheck';

/* -------------------------------------------------------------------------- */
/* Block-level rendering: headings, lists, tables, quotes, code, callouts      */
/* -------------------------------------------------------------------------- */

interface CodeBlockProps {
  code: string;
  lang: string;
  closed: boolean;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ code, lang, closed }) => {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const isMarkdown = (lang || '').trim().toLowerCase() === 'md' || (lang || '').trim().toLowerCase() === 'markdown';
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('preview');

  const handleCopy = async () => {
    const ok = await copyText(code);
    setCopied(ok);
    if (!ok) return;
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const highlighted = useMemo(() => {
    return highlightCode(code, lang);
  }, [code, lang]);

  return (
    <div className="group relative my-4 rounded-xl border border-th-border bg-th-code overflow-hidden shadow-sm transition-all">
      {/* Code Header Bar - Small & Aesthetic */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-th-code-header border-b border-th-border-subtle select-none text-[11px]">
        <div className="flex items-center gap-2 text-th-muted">
          <FileCode className="w-3 h-3 text-th-faint" />
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-th-muted font-medium">
            {lang || (closed ? 'code' : 'generating…')}
          </span>

          {/* Raw / Preview switcher for Markdown blocks */}
          {isMarkdown && (
            <div className="flex items-center ml-1.5 p-0.5 rounded-md bg-th-surface border border-th-border text-[10px]">
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  viewMode === 'raw'
                    ? 'bg-th-elevated text-th-text font-medium'
                    : 'text-th-muted hover:text-th-text'
                }`}
                title="View raw markdown"
              >
                <Code2 className="w-2.5 h-2.5" />
                <span>Raw</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  viewMode === 'preview'
                    ? 'bg-th-elevated text-th-text font-medium'
                    : 'text-th-muted hover:text-th-text'
                }`}
                title="Preview rendered markdown"
              >
                <Eye className="w-2.5 h-2.5" />
                <span>Preview</span>
              </button>
            </div>
          )}
        </div>

        <button
          onClick={handleCopy}
          title={copied ? 'Copied' : 'Copy code'}
          aria-label="Copy code to clipboard"
          className="p-1 rounded text-th-muted hover:text-th-text hover:bg-th-elevated transition-all cursor-pointer"
        >
          {copied ? (
            <CopiedCheck className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Code Content or Rendered Preview */}
      {isMarkdown && viewMode === 'preview' ? (
        <div className="p-3.5 text-xs text-th-text-2 bg-th-code border-t border-th-border-subtle">
          {renderBlocks(code)}
        </div>
      ) : (
        <pre className="overflow-x-auto p-4 text-[13px] font-mono leading-relaxed bg-th-code">
          <code>{highlighted}</code>
        </pre>
      )}
    </div>
  );
};

const HEADING_SIZES: Record<number, { size: string; border: boolean }> = {
  1: { size: 'text-lg font-bold text-th-text pb-1.5 border-b border-th-border', border: true },
  2: { size: 'text-base font-semibold text-th-text pb-1 border-b border-th-border-subtle', border: true },
  3: { size: 'text-sm font-semibold text-th-text', border: false },
  4: { size: 'text-xs font-semibold uppercase tracking-wider text-th-text-2', border: false },
  5: { size: 'text-xs font-medium text-th-text-2', border: false },
  6: { size: 'text-xs font-medium text-th-muted', border: false },
};

const Heading: React.FC<{ level: number; children: React.ReactNode }> = ({ level, children }) => {
  const Tag = `h${Math.min(Math.max(level, 1), 6)}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  const cfg = HEADING_SIZES[level] || HEADING_SIZES[3];
  return (
    <Tag className={`mt-5 mb-2.5 first:mt-0 tracking-tight ${cfg.size}`}>
      {children}
    </Tag>
  );
};

const splitRow = (row: string): string[] => {
  let r = row.trim();
  if (r.startsWith('|')) r = r.slice(1);
  if (r.endsWith('|')) r = r.slice(0, -1);
  return r.split('|').map((c) => c.trim());
};

const Table: React.FC<{ header: string[]; rows: string[][] }> = ({ header, rows }) => (
  <div className="my-3.5 overflow-x-auto rounded-xl border border-th-border bg-th-code shadow-sm">
    <table className="w-full text-xs border-collapse">
      <thead className="bg-th-code-header">
        <tr>
          {header.map((cell, idx) => (
            <th
              key={idx}
              className="border-b border-th-border px-3.5 py-2.5 text-left font-semibold text-th-text tracking-wide"
            >
              {parseInline(cell, `th${idx}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-th-border-subtle">
        {rows.map((row, ri) => (
          <tr key={ri} className="hover:bg-th-surface/60 transition-colors">
            {header.map((_, ci) => (
              <td key={ci} className="px-3.5 py-2 align-top text-th-text-2">
                {parseInline(row[ci] ?? '', `td${ri}-${ci}`)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// Callout / Alert Box Renderer
const Callout: React.FC<{ type: 'tip' | 'note' | 'warning' | 'caution' | 'important'; children: React.ReactNode }> = ({
  type,
  children,
}) => {
  const configs = {
    tip: {
      border: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />,
      title: 'Tip',
    },
    note: {
      border: 'border-blue-500/30 bg-blue-500/10 text-blue-500',
      icon: <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />,
      title: 'Note',
    },
    warning: {
      border: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
      icon: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />,
      title: 'Warning',
    },
    caution: {
      border: 'border-red-500/30 bg-red-500/10 text-red-500',
      icon: <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />,
      title: 'Caution',
    },
    important: {
      border: 'border-purple-500/30 bg-purple-500/10 text-purple-500',
      icon: <AlertCircle className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />,
      title: 'Important',
    },
  };

  const cfg = configs[type] || configs.note;

  return (
    <div className={`my-3 p-3 rounded-xl border flex items-start gap-2.5 text-xs ${cfg.border}`}>
      {cfg.icon}
      <div className="flex-1 min-w-0">
        <span className="font-semibold uppercase tracking-wider text-[10px] block mb-0.5 opacity-90">
          {cfg.title}
        </span>
        <div className="text-th-text-2 leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

/**
 * Renders markdown source into React blocks. `streaming` marks in-flight
 * text: unclosed inline constructs render styled instead of literal, so
 * half-arrived tokens from any provider look intentional, not broken.
 */
export function renderBlocks(src: string, streaming = false): React.ReactNode[] {
  const lines = src.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  const isBlockStart = (line: string) =>
    /^\s*(```|~~~)/.test(line) ||
    /^(#{1,6})\s+/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+\.\s+/.test(line) ||
    /^\s*([-*_])\1{2,}\s*$/.test(line);

  // A table can start on the line after a paragraph with no blank line
  // between them — same predicate the table branch uses below.
  const isTableStart = (idx: number) =>
    lines[idx].includes('|') &&
    idx + 1 < lines.length &&
    lines[idx + 1].includes('-') &&
    /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[idx + 1]);

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*$/.test(line)) {
      i++;
      continue;
    }

    // Fenced code block (tolerates an unterminated fence while streaming)
    const fence = line.match(/^\s*(```|~~~)(.*)$/);
    if (fence) {
      const marker = fence[1];
      const lang = fence[2].trim();
      const codeLines: string[] = [];
      const closeRe = new RegExp('^\\s*' + marker);
      i++;
      let closed = false;
      while (i < lines.length) {
        if (closeRe.test(lines[i])) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <CodeBlock key={`b${key++}`} lang={lang} code={codeLines.join('\n')} closed={closed} />
      );
      continue;
    }

    // Heading
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      blocks.push(
        <Heading key={`b${key++}`} level={heading[1].length}>
          {parseInline(heading[2], `h${key}`, streaming)}
        </Heading>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`b${key++}`} className="my-4 border-th-border" />);
      i++;
      continue;
    }

    // Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      lines[i + 1].includes('-') &&
      /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])
    ) {
      const headerCells = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push(<Table key={`b${key++}`} header={headerCells} rows={rows} />);
      continue;
    }

    // GitHub alert blockquote e.g. [!NOTE], [!TIP], [!WARNING], [!CAUTION], [!IMPORTANT]
    const alertMatch = line.match(/^\s*>\s*\[!(NOTE|TIP|WARNING|CAUTION|IMPORTANT)\]\s*(.*)$/i);
    if (alertMatch) {
      const type = alertMatch[1].toLowerCase() as 'tip' | 'note' | 'warning' | 'caution' | 'important';
      const quoteLines: string[] = [];
      if (alertMatch[2].trim()) {
        quoteLines.push(alertMatch[2].trim());
      }
      i++;
      while (i < lines.length && /^\s*>\s?/i.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/i, ''));
        i++;
      }
      blocks.push(
        <Callout key={`b${key++}`} type={type}>
          {renderBlocks(quoteLines.join('\n'))}
        </Callout>
      );
      continue;
    }

    // Standard Blockquote
    if (/^\s*>\s?/i.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/i.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/i, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`b${key++}`}
          className="my-4 border-l-2 border-th-border-strong pl-4 text-th-text-2 italic bg-th-surface/50 rounded-r-xl py-2 pr-4 leading-[1.7]"
        >
          {renderBlocks(quoteLines.join('\n'))}
        </blockquote>
      );
      continue;
    }

    // Task list checkbox or Unordered list item
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { text: string; task?: { checked: boolean } }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*+]\s+/, '');
        const taskMatch = raw.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
          items.push({
            text: taskMatch[2],
            task: { checked: taskMatch[1].toLowerCase() === 'x' },
          });
        } else {
          items.push({ text: raw });
        }
        i++;
      }
      blocks.push(
        <ul key={`b${key++}`} className="my-3 ml-5 space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-th-text leading-relaxed">
              {item.task ? (
                <input
                  type="checkbox"
                  checked={item.task.checked}
                  readOnly
                  className="mt-1.5 w-3.5 h-3.5 rounded border-th-border-strong bg-th-input cursor-default"
                />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-th-muted shrink-0 mt-2.5" />
              )}
              <div className="flex-1 min-w-0">
                {parseInline(item.text, `li${key}-${idx}`, streaming)}
              </div>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*(\d+)\.\s+/.test(line)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length && /^\s*(\d+)\.\s+/.test(lines[i])) {
        const match = lines[i].match(/^\s*(\d+)\.\s+(.*)$/);
        if (match) {
          items.push({ num: match[1], text: match[2] });
        }
        i++;
      }
      blocks.push(
        <ol key={`b${key++}`} className="my-3 ml-5 space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-th-text leading-relaxed">
              <span className="text-th-muted font-mono text-xs font-semibold shrink-0 mt-0.5 min-w-[1.2rem]">
                {item.num}.
              </span>
              <div className="flex-1 min-w-0">
                {parseInline(item.text, `oli${key}-${idx}`, streaming)}
              </div>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const para: string[] = [line];
    i++;
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i]) && !isTableStart(i)) {
      para.push(lines[i]);
      i++;
    }
    const paraKey = key++;
    blocks.push(
      <p key={`b${paraKey}`} className="my-3 leading-[1.75] first:mt-0 last:mb-0 text-th-text">
        {para.map((ln, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {parseInline(ln, `p${paraKey}-${idx}`, streaming)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return blocks;
}
