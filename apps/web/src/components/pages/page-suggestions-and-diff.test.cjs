"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { DOMSerializer } = require("prosemirror-model");
const { markdownToPageDoc, pageDocHunks, pageSchema } = require("@xmatrix/protocol/page-document");
const { patchGlobals } = require("../../lib/test-fixtures.cjs");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  currentSuggestionTop,
  leaveSuggestion,
  pageSuggestions,
  showSuggestions,
  stepSuggestion,
  suggestionsKey,
  takeSuggestion,
} = require("./page-suggestions.ts");
const {
  ensureRecentDiffScrolled,
  pageRecentDiff,
  recentDiffKey,
  scrollRecentDiffTargetIntoView,
  serializeRecentDiffDocument,
  showRecentDiff,
  stepRecentDiff,
  updateStaticRecentDiffCurrent,
} = require("./page-recent-diff.ts");
const {
  documentProjection,
  isProjectedProse,
  projectsDocument,
} = require("../document/document-projection.ts");

function matchesSingleClause(el, clause) {
  let rest = clause.trim();
  if (!rest) return false;
  const notRe = /:not\(([^)]+)\)/gu;
  let m;
  while ((m = notRe.exec(rest)) !== null) {
    if (matchesSingleClause(el, m[1])) return false;
  }
  rest = rest.replace(notRe, "").trim();
  const attrRe = /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/gu;
  while ((m = attrRe.exec(rest)) !== null) {
    const [, name, dq, sq, bare] = m;
    const expected = dq ?? sq ?? bare;
    const actual = el.getAttribute(name);
    if (expected === undefined ? actual === null : actual !== expected) return false;
  }
  rest = rest.replace(attrRe, "");
  const classes = rest.match(/\.[A-Za-z0-9_-]+/gu) ?? [];
  for (const cls of classes) {
    if (!el.classList.contains(cls.slice(1))) return false;
  }
  const tag = rest.replace(/\.[A-Za-z0-9_-]+/gu, "").trim();
  return !tag || el.tagName === tag.toUpperCase();
}

function matchesSelector(el, selector) {
  return selector.split(",").some((part) => matchesSingleClause(el, part));
}

