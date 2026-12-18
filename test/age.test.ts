import { expect, test } from "vitest";
import { ageLabel } from "../src/ui/age.js";

const NOW = 1_800_000_000_000;
const ago = (s: number) => ageLabel(NOW - s * 1000, NOW);

test("age labels", () => {
  expect(ago(5)).toBe("just now");
  expect(ago(-30)).toBe("just now");
  expect(ago(180)).toBe("3 min ago");
  expect(ago(3600)).toBe("1 hour ago");
  expect(ago(5 * 3600)).toBe("5 hours ago");
  expect(ago(86400 * 2)).toBe("2 days ago");
  expect(ago(86400 * 65)).toBe("2 months ago");
  expect(ago(86400 * 800)).toBe("2 years ago");
});
