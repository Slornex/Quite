import React, { useState } from 'react';

const isWordChar = (c: string | undefined) => !!c && /[A-Za-z0-9]/.test(c);

function parseInline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let plain = '';
  let i = 0;
  let k = 0;

  const flush = () => {
    if (plain) {
      out.push(<React.Fragment key={`${keyBase}-t${k++}`}>{plain}</React.Fragment>);
      plain = '';
    }
  };

  while (i < text.length) {
    const ch = text[i];

    // Inline code `...`
    if (ch === '`') {
      let ticks = 1;
      while (text[i + ticks] === '`') ticks++;
      const fence = '`'.repeat(ticks);
      const closeIdx = text.indexOf(fence, i + ticks);
      if (closeIdx !== -1) {
        flush();
        out.push(
          <code
            key={`${keyBase}-c${k++}`}
            className="font-mono text-[0.85em] bg-[#1a1a1a] text-zinc-200 px-1.5 py-0.5 rounded border border-[#3a3a3a]"
          >
            {text.slice(i + ticks, closeIdx)}
          </code>
        );
        i = closeIdx + ticks;
        continue;
      }
      plain += text.slice(i, i + ticks);
      i += ticks;
      continue;
    }

    // Strong **...** / __...__
    if ((ch === '*' || ch === '_') && text[i + 1] === ch) {
      const marker = ch + ch;
      const boundaryOk = ch === '*' || i === 0 || !isWordChar(text[i - 1]);
      const closeIdx = text.indexOf(marker, i + 2);
      if (boundaryOk && closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        out.push(
          <strong key={`${keyBase}-s${k++}`} className="font-semibold text-zinc-50">
            {parseInline(text.slice(i + 2, closeIdx), `${keyBase}-s${k}`)}
          </strong>
        );
        i = closeIdx + 2;
        continue;
      }
      plain += marker;
      i += 2;
      continue;
    }

    // Strikethrough ~~...~~
    if (ch === '~' && text[i + 1] === '~') {
      const closeIdx = text.indexOf('~~', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        out.push(
          <del key={`${keyBase}-d${k++}`} className="text-zinc-500">
            {parseInline(text.slice(i + 2, closeIdx), `${keyBase}-d${k}`)}
          </del>
        );
        i = closeIdx + 2;
        continue;
      }
      plain += '~~';
      i += 2;
      continue;
    }

    // Emphasis *...* / _..._
    if (ch === '*' || ch === '_') {
      const boundaryOk = ch === '*' || i === 0 || !isWordChar(text[i - 1]);
      const closeIdx = text.indexOf(ch, i + 1);
      if (boundaryOk && closeIdx !== -1 && closeIdx > i + 1) {
        flush();
        out.push(
          <em key={`${keyBase}-e${k++}`}>
            {parseInline(text.slice(i + 1, closeIdx), `${keyBase}-e${k}`)}
          </em>
        );
        i = closeIdx + 1;
        continue;
      }
      plain += ch;
      i++;
      continue;
    }

    // Links [label](url)
    if (ch === '[') {
      const closeBracket = text.indexOf(']', i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const label = text.slice(i + 1, closeBracket);
          const url = text.slice(closeBracket + 2, closeParen).trim();
          flush();
          out.push(
            <a
              key={`${keyBase}-a${k++}`}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-blue-400 hover:text-blue-300 underline underline-offset-2 break-all"
            >
              {parseInline(label, `${keyBase}-a${k}`)}
            </a>
          );
          i = closeParen + 1;
          continue;
        }
      }
      plain += ch;
      i++;
      continue;
    }

    plain += ch;
    i++;
  }

  flush();
  return out;
}

interface CodeBlockProps {
  code: string;
  lang: string;
  closed: boolean;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ code, lang, closed }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="group relative my-3 rounded-xl border border-[#3a3a3a] bg-[#1a1a1a] overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#242424] border-b border-[#3a3a3a]">
        <span className="text-[11px] font-mono uppercase tracking-wide text-zinc-500">
          {lang || (closed ? 'code' : 'code…')}
        </span>
        <button
          onClick={handleCopy}
          className="text-[11px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors px-2 py-0.5 rounded cursor-pointer"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed font-mono text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const HEADING_SIZES: Record<number, string> = {
  1: 'text-xl',
  2: 'text-lg',
  3: 'text-base',
  4: 'text-sm',
  5: 'text-sm',
  6: 'text-sm',
};

const Heading: React.FC<{ level: number; children: React.ReactNode }> = ({ level, children }) => {
  const Tag = `h${Math.min(Math.max(level, 1), 6)}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  return (
    <Tag className={`font-semibold text-zinc-100 mt-4 mb-2 first:mt-0 ${HEADING_SIZES[level]}`}>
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
  <div className="my-3 overflow-x-auto rounded-xl border border-[#3a3a3a]">
    <table className="w-full text-xs border-collapse">
      <thead className="bg-[#242424]">
        <tr>
          {header.map((cell, idx) => (
            <th
              key={idx}
              className="border-b border-[#3a3a3a] px-3 py-2 text-left font-semibold text-zinc-200"
            >
              {parseInline(cell, `th${idx}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri} className="border-b border-[#2e2e2e] last:border-0">
            {header.map((_, ci) => (
              <td key={ci} className="px-3 py-2 align-top text-zinc-300">
                {parseInline(row[ci] ?? '', `td${ri}-${ci}`)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

function renderBlocks(src: string): React.ReactNode[] {
  const lines = src.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  const isBlockStart = (line: string) =>
    /^\s*(```|~~~)/.test(line) ||
    /^(#{1,6})\s+/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+\.\s+/.test(line);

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
          {parseInline(heading[2], `h${key}`)}
        </Heading>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`b${key++}`} className="my-3 border-[#3a3a3a]" />);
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

    // Blockquote
    if (/^\s*>\s?/i.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/i.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/i, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`b${key++}`}
          className="my-2 border-l-2 border-zinc-600 pl-3 text-zinc-400 italic bg-[#1a1a1a]/30 rounded-r-lg px-3 py-1"
        >
          {renderBlocks(quoteLines.join('\n'))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`b${key++}`} className="my-2 ml-1 list-disc list-inside space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="pl-1">
              {parseInline(item, `li${key}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`b${key++}`} className="my-2 ml-1 list-decimal list-inside space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="pl-1">
              {parseInline(item, `oli${key}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const para: string[] = [line];
    i++;
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i])) {
      para.push(lines[i]);
      i++;
    }
    const paraKey = key++;
    blocks.push(
      <p key={`b${paraKey}`} className="my-2 leading-relaxed first:mt-0 last:mb-0 text-zinc-200">
        {para.map((ln, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {parseInline(ln, `p${paraKey}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return blocks;
}

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = React.memo(
  ({ content, className }) => {
    return <div className={className}>{renderBlocks(content)}</div>;
  }
);