function createMiniDom() {
  class MiniNode {
    constructor(nodeType, ownerDocument) {
      this.nodeType = nodeType;
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.childNodes = [];
    }
    get parentElement() {
      return this.parentNode instanceof MiniElement ? this.parentNode : null;
    }
    get nextSibling() {
      const siblings = this.parentNode?.childNodes;
      if (!siblings) return null;
      const i = siblings.indexOf(this);
      return i >= 0 && i + 1 < siblings.length ? siblings[i + 1] : null;
    }
    get previousSibling() {
      const siblings = this.parentNode?.childNodes;
      if (!siblings) return null;
      const i = siblings.indexOf(this);
      return i > 0 ? siblings[i - 1] : null;
    }
    appendChild(child) {
      if (child.nodeType === 11) {
        for (const item of child.childNodes.slice()) this.appendChild(item);
        return child;
      }
      if (child.parentNode) {
        const idx = child.parentNode.childNodes.indexOf(child);
        if (idx >= 0) child.parentNode.childNodes.splice(idx, 1);
      }
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        this.appendChild(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n);
      }
    }
    prepend(...nodes) {
      const items = [];
      for (const n of nodes) {
        if (n.nodeType === 11) items.push(...n.childNodes);
        else items.push(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n);
      }
      for (const item of items) item.parentNode = this;
      this.childNodes.unshift(...items);
    }
    after(...nodes) {
      if (!this.parentNode) return;
      const idx = this.parentNode.childNodes.indexOf(this);
      if (idx < 0) return;
      const items = nodes.map((n) => (typeof n === "string" ? this.ownerDocument.createTextNode(n) : n));
      for (const item of items) {
        if (item.parentNode) {
          const prev = item.parentNode.childNodes.indexOf(item);
          if (prev >= 0) item.parentNode.childNodes.splice(prev, 1);
        }
        item.parentNode = this.parentNode;
      }
      const nextIdx = this.parentNode.childNodes.indexOf(this);
      this.parentNode.childNodes.splice(nextIdx + 1, 0, ...items);
    }
    contains(other) {
      for (let cur = other; cur; cur = cur.parentNode) if (cur === this) return true;
      return false;
    }
  }

  class MiniText extends MiniNode {
    constructor(data, ownerDocument) {
      super(3, ownerDocument);
      this.data = String(data);
    }
    get length() {
      return this.data.length;
    }
    get textContent() {
      return this.data;
    }
    set textContent(v) {
      this.data = String(v);
    }
  }

  class MiniElement extends MiniNode {
    constructor(tagName, ownerDocument) {
      super(1, ownerDocument);
      this.tagName = tagName.toUpperCase();
      this.attrs = new Map();
      this.styles = new Map();
      this.isConnected = true;
      this.scrollTop = 0;
      this.scrollHeight = 1000;
      this.clientHeight = 400;
      this._rect = { top: 120, bottom: 144, left: 0, right: 200, width: 200, height: 24 };
      this.scrolledWith = [];
      this.style = {
        setProperty: (k, v) => this.styles.set(k, String(v)),
        getPropertyValue: (k) => this.styles.get(k) ?? "",
      };
      this.dataset = new Proxy(
        {},
        {
          get: (_t, prop) => {
            if (typeof prop !== "string") return undefined;
            const attr = `data-${prop.replace(/[A-Z]/gu, (ch) => `-${ch.toLowerCase()}`)}`;
            const v = this.attrs.get(attr);
            return v === undefined ? undefined : v;
          },
          set: (_t, prop, val) => {
            const attr = `data-${String(prop).replace(/[A-Z]/gu, (ch) => `-${ch.toLowerCase()}`)}`;
            this.attrs.set(attr, String(val));
            return true;
          },
          deleteProperty: (_t, prop) => {
            const attr = `data-${String(prop).replace(/[A-Z]/gu, (ch) => `-${ch.toLowerCase()}`)}`;
            this.attrs.delete(attr);
            return true;
          },
        },
      );
      this.classList = {
        contains: (token) => this.className.split(/\s+/u).includes(token),
        add: (...tokens) => {
          const cur = new Set(this.className.split(/\s+/u).filter(Boolean));
          for (const t of tokens) if (t) cur.add(t);
          this.className = [...cur].join(" ");
        },
        remove: (...tokens) => {
          const drop = new Set(tokens);
          this.className = this.className.split(/\s+/u).filter((t) => t && !drop.has(t)).join(" ");
        },
      };
    }
    get className() {
      return this.attrs.get("class") ?? "";
    }
    set className(v) {
      this.attrs.set("class", String(v));
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join("");
    }
    set textContent(v) {
      this.childNodes = [];
      if (v) this.appendChild(this.ownerDocument.createTextNode(String(v)));
    }
    setAttribute(name, value) {
      this.attrs.set(String(name), String(value));
    }
    getAttribute(name) {
      return this.attrs.has(name) ? this.attrs.get(name) : null;
    }
    hasAttribute(name) {
      return this.attrs.has(name);
    }
    matches(selector) {
      return matchesSelector(this, selector);
    }
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (matchesSelector(cur, selector)) return cur;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (child instanceof MiniElement) {
            if (matchesSelector(child, selector)) out.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    getBoundingClientRect() {
      return this._rect;
    }
    scrollIntoView(opts) {
      this.scrolledWith.push(opts);
    }
  }

  class MiniFragment extends MiniNode {
    constructor(ownerDocument) {
      super(11, ownerDocument);
    }
    querySelectorAll(selector) {
      const host = new MiniElement("div", this.ownerDocument);
      host.childNodes = this.childNodes;
      return host.querySelectorAll(selector);
    }
  }

  const doc = {
    createElement: (tag) => new MiniElement(tag, doc),
    createTextNode: (data) => new MiniText(data, doc),
    createDocumentFragment: () => new MiniFragment(doc),
    createTreeWalker(root, whatToShow) {
      const items = [];
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (whatToShow === 4 && child.nodeType === 3) items.push(child);
          walk(child);
        }
      };
      walk(root);
      let idx = 0;
      return { nextNode: () => (idx < items.length ? items[idx++] : null) };
    },
    createRange() {
      return {
        startContainer: null,
        startOffset: 0,
        endContainer: null,
        endOffset: 0,
        setStart(node, offset) {
          this.startContainer = node;
          this.startOffset = offset;
        },
        setEnd(node, offset) {
          this.endContainer = node;
          this.endOffset = offset;
        },
      };
    },
  };

  return { doc, MiniElement, MiniNode, MiniText };
}

