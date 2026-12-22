// @vitest-environment node
import { expect, test } from "vitest";
import { startCommand } from "../src/ui/folder-list.js";

test("the start command escapes what a shell would read", () => {
  expect(startCommand("~/Developer/tool-carrel")).toBe("carrel ~/Developer/tool-carrel");
  expect(startCommand("~/My docs/a&b")).toBe("carrel ~/My\\ docs/a\\&b");
});
