const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc, pageDocToMarkdown } = require("@xmatrix/protocol/page-document");
const {
  captureTableScrollOffsets,
  liveBlockCodeBlockView,
  liveBlockImageView,
  liveBlockTableView,
  pageMermaidCodeBlockView,
  restoreTableScrollOffsets,
  toggleMarkdownTaskCheckbox,
} = require("./live-block-node-views.ts");
const { createDocumentBlockFoldStore } = require("../document/block-fold-store.ts");
const { isInlineEditBypassTarget } = require("./live-block-dom-helpers.ts");

test("markdownToPageDoc splits CJK punctuation off bare autolinks identically to read view", () => {
  const source = "看 https://example.com/docs，然后继续处理。";
  const doc = markdownToPageDoc(source);
  const links = [];
  doc.descendants((node) => {
    if (!node.isText) return true;
    const linkMark = node.marks.find((mark) => mark.type.name === "link");
    if (linkMark) links.push({ text: node.text, href: linkMark.attrs.href });
    return true;
  });
  assert.deepEqual(links, [{ text: "https://example.com/docs", href: "https://example.com/docs" }]);
  assert.equal(pageDocToMarkdown(doc).trim(), "看 <https://example.com/docs>，然后继续处理。");
});

test("toggleMarkdownTaskCheckbox toggles only real GFM task items and ignores fenced code", () => {
  const markdown = [
    "```md",
    "- [ ] not a real task",
    "```",
    "",
    "- [ ] First task",
    "- [x] Second task",
    "  - [ ] Nested task",
  ].join("\n");

  const toggledFirst = toggleMarkdownTaskCheckbox(markdown, 0);
  assert.ok(toggledFirst);
  assert.ok(toggledFirst.includes("- [ ] not a real task"));
  assert.ok(toggledFirst.includes("- [x] First task"));
  assert.ok(toggledFirst.includes("- [x] Second task"));

  const toggledSecond = toggleMarkdownTaskCheckbox(markdown, 1);
  assert.ok(toggledSecond);
  assert.ok(toggledSecond.includes("- [ ] Second task"));

  const toggledNested = toggleMarkdownTaskCheckbox(markdown, 2);
  assert.ok(toggledNested);
  assert.ok(toggledNested.includes("  - [x] Nested task"));

  assert.equal(toggleMarkdownTaskCheckbox(markdown, 3), null);
});

function withMockDocument(run) {
  const prevDocument = globalThis.document;
  const prevVideo = globalThis.HTMLVideoElement;
  const prevImage = globalThis.HTMLImageElement;
  class MockElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.className = "";
      this.dataset = {};
      this.children = [];
      this.attributes = new Map();
      this.textContent = "";
      this.hidden = false;
      this.parentNode = null;
      this.listeners = new Map();
      this.style = {
        values: new Map(),
        setProperty(k, v) { this.values.set(k, v); this[k] = v; },
        removeProperty(k) { this.values.delete(k); delete this[k]; },
      };
    }
    append(...nodes) {
      for (const node of nodes) {
        if (node && typeof node === "object") node.parentNode = this;
        this.children.push(node);
      }
    }
    insertBefore(node, ref) {
      if (node && typeof node === "object") node.parentNode = this;
      const idx = this.children.indexOf(ref);
      if (idx >= 0) this.children.splice(idx, 0, node);
      else this.children.push(node);
    }
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    }
    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    }
    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    remove() {
      if (this.parentNode) {
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) this.parentNode.children.splice(idx, 1);
        this.parentNode = null;
      }
    }
    addEventListener(type, listener) {
      const list = this.listeners.get(type) ?? [];
      list.push(listener);
      this.listeners.set(type, list);
    }
    click() {
      for (const listener of this.listeners.get("click") ?? []) {
        listener({ preventDefault() {}, stopPropagation() {} });
      }
    }
    contains(target) {
      if (target === this) return true;
      return this.children.some((child) => child && typeof child.contains === "function" && child.contains(target));
    }
  }
  class MockVideoElement extends MockElement {
    constructor() {
      super("video");
      this.pausedCount = 0;
      this.loadCount = 0;
    }
    pause() { this.pausedCount += 1; }
    load() { this.loadCount += 1; }
    removeAttribute(name) {
      super.removeAttribute(name);
      if (name === "src") delete this.src;
    }
    dispatchEvent(type) {
      for (const listener of this.listeners.get(type) ?? []) listener();
    }
  }
  class MockImageElement extends MockElement {
    constructor() { super("img"); }
  }
  globalThis.HTMLVideoElement = MockVideoElement;
  globalThis.HTMLImageElement = MockImageElement;
  globalThis.document = {
    createElement: (tag) => {
      if (tag === "video") return new MockVideoElement();
      if (tag === "img") return new MockImageElement();
      return new MockElement(tag);
    },
  };
  try {
    return run();
  } finally {
    globalThis.document = prevDocument;
    globalThis.HTMLVideoElement = prevVideo;
    globalThis.HTMLImageElement = prevImage;
  }
}

