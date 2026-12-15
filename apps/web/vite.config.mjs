import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { browserOptions, root, vendor } from "./scripts/web-bundler.mjs";
import { compileReact } from "./scripts/compile-react.mjs";
import { copyMermaidVendorAssets } from "./mermaid-vendor.mjs";

export default defineConfig({
  ...browserOptions,
  plugins: [
    {
      name: "workspace-compiler",
      enforce: "pre",
      async transform(source, id) {
        if (id.startsWith(root + "src/") && /\.tsx?$/u.test(id)) {
          return compileReact(id, source, root + ".cache/react");
        }
      },
      writeBundle() {
        copyMermaidVendorAssets(root + "dist/app", vendor);
      },
    },
    react(),
  ],
  worker: { format: "es" },
  build: {
    target: "es2022",
    outDir: "dist/app",
    manifest: true,
    cssMinify: false,
    sourcemap: process.env.XMATRIX_WEB_SOURCE_MAPS === "1" ? "hidden" : false,
    rolldownOptions: { input: { desktopStart: root + "src/web/desktop-start.ts", workspace: root + "src/web/main.tsx", reader: root + "src/web/reader-client.tsx" } },
  },
});
