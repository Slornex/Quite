import React from 'react';

const isWordChar = (c: string | undefined) => !!c && /[A-Za-z0-9]/.test(c);

export const LINK_CLASS =
  'text-sky-400 hover:text-sky-300 font-medium underline underline-offset-4 decoration-sky-400/40 hover:decoration-sky-300 transition-colors break-all';

const CODE_CLASS =
  'font-mono text-[0.85em] bg-th-code-inline text-th-code-inline-text px-1.5 py-0.5 rounded-md border border-th-border select-text shadow-xs';

/**
 * Inline markdown parser. Lenient by design — anything unrecognized or
 * malformed degrades to plain text, so output from any model (or a
 * half-streamed token) can never crash the renderer.
 *
 * `streaming` mode: while tokens are still arriving, an opener with no
 * closer yet (`**`, `` ` ``, `*`, `~~`) styles the remainder of the text
 * instead of leaking literal markers — matching how native chat UIs
 * render in-flight markdown.
 */
export function parseInline(
  text: string,
  keyBase: string,
  streaming = false
): React.ReactNode[] {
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

  // Renders `rest` styled and ends parsing — used when streaming and an
  // inline construct is still open at the end of the received text.
  const openTail = (node: React.ReactNode) => {
    flush();
    out.push(node);
    return out;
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
          <code key={`${keyBase}-c${k++}`} className={CODE_CLASS}>
            {text.slice(i + ticks, closeIdx)}
          </code>
        );
        i = closeIdx + ticks;
        continue;
      }
      if (streaming) {
        return openTail(
          <code key={`${keyBase}-c${k++}`} className={CODE_CLASS}>
            {text.slice(i + ticks)}
          </code>
        );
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
            {parseInline(text.slice(i + 3, closeIdx), `${keyBase}-se${k}`, streaming)}
          </strong>
        );
        i = closeIdx + 3;
        continue;
      }
      if (streaming) {
        return openTail(
          <strong key={`${keyBase}-se${k++}`} className="font-semibold italic text-th-text">
            {parseInline(text.slice(i + 3), `${keyBase}-se${k}`, false)}
          </strong>
        );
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
            {parseInline(text.slice(i + 2, closeIdx), `${keyBase}-s${k}`, streaming)}
          </strong>
        );
        i = closeIdx + 2;
        continue;
      }
      if (streaming && boundaryOk) {
        return openTail(
          <strong key={`${keyBase}-s${k++}`} className="font-semibold text-th-text tracking-tight">
            {parseInline(text.slice(i + 2), `${keyBase}-s${k}`, false)}
          </strong>
        );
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
            {parseInline(text.slice(i + 2, closeIdx), `${keyBase}-d${k}`, streaming)}
          </del>
        );
        i = closeIdx + 2;
        continue;
      }
      if (streaming) {
        return openTail(
          <del key={`${keyBase}-d${k++}`} className="text-th-faint line-through decoration-th-faint/70">
            {text.slice(i + 2)}
          </del>
        );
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
          <em key={`${keyBase}-e${k++}`} className="italic text-th-text">
            {parseInline(text.slice(i + 1, closeIdx), `${keyBase}-e${k}`, streaming)}
          </em>
        );
        i = closeIdx + 1;
        continue;
      }
      if (streaming && boundaryOk) {
        return openTail(
          <em key={`${keyBase}-e${k++}`} className="italic text-th-text">
            {parseInline(text.slice(i + 1), `${keyBase}-e${k}`, false)}
          </em>
        );
      }
      plain += ch;
      i++;
      continue;
    }

    // Links [label](url) — only safe schemes become anchors; anything else
    // (javascript:, data:, vbscript:, …) degrades to plain text so AI output
    // can't smuggle an executable link into the renderer. While streaming an
    // unclosed `(...)` stays literal text until the URL completes.
    if (ch === '[') {
      const closeBracket = text.indexOf(']', i + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const label = text.slice(i + 1, closeBracket);
          const url = text.slice(closeBracket + 2, closeParen).trim();
          flush();
          if (/^(https?:|mailto:)/i.test(url)) {
            out.push(
              <a key={`${keyBase}-a${k++}`} href={url} target="_blank" rel="noreferrer" className={LINK_CLASS}>
                {parseInline(label, `${keyBase}-a${k}`, streaming)}
              </a>
            );
          } else {
            out.push(
              <React.Fragment key={`${keyBase}-a${k++}`}>
                [{parseInline(label, `${keyBase}-a${k}`, streaming)}]({url})
              </React.Fragment>
            );
          }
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
        // Sentence punctuation after a bare URL isn't part of the link.
        const url = match[1].replace(/[.,;:!?'”’]+$/, '');
        if (url && !/\/\/$/.test(url)) {
          flush();
          out.push(
            <a key={`${keyBase}-url${k++}`} href={url} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              {url}
            </a>
          );
          i += url.length;
          continue;
        }
      }
    }

    plain += ch;
    i++;
  }

  flush();
  return out;
}