test("liveBlockCodeBlockView formats code language labels consistently with MarkdownPre", () => {
  withMockDocument(() => {
    const createView = liveBlockCodeBlockView();
    const type = { name: "code_block" };
    const view = createView({ type, attrs: { language: "ts" } });
    assert.equal(view.dom.dataset.language, "ts");
    assert.equal(view.dom.dataset.languageLabel, "TypeScript");

    assert.equal(view.update({ type, attrs: { language: "sh" } }), true);
    assert.equal(view.dom.dataset.language, "sh");
    assert.equal(view.dom.dataset.languageLabel, "Shell");

    assert.equal(view.update({ type, attrs: { language: "" } }), true);
    assert.equal(view.dom.dataset.language, undefined);
    assert.equal(view.dom.dataset.languageLabel, undefined);

    assert.equal(view.update({ type: { name: "paragraph" }, attrs: {} }), false);
  });
});

test("liveBlockTableView omits tabIndex inside contenteditable and preserves clamped horizontal scroll offsets", () => {
  withMockDocument(() => {
    const view = liveBlockTableView()({ type: { name: "table" } });
    assert.equal(view.dom.tabIndex, undefined);
    assert.ok(view.dom.className.includes("message-table-scroll"));
    assert.ok(view.dom.className.includes("overflow-x-auto"));
    const table = view.dom.children[0];
    assert.ok(table.className.includes("table-auto"));
    assert.ok(table.className.includes("overflow-visible"));
    assert.ok(table.className.includes("min-w-max"));
    assert.equal(view.ignoreMutation({ type: "attributes", target: view.dom }), true);
    assert.equal(view.ignoreMutation({ type: "attributes", target: table }), true);
  });

  const scrollers = [
    { scrollLeft: 185, scrollWidth: 940, clientWidth: 760 },
    { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 },
  ];
  assert.deepEqual(captureTableScrollOffsets({ querySelectorAll: () => scrollers }), [185, 0]);

  const targetScrollers = [
    { scrollLeft: 0, scrollWidth: 940, clientWidth: 760 },
    { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 },
  ];
  restoreTableScrollOffsets({ querySelectorAll: () => targetScrollers }, [999, 50]);
  assert.equal(targetScrollers[0].scrollLeft, 180);
  assert.equal(targetScrollers[1].scrollLeft, 0);
});

