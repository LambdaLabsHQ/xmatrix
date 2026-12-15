import { readdir } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { isCliMain } from "./cli-entrypoint.mjs";

// A new Worker can be live before every edge returns the new build ID.
// Check immediately, then back off for at most 90s of sleep (11 reads total).
const buildPropagationDelays = [1, 1, 2, 4, 8, 10, 12, 14, 18, 20].map(seconds => seconds * 1000);

const publishedAssets = new URL("../apps/web/dist/worker/assets/", import.meta.url);

// The shell can be healthy while a lazy chunk returns HTTP 500. Check the
// deployed bundle, including routes absent from the initial preload list.
export async function verifyWebDeployment(origin, sha, {
  assets = publishedAssets, wait = sleep,
} = {}) {
  if (!/^[0-9a-f]{40}$/u.test(sha)) throw new Error("Expected a Web deployment SHA");
  async function verify(path, check, delays = [1000, 2000, 4000, 8000, 16000, 32000]) {
    const url = new URL(path, origin);
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
        if (res.status !== 200) {
          await res.body?.cancel();
          throw new Error(`HTTP ${res.status}`);
        }
        await check(res);
        return;
      } catch (error) {
        if (attempt >= delays.length) throw new Error(`${url.href}: ${error.message}`, { cause: error });
        await wait(delays[attempt]);
      }
    }
  }

  await verify("/api/web-build", async res => {
    const { buildId } = await res.json();
    if (buildId !== sha) {
      const observed = typeof buildId === "string" && /^[0-9a-f]{40}$/u.test(buildId) ? buildId : "invalid build ID";
      throw new Error(`Expected build ${sha}, got ${observed}`);
    }
  }, buildPropagationDelays);
  const paths = new Set();
  for (const group of ["assets", "_astro"]) {
    const files = await readdir(new URL(group + "/", assets), { recursive: true });
    if (!files.some(file => file.endsWith(".js"))) throw new Error(`Missing ${group} scripts`);
    for (const file of files) {
      if (/\.(?:m?js|css)$/u.test(file)) paths.add("/" + group + "/" + file.replaceAll("\\", "/"));
    }
  }
  await verify("/app", async res => {
    const html = await res.text();
    if (!html.includes(`name="xmatrix-build-id" content="${sha}"`)) throw new Error(`Expected shell ${sha}`);
    const entry = /<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/u.exec(html)?.[1];
    if (!paths.has(entry)) throw new Error("Workspace entry missing from this release");
  });

  // Limit concurrent edge reads. During propagation retry only failed assets.
  const queue = paths.values();
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (const path of queue) {
      await verify(path, async res => {
        const mime = res.headers.get("content-type")?.split(";")[0];
        const css = path.endsWith(".css");
        const body = await res.arrayBuffer();
        if (css ? mime !== "text/css" : !["application/javascript", "text/javascript"].includes(mime)) {
          throw new Error(`Unexpected asset type ${mime}`);
        }
        if (!body.byteLength) throw new Error("Empty asset");
      });
    }
  }));
  return paths.size;
}

if (isCliMain(import.meta.url)) {
  const count = await verifyWebDeployment(process.argv[2], process.argv[3]);
  console.log(`Verified live Web build, workspace shell and ${count} scripts and stylesheets`);
}
