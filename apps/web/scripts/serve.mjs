import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { Readable } from "node:stream";
import { serveRequest } from "./serve-request.mjs";
import { extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../dist/worker/worker.mjs";

const root = fileURLToPath(new URL("../dist/worker/assets/", import.meta.url));
const files = new Map();
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  files.set("/" + file.slice(root.length).split(sep).join("/"), file);
}
const mime = {
  ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8",
  ".xml": "application/xml", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain",
  ".webm": "video/webm", ".mp4": "video/mp4", ".avif": "image/avif", ".gif": "image/gif",
};
const assets = {
  async fetch(req) {
    const pathname = new URL(req.url).pathname;
    const file = files.get(pathname) ?? files.get(pathname === "/" ? "/index.html" : pathname + ".html");
    if (!file) return new Response(null, { status: 404 });
    return new Response(req.method === "HEAD" ? null : Readable.toWeb(createReadStream(file)), {
      headers: { "content-type": mime[extname(file)] || "application/octet-stream" },
    });
  },
};
const index = process.argv.indexOf("-p");
const port = Number(index < 0 ? process.env.PORT ?? 3000 : process.argv[index + 1]);
const server = createServer((incoming, outgoing) => {
  void serveRequest(incoming, outgoing, port, request =>
    worker.fetch(request, { ASSETS: assets }, { waitUntil: p => p.catch(console.error) }),
  ).catch(console.error);
});
server.listen(port, "127.0.0.1", () => console.log(`Web listening on http://localhost:${port}`));
