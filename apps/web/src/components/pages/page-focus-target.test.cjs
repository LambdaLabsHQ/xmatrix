const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  buildPageFocusNeedles,
  normalizePageFocusText,
  positionPageFocusElement,
  resolvePageFocusElement,
} = require("./page-focus-target.ts");

function makeEl(tag, text = "", children = [], classList = []) {
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    textContent: text,
    children,
    classList: { contains: (name) => classList.includes(name) },
    get text() { return el.textContent; },
    contains(other) {
      if (other === el) return true;
      return children.some((child) => child.contains(other));
    },
    querySelectorAll(selector) {
      const tags = new Set(selector.split(",").map((s) => s.trim().toUpperCase()));
      const found = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (tags.has(child.tagName)) found.push(child);
          walk(child);
        }
      };
      walk(el);
      return found;
    },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    removeAttribute(name) { attrs.delete(name); },
    getAttribute(name) { return attrs.get(name) ?? null; },
    getBoundingClientRect() { return el._rect ?? { top: 0, height: 24 }; },
    scrollIntoView(opts) { el._scrolledIntoView = opts; },
  };
  Object.setPrototypeOf(el, FakeHTMLElement.prototype);
  return el;
}

class FakeHTMLElement {}

test("normalizePageFocusText and buildPageFocusNeedles strip Markdown and extract clauses around page tokens", () => {
  assert.equal(
    normalizePageFocusText("- [x] **Space** 频道、`Page` 与 [待审](https://xmatrix.sh)"),
    "space 频道、page 与 待审",
  );
  const needles = buildPageFocusNeedles([
    "- **Memory**：仅 `page:bdc4bf6c-8e7d-47c2-aa2a-1ecaf2bcecea#section` 活切片支持直编",
  ]);
  assert.ok(needles.some((needle) => needle.includes("活切片支持直编")));
});

test("resolvePageFocusElement lands on exact list item inside target section without cross-section leakage", () => {
  const prevHtmlElement = globalThis.HTMLElement;
  globalThis.HTMLElement = FakeHTMLElement;
  try {
    const h1 = makeEl("h1", "Launch Plan");
    const introP = makeEl("p", "Shared bullet: canary rolled to 50%.");
    const h2a = makeEl("h2", "Earlier");
    const pEarlier = makeEl("p", "Canary rolled to 50%.");
    const h2b = makeEl("h2", "Checklist");
    const li1 = makeEl("li", "Step 1: baseline detail 1.");
    const li2 = makeEl("li", "Step 9: canary rolled to 50%.");
    const li3 = makeEl("li", "Step 10: baseline detail 10.");
    const ul = makeEl("ul", `${li1.textContent}\n${li2.textContent}\n${li3.textContent}`, [li1, li2, li3]);
    const h3 = makeEl("h3", "Post-launch");
    const postP = makeEl("p", "Monitor latency for 48 hours.");
    const root = makeEl("div", "", [h1, introP, h2a, pEarlier, h2b, ul, h3, postP]);
    const headings = new Map([
      ["launch-plan", h1],
      ["earlier", h2a],
      ["checklist", h2b],
      ["post-launch", h3],
    ]);

    const exact = resolvePageFocusElement(root, headings, {
      blockId: "checklist",
      focusTexts: ["- Step 9: canary rolled to 50%."],
    });
    assert.equal(exact?.element, li2);
    assert.equal(exact?.kind, "focus");

    const headingFallback = resolvePageFocusElement(root, headings, {
      blockId: "checklist",
      focusTexts: [],
    });
    assert.equal(headingFallback?.element, h2b);
    assert.equal(headingFallback?.kind, "heading");

    const preamble = resolvePageFocusElement(root, headings, {
      blockId: "",
      focusTexts: ["Shared bullet: canary rolled to 50%."],
    });
    assert.equal(preamble?.element, introP);
    assert.equal(preamble?.kind, "focus");
  } finally {
    globalThis.HTMLElement = prevHtmlElement;
  }
});

test("positionPageFocusElement assigns scrollTop synchronously on instant jump and marks transient highlight", () => {
  const prevWindow = globalThis.window;
  const timers = [];
  globalThis.window = {
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
  };
  try {
    const scrollContainer = {
      scrollTop: 0,
      scrollHeight: 4000,
      clientHeight: 800,
      getBoundingClientRect: () => ({ top: 100, height: 800 }),
    };
    const target = makeEl("li", "Step 9");
    target._rect = { top: 2100, height: 28 };

    positionPageFocusElement(target, scrollContainer, {
      kind: "focus",
      behavior: "instant",
      highlight: true,
    });

    // desiredTop = 100 + min(800 * 0.3, max(24, (800 - 28)/2)) = 100 + 240 = 340
    // nextScrollTop = 0 + (2100 - 340) = 1760
    assert.equal(scrollContainer.scrollTop, 1760);
    assert.equal(target.getAttribute("data-page-focus-target"), "true");
    timers[0]();
    assert.equal(target.getAttribute("data-page-focus-target"), null);
  } finally {
    globalThis.window = prevWindow;
  }
});
