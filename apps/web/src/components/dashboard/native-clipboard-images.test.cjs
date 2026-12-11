const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  decodeClipboardImageDataUrl,
  readNativeClipboardImageFiles,
  shouldQueryNativeClipboardImages,
} = require("./native-clipboard-images.ts");

const ONE_PIXEL_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("decodeClipboardImageDataUrl decodes supported base64 images into File without fetch", async () => {
  const result = decodeClipboardImageDataUrl({
    name: "pasted-image.png",
    mimeType: "image/png",
    size: 68,
    dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG_BASE64}`,
  });
  assert.equal(result.error, undefined);
  assert.ok(result.file instanceof File);
  assert.equal(result.file.name, "pasted-image.png");
  assert.equal(result.file.type, "image/png");
  assert.equal(result.file.size, Buffer.from(ONE_PIXEL_PNG_BASE64, "base64").byteLength);
});

test("decodeClipboardImageDataUrl rejects unsupported image mime types and malformed data URLs", () => {
  const unsupported = decodeClipboardImageDataUrl({
    name: "vector.svg",
    mimeType: "image/svg+xml",
    size: 12,
    dataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
  });
  assert.equal(unsupported.file, null);
  assert.match(unsupported.error, /PNG, JPEG, WebP, and GIF/u);

  const malformed = decodeClipboardImageDataUrl({
    name: "broken.png",
    mimeType: "image/png",
    size: 12,
    dataUrl: "https://example.com/not-a-data-url.png",
  });
  assert.equal(malformed.file, null);
  assert.match(malformed.error, /Failed to read/u);
});

test("shouldQueryNativeClipboardImages triggers for iOS image pastes while skipping plain/rich text pastes", () => {
  const transfer = (types, data) => ({
    types,
    getData: (type) => data[type] ?? "",
  });

  // iOS Photos / screenshot copy: empty DataTransfer text.
  assert.equal(shouldQueryNativeClipboardImages(transfer([], {})), true);
  assert.equal(shouldQueryNativeClipboardImages(null), true);

  // iOS Safari "Copy Image": HTML <img> or text/uri-list alongside URL.
  assert.equal(
    shouldQueryNativeClipboardImages(
      transfer(["text/plain", "text/html"], {
        "text/plain": "https://example.com/photo.png",
        "text/html": '<img src="webkit-fake-url://1234/image.png">',
      }),
    ),
    true,
  );
  assert.equal(
    shouldQueryNativeClipboardImages(
      transfer(["text/plain", "text/uri-list"], {
        "text/plain": "https://example.com/photo.png",
        "text/uri-list": "https://example.com/photo.png",
      }),
    ),
    true,
  );

  // Clipboard advertising Files or image/* type even when browser yielded no File.
  assert.equal(
    shouldQueryNativeClipboardImages(
      transfer(["Files", "text/plain"], { "text/plain": "photo.png" }),
    ),
    true,
  );

  // Ordinary plain text or rich text paste: keep synchronous ProseMirror paste.
  assert.equal(
    shouldQueryNativeClipboardImages(
      transfer(["text/plain"], { "text/plain": "Hello world" }),
    ),
    false,
  );
  assert.equal(
    shouldQueryNativeClipboardImages(
      transfer(["text/plain", "text/html"], {
        "text/plain": "Bold heading",
        "text/html": "<p><strong>Bold heading</strong></p>",
      }),
    ),
    false,
  );
});

test("readNativeClipboardImageFiles returns decoded File instances from the native bridge", async () => {
  const { files, error } = await readNativeClipboardImageFiles({
    getClipboardImages: async () => [
      {
        name: "pasted-image.png",
        mimeType: "image/png",
        size: 68,
        dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG_BASE64}`,
      },
    ],
  });
  assert.equal(error, undefined);
  assert.equal(files.length, 1);
  assert.equal(files[0].name, "pasted-image.png");
  assert.equal(files[0].type, "image/png");

  const empty = await readNativeClipboardImageFiles(null);
  assert.deepEqual(empty, { files: [] });
});
