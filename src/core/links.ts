import { type DocIndex, PREFIX_MIN, resolveHref } from "./doc-index.js";
import { type IdTarget, prefixOf } from "./id-refs.js";

export type LinkResult =
  { kind: "external" } | { kind: "internal"; target: string; anchor: string } | { kind: "outside" };

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Classify a link of the document at root-relative `docPath` (R-006). */
export function resolveLink(docPath: string, href: string): LinkResult {
  if (SCHEME.test(href) || href.startsWith("//")) return { kind: "external" };
  if (href === "" || href.includes("\0") || href.includes("\\")) return { kind: "outside" };
  const r = resolveHref(docPath, href);
  if (!r || r.target.includes("\0") || r.target.includes("\\") || r.target === "")
    return { kind: "outside" };
  if (r.target === ".") return { kind: "outside" };
  return { kind: "internal", target: r.target, anchor: r.anchor };
}

/** Where an ID is defined (several entries: ambiguous; none: unresolved), in tree order; null for an unknown prefix. */
export function idTargets(
  index: Pick<DocIndex, "defs" | "prefixes">,
  id: string,
): IdTarget[] | null {
  if ((index.prefixes.get(prefixOf(id)) ?? 0) < PREFIX_MIN) return null;
  return index.defs.get(id) ?? [];
}
