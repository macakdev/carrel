import { splitFrontmatter } from "./anchors.js";

/** Approximate word count of a Markdown source: whitespace tokens with a letter or digit, frontmatter excluded. */
export function wordCount(src: string): number {
  const { body } = splitFrontmatter(src);
  let n = 0;
  for (const token of body.split(/\s+/)) {
    if (/[\p{L}\p{N}]/u.test(token)) n++;
  }
  return n;
}
