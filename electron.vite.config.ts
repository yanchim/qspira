import { fileURLToPath } from "node:url";

import { defineConfig } from "electron-vite";
import { mergeConfig } from "vite";

import rendererConfig from "./vite.config.ts";

const renderer = mergeConfig(rendererConfig, {
  root: ".",
  build: {
    minify: true,
    outDir: "out/renderer",
    rolldownOptions: { input: fileURLToPath(new URL("./index.html", import.meta.url)) },
  },
});
renderer.build = { ...renderer.build, target: "chrome156" };

export default defineConfig({
  main: {
    build: {
      target: "node24.22",
      externalizeDeps: false,
      outDir: "out/main",
      license: { fileName: "licenses/dependencies.md" },
      rolldownOptions: {
        input: fileURLToPath(new URL("./electron/main.ts", import.meta.url)),
        output: { entryFileNames: "index.js" },
      },
    },
  },
  preload: {
    build: {
      target: "node24.22",
      externalizeDeps: false,
      outDir: "out/preload",
      rolldownOptions: {
        input: fileURLToPath(new URL("./electron/preload.ts", import.meta.url)),
        output: { format: "cjs", entryFileNames: "index.cjs" },
      },
    },
  },
  renderer,
});
