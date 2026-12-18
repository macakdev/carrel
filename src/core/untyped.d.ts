// Modules that ship no types. Only what render.ts uses is declared.
declare module "markdown-it-footnote" {
  import type MarkdownIt from "markdown-it";

  const footnote: (md: MarkdownIt) => void;
  export default footnote;
}

declare module "markdown-it-emoji" {
  import type MarkdownIt from "markdown-it";
  export const full: (
    md: MarkdownIt,
    options?: { shortcuts?: Record<string, string | string[]> },
  ) => void;
}
