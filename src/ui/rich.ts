// Browser-side enhancement of the server-rendered document (AD-04): Shiki highlighting and Mermaid diagrams.
// Both libraries are bundled by Vite and loaded lazily; nothing is fetched from outside this origin.
import type { HighlighterCore, LanguageInput } from "shiki/core";
import { copyText } from "./copy.js";
import { getTheme, onTheme } from "./theme.js";

const ALIASES: Record<string, string> = {
  ts: "typescript",
  typescript: "typescript",
  tsx: "tsx",
  js: "javascript",
  javascript: "javascript",
  mjs: "javascript",
  jsx: "jsx",
  json: "json",
  jsonc: "json",
  sh: "bash",
  bash: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  yaml: "yaml",
  yml: "yaml",
  markdown: "markdown",
  md: "markdown",
  html: "html",
  css: "css",
  swift: "swift",
  kotlin: "kotlin",
  kt: "kotlin",
  python: "python",
  py: "python",
  diff: "diff",
  sql: "sql",
  go: "go",
  rust: "rust",
  rs: "rust",
  java: "java",
  toml: "toml",
  dockerfile: "dockerfile",
  docker: "dockerfile",
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  csharp: "csharp",
  "c#": "csharp",
  cs: "csharp",
  ruby: "ruby",
  rb: "ruby",
  php: "php",
  xml: "xml",
  graphql: "graphql",
  gql: "graphql",
};

// One dynamic import per language: Vite emits one chunk each and the browser loads only the ones a document uses.
const LOADERS: Record<string, () => Promise<{ default: LanguageInput }>> = {
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  bash: () => import("shiki/langs/bash.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  csharp: () => import("shiki/langs/csharp.mjs"),
  ruby: () => import("shiki/langs/ruby.mjs"),
  php: () => import("shiki/langs/php.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  graphql: () => import("shiki/langs/graphql.mjs"),
};

function rawLanguage(className: string | null | undefined): string | null {
  const m = /(?:^|\s)language-([\w+#-]+)/.exec(className ?? "");
  return m ? (m[1] as string).toLowerCase() : null;
}

/** Shiki language id for a `language-x` class, or null when unknown (the block stays plain). */
export function languageOf(className: string | null | undefined): string | null {
  const raw = rawLanguage(className);
  return raw && Object.hasOwn(ALIASES, raw) ? (ALIASES[raw] as string) : null;
}

export function isMermaid(className: string | null | undefined): boolean {
  return rawLanguage(className) === "mermaid";
}

let highlighter: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= (async () => {
    const [{ createHighlighterCore, createCssVariablesTheme }, { createJavaScriptRegexEngine }] =
      await Promise.all([import("shiki/core"), import("shiki/engine/javascript")]);
    return createHighlighterCore({
      themes: [
        createCssVariablesTheme({ name: "carrel", variablePrefix: "--sh-", fontStyle: true }),
      ],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    });
  })();
  return highlighter;
}

/** Highlights `code` and returns the lines as DOM nodes whose text equals `code`; null when the language is unknown. */
export async function highlightBlock(code: string, lang: string): Promise<DocumentFragment | null> {
  const load = LOADERS[lang];
  if (!load) return null;
  const hl = await getHighlighter();
  if (!hl.getLoadedLanguages().includes(lang)) await hl.loadLanguage((await load()).default);
  const { tokens } = hl.codeToTokens(code, { lang, theme: "carrel" });
  const frag = document.createDocumentFragment();
  tokens.forEach((line, i) => {
    if (i > 0) frag.append("\n");
    for (const token of line) {
      const span = document.createElement("span");
      span.textContent = token.content;
      if (token.color) span.style.color = token.color;
      const fs = token.fontStyle ?? 0;
      if (fs & 1) span.style.fontStyle = "italic";
      if (fs & 2) span.style.fontWeight = "bold";
      if (fs & 4) span.style.textDecoration = "underline";
      frag.append(span);
    }
  });
  return frag;
}

type MermaidApi = typeof import("mermaid").default;
let mermaidApi: Promise<MermaidApi> | null = null;
let diagramSeq = 0;

/** The palette's CSS variables as resolved values; Mermaid does colour maths on them, so `var()` will not do. */
function palette(): Record<string, string> {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    text: get("--text", "#17181a"),
    bg: get("--bg", "#ffffff"),
    border: get("--border", "#ecece8"),
    surface: get("--surface", "#f7f7f5"),
    link: get("--link", "#2457d6"),
    muted: get("--muted", "#5e6066"),
  };
}

async function getMermaid(): Promise<MermaidApi> {
  mermaidApi ??= import("mermaid").then((m) => m.default);
  const mermaid = await mermaidApi;
  const p = palette();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    themeVariables: {
      darkMode: getTheme() === "dark",
      background: p.bg,
      primaryColor: p.surface,
      primaryTextColor: p.text,
      primaryBorderColor: p.muted,
      secondaryColor: p.surface,
      tertiaryColor: p.bg,
      lineColor: p.muted,
      textColor: p.text,
      mainBkg: p.surface,
      nodeBorder: p.muted,
      clusterBkg: p.bg,
      clusterBorder: p.border,
      edgeLabelBackground: p.bg,
      titleColor: p.text,
      noteBkgColor: p.surface,
      noteTextColor: p.text,
      noteBorderColor: p.border,
      actorBkg: p.surface,
      actorBorder: p.muted,
      actorTextColor: p.text,
      signalColor: p.muted,
      signalTextColor: p.text,
      labelBoxBkgColor: p.surface,
      labelBoxBorderColor: p.link,
      activationBkgColor: p.surface,
      fontFamily: "inherit",
    },
    fontFamily: "inherit",
  });
  return mermaid;
}