test("liveBlockImageView preserves Read-mode download progress, unavailable, and loading states instead of raw filename fallback", () => {
  withMockDocument(() => {
    let resolved = {
      name: "demo.mp4",
      kind: "video",
      width: 1280,
      height: 720,
      downloadProgress: { received: 11 * 1024 * 1024, total: 40 * 1024 * 1024 },
    };
    const createView = liveBlockImageView(() => ({ resolve: () => resolved }));
    const node = { type: { name: "image" }, attrs: { src: "attachment:1", alt: "demo.mp4" } };
    const view = createView(node, { isDestroyed: false }, () => 0);

    // 1. Downloading video shows exact Read-mode progress text ("Downloading video 27%" / "11 MB / 40 MB")
    const progressRoot = view.dom.children[0];
    assert.equal(progressRoot.getAttribute("role"), "progressbar");
    assert.equal(progressRoot.getAttribute("aria-valuenow"), "27");
    assert.equal(progressRoot.children[0].textContent, "Downloading video 27%");
    assert.equal(progressRoot.children[2].textContent, "11 MB / 40 MB");
    assert.equal(progressRoot.children[1].children[0].style.width, "27%");

    // 2. Progress updates mutate the existing progressbar node in place without tearing it down
    resolved = {
      ...resolved,
      downloadProgress: { received: 28 * 1024 * 1024, total: 40 * 1024 * 1024 },
    };
    view.refresh();
    assert.equal(view.dom.children[0], progressRoot, "progress root must update in place");
    assert.equal(progressRoot.children[0].textContent, "Downloading video 70%");
    assert.equal(progressRoot.children[2].textContent, "28 MB / 40 MB");

    // 3. Once resolved, swaps cleanly to <video> preserving poster and aspect ratio
    resolved = {
      ...resolved,
      url: "blob:video-ready",
      poster: "blob:poster-1",
      downloadProgress: undefined,
    };
    view.refresh();
    assert.equal(view.dom.children[0].tagName, "VIDEO");
    assert.equal(view.dom.children[0].src, "blob:video-ready");
    assert.equal(view.dom.children[0].poster, "blob:poster-1");

    // 4. Failed attachment shows Attachment unavailable (never raw filename)
    resolved = { name: "demo.mp4", kind: "video", loadFailed: true };
    view.refresh();
    assert.equal(view.dom.children[0].dataset.state, "failed");
    assert.equal(view.dom.children[0].textContent, "Attachment unavailable");

    // 5. Loading image attachment shows image loading skeleton (never raw filename)
    resolved = { name: "shot.png", kind: "image" };
    view.refresh();
    assert.ok(view.dom.children[0].className.includes("app-media-skeleton-image"));
    assert.equal(view.dom.children[0].getAttribute("aria-label"), "Loading image");
  });
});

function createMockPortals() {
  const mounted = new Map();
  return {
    mounted,
    portals: {
      mount: (el, target) => mounted.set(el, target),
      unmount: (el) => mounted.delete(el),
    },
  };
}

test("liveBlockImageView delegates existing committed attachments and external markdown images to the shared Read-mode React portal host", () => {
  withMockDocument(() => {
    const { mounted, portals } = createMockPortals();
    const createView = liveBlockImageView(
      () => ({
        canRenderViaPortal: (refId) => refId === "1" || refId === "2",
        canRenderMarkdownImageViaPortal: (src) => src.startsWith("https://"),
        resolve: () => null,
      }),
      undefined,
      portals,
    );
    const node1 = { type: { name: "image" }, attrs: { src: "attachment:1", alt: "demo.mp4" } };
    const view = createView(node1, { isDestroyed: false }, () => 0);

    assert.equal(view.dom.dataset.testid, "live-block-portal-attachment");
    assert.ok(view.dom.className.includes("message-picture block max-w-full"));
    assert.deepEqual(mounted.get(view.dom), { kind: "attachment", refId: "1" });
    assert.equal(view.dom.children.length, 0, "portal host must not synthesize duplicate imperative DOM");

    // Updating the node to another committed attachment re-targets the portal cleanly
    assert.equal(view.update({ type: node1.type, attrs: { src: "attachment:2", alt: "other.mp4" } }), true);
    assert.deepEqual(mounted.get(view.dom), { kind: "attachment", refId: "2" });

    // Updating to an external markdown image delegates to MessageMarkdownImage via portal
    assert.equal(
      view.update({ type: node1.type, attrs: { src: "https://example.com/chart.png", alt: "Chart" } }),
      true,
    );
    assert.equal(view.dom.dataset.testid, "live-block-portal-markdown-image");
    assert.deepEqual(mounted.get(view.dom), {
      kind: "markdown_image",
      src: "https://example.com/chart.png",
      alt: "Chart",
    });

    // Destroying the NodeView unmounts the portal entry
    view.destroy();
    assert.equal(mounted.has(view.dom), false);
  });
});

