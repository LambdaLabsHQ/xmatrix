const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  prepareVideoAttachmentFile,
  shouldSkipClientVideoCompression,
} = require("./video-attachment-compression.ts");

test("shouldSkipClientVideoCompression skips mobile, iPadOS desktop-mode, coarse-touch, and native iOS shells while keeping desktop enabled", () => {
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      maxTouchPoints: 5,
      nativeAttachmentOpenPanel: false,
      coarsePointer: true,
    }),
    true,
  );
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36",
      maxTouchPoints: 5,
      nativeAttachmentOpenPanel: false,
      coarsePointer: true,
    }),
    true,
  );
  // iPadOS requesting desktop site reports Macintosh UA with multi-touch support.
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15",
      maxTouchPoints: 5,
      nativeAttachmentOpenPanel: false,
      coarsePointer: false,
    }),
    true,
  );
  // Native iOS WKWebView shell always skips regardless of UA string.
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      maxTouchPoints: 0,
      nativeAttachmentOpenPanel: true,
      coarsePointer: false,
    }),
    true,
  );
  // Standard desktop browsers keep client-side video compression enabled.
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
      maxTouchPoints: 0,
      nativeAttachmentOpenPanel: false,
      coarsePointer: false,
    }),
    false,
  );
  assert.equal(
    shouldSkipClientVideoCompression({
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
      maxTouchPoints: 0,
      nativeAttachmentOpenPanel: false,
      coarsePointer: false,
    }),
    false,
  );
});

test("prepareVideoAttachmentFile returns the original video immediately on mobile without invoking WebCodecs", async () => {
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const prevVideoEncoder = Object.getOwnPropertyDescriptor(globalThis, "VideoEncoder");
  let progressCalls = 0;
  try {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
        maxTouchPoints: 5,
      },
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        matchMedia: () => ({ matches: true }),
      },
    });
    Object.defineProperty(globalThis, "VideoEncoder", {
      configurable: true,
      value: class FakeVideoEncoder {},
    });

    const original = {
      name: "screen-recording.mov",
      type: "video/quicktime",
      size: 25 * 1024 * 1024,
      lastModified: 1_700_000_000_000,
    };
    const result = await prepareVideoAttachmentFile(original, {
      onProgress: () => {
        progressCalls += 1;
      },
    });
    assert.equal(result, original);
    assert.equal(progressCalls, 0);
  } finally {
    if (prevNavigator) Object.defineProperty(globalThis, "navigator", prevNavigator);
    else delete globalThis.navigator;
    if (prevWindow) Object.defineProperty(globalThis, "window", prevWindow);
    else delete globalThis.window;
    if (prevVideoEncoder) Object.defineProperty(globalThis, "VideoEncoder", prevVideoEncoder);
    else delete globalThis.VideoEncoder;
  }
});
