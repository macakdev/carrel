import { appendFileSync } from "node:fs";

/** Test hook (CARREL_OPENER=log:<file>): the only write in src/ outside the lock file to come. */
export function appendUrl(file: string, url: string): void {
  appendFileSync(file, `${url}\n`);
}
