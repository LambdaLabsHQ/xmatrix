import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import { browserOptions } from "./scripts/web-bundler.mjs";

export default defineConfig({
  output: "static",
  srcDir: "./site",
  outDir: "./dist/site",
  publicDir: "./site-public",
  build: { format: "file", inlineStylesheets: "never" },
  integrations: [react()],
  vite: {
    ...browserOptions,
    build: { cssMinify: false, sourcemap: process.env.XMATRIX_WEB_SOURCE_MAPS === "1" ? "hidden" : false },
    worker: { format: "es" },
  },
});
