import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/ui/doc.css", import.meta.url), "utf8");

function block(source: string, start: string): string {
  const at = source.indexOf(start);
  expect(at).toBeGreaterThanOrEqual(0);
  const open = source.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error("unbalanced CSS");
}

function vars(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi))
    out[m[1] as string] = (m[2] as string).toLowerCase();
  return out;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const light = vars(block(css, ":root"));
const dark = {
  ...light,
  ...vars(block(css, ':root[data-theme="dark"]')),
};

const onBg = ["--text", "--secondary", "--muted", "--link"];
const onCode = [
  "--sh-foreground",
  ...Object.keys(light).filter((k) => k.startsWith("--sh-token-")),
];

describe("theme contrast (WCAG AA 4.5)", () => {
  for (const [name, scheme] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    it(`${name}: text colors on the page background`, () => {
      for (const key of onBg) {
        expect(scheme[key], key).toBeDefined();
        expect(
          contrast(scheme[key] as string, scheme["--bg"] as string),
          key,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: code colors on the code background`, () => {
      expect(onCode.length).toBeGreaterThan(5);
      for (const key of onCode) {
        expect(
          contrast(scheme[key] as string, scheme["--code-bg"] as string),
          key,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: alert text and label on every card`, () => {
      for (const kind of ["note", "tip", "important", "warning", "caution"]) {
        const bg = scheme[`--alert-${kind}-bg`] as string;
        expect(bg, kind).toBeDefined();
        expect(contrast(scheme["--text"] as string, bg), `${kind} text`).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(
          contrast(
            scheme[`--alert-${kind}-fg`] as string,
            scheme[`--alert-${kind}-label-bg`] as string,
          ),
          `${kind} label`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: mark and chips`, () => {
      expect(
        contrast(scheme["--text"] as string, scheme["--mark-bg"] as string),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(scheme["--secondary"] as string, scheme["--chip-bg"] as string),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(scheme["--chip-status-fg"] as string, scheme["--chip-status-bg"] as string),
      ).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: error and muted text on the surface`, () => {
      expect(contrast(scheme["--err"] as string, scheme["--bg"] as string)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        contrast(scheme["--muted"] as string, scheme["--code-bg"] as string),
      ).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("follows no system preference (AD-25)", () => {
    for (const f of ["doc.css", "shell.css"])
      expect(readFileSync(new URL(`../src/ui/${f}`, import.meta.url), "utf8")).not.toContain(
        "prefers-color-scheme",
      );
  });

  it("dark values differ from light", () => {
    expect(dark["--bg"]).not.toBe(light["--bg"]);
  });
});
