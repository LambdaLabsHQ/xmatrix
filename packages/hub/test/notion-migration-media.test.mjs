import assert from "node:assert/strict";
import test from "node:test";
import { downloadNotionHostedMedia, isAllowedNotionMediaUrl } from "../src/notion-migration-media.ts";

test("isAllowedNotionMediaUrl permits Notion/S3 HTTPS URLs and blocks SSRF/non-HTTPS targets", () => {
  assert.equal(isAllowedNotionMediaUrl("https://prod-files-secure.s3.us-west-2.amazonaws.com/abc/image.png"), true);
  assert.equal(isAllowedNotionMediaUrl("https://file.notion.so/f/s/abc/report.pdf"), true);
  assert.equal(isAllowedNotionMediaUrl("https://www.notion.so/image/foo.jpg"), true);

  assert.equal(isAllowedNotionMediaUrl("http://prod-files-secure.s3.us-west-2.amazonaws.com/abc/image.png"), false);
  assert.equal(isAllowedNotionMediaUrl("https://127.0.0.1/secret"), false);
  assert.equal(isAllowedNotionMediaUrl("https://169.254.169.254/latest/meta-data/"), false);
  assert.equal(isAllowedNotionMediaUrl("https://localhost/admin"), false);
  assert.equal(isAllowedNotionMediaUrl("https://evil.example.com/file.png"), false);
  assert.equal(isAllowedNotionMediaUrl("https://user:pass@file.notion.so/a.png"), false);
});

test("downloadNotionHostedMedia follows allowed redirects and blocks disallowed redirect targets", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const ok = await downloadNotionHostedMedia("https://file.notion.so/f/s/test.png", async (url) => {
    if (String(url) === "https://file.notion.so/f/s/test.png") {
      return new Response(null, {
        status: 302,
        headers: { location: "https://prod-files-secure.s3.us-west-2.amazonaws.com/test.png" },
      });
    }
    return new Response(bytes, { status: 200, headers: { "content-type": "image/png" } });
  });
  assert.equal(ok.mimeType, "image/png");
  assert.deepEqual(ok.bytes, bytes);

  await assert.rejects(
    () =>
      downloadNotionHostedMedia("https://file.notion.so/f/s/redirect-evil.png", async () =>
        new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } }),
      ),
    /disallowed host/iu,
  );
});
