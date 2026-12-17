import { defineConfig } from "vite";

export default defineConfig({
  root: "src/ui",
  base: "/",
  build: { outDir: "../../dist/ui", emptyOutDir: true },
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
});