test("isInlineEditBypassTarget excludes video/audio/download-progress surfaces while keeping plain prose editable", () => {
  const prevElement = globalThis.Element;
  class FakeElement {
    constructor(matchedSelectors) {
      this.matchedSelectors = matchedSelectors;
    }
    closest(selector) {
      const tokens = selector.split(",").map((s) => s.trim());
      return this.matchedSelectors.some((item) => tokens.includes(item)) ? this : null;
    }
  }
  globalThis.Element = FakeElement;
  try {
    assert.equal(isInlineEditBypassTarget(new FakeElement(["video"])), true);
    assert.equal(isInlineEditBypassTarget(new FakeElement(["audio"])), true);
    assert.equal(isInlineEditBypassTarget(new FakeElement([".message-video-attachment"])), true);
    assert.equal(isInlineEditBypassTarget(new FakeElement([".media-download-progress"])), true);
    assert.equal(isInlineEditBypassTarget(new FakeElement(["[data-inline-edit-bypass]"])), true);
    assert.equal(isInlineEditBypassTarget(new FakeElement(["p"])), false);
  } finally {
    globalThis.Element = prevElement;
  }
});

test("liveBlockImageView releases video decoders on teardown, mutates progress overlay in place, and reports loadedmetadata", () => {
  withMockDocument(() => {
    let resolved = {
      name: "clip.mov",
      kind: "video",
      url: "blob:pending-video-1",
      removable: true,
      progress: { label: "Uploading 10%", pct: 10, measured: true },
    };
    const reportedMetadata = [];
    const createView = liveBlockImageView(() => ({
      resolve: () => resolved,
      onVideoMetadata: (src, dims) => reportedMetadata.push({ src, dims }),
    }));
    const node = { type: { name: "image" }, attrs: { src: "attachment:pending-1", alt: "clip.mov" } };
    const view = createView(node, { isDestroyed: false }, () => 0);

    const video = view.dom.children[0];
    const overlay = view.dom.children[1];
    assert.equal(video.tagName, "VIDEO");
    assert.equal(overlay.dataset.testid, "live-block-uploading");

    // 1. Metadata callback reads dimensions from the already-mounted preview video
    video.videoWidth = 1080;
    video.videoHeight = 1920;
    video.dispatchEvent("loadedmetadata");
    assert.deepEqual(reportedMetadata, [{ src: "attachment:pending-1", dims: { width: 1080, height: 1920 } }]);

    // 2. Progress updates reuse the exact same overlay element and child nodes in place
    const pill = overlay.children[0];
    const bar = overlay.children[1].children[0];
    assert.equal(pill.textContent, "Uploading 10%");
    assert.equal(bar.style.width, "10%");

    resolved = {
      ...resolved,
      progress: { label: "Uploading 75%", pct: 75, measured: true },
    };
    view.refresh();
    assert.equal(view.dom.children[0], video, "video element must stay mounted across progress ticks");
    assert.equal(view.dom.children[1], overlay, "overlay element must stay mounted across progress ticks");
    assert.equal(overlay.children[0], pill, "progress label node must update in place");
    assert.equal(pill.textContent, "Uploading 75%");
    assert.equal(bar.style.width, "75%");

    // 3. Destroying the NodeView (e.g. after upload failure) releases the video hardware decoder
    view.destroy();
    assert.equal(video.pausedCount, 1);
    assert.equal(video.loadCount, 1);
    assert.equal(video.src, undefined);
  });
});

