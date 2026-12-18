import { navigate, toHref } from "./router.js";

export interface LinkedEntry {
  path: string;
  title: string;
  context: { before: string; text: string; after: string };
}

export interface Linked {
  linkedFrom: LinkedEntry[];
  linkedFromTotal: number;
}

function onClick(e: MouseEvent, path: string): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  e.preventDefault();
  navigate(path);
}

/**
 * "Linked from" (R-007, board Doc.LinkedFrom): the documents that link to the open one. Context is
 * text nodes only, so nothing a linking document says can become markup.
 */
export function LinkedFrom({ data }: { data: Linked }) {
  const { linkedFrom, linkedFromTotal } = data;
  return (
    <section
      class="linked-from"
      id="linked-from"
      aria-label="Linked from"
      data-testid="linked-from"
    >
      {linkedFrom.length === 0 ? (
        <p class="linked-from-empty">No other doc links here</p>
      ) : (
        <details class="linked-from-details">
          <summary>
            <h2 class="linked-from-label">
              Linked from {linkedFromTotal} {linkedFromTotal === 1 ? "doc" : "docs"}
            </h2>
          </summary>
          <ul>
            {linkedFrom.map((e) => (
              <li key={e.path}>
                <a href={toHref(e.path)} onClick={(ev) => onClick(ev, e.path)}>
                  <span class="linked-from-title">{e.title}</span>
                  <span class="linked-from-context">
                    {e.path}
                    {e.context.text && (
                      <>
                        {" · “"}
                        {e.context.before}
                        <strong>{e.context.text}</strong>
                        {e.context.after}
                        {"”"}
                      </>
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
