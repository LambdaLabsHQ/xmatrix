import { fileURLToPath } from "node:url";
import { mermaidStaticEntryRelativePath, resolveMermaidVendorInfo } from "../mermaid-vendor.mjs";
import {
  katexStaticCssRelativePath,
  katexStaticEntryRelativePath,
  resolveKatexVendorInfo,
} from "../katex-vendor.mjs";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const vendor = resolveMermaidVendorInfo();
export const katexVendor = resolveKatexVendorInfo();
export const publicDefines = {
  ...Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => /^NEXT_PUBLIC_[A-Z0-9_]+$/.test(key))
    .map(([key, value]) => [`process.env.${key}`, JSON.stringify(value)])),
  __XMATRIX_MERMAID_STATIC_ENTRY__: JSON.stringify("/" + mermaidStaticEntryRelativePath(vendor.version)),
  __XMATRIX_KATEX_STATIC_ENTRY__: JSON.stringify("/" + katexStaticEntryRelativePath(katexVendor.version)),
  __XMATRIX_KATEX_STATIC_CSS__: JSON.stringify("/" + katexStaticCssRelativePath(katexVendor.version)),
};

export const browserOptions = {
  resolve: {
    alias: [
      { find: "@/components/document/mermaid-library-loader", replacement: root + "mermaid-browser-loader.mjs" },
      { find: "@/components/document/katex-library-loader", replacement: root + "katex-browser-loader.mjs" },
      { find: "@", replacement: root + "src" },
    ],
    dedupe: ["react", "react-dom"],
  },
  define: { ...publicDefines, "process.env": "{}" },
};
