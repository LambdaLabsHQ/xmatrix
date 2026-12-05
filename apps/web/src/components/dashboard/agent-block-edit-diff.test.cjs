const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const protocol = require("@xmatrix/protocol");
const { loadTypeScriptModule } = require("./typescript-require.cjs");
const coreMbt = require("@xmatrix/core-mbt");

const collaborativeSelection = loadTypeScriptModule(path.join(__dirname, "collaborative-selection.ts"), {
  mocks: { "@xmatrix/core-mbt": coreMbt },
  fallbackRequire: null,
});

const mod = loadTypeScriptModule(path.join(__dirname, "agent-block-edit-diff.tsx"), {
  mocks: {
    react: { useCallback: (fn) => fn, useEffect: () => {}, useMemo: (fn) => fn(), useState: (v) => [v, () => {}] },
    "react/jsx-runtime": { jsx: () => null, jsxs: () => null, Fragment: "fragment" },
    "lucide-react": { RotateCcw: () => null },
    "@xmatrix/protocol": protocol,
    "@/lib/query/hub-read": { xmatrixHubRead: async () => ({}) },
    "./collaborative-selection": collaborativeSelection,
  },
  fallbackRequire: null,
});

test("resolveAgentEditDiffPair finds the pre-agent human baseline across chained agent edits", () => {
  const pair = mod.resolveAgentEditDiffPair(
    {
      currentVersion: 3,
      revisions: [
        {
          revision: 3,
          kind: "edit",
          basedOnRevision: 2,
          authors: [{ kind: "agent", id: "agent:claude", label: "claude:1" }],
          body: "Ship Track C with <= 1px scroll lock and undo.",
          createdAt: "2026-12-02T17:12:00.000Z",
          updatedAt: "2026-12-02T17:12:00.000Z",
        },
        {
          revision: 2,
          kind: "edit",
          basedOnRevision: 1,
          authors: [{ kind: "agent", id: "agent:claude", label: "claude:1" }],
          body: "Ship Track C with scroll lock.",
          createdAt: "2026-12-02T17:11:00.000Z",
          updatedAt: "2026-12-02T17:11:00.000Z",
        },
        {
          revision: 1,
          kind: "create",
          basedOnRevision: null,
          authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
          body: "Ship Track C today.",
          createdAt: "2026-12-02T17:10:00.000Z",
          updatedAt: "2026-12-02T17:10:00.000Z",
        },
      ],
    },
    "Ship Track C with <= 1px scroll lock and undo.",
  );

  assert.deepEqual({ ...pair }, {
    beforeBody: "Ship Track C today.",
    afterBody: "Ship Track C with <= 1px scroll lock and undo.",
    beforeRevision: 1,
    afterRevision: 3,
    targetRevision: 1,
    expectedEntityVersion: 3,
  });
});

test("resolveAgentEditDiffPair returns null when latest revision is a human restore or redacted", () => {
  assert.equal(
    mod.resolveAgentEditDiffPair(
      {
        currentVersion: 3,
        revisions: [
          {
            revision: 3,
            kind: "restore",
            basedOnRevision: 2,
            authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
            body: "Ship Track C today.",
            createdAt: "2026-12-02T17:13:00.000Z",
            updatedAt: "2026-12-02T17:13:00.000Z",
          },
        ],
      },
      "Ship Track C today.",
    ),
    null,
  );

  assert.equal(
    mod.resolveAgentEditDiffPair(
      {
        currentVersion: 2,
        revisions: [
          {
            revision: 2,
            kind: "edit",
            basedOnRevision: 1,
            authors: [{ kind: "agent", id: "agent:claude" }],
            body: "New body",
            createdAt: "2026-12-02T17:11:00.000Z",
            updatedAt: "2026-12-02T17:11:00.000Z",
          },
          {
            revision: 1,
            kind: "recall",
            basedOnRevision: null,
            authors: [{ kind: "user", id: "user-1" }],
            body: null,
            createdAt: "2026-12-02T17:10:00.000Z",
            updatedAt: "2026-12-02T17:10:00.000Z",
          },
        ],
      },
      "New body",
    ),
    null,
  );
});

test("resolveAgentEditDiffPair resolves Human edits identically to Agent edits", () => {
  const pair = mod.resolveAgentEditDiffPair(
    {
      currentVersion: 2,
      revisions: [
        {
          revision: 2,
          kind: "edit",
          basedOnRevision: 1,
          authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
          body: "Plan A: require explicit target parameter.",
          createdAt: "2026-12-04T08:06:31.000Z",
          updatedAt: "2026-12-04T08:06:31.000Z",
        },
        {
          revision: 1,
          kind: "create",
          basedOnRevision: null,
          authors: [{ kind: "agent", id: "agent:antigravity", label: "antigravity:8" }],
          body: "Plan A: unified doc namespace.",
          createdAt: "2026-12-04T08:05:30.000Z",
          updatedAt: "2026-12-04T08:05:30.000Z",
        },
      ],
    },
    "Plan A: require explicit target parameter.",
  );

  assert.deepEqual({ ...pair }, {
    beforeBody: "Plan A: unified doc namespace.",
    afterBody: "Plan A: require explicit target parameter.",
    beforeRevision: 1,
    afterRevision: 2,
    targetRevision: 1,
    expectedEntityVersion: 2,
  });
});

test("resolveCoEditBaselineBody walks back past consecutive edits by the same human editor", () => {
  const daniel = { kind: "user", userId: "user-1", label: "Daniel" };
  const baseline = mod.resolveCoEditBaselineBody(
    {
      revisions: [
        {
          revision: 3,
          kind: "edit",
          basedOnRevision: 2,
          authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
          body: "Original sentence. Question one? Question two?",
          createdAt: "2026-12-05T12:24:10.000Z",
          updatedAt: "2026-12-05T12:24:10.000Z",
        },
        {
          revision: 2,
          kind: "edit",
          basedOnRevision: 1,
          authors: [{ kind: "user", id: "user-1", label: "Daniel" }],
          body: "Original sentence. Question one?",
          createdAt: "2026-12-05T12:24:00.000Z",
          updatedAt: "2026-12-05T12:24:00.000Z",
        },
        {
          revision: 1,
          kind: "create",
          basedOnRevision: null,
          authors: [{ kind: "agent", id: "agent:antigravity", label: "antigravity:2" }],
          body: "Original sentence.",
          createdAt: "2026-12-05T12:22:00.000Z",
          updatedAt: "2026-12-05T12:22:00.000Z",
        },
      ],
    },
    "Original sentence. Question one? Question two?",
    daniel,
  );
  assert.equal(baseline, "Original sentence.");

  // Returns null once an Agent reduces the block as the latest revision.
  assert.equal(
    mod.resolveCoEditBaselineBody(
      {
        revisions: [
          {
            revision: 4,
            kind: "edit",
            basedOnRevision: 3,
            authors: [{ kind: "agent", id: "agent:antigravity", label: "antigravity:2" }],
            body: "Clarified original sentence.",
            createdAt: "2026-12-05T12:25:00.000Z",
            updatedAt: "2026-12-05T12:25:00.000Z",
          },
        ],
      },
      "Clarified original sentence.",
      daniel,
    ),
    null,
  );
});
