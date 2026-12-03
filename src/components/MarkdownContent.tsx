import React, { useState, useMemo } from 'react';
import { Check, Copy, Info, AlertTriangle, AlertCircle, CheckCircle2, FileCode, Eye, Code2 } from 'lucide-react';

const isWordChar = (c: string | undefined) => !!c && /[A-Za-z0-9]/.test(c);

/* -------------------------------------------------------------------------- */
/* Lightweight Syntax Highlighting Engine (Zero external dependencies)        */
/* Supports JS/TS, Python, HTML/XML, CSS, JSON, Bash/Shell, Markdown, SQL, Go */
/* -------------------------------------------------------------------------- */

type TokenType =
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'boolean'
  | 'function'
  | 'tag'
  | 'attr'
  | 'property'
  | 'punctuation'
  | 'heading'
  | 'bold'
  | 'italic'
  | 'code'
  | 'plain';

interface Token {
  type: TokenType;
  value: string;
}

const JS_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'default', 'new', 'class', 'extends', 'super',
  'import', 'from', 'export', 'async', 'await', 'try', 'catch', 'finally', 'throw',
  'typeof', 'instanceof', 'in', 'of', 'interface', 'type', 'enum', 'implements',
  'private', 'public', 'protected', 'readonly', 'static', 'as', 'any', 'void', 'never',
]);

const PY_KEYWORDS = new Set([
  'def', 'class', 'import', 'from', 'as', 'return', 'if', 'elif', 'else', 'while',
  'for', 'in', 'try', 'except', 'finally', 'with', 'yield', 'lambda', 'pass', 'raise',
  'break', 'continue', 'global', 'nonlocal', 'assert', 'async', 'await', 'del',
]);

const SQL_KEYWORDS = new Set([
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete',
  'join', 'left', 'right', 'inner', 'outer', 'full', 'on', 'group', 'by', 'order',
  'having', 'limit', 'offset', 'create', 'table', 'alter', 'drop', 'and', 'or', 'not',
  'null', 'is', 'like', 'in', 'between', 'as', 'distinct', 'union', 'all', 'case', 'when', 'then', 'end',
]);

const BASH_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac',
  'echo', 'export', 'set', 'unset', 'cd', 'mkdir', 'rm', 'cp', 'mv', 'source', 'exit',
]);

