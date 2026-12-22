"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Y = require("yjs");
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
const { patchGlobals } = require("../../lib/test-fixtures.cjs");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { watchLiquidGlassLens } = require("./liquid-glass-lens.tsx");
const { caretAfterInFragment, yXmlPlainText } = require("../landing/live-page-preview-caret.ts");
const { HubPreconnect } = require("../app-preparation/hub-preconnect");
const {
  dingtalkConsentRedirect,
  dingtalkSelection,
} = require("../connect/dingtalk-installation-values.ts");

function createLensBrowser() {
  const frames = [];
  const observers = [];
  const restore = patchGlobals({
    window: { matchMedia: () => ({ matches: false }) },
    navigator: { userAgent: "Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36" },
    CSS: { supports: () => true },
    ResizeObserver: class {
      constructor(report) {
        this.report = report;
        this.watched = new Set();
        observers.push(this);
      }
      observe(element) {
        this.watched.add(element);
      }
      unobserve(element) {
        this.watched.delete(element);
      }
    },
    getComputedStyle: (element) => element.computed,
    requestAnimationFrame: (callback) => frames.push(callback),
    document: {
      createElement: () => ({
        getContext: () => ({
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData() {},
        }),
        toDataURL: () => "data:image/png;base64,lens",
      }),
    },
  });
  const surface = (backdropFilter) => {
    const props = new Map();
    return {
      isConnected: true,
      computed: { backdropFilter, borderTopLeftRadius: "10px", getPropertyValue: () => "" },
      style: {
        setProperty: (name, value) => props.set(name, value),
        removeProperty: (name) => props.delete(name),
      },
      lens: () => props.get("--app-liquid-lens"),
    };
  };
  return {
    frames,
    surface,
    report: (sized) =>
      observers.at(-1).report(
        sized.map(([target, inlineSize, blockSize]) => ({
          target,
          borderBoxSize: [{ inlineSize, blockSize }],
        })),
      ),
    restore,
  };
}

