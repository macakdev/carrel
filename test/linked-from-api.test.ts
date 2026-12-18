import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { idOf } from "./folder-id.js";

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-linked-"));
  for (const [f, body] of Object.entries(files)) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

async function get(root: string, query: string) {
  const app = createApp({ root, uiDir: root });
  const res = await app.request(`/api/${idOf(root)}/doc?${query}`, {
    headers: { host: "127.0.0.1" },
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const root = folder({
  "a1.md": "# Doc A1\n\nSee [B](b.md) for the details.\n",
  "sub/a2.md": "# Doc A2\n\nDetails in [the B doc](../b.md#top).\n",
  "b.md": "# B\n\nBody. Links to itself [here](b.md) and to a [ghost](ghost.md).\n",
  "lonely.md": "# Lonely\n",
  "req.md": "# Req\n\n### R-007 Linked from\n\n### R-008 Two\n\n### R-009 Three\n",
  "inbox.md":
    "# Inbox\n\n| ID | Request |\n| --- | --- |\n| IN-031 | a |\n| IN-032 | b |\n| IN-033 | c |\n",
  "plan2.md": "# Plan 2\n\nSee IN-033.\n",
  "plan.md": "# Plan\n\nNeeded for R-007.\n",
});

type Entry = {
  path: string;
  title: string;
  context: { before: string; text: string; after: string };
};

test("B linked from A1 and A2 lists both, subfolders first, each with context", async () => {
  const { status, body } = await get(root, "path=b.md");
  expect(status).toBe(200);
  const list = body.linkedFrom as Entry[];
  expect(list.map((e) => e.path)).toEqual(["sub/a2.md", "a1.md"]);
  expect(list[0]).toMatchObject({
    title: "Doc A2",
    context: { before: "Details in ", text: "the B doc", after: "." },
  });
  expect(list[1]).toMatchObject({ title: "Doc A1", context: { text: "B" } });
  expect(body.linkedFromTotal).toBe(2);
  expect(typeof body.html).toBe("string");
});

test("an ID reference counts as a backlink", async () => {
  const { body } = await get(root, "path=req.md");
  const list = body.linkedFrom as Entry[];
  expect(list.map((e) => e.path)).toEqual(["plan.md"]);
  expect(list[0]?.context).toEqual({ before: "Needed for ", text: "R-007", after: "." });
});

test("a table-defined ID lists its mentions in Linked from", async () => {
  const { body } = await get(root, "path=inbox.md");
  const list = body.linkedFrom as Entry[];
  expect(list.map((e) => e.path)).toEqual(["plan2.md"]);
  expect(list[0]?.context).toEqual({ before: "See ", text: "IN-033", after: "." });
});

test("no backlink gives an empty list; self links and broken links give no entry", async () => {
  expect((await get(root, "path=lonely.md")).body.linkedFrom).toEqual([]);
  expect((await get(root, "path=a1.md")).body.linkedFrom).toEqual([]);
  const { body } = await get(root, "path=b.md");
  expect((body.linkedFrom as Entry[]).some((e) => e.path === "b.md" || e.path === "ghost.md")).toBe(
    false,
  );
});

test("linked=0 omits the list, linked=only returns only path and list", async () => {
  const none = (await get(root, "path=b.md&linked=0")).body;
  expect(none.linkedFrom).toBeUndefined();
  expect(typeof none.html).toBe("string");
  const only = (await get(root, "path=b.md&linked=only")).body;
  expect(Object.keys(only).sort()).toEqual(["linkedFrom", "linkedFromTotal", "path"]);
  expect((only.linkedFrom as Entry[]).length).toBe(2);
});

test("the list is capped at 50 with the full count", async () => {
  const files: Record<string, string> = { "b.md": "# B\n" };
  for (let i = 0; i < 60; i++)
    files[`d${String(i).padStart(2, "0")}.md`] = `# D${i}\n\n[b](b.md)\n`;
  const { body } = await get(folder(files), "path=b.md");
  expect((body.linkedFrom as Entry[]).length).toBe(50);
  expect(body.linkedFromTotal).toBe(60);
  expect((body.linkedFrom as Entry[])[0]?.path).toBe("d00.md");
});

test("the path jail still applies to linked=only", async () => {
  expect((await get(root, "path=../etc/passwd&linked=only")).status).toBeGreaterThanOrEqual(400);
});
