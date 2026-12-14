import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const web = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const wrangler = path.resolve(path.dirname(require.resolve("wrangler/package.json")), require("wrangler/package.json").bin.wrangler);

test("Wrangler bundles the Web wrapper around a prebuilt OpenNext handoff without a workspace install", (t) => {
  // A cache hit in server-release.yml restores .open-next but skips installing
  // Web dependencies and building protocol/dist. Use an isolated source tree
  // so local package links cannot hide an import missing on release runners.
  const root = mkdtempSync(path.join(tmpdir(), "web-handoff-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, "apps/web");
  mkdirSync(path.join(cwd, ".open-next/assets"), { recursive: true });
  writeFileSync(path.join(cwd, ".open-next/worker.js"), "export default { fetch() { return new Response() } };");
  for (const file of readdirSync(web)) {
    if (file === "wrangler.jsonc" || (file.endsWith(".mjs") && !file.endsWith(".test.mjs"))) {
      copyFileSync(path.join(web, file), path.join(cwd, file));
    }
  }
  const protocol = "packages/protocol/src";
  mkdirSync(path.join(root, protocol), { recursive: true });
  copyFileSync(path.resolve(web, "../..", protocol, "hub-transport.ts"), path.join(root, protocol, "hub-transport.ts"));
  execFileSync(process.execPath, [wrangler, "deploy", "--dry-run", "--config", "wrangler.jsonc"], {
    cwd, timeout: 30_000, env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
  });
});