function highlightCode(code: string, language: string): React.ReactNode[] {
  const lang = (language || '').trim().toLowerCase();

  // If Markdown (.md / markdown)
  if (lang === 'md' || lang === 'markdown') {
    return highlightMarkdownCode(code);
  }

  // If JSON
  if (lang === 'json') {
    return highlightJson(code);
  }

  // If HTML / XML
  if (lang === 'html' || lang === 'xml' || lang === 'svg') {
    return highlightMarkup(code);
  }

  // General programming languages (JS/TS, Python, C/C++, Java, Go, Rust, PHP, SQL, Shell)
  const tokens: Token[] = [];
  let i = 0;
  const len = code.length;

  const isPython = lang === 'python' || lang === 'py';
  const isSql = lang === 'sql';
  const isBash = lang === 'bash' || lang === 'sh' || lang === 'zsh' || lang === 'shell';

  while (i < len) {
    const ch = code[i];

    // Single-line comment // or # or --
    if (
      (!isPython && !isBash && ch === '/' && code[i + 1] === '/') ||
      ((isPython || isBash) && ch === '#') ||
      (isSql && ch === '-' && code[i + 1] === '-')
    ) {
      const end = code.indexOf('\n', i);
      const val = end === -1 ? code.slice(i) : code.slice(i, end);
      tokens.push({ type: 'comment', value: val });
      i = end === -1 ? len : end;
      continue;
    }

    // Multi-line comment /* ... */
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const val = end === -1 ? code.slice(i) : code.slice(i, end + 2);
      tokens.push({ type: 'comment', value: val });
      i = end === -1 ? len : end + 2;
      continue;
    }

    // Strings: single, double, template backtick
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      let escaped = false;
      while (j < len) {
        if (!escaped && code[j] === quote) {
          j++;
          break;
        }
        if (code[j] === '\\') escaped = !escaped;
        else escaped = false;
        j++;
      }
      tokens.push({ type: 'string', value: code.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers (e.g. 123, 0.45, 0x1f)
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(code[i - 1]))) {
      let j = i;
      while (j < len && /[0-9a-fA-FxX._]/.test(code[j])) j++;
      tokens.push({ type: 'number', value: code.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers (words)
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i;
      while (j < len && /[A-Za-z0-9_$]/.test(code[j])) j++;
      const word = code.slice(i, j);
      const lower = word.toLowerCase();

      // Check keywords
      let isKeyword = false;
      if (isPython && PY_KEYWORDS.has(word)) isKeyword = true;
      else if (isSql && SQL_KEYWORDS.has(lower)) isKeyword = true;
      else if (isBash && BASH_KEYWORDS.has(word)) isKeyword = true;
      else if (JS_KEYWORDS.has(word)) isKeyword = true;

      if (isKeyword) {
        tokens.push({ type: 'keyword', value: word });
      } else if (word === 'true' || word === 'false' || word === 'null' || word === 'undefined' || word === 'None' || word === 'True' || word === 'False') {
        tokens.push({ type: 'boolean', value: word });
      } else if (code[j] === '(') {
        // Function call: foo()
        tokens.push({ type: 'function', value: word });
      } else if (word[0] === word[0].toUpperCase() && /[a-z]/.test(word)) {
        // Class or Component: e.g. React, AppSettings
        tokens.push({ type: 'property', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Punctuation / symbols
    tokens.push({ type: 'punctuation', value: ch });
    i++;
  }

  return renderTokens(tokens);
}

// JSON syntax highlighter
function highlightJson(code: string): React.ReactNode[] {
  const tokens: Token[] = [];
  const regex = /("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],:])|([^"0-9{}\[\],:\s]+)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: code.slice(lastIndex, match.index) });
    }
    const [full, str, num, bool, punct, other] = match;
    if (str) {
      // Check if it's a property key (followed by :)
      const remaining = code.slice(regex.lastIndex).trim();
      if (remaining.startsWith(':')) {
        tokens.push({ type: 'property', value: str });
      } else {
        tokens.push({ type: 'string', value: str });
      }
    } else if (num) {
      tokens.push({ type: 'number', value: num });
    } else if (bool) {
      tokens.push({ type: 'boolean', value: bool });
    } else if (punct) {
      tokens.push({ type: 'punctuation', value: punct });
    } else if (other) {
      tokens.push({ type: 'plain', value: other });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    tokens.push({ type: 'plain', value: code.slice(lastIndex) });
  }

  return renderTokens(tokens);
}

// HTML / XML syntax highlighter
function highlightMarkup(code: string): React.ReactNode[] {
  const tokens: Token[] = [];
  const regex = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z0-9_-]+)|(\/?>)|([A-Za-z0-9_-]+)(?=\s*=)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|([^<>"']+)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: code.slice(lastIndex, match.index) });
    }
    const [_, comment, tag, tagEnd, attr, str, text] = match;
    if (comment) tokens.push({ type: 'comment', value: comment });
    else if (tag) tokens.push({ type: 'tag', value: tag });
    else if (tagEnd) tokens.push({ type: 'punctuation', value: tagEnd });
    else if (attr) tokens.push({ type: 'attr', value: attr });
    else if (str) tokens.push({ type: 'string', value: str });
    else if (text) tokens.push({ type: 'plain', value: text });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    tokens.push({ type: 'plain', value: code.slice(lastIndex) });
  }

  return renderTokens(tokens);
}

