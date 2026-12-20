import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { readdir, cp, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { renderSitemapXml } from "../worker/robots-sitemap.mjs";
import { publicDefines, root } from "./web-bundler.mjs";

const output = root + "dist/worker";
const assets = output + "/assets";
const manifest = JSON.parse(await readFile(root + "dist/app/.vite/manifest.json", "utf8"));

function entry(key) {
  const seen = new Set();
  const css = new Set();
  function visit(id) {
    if (seen.has(id)) return;
    seen.add(id);
    const chunk = manifest[id];
    for (const dep of chunk.imports ?? []) visit(dep);
    for (const file of chunk.css ?? []) css.add("/" + file);
  }
  visit(key);
  seen.delete(key);
  return {
    js: "/" + manifest[key].file,
    preload: Array.from(seen, id => "/" + manifest[id].file),
    css: [...css],
  };
}

// The workspace route is lazy so login and OAuth screens never pay for it.
// On /app the browser already knows the route at HTML parse time. Fetch its
// static graph alongside the bootstrap instead of waiting for router startup.
const layout = entry("src/app/(en)/workspace/layout.tsx");
const workspace = entry("src/web/main.tsx");
// Inline the same bounded device preference reader the live sidebar uses.
// This runs before CSS paints, without importing the workspace into the head.
const sidebar = await build({
  stdin: {
    resolveDir: root,
    contents: `import { readStoredDesktopSidebarWidth } from "./src/components/dashboard/desktop-sidebar-width";
      document.documentElement.style.setProperty("--app-launch-sidebar-width", readStoredDesktopSidebarWidth() + "px");`,
  },
  bundle: true, format: "iife", target: "es2022", minify: true, write: false,
  tsconfig: root + "tsconfig.json",
});
const desktopStartBuild = await build({
  entryPoints: [root + "src/web/desktop-start.ts"],
  bundle: true, format: "iife", target: "es2022", minify: true, write: false,
  tsconfig: root + "tsconfig.json",
  define: { ...publicDefines, "process.env": "{}" },
});
const desktopStartScript = desktopStartBuild.outputFiles[0].text;
// The worker stages the immutable files for this exact shell, including
// the reading surface. Lazy tools stay outside the offline opening set.
const timeline = entry("src/components/dashboard/workspace-message-timeline.tsx");
const openingFiles = [...new Set([workspace, layout, timeline].flatMap(e => [e.js, ...e.preload, ...e.css]))];
const entries = {
  desktopStart: "",
  desktopStartScript,
  openingFiles,
  sidebarScript: sidebar.outputFiles[0].text,
  workspace,
  appPreload: [layout.js, ...layout.preload].filter(file => !workspace.preload.includes(file)),
  reader: entry("src/web/reader-client.tsx"),
};

await rm(output, { recursive: true, force: true });
await cp(root + "dist/app", assets, { recursive: true, filter: path => !path.endsWith(".vite") });
for (const name of await readdir(root + "dist/site")) {
  await cp(root + "dist/site/" + name, assets + "/" + name, { recursive: true, force: false, errorOnExist: true });
}
// Every canonical URL in the Worker's sitemap must have exactly one
// generated page, including each language and the English-only policies.
const expected = new Set([...renderSitemapXml().matchAll(/<loc>([^<]+)<\/loc>/gu)].map(([, url]) => {
  const path = new URL(url).pathname;
  return (path === "/" ? "index" : path.slice(1)) + ".html";
}));
for (const name of await readdir(root + "dist/site", { recursive: true })) {
  if (name.endsWith(".html") && !expected.delete(name.replaceAll("\\", "/"))) throw new Error("Unlisted page " + name);
}
if (expected.size) throw new Error("Missing sitemap pages: " + [...expected].join(", "));

const options = {
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  conditions: ["workerd", "worker"],
  external: ["node:*", "./resvg.wasm"],
  plugins: [
    {
      name: "resvg-wasm-external",
      setup(pluginBuild) {
        pluginBuild.onResolve({ filter: /^@resvg\/resvg-wasm\/index_bg\.wasm$/ }, () => ({
          path: "./resvg.wasm",
          external: true,
        }));
      },
    },
  ],
  alias: {
    "@/components/document/mermaid-library-loader": root + "mermaid-server-stub.mjs",
    "@/components/document/katex-library-loader": root + "katex-server-stub.mjs",
  },
  define: {
    ...publicDefines,
    "import.meta.env.DEV": "false",
    "process.env.NODE_ENV": '"production"',
    __WEB_ENTRIES__: JSON.stringify(entries),
  },
  minify: true,
  logLevel: "info",
};
const startup = root + "dist/startup.mjs";
await build({ ...options, entryPoints: [root + "src/web/startup-frame.tsx"], outfile: startup });
const { initialFrame } = await import(pathToFileURL(startup).href);
await rm(startup);
function resolveBuildSitemapLastmod() {
  try {
    const raw = execFileSync(
      "git",
      ["log", "-1", "--format=%cI", "--", "apps/web", "docs/guide"],
      { cwd: root + "../..", encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    const parsed = raw ? new Date(raw) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) {
      return `${parsed.toISOString().slice(0, 10)}T00:00:00.000Z`;
    }
  } catch {
    // Fall back to current UTC date when git metadata is unavailable.
  }
  return `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
}

const sitemapLastmod = resolveBuildSitemapLastmod();
const digest = createHash("sha256").update(JSON.stringify(entries)).update(initialFrame).digest("hex");
await build({
  ...options,
  entryPoints: [root + "worker.mjs"],
  outfile: output + "/worker.mjs",
  define: {
    ...options.define,
    __WEB_DIGEST__: JSON.stringify(digest),
    __STARTUP_FRAME__: JSON.stringify(initialFrame),
    __SITEMAP_LASTMOD__: JSON.stringify(sitemapLastmod),
  },
});
await cp(root + "node_modules/@resvg/resvg-wasm/index_bg.wasm", output + "/resvg.wasm");
await writeFile(output + "/BUILD_ID", digest + "\n");
