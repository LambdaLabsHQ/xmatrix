const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  buildUnifiedPageCursorElement,
  buildUnifiedPageSelectionAttrs,
  collectPageCommentAwarenessCursors,
  formatPageAwarenessActivity,
  isPrimaryAgentAwarenessClient,
  resolvePageCursorPillPlacement,
} = require("./page-cursor-dom.ts");

function installMinimalDom() {
  const prevDocument = global.document;
  const createEl = (tagName) => {
    const listeners = new Map();
    const el = {
      tagName: tagName.toUpperCase(),
      className: "",
      dataset: {},
      style: {},
      attributes: {},
      children: [],
      textContent: "",
      src: "",
      alt: "",
      draggable: true,
      referrerPolicy: "",
      setAttribute(name, value) { this.attributes[name] = value; },
      append(...nodes) {
        for (const node of nodes) {
          if (typeof node === "object" && node) node.parentNode = el;
          this.children.push(node);
        }
      },
      addEventListener(event, handler) {
        listeners.set(event, handler);
      },
      replaceWith(replacement) {
        if (!this.parentNode) return;
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) {
          replacement.parentNode = this.parentNode;
          this.parentNode.children[idx] = replacement;
        }
      },
      trigger(event) {
        const handler = listeners.get(event);
        if (handler) handler();
      },
    };
    return el;
  };
  global.document = { createElement: createEl };
  return () => {
    global.document = prevDocument;
  };
}

test("buildUnifiedPageCursorElement renders unified solid 24px pill with leftmost concentric avatar and image fallback", () => {
  const restore = installMinimalDom();
  try {
    const humanCursor = buildUnifiedPageCursorElement(
      { id: "u-1", name: "Daniel Melody", color: "#2563eb", kind: "user" },
      42,
      false,
      { imageUrl: "https://example.com/daniel.png" },
    );
    assert.equal(humanCursor.className, "ProseMirror-yjs-cursor is-active");
    assert.equal(humanCursor.dataset.client, "42");
    assert.equal(humanCursor.dataset.workingCursorActorKind, "user");
    assert.equal(humanCursor.style.borderColor, "#2563eb");

    const pill = humanCursor.children.find((child) => typeof child === "object" && child.tagName === "DIV");
    assert.ok(pill);
    assert.equal(pill.className, "ProseMirror-yjs-cursor-label");
    assert.equal(pill.dataset.workingCursorFlag, "true");
    assert.equal(pill.style.backgroundColor, "#2563eb");
    assert.equal(pill.style.color, "#ffffff");

    // Avatar must be the leftmost first child inside the pill, followed by the name.
    assert.equal(pill.children.length, 2);
    const [avatar, name] = pill.children;
    assert.equal(avatar.className, "ProseMirror-yjs-cursor-avatar");
    assert.equal(avatar.dataset.cursorAvatar, "true");
    assert.equal(avatar.children[0].tagName, "IMG");
    assert.equal(avatar.children[0].src, "https://example.com/daniel.png");
    assert.equal(name.className, "ProseMirror-yjs-cursor-name");
    assert.equal(name.textContent, "Daniel Melody");

    // Broken avatar image falls back gracefully to crisp initials inside the 20px white circle.
    avatar.children[0].trigger("error");
    assert.equal(avatar.children[0].className, "ProseMirror-yjs-cursor-initials");
    assert.equal(avatar.children[0].textContent, "DM");
    assert.equal(avatar.children[0].style.color, "#2563eb");

    // Agent cursor with known harness resolves vendor mark via staticFace.
    const agentCursor = buildUnifiedPageCursorElement(
      { name: "claude:2", color: "#d46a3c", kind: "agent", harness: "claude" },
      99,
      true,
    );
    assert.equal(agentCursor.className, "ProseMirror-yjs-cursor is-active is-idle");
    assert.equal(agentCursor.dataset.agent, "");
    const agentPill = agentCursor.children.find((child) => typeof child === "object" && child.tagName === "DIV");
    assert.equal(agentPill.children[0].children[0].tagName, "IMG");
    assert.match(agentPill.children[0].children[0].src, /claude/i);
  } finally {
    restore();
  }
});

test("buildUnifiedPageSelectionAttrs produces ~22% translucent background without dimming text opacity", () => {
  const attrs = buildUnifiedPageSelectionAttrs({ color: "#15803d" });
  assert.equal(attrs.class, "ProseMirror-yjs-selection");
  assert.equal(attrs["data-collaborative-selection"], "true");
  assert.equal(attrs.style, "background-color: rgba(21, 128, 61, 0.22);");
});

