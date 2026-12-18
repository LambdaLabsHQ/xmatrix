import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { browserOptions, katexVendor, root, vendor } from "./scripts/web-bundler.mjs";
import { compileReact } from "./scripts/compile-react.mjs";
import { copyKatexVendorAssets } from "./katex-vendor.mjs";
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
        copyKatexVendorAssets(root + "dist/app", katexVendor);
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
    rolldownOptions: {
      input: { workspace: root + "src/web/main.tsx", reader: root + "src/web/reader-client.tsx" },
      output: {
        codeSplitting: {
          groups: [
            {
              // Keep the small startup/auth protocol leaves in their own chunk so
              // Rolldown does not co-bundle them with 300 KB page-markdown / presets.
              name: "protocol-startup",
              test: /packages[\\/]protocol[\\/]dist[\\/](?:authority-routes|client-compatibility|diagnostic-events|diagnostics-consent|field-validation|hex|hub-transport|human-profile-identity|onboarding-funnel|opaque-error-code|problem-copy|signup-source|startup-timing)\.js$/u,
            },
          ],
        },
      },
    },
  },
});
