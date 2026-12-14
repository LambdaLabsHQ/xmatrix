// Exercise the prebuilt release path outside the checkout. Only the Wrangler
// executable comes from this installation. Worker sources, workspace packages
// and node_modules must not be necessary on the deployment machine.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createWebReleaseHandoff, restoreWebReleaseHandoff } from "./web-release-handoff.mjs";

const web = fileURLToPath(new URL("../apps/web", import.meta.url));
const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: web, encoding: "utf8" }).trim();
const manifest = new URL(import.meta.resolve("wrangler/package.json"));
const { bin } = JSON.parse(await readFile(manifest, "utf8"));
const wrangler = fileURLToPath(new URL(bin.wrangler, manifest));
const root = await mkdtemp(join(tmpdir(), "xmatrix-handoff-"));
try {
  const archive = join(root, "archive");
  const cwd = join(root, "restored");
  await createWebReleaseHandoff(archive, web, sha);
  await mkdir(cwd);
  await restoreWebReleaseHandoff(archive, cwd, sha);
  await copyFile(join(web, "wrangler.jsonc"), join(cwd, "wrangler.jsonc"));
  execFileSync(process.execPath, [wrangler, "deploy", "--dry-run", "--config", "wrangler.jsonc"], {
    cwd, timeout: 30_000, stdio: "inherit",
    env: { ...process.env, NODE_PATH: "", CI: "true", WRANGLER_SEND_METRICS: "false" },
  });
} finally {
  await rm(root, { recursive: true, force: true });
}