// Markdown (.md) source code highlighter
function highlightMarkdownCode(code: string): React.ReactNode[] {
  const lines = code.split('\n');
  const renderedLines: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    let node: React.ReactNode;

    // Headings # ## ###
    if (/^#{1,6}\s/.test(line)) {
      node = <span className="font-semibold" style={{ color: 'var(--syn-function)' }}>{line}</span>;
    }
    // Blockquotes >
    else if (/^\s*>\s?/.test(line)) {
      node = <span className="italic" style={{ color: 'var(--syn-comment)' }}>{line}</span>;
    }
    // Lists - * + 1.
    else if (/^\s*([-*+]|\d+\.)\s/.test(line)) {
      const match = line.match(/^(\s*[-*+]|\s*\d+\.)\s(.*)$/);
      if (match) {
        node = (
          <>
            <span className="font-semibold" style={{ color: 'var(--syn-number)' }}>{match[1]} </span>
            <span style={{ color: 'var(--syn-plain)' }}>{match[2]}</span>
          </>
        );
      } else {
        node = <span style={{ color: 'var(--syn-plain)' }}>{line}</span>;
      }
    }
    // Fenced markers ```
    else if (/^\s*```/.test(line)) {
      node = <span className="font-mono font-medium" style={{ color: 'var(--syn-keyword)' }}>{line}</span>;
    } else {
      // Inline styles within md lines (backticks, bold, links)
      node = <span style={{ color: 'var(--syn-plain)' }}>{line}</span>;
    }

    renderedLines.push(
      <React.Fragment key={lineIdx}>
        {lineIdx > 0 && '\n'}
        {node}
      </React.Fragment>
    );
  });

  return renderedLines;
}

function renderTokens(tokens: Token[]): React.ReactNode[] {
  const STYLE_MAP: Record<TokenType, { color: string; className?: string }> = {
    keyword: { color: 'var(--syn-keyword)', className: 'font-medium' },
    string: { color: 'var(--syn-string)' },
    comment: { color: 'var(--syn-comment)', className: 'italic' },
    number: { color: 'var(--syn-number)' },
    boolean: { color: 'var(--syn-boolean)', className: 'font-medium' },
    function: { color: 'var(--syn-function)' },
    tag: { color: 'var(--syn-tag)', className: 'font-medium' },
    attr: { color: 'var(--syn-attr)' },
    property: { color: 'var(--syn-prop)' },
    punctuation: { color: 'var(--syn-punct)' },
    heading: { color: 'var(--syn-function)', className: 'font-semibold' },
    bold: { color: 'var(--th-text-primary)', className: 'font-bold' },
    italic: { color: 'var(--th-text-secondary)', className: 'italic' },
    code: { color: 'var(--syn-string)', className: 'font-mono' },
    plain: { color: 'var(--syn-plain)' },
  };

  return tokens.map((token, idx) => {
    const cfg = STYLE_MAP[token.type] || STYLE_MAP.plain;
    return (
      <span key={idx} className={cfg.className} style={{ color: cfg.color }}>
        {token.value}
      </span>
    );
  });
}

/* -------------------------------------------------------------------------- */
/* Markdown Inline Parsing                                                    */
/* -------------------------------------------------------------------------- */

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
            className="font-mono text-[0.85em] bg-th-code-inline text-th-code-inline-text px-1.5 py-0.5 rounded-md border border-th-border select-text shadow-xs"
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

    // Strong + Emphasis ***...*** or ___...___
    if ((ch === '*' || ch === '_') && text[i + 1] === ch && text[i + 2] === ch) {
      const marker = ch + ch + ch;
      const closeIdx = text.indexOf(marker, i + 3);
      if (closeIdx !== -1 && closeIdx > i + 3) {
        flush();
        out.push(
          <strong key={`${keyBase}-se${k++}`} className="font-semibold italic text-th-text">
            {parseInline(text.slice(i + 3, closeIdx), `${keyBase}-se${k}`)}
          </strong>
        );
        i = closeIdx + 3;
        continue;
      }
    }

    // Strong **...** / __...__
    if ((ch === '*' || ch === '_') && text[i + 1] === ch) {
      const marker = ch + ch;
      const boundaryOk = ch === '*' || i === 0 || !isWordChar(text[i - 1]);
      const closeIdx = text.indexOf(marker, i + 2);
      if (boundaryOk && closeIdx !== -1 && closeIdx > i + 2) {
        flush();
        out.push(
          <strong key={`${keyBase}-s${k++}`} className="font-semibold text-th-text tracking-tight">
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
          <del key={`${keyBase}-d${k++}`} className="text-th-faint line-through decoration-th-faint/70">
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
          <em key={`${keyBase}-e${k++}`} className="italic text-zinc-200">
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
              className="text-sky-400 hover:text-sky-300 font-medium underline underline-offset-4 decoration-sky-400/40 hover:decoration-sky-300 transition-colors break-all"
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

    // Auto-link bare URLs (https://... or http://...)
    if (text.startsWith('http://', i) || text.startsWith('https://', i)) {
      const match = text.slice(i).match(/^(https?:\/\/[^\s<>)"]+)/);
      if (match) {
        flush();
        const url = match[1];
        out.push(
          <a
            key={`${keyBase}-url${k++}`}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-sky-400 hover:text-sky-300 font-medium underline underline-offset-4 decoration-sky-400/40 hover:decoration-sky-300 transition-colors break-all"
          >
            {url}
          </a>
        );
        i += url.length;
        continue;
      }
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
  const isMarkdown = (lang || '').trim().toLowerCase() === 'md' || (lang || '').trim().toLowerCase() === 'markdown';
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('preview');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const highlighted = useMemo(() => {
    return highlightCode(code, lang);
  }, [code, lang]);

  return (
    <div className="group relative my-3 rounded-lg border border-th-border bg-th-code overflow-hidden shadow-xs transition-all">
      {/* Code Header Bar - Small & Aesthetic */}
      <div className="flex items-center justify-between px-3 py-1 bg-th-code-header border-b border-th-border-subtle select-none text-[11px]">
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
            <Check className="w-3.5 h-3.5 text-emerald-500" />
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
        <pre className="overflow-x-auto p-3 text-xs font-mono leading-relaxed bg-th-code">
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
    /^\s*\d+\.\s+/.test(line) ||
    /^\s*([-*_])\1{2,}\s*$/.test(line);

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
          className="my-3 border-l-2 border-th-border-strong pl-3.5 text-th-text-2 italic bg-th-surface/50 rounded-r-xl py-1.5 pr-3 leading-relaxed"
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
        <ul key={`b${key++}`} className="my-2.5 ml-1 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-th-text pl-0.5 leading-relaxed">
              {item.task ? (
                <input
                  type="checkbox"
                  checked={item.task.checked}
                  readOnly
                  className="mt-1 w-3.5 h-3.5 rounded border-th-border-strong bg-th-input cursor-default"
                />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-th-muted shrink-0 mt-2" />
              )}
              <div className="flex-1 min-w-0">
                {parseInline(item.text, `li${key}-${idx}`)}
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
        <ol key={`b${key++}`} className="my-2.5 ml-1 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-th-text pl-0.5 leading-relaxed">
              <span className="text-th-muted font-mono text-xs font-semibold shrink-0 mt-0.5 min-w-[1.2rem]">
                {item.num}.
              </span>
              <div className="flex-1 min-w-0">
                {parseInline(item.text, `oli${key}-${idx}`)}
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
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !isBlockStart(lines[i])) {
      para.push(lines[i]);
      i++;
    }
    const paraKey = key++;
    blocks.push(
      <p key={`b${paraKey}`} className="my-2 leading-relaxed first:mt-0 last:mb-0 text-th-text">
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
    return <div className={`space-y-1 ${className || ''}`}>{renderBlocks(content)}</div>;
  }
);
