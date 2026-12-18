import { describe, expect, it } from "vitest";
import { isMermaid, languageOf } from "../src/ui/rich.js";

describe("languageOf", () => {
  it("maps aliases to a Shiki language", () => {
    expect(languageOf("language-ts")).toBe("typescript");
    expect(languageOf("language-typescript")).toBe("typescript");
    expect(languageOf("language-sh")).toBe("bash");
    expect(languageOf("language-yml")).toBe("yaml");
  });
  it("knows the AD-31 languages and their aliases", () => {
    const cases: Record<string, string> = {
      toml: "toml",
      dockerfile: "dockerfile",
      docker: "dockerfile",
      c: "c",
      cpp: "cpp",
      "c++": "cpp",
      csharp: "csharp",
      "c#": "csharp",
      cs: "csharp",
      ruby: "ruby",
      rb: "ruby",
      php: "php",
      xml: "xml",
      graphql: "graphql",
      gql: "graphql",
    };
    for (const [alias, id] of Object.entries(cases))
      expect(languageOf(`language-${alias}`)).toBe(id);
  });
  it("is null for unknown languages, no class and mermaid", () => {
    expect(languageOf("language-nosuchlang")).toBeNull();
    expect(languageOf("")).toBeNull();
    expect(languageOf(undefined)).toBeNull();
    expect(languageOf("language-mermaid")).toBeNull();
    expect(languageOf("language-constructor")).toBeNull();
  });
  it("finds the class among others", () => {
    expect(languageOf("x language-json y")).toBe("json");
  });
});

describe("isMermaid", () => {
  it("detects the mermaid fence only", () => {
    expect(isMermaid("language-mermaid")).toBe(true);
    expect(isMermaid("language-ts")).toBe(false);
    expect(isMermaid(undefined)).toBe(false);
  });
});