test("liquid-glass-lens caches maps per size and budgets at most 4 draws per frame", () => {
  const browser = createLensBrowser();
  try {
    const [flat, first, twin] = [
      browser.surface("none"),
      browser.surface("blur(2px)"),
      browser.surface("blur(2px)"),
    ];
    for (const el of [flat, first, twin]) watchLiquidGlassLens(el);

    browser.report([[flat, 40, 20]]);
    assert.equal(flat.lens(), undefined);
    assert.equal(browser.frames.length, 0);

    browser.report([[first, 40, 20]]);
    assert.equal(first.lens(), undefined);
    assert.equal(browser.frames.length, 1);
    browser.frames.shift()();
    assert.match(first.lens(), /^url\("#xm-lens-0-/u);

    browser.report([[twin, 40, 20]]);
    assert.equal(twin.lens(), first.lens());
    assert.equal(browser.frames.length, 0);

    const many = Array.from({ length: 6 }, () => browser.surface("blur(2px)"));
    for (const el of many) watchLiquidGlassLens(el);
    browser.report(many.map((el, i) => [el, 60 + i * 10, 20]));
    browser.frames.shift()();
    assert.equal(many.filter((el) => el.lens()).length, 4);
    assert.equal(browser.frames.length, 1);
    browser.frames.shift()();
    assert.equal(many.filter((el) => el.lens()).length, 6);
    assert.equal(browser.frames.length, 0);
  } finally {
    browser.restore();
  }
});

test("live-page-preview-caret reads nested Yjs text in O(n) and computes section caret offsets", () => {
  const makeNode = (tag, parts, level) => {
    const el = new Y.XmlElement(tag);
    if (level) el.setAttribute("level", level);
    const txt = new Y.XmlText();
    let offset = 0;
    for (const part of parts) {
      txt.insert(offset, part.text, part.attrs);
      offset += part.text.length;
    }
    el.insert(0, [txt]);
    return el;
  };

  const doc = new Y.Doc();
  const root = doc.getXmlFragment("doc");
  const nestedSpan = makeNode("span", [{ text: "24h", attrs: { code: {} } }]);
  const compoundHeading = new Y.XmlElement("heading");
  const lead = new Y.XmlText();
  lead.insert(0, "Overview", { bold: {} });
  lead.insert(8, " · ");
  compoundHeading.insert(0, [lead, nestedSpan]);

  const payload = `<scr<script>ipt>${"<".repeat(25_000)}`;
  const adversarial = makeNode("heading", [{ text: payload }], 2);
  const secondPara = makeNode("paragraph", [
    { text: "Flow editor", attrs: { bold: {} } },
    { text: " — ready to ship " },
    { text: "5.0", attrs: { code: {} } },
  ]);
  root.insert(0, [
    compoundHeading,
    adversarial,
    makeNode("paragraph", [{ text: "ready to ship" }]),
    makeNode("heading", [{ text: "Workstreams", attrs: { bold: {} } }], 2),
    secondPara,
  ]);

  assert.equal(yXmlPlainText(compoundHeading), "Overview · 24h");
  const start = performance.now();
  assert.equal(yXmlPlainText(adversarial), payload);
  assert.ok(performance.now() - start < 200);

  const pos = caretAfterInFragment(root, "to ship 5.0", "Workstreams");
  assert.ok(pos);
  const abs = Y.createAbsolutePositionFromRelativePosition(
    Y.createRelativePositionFromJSON(pos.anchor),
    doc,
  );
  assert.equal(abs?.type, secondPara.get(0));
  assert.equal(abs?.index, "Flow editor — ready to ship 5.0".length);
});

test("HubPreconnect opens credentialed preconnects for distinct auth and hub origins", (t) => {
  const prevHub = process.env.NEXT_PUBLIC_XMATRIX_HUB_URL;
  const prevAuth = process.env.NEXT_PUBLIC_AUTH_BASE_URL;
  t.after(() => {
    if (prevHub === undefined) delete process.env.NEXT_PUBLIC_XMATRIX_HUB_URL;
    else process.env.NEXT_PUBLIC_XMATRIX_HUB_URL = prevHub;
    if (prevAuth === undefined) delete process.env.NEXT_PUBLIC_AUTH_BASE_URL;
    else process.env.NEXT_PUBLIC_AUTH_BASE_URL = prevAuth;
  });

  process.env.NEXT_PUBLIC_XMATRIX_HUB_URL = "https://hub.example";
  process.env.NEXT_PUBLIC_AUTH_BASE_URL = "https://auth.example/";
  const separate = renderToStaticMarkup(createElement(HubPreconnect));
  assert.match(separate, /href="https:\/\/auth\.example" crossorigin="use-credentials"/iu);
  assert.equal(separate.match(/href="https:\/\/hub\.example"/gu)?.length, 2);

  delete process.env.NEXT_PUBLIC_AUTH_BASE_URL;
  const shared = renderToStaticMarkup(createElement(HubPreconnect));
  assert.doesNotMatch(shared, /auth\.example/u);
  assert.equal(shared.match(/rel="preconnect"/gu)?.length, 2);
});

test("dingtalk-installation-values validates OAuth consent redirects and member selection", () => {
  const state = "a".repeat(64);
  const valid = `state=${state}&authCode=one_use_fixture_code`;
  assert.deepEqual(dingtalkConsentRedirect(new URLSearchParams(valid)), {
    state,
    authCode: "one_use_fixture_code",
  });
  for (const query of [
    `${valid}&error=access_denied`,
    `${valid}&error_description=denied`,
    `${valid}&state=${state}`,
    `${valid}&corp_id=dingOther`,
    `state=${state}&corp_id=dingCompanyFixture&admin_consent=True`,
    valid.replace(state, "short"),
    `${valid}&auth_code=wecom`,
  ]) {
    assert.equal(dingtalkConsentRedirect(new URLSearchParams(query)), null);
  }

  const base = {
    spaceId: "original",
    corpId: "dingCompanyFixture",
    appId: 34576,
    agentId: 987654,
    members: ["MemberCase", "membercase"],
  };
  assert.equal(dingtalkSelection(base), true);
  for (const patch of [
    { members: [] },
    { members: ["@ALL"] },
    { members: ["same", "same"] },
    { appId: 0 },
    { corpId: "wecom" },
    { members: Array(21).fill("m") },
  ]) {
    assert.equal(dingtalkSelection({ ...base, ...patch }), false);
  }
});