async function createFakeEditorView(markdown, plugin, domDocument) {
  const { EditorState } = await import("prosemirror-state");
  let state = EditorState.create({ doc: markdownToPageDoc(markdown), schema: pageSchema, plugins: [plugin] });
  const dom = domDocument.createElement("div");
  const view = {
    isDestroyed: false,
    dom,
    get state() {
      return state;
    },
    dispatch(tr) {
      const prev = state;
      state = state.apply(tr);
      pluginView?.update?.(view, prev);
    },
  };
  const pluginView = plugin.spec.view?.(view);
  return {
    view,
    destroy: () => {
      view.isDestroyed = true;
      pluginView?.destroy?.();
    },
  };
}

function installMiniDom(t, { withTimers = false, extra = {} } = {}) {
  const dom = createMiniDom();
  const timers = [];
  const rafs = [];
  const globals = {
    document: dom.doc,
    HTMLElement: dom.MiniElement,
    Element: dom.MiniElement,
    Node: dom.MiniNode,
    NodeFilter: { SHOW_TEXT: 4 },
    ...(withTimers
      ? {
          requestAnimationFrame: (cb) => {
            rafs.push(cb);
            return rafs.length;
          },
          window: {
            document: dom.doc,
            setTimeout: (cb) => {
              timers.push(cb);
              return timers.length;
            },
            clearTimeout: () => {},
          },
        }
      : {}),
    ...extra,
  };
  const restore = patchGlobals(globals);
  t.after(restore);
  return { ...dom, timers, rafs };
}

test("page-suggestions: relays hunks, renders widgets/animation, steps, takes, leaves, and tracks top", async (t) => {
  let reducedMotion = false;
  let perfNow = 100;
  const { doc, timers, rafs } = installMiniDom(t, {
    withTimers: true,
    extra: {
      performance: { now: () => perfNow },
    },
  });
  globalThis.window.matchMedia = () => ({ matches: reducedMotion });

  const reports = [];
  const plugin = pageSuggestions(() => (r) => reports.push(r));
  const baseMd = "# Title\n\nAlpha line.\n\nBeta line.\n\nGamma line.\n";
  const { view, destroy } = await createFakeEditorView(baseMd, plugin, doc);

  assert.equal(takeSuggestion(view), false);
  assert.equal(leaveSuggestion(view), false);
  assert.equal(currentSuggestionTop(view), null);

  const proposedMd = "# Title\n\nAlpha updated.\n\nBeta line.\n\nGamma line.\n\nAdded block.\n";
  showSuggestions(view, [
    {
      revision: 3,
      base: baseMd,
      body: proposedMd,
      author: "claude",
      color: "#4466ff",
      face: { kind: "agent", id: "claude" },
      faceUrl: "https://cdn.test/claude.png",
    },
    {
      revision: 4,
      base: "completely unrelated base text that conflicts",
      body: "conflict body",
      author: "claude",
      color: "#4466ff",
      face: { kind: "agent", id: "claude" },
    },
  ]);
  assert.ok(timers.length > 0);
  timers.pop()();

  const st1 = suggestionsKey.getState(view.state);
  assert.equal(st1.hunks.length, 2);
  assert.equal(st1.through, 4);
  assert.equal(reports.at(-1).count, 2);

  // Materialize widget decorations (inline putIn + ghostBlocks + pen + writeOut animation).
  for (const deco of st1.decorations.find()) {
    const widget = deco.type?.toDOM?.(view, () => 0);
    if (widget) view.dom.append(widget);
  }
  assert.ok(rafs.length > 0);
  perfNow = 500;
  rafs.shift()(perfNow);
  perfNow = 3000;
  while (rafs.length) rafs.shift()(perfNow);
  assert.equal(currentSuggestionTop(view), 120);

  // Step forward & backward across hunks, triggering smooth scroll + ghostBlocks under reduced motion.
  reducedMotion = true;
  stepSuggestion(view, 1);
  assert.equal(suggestionsKey.getState(view.state).current, 1);
  while (rafs.length) rafs.shift()(perfNow);
  for (const deco of suggestionsKey.getState(view.state).decorations.find()) {
    const widget = deco.type?.toDOM?.(view, () => 0);
    if (widget) view.dom.append(widget);
  }

  // Edit doc while hunks exist -> exercises mapHunks.
  view.dispatch(view.state.tr.insertText("!", 2));
  assert.equal(suggestionsKey.getState(view.state).hunks.length, 2);

  // Leave current hunk and take remaining hunk.
  assert.equal(leaveSuggestion(view), true);
  assert.equal(suggestionsKey.getState(view.state).hunks.length, 1);
  assert.equal(takeSuggestion(view), true);
  assert.equal(suggestionsKey.getState(view.state).hunks.length, 0);
  destroy();
});

