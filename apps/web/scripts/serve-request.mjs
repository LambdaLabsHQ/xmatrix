import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export async function serveRequest(incoming, outgoing, port, handle) {
  const controller = new AbortController();
  outgoing.on("close", () => { if (!outgoing.writableEnded) controller.abort(); });
  try {
    const request = new Request(`http://localhost:${port}${incoming.url}`, {
      method: incoming.method, headers: incoming.headers,
      signal: controller.signal,
      ...(["GET", "HEAD"].includes(incoming.method) ? {} : { body: Readable.toWeb(incoming), duplex: "half" }),
    });
    const response = await handle(request);
    if (!response) return;
    outgoing.statusCode = response.status;
    response.headers.forEach((value, key) => outgoing.setHeader(key, key === "set-cookie" ? response.headers.getSetCookie() : value));
    if (response.body && incoming.method !== "HEAD") await pipeline(Readable.fromWeb(response.body), outgoing);
    else outgoing.end();
  } catch (error) {
    if (controller.signal.aborted) return;
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}
