const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  MAX_CLIENT_VIDEO_COMPRESSION_BYTES,
  MIN_CLIENT_VIDEO_COMPRESSION_BYTES,
  prepareVideoAttachmentFile,
  shouldCompressVideoAttachment,
} = require("./video-attachment-compression.ts");

test("shouldCompressVideoAttachment skips mobile, low-memory, small, oversized, aborted, and unsupported clients", () => {
  const base = {
    fileSize: 8 * 1024 * 1024,
    hasVideoEncoder: true,
    aborted: false,
    isMobileClient: false,
    deviceMemoryGb: 8,
  };
  assert.equal(shouldCompressVideoAttachment(base), true);
  assert.equal(shouldCompressVideoAttachment({ ...base, isMobileClient: true }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, deviceMemoryGb: 2 }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, deviceMemoryGb: 1 }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, deviceMemoryGb: 4 }), true);
  assert.equal(shouldCompressVideoAttachment({ ...base, deviceMemoryGb: null }), true);
  assert.equal(shouldCompressVideoAttachment({ ...base, fileSize: MIN_CLIENT_VIDEO_COMPRESSION_BYTES }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, fileSize: MAX_CLIENT_VIDEO_COMPRESSION_BYTES + 1 }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, fileSize: MAX_CLIENT_VIDEO_COMPRESSION_BYTES }), true);
  assert.equal(shouldCompressVideoAttachment({ ...base, hasVideoEncoder: false }), false);
  assert.equal(shouldCompressVideoAttachment({ ...base, aborted: true }), false);
});

test("prepareVideoAttachmentFile bypasses mediabunny immediately on mobile clients even when VideoEncoder exists", async () => {
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const prevVideoEncoder = Object.getOwnPropertyDescriptor(globalThis, "VideoEncoder");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15" },
  });
  Object.defineProperty(globalThis, "VideoEncoder", {
    configurable: true,
    value: function FakeVideoEncoder() {},
  });
  try {
    const file = new File([new Uint8Array(2 * 1024 * 1024)], "screen-recording.mov", { type: "video/quicktime" });
    let progressCalled = false;
    const result = await prepareVideoAttachmentFile(file, {
      onProgress: () => { progressCalled = true; },
    });
    assert.equal(result, file, "mobile video uploads must skip main-thread WebCodecs transcoding");
    assert.equal(progressCalled, false, "mobile bypass must not start compression progress");
  } finally {
    if (prevNavigator) Object.defineProperty(globalThis, "navigator", prevNavigator);
    else delete globalThis.navigator;
    if (prevVideoEncoder) Object.defineProperty(globalThis, "VideoEncoder", prevVideoEncoder);
    else delete globalThis.VideoEncoder;
  }
});