test("page-recent-diff: plugin lifecycle, static serialization, in-place toggle, and scroll positioning", async (t) => {
  const { doc, timers, rafs } = installMiniDom(t, { withTimers: true });

  const baseline = "Deleted lead.\n\nKeep hello world.\n\nOld block.\n\nDeleted tail.";
  const live = "Keep hi **world**.\n\nBrand new block.\n\n- Item A";
  const reports = [];
  let visible = true;
  const plugin = pageRecentDiff(() => (r) => reports.push(r), { isVisible: () => visible });

  // Start with empty unhydrated doc -> ready stays false until Yjs hydrates doc.
  const emptyEditor = await createFakeEditorView("", plugin, doc);
  showRecentDiff(emptyEditor.view, baseline, { initialCurrent: 1 });
  assert.equal(recentDiffKey.getState(emptyEditor.view.state).ready, false);
  assert.equal(ensureRecentDiffScrolled(emptyEditor.view), false);
  emptyEditor.view.dispatch(emptyEditor.view.state.tr.insertText("Keep hi world.", 1));
  assert.equal(recentDiffKey.getState(emptyEditor.view.state).ready, true);
  emptyEditor.destroy();

  // Hydrated multi-hunk editor exercises decorations, stepping, remapping, and off/on.
  const { view, destroy } = await createFakeEditorView(live, plugin, doc);
  showRecentDiff(view, baseline, { initialCurrent: 1 });
  const st = recentDiffKey.getState(view.state);
  assert.equal(st.ready, true);
  assert.ok(st.hunks.length >= 2);
  for (const deco of st.decorations.find()) {
    const widget = deco.type?.toDOM?.(view, () => 0);
    if (widget) view.dom.append(widget);
  }

  // Same baseline with new initialCurrent updates current; live edit remaps + schedules relay.
  showRecentDiff(view, baseline, { initialCurrent: 0 });
  assert.equal(recentDiffKey.getState(view.state).current, 0);
  view.dispatch(view.state.tr.insertText("!", 2));
  assert.ok(timers.length > 0);
  timers.pop()();

  // Step diff triggers smooth scroll via rAF.
  stepRecentDiff(view, 1);
  assert.equal(recentDiffKey.getState(view.state).current, 1);
  while (rafs.length) rafs.shift()();
  assert.equal(ensureRecentDiffScrolled(view, true), true);
  assert.equal(ensureRecentDiffScrolled(view, false), true);

  // Turning diff off resets state.
  showRecentDiff(view, null);
  assert.equal(recentDiffKey.getState(view.state).hunks.length, 0);
  visible = false;
  showRecentDiff(view, baseline, { skipInitialScroll: true });
  destroy();

  // Static serialization + updateStaticRecentDiffCurrent + scroll container math.
  const serializer = DOMSerializer.fromSchema(pageSchema);
  const liveDoc = markdownToPageDoc(live);
  const baseDoc = markdownToPageDoc(baseline);
  const hunks = pageDocHunks(liveDoc, baseDoc);
  assert.ok(serializeRecentDiffDocument(liveDoc, [], 0, serializer, doc).childNodes.length > 0);

  const article = doc.createElement("div");
  article.className = "app-page-article";
  article._rect = { top: 0, bottom: 400, left: 0, right: 800, width: 800, height: 400 };
  const root = doc.createElement("div");
  article.append(root);
  root.append(serializeRecentDiffDocument(liveDoc, hunks, 0, serializer, doc));

  const currentEls = root.querySelectorAll('[data-diff-current="true"]');
  assert.ok(currentEls.length > 0);
  for (const el of currentEls) {
    el._rect = { top: 500, bottom: 530, left: 0, right: 300, width: 300, height: 30 };
  }
  assert.equal(scrollRecentDiffTargetIntoView(root, false), true);
  assert.ok(article.scrollTop > 0);
  assert.equal(scrollRecentDiffTargetIntoView(root, true), true);
  assert.ok(currentEls.some((el) => el.scrolledWith.at(-1)?.behavior === "smooth"));

  updateStaticRecentDiffCurrent(root, 0, 0);
  updateStaticRecentDiffCurrent(root, 0, 1);
  assert.equal(root.querySelector('[data-diff-index="0"][data-diff-current="true"]'), null);
  assert.ok(root.querySelector('[data-diff-index="1"][data-diff-current="true"]'));
  assert.equal(scrollRecentDiffTargetIntoView(doc.createElement("div"), false), false);
});