test("isPrimaryAgentAwarenessClient enforces at most one Yjs awareness cursor per Agent identity across reconnects", () => {
  const states = new Map([
    [10, { user: { kind: "agent", id: "inst-1", name: "claude:1" }, idle: true }],
    [11, { user: { kind: "agent", id: "inst-1", name: "claude:1" }, idle: false }],
    [12, { user: { kind: "agent", id: "inst-2", name: "codex:1" }, idle: false }],
    [13, { user: { kind: "agent", id: "inst-2", name: "codex:1" }, idle: false }],
    [20, { user: { kind: "user", id: "user-1", name: "Daniel" }, idle: false }],
    [21, { user: { kind: "user", id: "user-1", name: "Daniel" }, idle: false }],
  ]);
  const meta = new Map([
    [10, { lastUpdated: 5_000 }],
    [11, { lastUpdated: 4_000 }],
    [12, { lastUpdated: 2_000 }],
    [13, { lastUpdated: 6_000 }],
  ]);

  // Active client beats idle client for the same Agent even with an older lastUpdated.
  assert.equal(isPrimaryAgentAwarenessClient(states, 10, { ownClientId: 99, meta }), false);
  assert.equal(isPrimaryAgentAwarenessClient(states, 11, { ownClientId: 99, meta }), true);

  // Two active clients for the same Agent keep only the newest lastUpdated.
  assert.equal(isPrimaryAgentAwarenessClient(states, 12, { ownClientId: 99, meta }), false);
  assert.equal(isPrimaryAgentAwarenessClient(states, 13, { ownClientId: 99, meta }), true);

  // Humans and own client checks preserve existing rules.
  assert.equal(isPrimaryAgentAwarenessClient(states, 20, { ownClientId: 99, meta }), true);
  assert.equal(isPrimaryAgentAwarenessClient(states, 21, { ownClientId: 99, meta }), true);
  assert.equal(isPrimaryAgentAwarenessClient(states, 11, { ownClientId: 11, meta }), false);
});

test("Page cursor activity and inline comment awareness render viewing and editing identically for Humans and Agents", () => {
  assert.equal(formatPageAwarenessActivity("viewing", false), "在看");
  assert.equal(formatPageAwarenessActivity("editing", false), "正在改");
  assert.equal(formatPageAwarenessActivity("writing", false), "正在写");
  assert.equal(formatPageAwarenessActivity("thinking", false), "思考中");
  assert.equal(formatPageAwarenessActivity("editing", true), undefined);

  const restore = installMinimalDom();
  try {
    const humanEditing = buildUnifiedPageCursorElement(
      { id: "u-1", name: "Daniel", color: "#2563eb", kind: "user" },
      10,
      false,
      { activity: "editing" },
    );
    const pill = humanEditing.children.find((child) => typeof child === "object" && child.tagName === "DIV");
    assert.equal(pill.children.length, 3);
    assert.equal(pill.children[2].className, "ProseMirror-yjs-cursor-status");
    assert.equal(pill.children[2].textContent, "· 正在改");

    const agentReading = buildUnifiedPageCursorElement(
      { id: "a-1", name: "claude:1", color: "#d46a3c", kind: "agent", harness: "claude" },
      11,
      false,
      { activity: "viewing" },
    );
    const agentPill = agentReading.children.find((child) => typeof child === "object" && child.tagName === "DIV");
    assert.equal(agentPill.children.length, 3);
    assert.equal(agentPill.children[2].textContent, "· 在看");
  } finally {
    restore();
  }

  const states = new Map([
    [1, { user: { id: "u-self", name: "Me", color: "#111111", kind: "user" }, commentId: "c-1", activity: "editing" }],
    [2, { user: { id: "u-alice", name: "Alice", color: "#2563eb", kind: "user" }, commentId: "c-1", activity: "viewing" }],
    [3, { user: { id: "a-1", name: "claude:1", color: "#d46a3c", kind: "agent", harness: "claude" }, commentId: "c-1", activity: "writing" }],
    [4, { user: { id: "u-bob", name: "Bob", color: "#059669", kind: "user" }, activity: "editing" }],
  ]);
  const byComment = collectPageCommentAwarenessCursors(states, { ownClientId: 1 });
  const c1 = byComment.get("c-1") ?? [];
  assert.equal(c1.length, 2);
  assert.equal(c1[0].actorKind, "user");
  assert.equal(c1[0].statusText, "在看");
  assert.equal(c1[0].live, false);
  assert.equal(c1[1].actorKind, "agent");
  assert.equal(c1[1].statusText, "正在写");
  assert.equal(c1[1].live, true);
});

test("resolvePageCursorPillPlacement places line-end pills inline when space allows and above mid-line or near right edge", () => {
  assert.equal(
    resolvePageCursorPillPlacement({
      hasContentAfterOnLine: false,
      caretRightX: 120,
      pillWidth: 140,
      containerRightX: 600,
    }),
    "inline",
  );
  assert.equal(
    resolvePageCursorPillPlacement({
      hasContentAfterOnLine: true,
      caretRightX: 120,
      pillWidth: 140,
      containerRightX: 600,
    }),
    "above",
  );
  assert.equal(
    resolvePageCursorPillPlacement({
      hasContentAfterOnLine: false,
      caretRightX: 520,
      pillWidth: 140,
      containerRightX: 600,
    }),
    "above",
  );
});

test("page-document.css animates only the ::before caret bar so the solid 24px cursor pill never flickers translucent", () => {
  const css = fs.readFileSync(path.join(__dirname, "../../app/page-document.css"), "utf8");
  assert.doesNotMatch(css, /@keyframes\s+page-agent-caret/u);
  assert.doesNotMatch(css, /\.ProseMirror-yjs-cursor\[data-live\]\s*\{/u);
  assert.match(css, /\.ProseMirror-yjs-cursor\[data-working-cursor-caret\]\[data-live\]:not\(\[data-typing="true"\]\)::before\s*\{[^}]*app-caret-breathe/u);
  assert.match(css, /\.ProseMirror-yjs-cursor\[data-pill-placement="inline"\]\s*>\s*div/u);
});
