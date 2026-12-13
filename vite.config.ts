import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import browserslist from "browserslist";
import { defineConfig, minifySync, transformWithOxc, type Plugin } from "vite";

function assetLicenses(): Plugin {
  const licenses = {
    Geist: "@fontsource-variable/geist/LICENSE",
    shadcn: "shadcn/LICENSE.md",
    Tailwind: "tailwindcss/LICENSE",
    "tw-animate-css": "tw-animate-css/LICENSE",
  };
  return {
    name: "qsp-asset-licenses",
    apply: "build",
    async generateBundle() {
      // Vite's dependency report sees JavaScript modules, not all CSS and font assets.
      for (const [name, path] of Object.entries(licenses)) {
        const source = await readFile(new URL(`./node_modules/${path}`, import.meta.url), "utf8");
        this.emitFile({ type: "asset", fileName: `licenses/${name}.txt`, source });
      }
    },
  };
}

function qspBrowserEngine(): Plugin {
  return {
    name: "qsp-browser-engine",
    apply: "build",
    enforce: "pre",
    transform: {
      filter: {
        id: /\/@qsp\/(?:wasm-engine|engine-legacy|engine-modern)\/dist\/wasm-engine\.modern\.js$/,
      },
      async handler(code, id) {
        // Strip the generated Node branches before Vite resolves their imports.
        const transformed = await transformWithOxc(code, id, {
          define: { process: "undefined", "globalThis.process": "undefined" },
          sourcemap: true,
        });
        const result = minifySync(id, transformed.code, {
          compress: true,
          mangle: false,
          sourcemap: true,
          inputMap: transformed.map,
        });
        if (result.errors.length > 0) this.error(result.errors[0].message);
        return { code: result.code, map: result.map };
      },
    },
  };
}

function webTargets() {
  const minimum = new Map<string, string>();
  for (const entry of browserslist()) {
    const [browser, versions] = entry.split(" ");
    const [version] = versions.split("-");
    const previous = minimum.get(browser);
    if (!previous || version.localeCompare(previous, "en", { numeric: true }) < 0)
      minimum.set(browser, version);
  }
  return Array.from(
    minimum,
    ([browser, version]) => `${browser === "ios_saf" ? "ios" : browser}${version}`,
  );
}

export default defineConfig({
  plugins: [qspBrowserEngine(), react(), tailwindcss(), assetLicenses()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    target: webTargets(),
    license: { fileName: "licenses/dependencies.md" },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /\/node_modules\/(?:react|react-dom|scheduler)\// },
            { name: "base-ui", test: /\/node_modules\/@base-ui\// },
          ],
        },
      },
    },
  },
});