test("document-projection: projects host + embedded sources, ranges, flowRanges, fragments, and edges", (t) => {
  const { doc } = installMiniDom(t);

  const row = doc.createElement("div");
  assert.equal(projectsDocument(row), false);

  const bodyHost = doc.createElement("div");
  bodyHost.setAttribute("data-message-body", "true");
  row.append(bodyHost);

  const pHost = doc.createElement("p");
  const hostText = doc.createTextNode("Intro text ");
  const chip = doc.createElement("span");
  const chipInner = doc.createElement("span");
  chipInner.setAttribute("data-page-id", "p-1");
  chip.append(chipInner);
  const btn = doc.createElement("button");
  btn.append(doc.createTextNode("Ignore me"));
  pHost.append(hostText, chip, btn);
  bodyHost.append(pHost);

  const embedWrap = doc.createElement("div");
  embedWrap.setAttribute("data-memory-embed", "true");
  embedWrap.setAttribute("data-block-id", "blk-1");
  const source1 = doc.createElement("div");
  source1.setAttribute("data-document-source", "page-1");
  source1.setAttribute("data-document-space", "space-1");
  source1.setAttribute("data-document-revision", "3");
  source1.setAttribute("data-document-start", "10");
  source1.setAttribute("data-document-length", "11");
  source1.setAttribute("data-document-section", "intro");
  source1.setAttribute("data-coeditable-block", "true");
  const pEmbed = doc.createElement("p");
  const embedText = doc.createTextNode("Hello world");
  pEmbed.append(embedText);
  const foreignInSource = doc.createElement("div");
  foreignInSource.setAttribute("data-pm-foreign-ui", "true");
  foreignInSource.append(doc.createTextNode("Foreign UI"));
  source1.append(pEmbed, foreignInSource);
  embedWrap.append(source1);
  bodyHost.append(embedWrap);

  assert.equal(projectsDocument(row), true);
  assert.equal(isProjectedProse(pEmbed), true);
  assert.equal(isProjectedProse(pHost), false);
  assert.equal(isProjectedProse(btn), false);
  assert.equal(isProjectedProse(foreignInSource), false);

  const proj = documentProjection(row);
  assert.equal(proj.text, "Intro text\n\nHello world");
  assert.equal(proj.point(hostText, 5)?.offset, 5);
  assert.equal(proj.point(doc.createTextNode("other"), 0), null);

  doc.caretPositionFromPoint = () => ({ offsetNode: embedText, offset: 4 });
  assert.equal(proj.at(10, 10)?.placement, 1);
  delete doc.caretPositionFromPoint;
  doc.caretRangeFromPoint = () => ({ startContainer: hostText, startOffset: 3 });
  assert.equal(proj.at(10, 10)?.offset, 3);
  doc.caretRangeFromPoint = () => null;
  assert.equal(proj.at(0, 0), null);

  assert.equal(proj.edge(11, true)?.offset, 12);
  assert.equal(proj.edge(11, false)?.offset, 10);
  assert.equal(proj.edge(999, true), null);

  assert.equal(proj.ranges(0, proj.text.length).length, 2);
  assert.equal(proj.flowRanges("Intro text tail", 0, 5).length, 1);
  assert.equal(proj.flowRanges("Intro text and Intro text", 0, 5).length, 1);

  const frags = proj.fragments("b1", "Intro text tail", 0, proj.text.length);
  assert.equal(frags?.length, 2);
  assert.equal(frags[0].kind, "flow");
  assert.deepEqual(
    { kind: frags[1].kind, readOnly: frags[1].readOnly, section: frags[1].section, occurrence: frags[1].occurrence },
    { kind: "page", readOnly: false, section: "intro", occurrence: 0 },
  );
  // Ambiguous host text or mismatched embedded length yields null.
  assert.equal(proj.fragments("b1", "Intro text and Intro text", 0, 5), null);
  source1.setAttribute("data-document-length", "999");
  assert.equal(documentProjection(row).fragments("b1", "Intro text", 0, 20), null);
});
