import { realpathSync } from "node:fs";
import { basename } from "node:path";

/** The folder id the server gives a root: its real name (temp folders have unique names). */
export const idOf = (root: string): string => basename(realpathSync(root));
