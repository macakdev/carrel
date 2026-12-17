import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshot } from "./fixture.js";

const DIR = "e2e/fixtures";

/** AD-03: the served fixture folders must be byte- and mtime-identical after the whole run. */
export default function globalSetup(): () => void {
  const before = snapshot(DIR);
  // Tab reuse (R-002): the CLI's lock files go to a temp folder, never to the real state directory.
  process.env.CARREL_STATE_DIR = mkdtempSync(join(tmpdir(), "carrel-e2e-state-"));
  return () => {
    const after = snapshot(DIR);
    if (before === after) return;
    const a = before.split("\n");
    const b = after.split("\n");
    const diff = [...new Set([...a, ...b])].filter((l) => !(a.includes(l) && b.includes(l)));
    throw new Error(`${DIR} changed during the e2e run:\n${diff.slice(0, 5).join("\n")}`);
  };
}
