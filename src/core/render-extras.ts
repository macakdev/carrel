import type MarkdownItCtor from "markdown-it";
import type { StateBlock, StateInline, Token } from "markdown-it";

// Own markdown-it rules for alerts, ==mark== and math (AD-28, AD-33). Output is
// plain markup that still passes the sanitizer in render.ts.

type MarkdownIt = InstanceType<typeof MarkdownItCtor>;

const KINDS = ["note", "tip", "important", "warning", "caution"] as const;
const LABELS: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};
const MARKER = new RegExp(`^\\[!(${KINDS.join("|")})\\][ \\t]*(?:\\n|$)`, "i");

/** A blockquote starting with [!NOTE] (or TIP, IMPORTANT, WARNING, CAUTION, any case) becomes a labelled card. */
export function alertsPlugin(md: MarkdownIt): void {
  md.core.ruler.after("block", "alerts", (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      const open = tokens[i] as Token;
      if (open.type !== "blockquote_open") continue;
      const inline = tokens[i + 2];
      if (tokens[i + 1]?.type !== "paragraph_open" || inline?.type !== "inline") continue;
      const m = MARKER.exec(inline.content);
      if (!m) continue;
      const kind = (m[1] as string).toLowerCase();
      let close = -1;
      for (let j = i + 1; j < tokens.length; j++) {
        const t = tokens[j] as Token;
        if (t.type === "blockquote_close" && t.level === open.level) {
          close = j;
          break;
        }
      }
      if (close < 0) continue;
      inline.content = inline.content.slice(m[0].length);
      const empty = inline.content.trim() === "";
      const head = new state.Token("html_block", "", 0);
      head.block = true;
      head.content = `<div class="markdown-alert markdown-alert-${kind}" role="note"><span class="markdown-alert-title">${LABELS[kind]}</span><div class="markdown-alert-body">\n`;
      const tail = new state.Token("html_block", "", 0);
      tail.block = true;
      tail.content = "</div></div>\n";
      tokens[close] = tail;
      tokens[i] = head;
      if (empty) tokens.splice(i + 1, 3);
    }
    return true;
  });
}

const isSpace = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || Number.isNaN(c);

/** ==text== renders as <mark>. No space just inside the delimiters. */
export function markPlugin(md: MarkdownIt): void {
  md.inline.ruler.before("emphasis", "mark", (state: StateInline, silent: boolean) => {
    const s = state.src;
    const start = state.pos;
    if (s.charCodeAt(start) !== 0x3d || s.charCodeAt(start + 1) !== 0x3d) return false;
    const first = s.charCodeAt(start + 2);
    if (isSpace(first) || first === 0x3d) return false;
    let end = start + 2;
    for (;;) {
      end = s.indexOf("==", end + 1);
      if (end < 0 || end >= state.posMax) return false;
      const before = s.charCodeAt(end - 1);
      if (end > start + 2 && !isSpace(before) && before !== 0x5c && s.charCodeAt(end + 2) !== 0x3d)
        break;
    }
    if (!silent) {
      state.push("mark_open", "mark", 1);
      const max = state.posMax;
      state.pos = start + 2;
      state.posMax = end;
      state.md.inline.tokenize(state);
      state.pos = start;
      state.posMax = max;
      state.push("mark_close", "mark", -1);
    }
    state.pos = end + 2;
    return true;
  });
}

/** `$x$` inline, `$$x$$` display, `$$` lines for blocks. Only the source is emitted; KaTeX runs in the browser. */
export function mathPlugin(md: MarkdownIt): void {
  md.inline.ruler.before("escape", "math_inline", (state: StateInline, silent: boolean) => {
    const s = state.src;
    const start = state.pos;
    if (s.charCodeAt(start) !== 0x24) return false;
    const display = s.charCodeAt(start + 1) === 0x24;
    const delim = display ? 2 : 1;
    const first = s.charCodeAt(start + delim);
    if (isSpace(first) || first === 0x24) return false;
    let end = start + delim;
    for (;;) {
      end = s.indexOf(display ? "$$" : "$", end);
      if (end < 0 || end >= state.posMax) return false;
      const before = s.charCodeAt(end - 1);
      if (s.slice(start, end).includes("\n")) return false;
      const after = s.charCodeAt(end + delim);
      const ok =
        end > start + delim &&
        !isSpace(before) &&
        before !== 0x5c &&
        !(after >= 0x30 && after <= 0x39) &&
        (display || s.charCodeAt(end + 1) !== 0x24);
      if (ok) break;
      end += 1;
    }
    if (!silent) {
      const t = state.push("math_inline", "span", 0);
      t.content = s.slice(start + delim, end);
      t.meta = { display };
    }
    state.pos = end + delim;
    return true;
  });

  md.block.ruler.before(
    "fence",
    "math_block",
    (state: StateBlock, startLine: number, endLine: number, silent: boolean) => {
      if ((state.sCount[startLine] ?? 0) - state.blkIndent >= 4) return false;
      const at = (state.bMarks[startLine] ?? 0) + (state.tShift[startLine] ?? 0);
      if (state.src.slice(at, at + 2) !== "$$") return false;
      const rest = state.src.slice(at + 2, state.eMarks[startLine] ?? 0);
      const lines: string[] = [];
      let last = startLine;
      let found = false;
      if (rest.trim().length > 2 && rest.trimEnd().endsWith("$$")) {
        lines.push(rest.trimEnd().slice(0, -2));
        found = true;
      } else {
        if (rest.trim() !== "") lines.push(rest);
        for (let n = startLine + 1; n < endLine; n++) {
          const line = state.src.slice(
            (state.bMarks[n] ?? 0) + (state.tShift[n] ?? 0),
            state.eMarks[n] ?? 0,
          );
          last = n;
          if (line.trimEnd().endsWith("$$")) {
            const before = line.trimEnd().slice(0, -2);
            if (before.trim() !== "") lines.push(before);
            found = true;
            break;
          }
          lines.push(line);
        }
      }
      if (!found) return false;
      if (silent) return true;
      const t = state.push("math_block", "div", 0);
      t.block = true;
      t.content = lines.join("\n").trim();
      t.map = [startLine, last + 1];
      state.line = last + 1;
      return true;
    },
    { alt: ["paragraph", "reference", "blockquote", "list"] },
  );

  md.renderer.rules.math_inline = (tokens: Token[], idx: number) => {
    const t = tokens[idx] as Token;
    const kind = (t.meta as { display: boolean }).display ? "math-display" : "math-inline";
    return `<span class="math ${kind}">${md.utils.escapeHtml(t.content)}</span>`;
  };
  md.renderer.rules.math_block = (tokens: Token[], idx: number) =>
    `<div class="math math-display">${md.utils.escapeHtml((tokens[idx] as Token).content)}</div>\n`;
}
