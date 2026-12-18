import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { copyText } from "./copy.js";
import {
  buildPrompt,
  headingsBefore,
  loadNotes,
  type Note,
  nearestHeadingId,
  refOf,
  saveNotes,
} from "./notes.js";

type Pending = { quote: string; heading: string | null; x: number; y: number };

function selectionIn(article: HTMLElement | null): { range: Range; quote: string } | null {
  const sel = getSelection();
  if (!article || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  // A triple click ends at the start of the next block, which can be outside the article; the start decides.
  if (!article.contains(range.startContainer)) return null;
  const quote = sel.toString().trim();
  return quote ? { range, quote } : null;
}

function place(range: Range): { x: number; y: number } {
  const r = range.getBoundingClientRect();
  const x = Math.max(8, Math.min(r.right, window.innerWidth - 340));
  const y = Math.max(8, Math.min(r.bottom + 8, window.innerHeight - 220));
  return { x, y };
}

export function NoteForAgent({
  path,
  folder,
  article,
}: {
  path: string;
  folder?: string;
  article: RefObject<HTMLElement | null>;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [offer, setOffer] = useState<{ x: number; y: number } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [text, setText] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setNotes(folder ? loadNotes(folder) : []);
  }, [folder]);

  function capture(): Pending | null {
    const s = selectionIn(article.current);
    if (!s || !article.current) return null;
    const heading = nearestHeadingId(headingsBefore(article.current, s.range));
    return { quote: s.quote, heading, ...place(s.range) };
  }

  useEffect(() => {
    let raf = 0;
    const onChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const s = selectionIn(article.current);
        setOffer(s ? place(s.range) : null);
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === "KeyN") {
        const p = capture();
        if (!p) return;
        e.preventDefault();
        open(p);
      }
    };
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("keydown", onKey);
    };
  });

  useEffect(() => {
    if (pending) area.current?.focus();
  }, [pending]);

  useEffect(() => {
    setPending(null);
    setOffer(null);
  }, [path]);

  function open(p: Pending) {
    setText("");
    setPending(p);
    setOffer(null);
  }

  function close() {
    setPending(null);
    article.current?.focus({ preventScroll: true });
  }

  function add() {
    if (!pending || !folder || !text.trim()) return;
    const next = [
      ...notes,
      { path, heading: pending.heading, quote: pending.quote, text: text.trim() },
    ];
    saveNotes(folder, next);
    setNotes(next);
    setPending(null);
    getSelection()?.removeAllRanges();
  }

  async function copy() {
    if (!folder) return;
    if (await copyText(buildPrompt(notes, folder))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  function clear() {
    if (!folder) return;
    saveNotes(folder, []);
    setNotes([]);
  }

  if (!folder) return null;
  return (
    <>
      {offer && !pending && (
        <button
          type="button"
          class="note-offer"
          style={{ left: `${offer.x}px`, top: `${offer.y}px` }}
          onMouseDown={(e) => {
            e.preventDefault();
            const p = capture();
            if (p) open(p);
          }}
        >
          Note for agent
        </button>
      )}
      {pending && (
        <div
          class="note-popover"
          role="dialog"
          aria-label="Note for agent"
          style={{ left: `${pending.x}px`, top: `${pending.y}px` }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              add();
            }
          }}
        >
          <div class="note-popover-head">
            Note for agent · {refOf({ path, heading: pending.heading })}
          </div>
          <blockquote class="note-quote">{pending.quote}</blockquote>
          <textarea
            ref={area}
            value={text}
            rows={3}
            aria-label="Note"
            placeholder="What should the agent do with this?"
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          />
          <div class="note-actions">
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="button" class="primary" onClick={add} disabled={!text.trim()}>
              Add note <kbd>⌘↵</kbd>
            </button>
          </div>
        </div>
      )}
      {notes.length > 0 && (
        <section class="note-tray" aria-label="Notes for agent" data-collapsed={collapsed}>
          <header>
            <strong>Notes for agent</strong>
            <span class="note-count">{notes.length}</span>
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand notes" : "Collapse notes"}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? "▴" : "▾"}
            </button>
          </header>
          {!collapsed && (
            <>
              <ol>
                {notes.map((n, i) => (
                  <li key={`${i}-${n.text}`}>
                    <code>{refOf(n)}</code>
                    <blockquote>{n.quote}</blockquote>
                    <p>{n.text}</p>
                  </li>
                ))}
              </ol>
              <div class="note-actions">
                <button type="button" onClick={clear}>
                  Clear
                </button>
                <button type="button" class="primary" onClick={copy}>
                  {copied ? "Copied" : "Copy prompt"}
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