async function renderSvg(source: string): Promise<string> {
  const mermaid = await getMermaid();
  const id = `carrel-diagram-${++diagramSeq}`;
  try {
    await mermaid.parse(source);
    return (await mermaid.render(id, source)).svg;
  } finally {
    // Mermaid leaves its temporary element in the body when render fails.
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}

/** Replaces the `pre` holding a Mermaid source with the drawn diagram, or keeps it and adds an error note. */
export async function drawDiagram(pre: HTMLElement, source: string): Promise<void> {
  try {
    const svg = await renderSvg(source);
    const figure = document.createElement("figure");
    figure.className = "diagram";
    figure.setAttribute("role", "img");
    figure.setAttribute("aria-label", "Diagram");
    figure.dataset.source = source;
    figure.innerHTML = svg; // Mermaid's own output at securityLevel strict (sanitized by Mermaid)
    pre.replaceWith(figure);
  } catch (err) {
    const note = document.createElement("p");
    note.className = "diagram-error";
    note.setAttribute("role", "note");
    note.textContent = `Diagram error: ${err instanceof Error ? err.message : String(err)}`;
    pre.after(note);
  }
}

let themeWatch = false;

function watchTheme(root: HTMLElement): void {
  if (themeWatch) return;
  themeWatch = true;
  onTheme(() => {
    for (const fig of root.querySelectorAll<HTMLElement>("figure.diagram[data-source]")) {
      const source = fig.dataset.source ?? "";
      renderSvg(source)
        .then((svg) => {
          fig.innerHTML = svg;
        })
        .catch(() => {});
    }
  });
}

const LINK_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M6.5 9.5a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.8.8M9.5 6.5a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.8-.8"/></svg>';

function flash(button: HTMLButtonElement, label: string, ok: boolean): void {
  const before = button.dataset.label ?? button.textContent ?? "";
  button.dataset.label = before;
  if (ok) button.textContent = label;
  button.dataset.copied = ok ? "true" : "false";
  setTimeout(() => {
    button.textContent = before;
    delete button.dataset.copied;
  }, 1500);
}

/** Wraps a code block in `div.code-block` with a header bar (language, Copy). Idempotent. */
function addCodeHeader(pre: HTMLElement, code: HTMLElement): void {
  if (pre.parentElement?.classList.contains("code-block")) return;
  const wrap = document.createElement("div");
  wrap.className = "code-block";
  const head = document.createElement("div");
  head.className = "code-head";
  const label = document.createElement("span");
  label.className = "code-lang";
  label.textContent = rawLanguage(code.className) ?? "text";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "code-copy";
  button.textContent = "Copy";
  button.setAttribute("aria-label", "Copy code");
  button.addEventListener("click", () => {
    void copyText((code.textContent ?? "").replace(/\n$/, "")).then((ok) =>
      flash(button, "Copied", ok),
    );
  });
  head.append(label, button);
  pre.replaceWith(wrap);
  wrap.append(head, pre);
}

/** A copy-link button on every heading that has an id; it copies the URL of that heading. */
function addHeadingCopy(root: HTMLElement): void {
  for (const h of root.querySelectorAll<HTMLElement>(
    "h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]",
  )) {
    if (h.querySelector(":scope > .heading-copy")) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "heading-copy";
    button.setAttribute("aria-label", "Copy link to this heading");
    button.innerHTML = LINK_ICON;
    button.addEventListener("click", () => {
      const url = `${location.origin}${location.pathname}#${h.id}`;
      void copyText(url).then((ok) => {
        button.dataset.copied = ok ? "true" : "false";
        setTimeout(() => delete button.dataset.copied, 1500);
      });
    });
    h.append(button);
  }
}

let katexReady: Promise<typeof import("katex").default> | null = null;

/** Renders `.math` elements with KaTeX. Imports nothing when the document has no math (R-018). */
export async function enhanceMath(root: HTMLElement): Promise<void> {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(".math:not([data-math])"));
  if (nodes.length === 0) return;
  katexReady ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(
    ([m]) => m.default,
  );
  const katex = await katexReady;
  for (const el of nodes) {
    const source = el.textContent ?? "";
    el.dataset.math = "done";
    try {
      katex.render(source, el, {
        displayMode: el.classList.contains("math-display"),
        throwOnError: true,
        trust: false,
        output: "htmlAndMathml",
      });
    } catch (err) {
      el.textContent = source;
      const note = document.createElement("span");
      note.className = "math-error";
      note.textContent = `Math error: ${err instanceof Error ? err.message : "invalid"}`;
      el.after(note);
    }
  }
}

/** Highlights code blocks and draws Mermaid diagrams inside `root`. One block failing never stops the others. */
export async function enhance(root: HTMLElement): Promise<void> {
  for (const code of root.querySelectorAll<HTMLElement>("pre > code")) {
    if (isMermaid(code.className)) continue;
    addCodeHeader(code.parentElement as HTMLElement, code);
  }
  addHeadingCopy(root);
  const blocks = Array.from(root.querySelectorAll<HTMLElement>('pre > code[class*="language-"]'));
  let diagrams = false;
  for (const code of blocks) {
    const pre = code.parentElement as HTMLElement;
    try {
      if (isMermaid(code.className)) {
        diagrams = true;
        await drawDiagram(pre, code.textContent ?? "");
        continue;
      }
      const lang = languageOf(code.className);
      if (!lang) continue;
      const original = code.textContent ?? "";
      const frag = await highlightBlock(original, lang);
      if (frag && frag.textContent === original) code.replaceChildren(frag);
    } catch {
      // the block stays as plain text
    }
  }
  if (diagrams) watchTheme(root);
  try {
    await enhanceMath(root);
  } catch {
    // math stays as source
  }
}