test("liveBlockImageView keeps the exact same <img> element mounted across pending -> uploaded -> committed place rewrite without portal teardown", () => {
  withMockDocument(() => {
    const { mounted, portals } = createMockPortals();
    const previewUrl = "blob:pasted-shot-1";
    let committedInSession = false;
    const createView = liveBlockImageView(
      () => ({
        canRenderViaPortal: (refId) => refId === "1" && !committedInSession,
        resolve: (src) => {
          if (src === "attachment:pending-1") {
            return {
              url: previewUrl,
              name: "shot.png",
              kind: "image",
              removable: true,
              progress: { label: "Uploading 50%", pct: 50, measured: true },
            };
          }
          if (src === "attachment:att-1") {
            return { url: previewUrl, name: "shot.png", kind: "image", removable: true };
          }
          if (src === "attachment:1") {
            return { url: previewUrl, name: "shot.png", kind: "image", removable: false };
          }
          return null;
        },
        onOpen: () => {},
      }),
      undefined,
      portals,
    );

    const imageType = { name: "image" };
    const view = createView({ type: imageType, attrs: { src: "attachment:pending-1", alt: "shot.png" } }, { isDestroyed: false }, () => 0);
    const openBtn = view.dom.children[0];
    const img = openBtn.children[0];
    assert.equal(img.tagName, "IMG");
    assert.equal(img.src, previewUrl);
    assert.equal(openBtn.dataset.lightboxOrigin, "pending-1");

    // Upload completes: pending UUID -> uploaded attachment id
    assert.equal(view.update({ type: imageType, attrs: { src: "attachment:att-1", alt: "shot.png" } }), true);
    assert.equal(view.dom.children[0], openBtn, "open button must remain mounted across upload completion");
    assert.equal(view.dom.children[0].children[0], img, "<img> must stay mounted across upload completion");
    assert.equal(openBtn.dataset.lightboxOrigin, "att-1");

    // Auto-commit rewrites attachment:<id> -> attachment:1 while session holds the live blob URL
    committedInSession = true;
    assert.equal(view.update({ type: imageType, attrs: { src: "attachment:1", alt: "shot.png" } }), true);
    assert.equal(mounted.size, 0, "session-committed image must not tear down to an async portal mid-edit");
    assert.equal(view.dom.children[0], openBtn, "open button must remain mounted across commit place rewrite");
    assert.equal(view.dom.children[0].children[0], img, "<img> must remain the exact same DOM node across commit");
    assert.equal(openBtn.dataset.lightboxOrigin, "1");
  });
});

test("liveBlockCodeBlockView renders mermaid blocks in diagram mode by default, toggles to code mode, and persists in DocumentBlockFoldStore", () => {
  withMockDocument(() => {
    const foldStore = createDocumentBlockFoldStore();
    const createView = liveBlockCodeBlockView(() => foldStore);
    const type = { name: "code_block" };
    const source = "xychart-beta\n  x-axis [a, b]\n  line [1, 2]";

    const view = createView({ type, attrs: { language: "mermaid" }, textContent: source });
    assert.equal(view.dom.dataset.language, "mermaid");
    assert.equal(view.dom.dataset.languageLabel, "Mermaid");
    assert.equal(view.dom.dataset.mermaid, "true");

    const canvas = view.dom.children.find((child) => child.dataset?.mermaidCanvas === "true");
    assert.ok(canvas, "expected mermaid canvas in diagram mode");
    const header = view.dom.children[0];
    const modeBtn = header.children[1].children[0];
    assert.equal(modeBtn.hidden, false);

    modeBtn.click();
    assert.equal(foldStore.sourceViewMermaidBlocks.size, 1);
    assert.equal(canvas.hidden, true);
    assert.equal(modeBtn.getAttribute("aria-pressed"), "true");

    modeBtn.click();
    assert.equal(foldStore.sourceViewMermaidBlocks.size, 0);

    const emptyView = createView({ type, attrs: { language: "mermaid" }, textContent: "" });
    const emptyHeader = emptyView.dom.children[0];
    const emptyModeBtn = emptyHeader.children[1].children[0];
    assert.equal(emptyModeBtn.getAttribute("aria-pressed"), "true");

    view.destroy();
    emptyView.destroy();
  });
});

test("pageMermaidCodeBlockView keeps non-mermaid blocks plain <pre><code> and upgrades mermaid fences", () => {
  withMockDocument(() => {
    const createView = pageMermaidCodeBlockView();
    const type = { name: "code_block" };

    const tsView = createView({ type, attrs: { language: "ts" }, textContent: "const x = 1;" }, {}, () => 0);
    assert.equal(tsView.dom.tagName, "PRE");
    assert.equal(tsView.dom.dataset.language, "ts");
    assert.equal(tsView.update({ type, attrs: { language: "mermaid" }, textContent: "graph TD\nA-->B" }), false);

    const mmdView = createView({ type, attrs: { language: "mermaid" }, textContent: "graph TD\nA-->B" }, {}, () => 0);
    assert.equal(mmdView.dom.tagName, "DIV");
    assert.equal(mmdView.dom.dataset.mermaid, "true");
    assert.equal(mmdView.update({ type, attrs: { language: "ts" }, textContent: "const x = 1;" }), false);
    mmdView.destroy();
  });
});
