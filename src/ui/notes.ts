/** Notes for the agent (R-017, AD-27): kept in session storage per folder, copied as one Markdown prompt. */
export type Note = { path: string; heading: string | null; quote: string; text: string };

const PREFIX = "carrel-notes:";
const memory = new Map<string, Note[]>();

function valid(n: unknown): n is Note {
  const o = n as Note;
  return (
    !!o &&
    typeof o.path === "string" &&
    (o.heading === null || typeof o.heading === "string") &&
    typeof o.quote === "string" &&
    typeof o.text === "string"
  );
}

export function loadNotes(folder: string): Note[] {
  try {
    const raw = sessionStorage.getItem(PREFIX + folder);
    if (raw === null) return memory.get(folder) ?? [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(valid) : [];
  } catch {
    return memory.get(folder) ?? [];
  }
}

export function saveNotes(folder: string, notes: Note[]): void {
  memory.set(folder, notes);
  try {
    if (notes.length === 0) sessionStorage.removeItem(PREFIX + folder);
    else sessionStorage.setItem(PREFIX + folder, JSON.stringify(notes));
  } catch {
    // storage refused (private mode): the in-memory copy keeps the notes
  }
}

/** The id of the last heading that comes before the selection start; null when there is none. */
export function nearestHeadingId(headings: { id: string; before: boolean }[]): string | null {
  let found: string | null = null;
  for (const h of headings) {
    if (h.before && h.id) found = h.id;
  }
  return found;
}

/** The h1-h4 of the article with whether each precedes the range start (compareDocumentPosition). */
export function headingsBefore(
  article: HTMLElement,
  range: Range,
): { id: string; before: boolean }[] {
  const out: { id: string; before: boolean }[] = [];
  for (const h of article.querySelectorAll("h1,h2,h3,h4")) {
    const pos = h.compareDocumentPosition(range.startContainer);
    // heading precedes the start, or contains it
    const before =
      !!(pos & Node.DOCUMENT_POSITION_FOLLOWING) ||
      !!(pos & Node.DOCUMENT_POSITION_CONTAINED_BY) ||
      h === range.startContainer;
    out.push({ id: h.id, before });
  }
  return out;
}

export function refOf(note: Pick<Note, "path" | "heading">): string {
  return note.heading ? `${note.path}#${note.heading}` : note.path;
}

export function buildPrompt(notes: Note[], folder = ""): string {
  const head = folder ? `Notes on the documents in ${folder}:` : "Notes on the documents:";
  const parts = notes.map((n, i) => {
    const quote = n.quote
      .split(/\r?\n/)
      .map((l) => `> ${l}`.trimEnd())
      .join("\n");
    return `## ${i + 1}. ${refOf(n)}\n${quote}\n\n${n.text}`;
  });
  return `${head}\n\n${parts.join("\n\n")}\n`;
}
