import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { apiUrl } from "./api.js";
import { navigate, toHref } from "./router.js";
import { closeSearch, openSearch, useSearchOpen } from "./search-state.js";

type Kind = "file" | "heading" | "text";
interface Result {
  kind: Kind;
  path: string;
  title: string;
  heading: string;
  anchor: string;
  context: string;
}
interface Answer {
  results: Result[];
  docs: number;
  ms: number;
}

const GROUPS: { kind: Kind; label: string; icon: string }[] = [
  { kind: "file", label: "Files", icon: "▤" },
  { kind: "heading", label: "Headings", icon: "#" },
  { kind: "text", label: "In text", icon: "¶" },
];

/** Splits `text` around the query words so the matches can be wrapped in `mark`. */
function highlight(text: string, q: string): ComponentChildren {
  const words = q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return text;
  const parts = text.split(new RegExp(`(${words.join("|")})`, "i"));
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p));
}

function order(results: Result[]): Result[] {
  return GROUPS.flatMap((g) => results.filter((r) => r.kind === g.kind));
}

export function Search() {
  const open = useSearchOpen();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [asked, setAsked] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      input.current?.focus();
      input.current?.select();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const query = q.trim();
    const mine = ++seq.current;
    if (!query) {
      setAnswer(null);
      setAsked("");
      return;
    }
    const ctl = new AbortController();
    fetch(apiUrl(`search?q=${encodeURIComponent(query)}`), { signal: ctl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Answer>) : null))
      .then((a) => {
        if (!a || mine !== seq.current) return;
        setAnswer({ ...a, results: order(a.results) });
        setAsked(query);
        setActive(0);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [q, open]);

  if (!open) return null;

  const results = answer?.results ?? [];
  const searching = q.trim() !== "" && asked !== q.trim();

  const choose = (r: Result, newTab = false) => {
    if (newTab) {
      window.open(toHref(r.path) + (r.anchor ? `#${r.anchor}` : ""), "_blank", "noopener");
      return;
    }
    closeSearch();
    navigate(r.path, r.anchor);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeSearch();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length) setActive((active + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length) setActive((active - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const r = results[active];
      if (r) choose(r, e.metaKey || e.ctrlKey);
    } else if (e.key === "Tab") {
      e.preventDefault();
    }
  };

  let index = -1;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: the backdrop click only closes the dialog; Escape does the same from the keyboard
    <div
      class="search-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSearch();
      }}
    >
      <div
        class="search-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onKeyDown={onKeyDown}
      >
        <div class="search-input-row">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <label for="search-q" class="visually-hidden">
            Search docs, headings and text
          </label>
          <input
            id="search-q"
            ref={input}
            type="text"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results.length ? `search-opt-${active}` : undefined}
            autocomplete="off"
            spellcheck={false}
            placeholder="Search docs, headings and text"
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          />
          <kbd>Esc</kbd>
        </div>
        <div class="search-body" id="search-results" role="listbox" aria-label="Results">
          {searching && results.length === 0 && <p class="search-note">Searching…</p>}
          {!searching && asked !== "" && results.length === 0 && (
            <p class="search-note" data-testid="search-empty">
              No results for “{asked}”
            </p>
          )}
          {GROUPS.map((g) => {
            const items = results.filter((r) => r.kind === g.kind);
            if (items.length === 0) return null;
            return (
              <div key={g.kind}>
                <span class="search-group">{g.label}</span>
                {items.map((r) => {
                  index++;
                  const i = index;
                  const main =
                    r.kind === "file" ? r.title : r.kind === "heading" ? r.heading : r.context;
                  const sub = r.kind === "file" ? r.path : `${r.title} · ${r.path}`;
                  return (
                    <a
                      key={`${r.path}#${r.anchor}`}
                      id={`search-opt-${i}`}
                      role="option"
                      aria-selected={i === active}
                      class="search-item"
                      data-active={i === active}
                      data-kind={r.kind}
                      href={toHref(r.path) + (r.anchor ? `#${r.anchor}` : "")}
                      onMouseMove={() => i !== active && setActive(i)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        choose(r);
                      }}
                    >
                      <span class="search-icon" aria-hidden="true">
                        {g.icon}
                      </span>
                      <span class="search-text">
                        <span class="search-main">{highlight(main, asked)}</span>
                        <span class="search-sub">
                          {r.kind === "file" ? highlight(sub, asked) : sub}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div class="search-footer">
          <span>
            <kbd>↑↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>⌘↵</kbd> open in new tab
          </span>
          {answer && (
            <span class="search-stats">
              {answer.docs} docs searched · {Math.max(1, Math.round(answer.ms))} ms
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
