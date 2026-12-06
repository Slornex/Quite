import React from 'react';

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

export function highlightCode(code: string, language: string): React.ReactNode[] {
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
