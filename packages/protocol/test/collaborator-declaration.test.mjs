import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collaboratorFactsFromPresence,
  diffBlockCommands,
  diffBirthplaceSummonDelta,
  diffCollaboratorDeclarations,
  diffInlineCollaboratorBlocks,
  extractCollaboratorDeclarationBlocks,
  formatCollaboratorDeclaration,
  hasBirthplaceDeclarationCandidates,
  hasIncompleteAgentDeclaration,
  HUB_ROUTES,
  parseBoundCollaboratorDeclarations,
  parseCollaboratorDeclaration,
  landedCommandProjection,
  pendingBlockCommands,
  planBirthplaceStopMutation,
  resolveBlockFlushPlan,
  rewriteBirthplaceSummonExpression,
  shouldBufferCollaborationDeclarationEdit,
  WEB_PROXY_ROUTES,
  writtenBlockCommands,
} from "../dist/index.js";

test("parseCollaboratorDeclaration and formatCollaboratorDeclaration round-trip quoted and CJK attributes", () => {
  const raw = [
    "# Channel collaborators",
    '@antigravity:5  machine:"Mac Studio"  model:opus  effort:high',
    '@antigravity:6  machine:srv-box  model:gemini-3-pro  goal:"修 IME flush"  repo:org/repo',
    "",
    "＠codex  pwd:\"/Users/dev/my project\"",
  ].join("\n");

  const parsed = parseCollaboratorDeclaration(raw);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.facts.length, 3);
  assert.deepEqual(parsed.facts[0], {
    agent: "antigravity",
    ordinal: 5,
    machine: "Mac Studio",
    model: "opus",
    effort: "high",
    sourceLine: 2,
  });
  assert.deepEqual(parsed.facts[1], {
    agent: "antigravity",
    ordinal: 6,
    machine: "srv-box",
    model: "gemini-3-pro",
    goal: "修 IME flush",
    repo: "org/repo",
    sourceLine: 3,
  });
  assert.deepEqual(parsed.facts[2], {
    agent: "codex",
    pwd: "/Users/dev/my project",
    sourceLine: 5,
  });

  const formatted = formatCollaboratorDeclaration(parsed.facts);
  const reparsed = parseCollaboratorDeclaration(formatted);
  assert.deepEqual(reparsed.errors, []);
  assert.deepEqual(
    reparsed.facts.map(({ sourceLine: _s, ...rest }) => rest),
    parsed.facts.map(({ sourceLine: _s, ...rest }) => rest),
  );
});

test("parseCollaboratorDeclaration fails closed on syntax errors, unknown fields, and duplicate ordinals", () => {
  const broken = parseCollaboratorDeclaration([
    "not-a-mention model:opus",
    "@antigravity:0 model:opus",
    "@antigravity:2 bogus:val",
    '@antigravity:3 goal:"unclosed',
    "@antigravity:4 model:opus",
    "@codex:4 model:gpt-5",
  ].join("\n"));

  assert.equal(broken.errors.length, 5);
  assert.match(broken.errors[0].message, /must start with @agent/u);
  assert.match(broken.errors[1].message, /Invalid instance ordinal/u);
  assert.match(broken.errors[2].message, /Unknown collaborator attribute/u);
  assert.match(broken.errors[3].message, /Unclosed quote/u);
  assert.match(broken.errors[4].message, /Duplicate instance slot :4/u);
});

test("diffCollaboratorDeclarations produces atomic spawn, reconfigure, handoff, stop, and rejects unknown ordinals", () => {
  const prev = [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus", goal: "修 bug" },
    { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-box", model: "opus", effort: "medium" },
    { agent: "codex", ordinal: 7, instanceId: "ch:7", machine: "srv-box", model: "gpt-5.4" },
  ];

  // 1) Reconfigure model/effort & clear goal on :5, handoff :6 to another machine, stop :7, spawn new @claude.
  const next = parseCollaboratorDeclaration([
    "@antigravity:5  machine:Mac  model:sonnet  effort:high",
    "@antigravity:6  machine:LinuxBox  model:opus",
    '@claude  machine:srv-box  goal:"写测试"',
  ].join("\n")).facts;

  const diff = diffCollaboratorDeclarations(prev, next);
  assert.deepEqual(diff.errors, []);
  assert.deepEqual(diff.actions, [
    { kind: "stop", target: "codex:7", ordinal: 7, instanceId: "ch:7" },
    {
      kind: "handoff",
      target: "antigravity:6",
      ordinal: 6,
      instanceId: "ch:6",
      to: { agent: "antigravity", ordinal: 6, machine: "LinuxBox", model: "opus", sourceLine: 2 },
    },
    {
      kind: "reconfigure",
      target: "antigravity:5",
      ordinal: 5,
      instanceId: "ch:5",
      model: "sonnet",
      effort: "high",
      goal: null,
    },
    {
      kind: "spawn",
      spec: { agent: "claude", machine: "srv-box", goal: "写测试", sourceLine: 3 },
    },
  ]);

  // 2) Unknown ordinal fails closed with zero actions.
  const unknown = diffCollaboratorDeclarations(prev, [
    { agent: "antigravity", ordinal: 99, model: "opus", sourceLine: 1 },
  ]);
  assert.deepEqual(unknown.actions, []);
  assert.equal(unknown.errors.length, 1);
  assert.match(unknown.errors[0].message, /Unknown instance slot @antigravity:99/u);
});

test("collaboratorFactsFromPresence projects resident instances with effective pending model/effort and route helpers", () => {
  const facts = collaboratorFactsFromPresence(
    {
      "agent:ag": {
        kind: "agent",
        label: "antigravity",
        lastSeenAt: "2026-12-03T00:00:00Z",
        instances: [
          {
            id: "ch:2",
            channelInstanceId: "2",
            label: "antigravity:2",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "busy",
            machineId: "machine:m-1",
            model: "gemini-3-pro",
            pendingModel: "claude-opus-4-6",
            effort: "high",
            goal: { active: true, objective: "落地 Phase 1" },
          },
          {
            id: "ch:1",
            channelInstanceId: "1",
            label: "antigravity:1",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "offline",
            rest: "sleeping",
            machineId: "machine:m-2",
            model: "gemini-3-flash",
          },
          {
            id: "ch:9",
            channelInstanceId: "9",
            label: "antigravity:9",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "offline",
          },
        ],
      },
    },
    [{ id: "machine:m-1", name: "WorkBox" }, { id: "machine:m-2", name: "LapBox" }],
  );

  assert.equal(facts.length, 2, "excludes permanently offline non-resident instance :9");
  assert.equal(facts[0].ordinal, 1);
  assert.equal(facts[0].machine, "LapBox");
  assert.equal(facts[1].ordinal, 2);
  assert.equal(facts[1].machine, "WorkBox");
  assert.equal(facts[1].model, "claude-opus-4-6", "reflects queued pendingModel");
  assert.equal(facts[1].goal, "落地 Phase 1");
  assert.equal(facts[1].working, true);

  assert.equal(HUB_ROUTES.channel_collaborators_reconcile("ch/1"), "/api/channels/ch%2F1/collaborators/reconcile");
  assert.equal(
    WEB_PROXY_ROUTES.channel_collaborators_reconcile("ch/1"),
    "/api/xmatrix/channels/ch%2F1/collaborators/reconcile",
  );
});

test("extractCollaboratorDeclarationBlocks and diffInlineCollaboratorBlocks implement Option B scoped inline declarations", () => {
  const docV1 = [
    "Intro prose mentioning @antigravity:5 casually.",
    "",
    "```collaborators",
    "@antigravity:5  machine:Mac  model:opus",
    "@codex:6  machine:srv  model:gpt-5.4",
    "```",
    "",
    "```ts",
    "// regular code block is ignored",
    "@claude:9",
    "```",
  ].join("\n");

  const extracted = extractCollaboratorDeclarationBlocks(docV1);
  assert.equal(extracted.length, 1);
  assert.match(extracted[0], /@antigravity:5/u);

  const liveFacts = [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus" },
    { agent: "codex", ordinal: 6, instanceId: "ch:6", machine: "srv", model: "gpt-5.4" },
    // Instance :9 lives in another block of the channel — must NEVER be stopped by editing docV1!
    { agent: "claude", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "sonnet" },
  ];

  // 1) Editing prose outside the collaborators fence is a guaranteed no-op.
  const proseEdited = docV1.replace("Intro prose", "Updated intro prose");
  assert.deepEqual(diffInlineCollaboratorBlocks(docV1, proseEdited, liveFacts), { actions: [], errors: [] });

  // 2) Editing inside the fence: reconfigure :5, delete :6 (-> stop :6 only, keep :9!), add @gemini (-> spawn).
  const docV2 = [
    "Updated intro prose.",
    "",
    "```norn 1 facts Collaborators",
    "@antigravity:5  machine:Mac  model:sonnet",
    "@gemini  machine:srv",
    "```",
  ].join("\n");
  const diff = diffInlineCollaboratorBlocks(docV1, docV2, liveFacts);
  assert.deepEqual(diff.errors, []);
  assert.deepEqual(diff.actions, [
    { kind: "stop", target: "codex:6", ordinal: 6, instanceId: "ch:6" },
    { kind: "reconfigure", target: "antigravity:5", ordinal: 5, instanceId: "ch:5", model: "sonnet" },
    { kind: "spawn", spec: { agent: "gemini", machine: "srv", sourceLine: 2 } },
  ]);

  // 3) Re-editing docV2 while @gemini is still pending spawn must not double-spawn @gemini.
  const docV3 = docV2.replace("Updated intro prose.", "Another prose edit.\n# note").replace("@gemini  machine:srv", "# pending\n@gemini  machine:srv");
  const noDoubleSpawn = diffInlineCollaboratorBlocks(docV2, docV3, [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "sonnet" },
    { agent: "claude", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "sonnet" },
  ]);
  assert.deepEqual(noDoubleSpawn, { actions: [], errors: [] });
});

test("rewriteBirthplaceSummonExpression mutates prose summons and inline fences in place at birthplace", () => {
  // 1) Bare prose summon -> appends effort/model right at birthplace without touching surrounding text.
  const bare = "请 @antigravity 帮我看看这个 PR";
  assert.equal(
    rewriteBirthplaceSummonExpression(bare, {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", effort: "xhigh" },
    }),
    "请 @antigravity effort:xhigh 帮我看看这个 PR",
  );

  // 2) Existing conditions -> replaces existing condition span in place and appends new ones.
  const existing = "@antigravity model:gemini-3-pro effort:high 帮我查一下";
  assert.equal(
    rewriteBirthplaceSummonExpression(existing, {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", effort: "xhigh", machine: "Mac Studio" },
    }),
    '@antigravity model:gemini-3-pro effort:xhigh machine:"Mac Studio" 帮我查一下',
  );

  // 3) Condition-first summon (@machine:Laptop) preserves leading '@' when updating machine.
  assert.equal(
    rewriteBirthplaceSummonExpression("@machine:Laptop effort:low 检查构建", {
      selectionIndex: 0,
      agentName: "codex",
      mode: { kind: "update", machine: "srv-box", effort: "high" },
    }),
    "@machine:srv-box effort:high 检查构建",
  );

  // 4) Multiple summons in one birthplace block: selectionIndex targets only the matching instance.
  const multi = "@antigravity effort:low 和 @codex effort:medium 一起看";
  assert.equal(
    rewriteBirthplaceSummonExpression(multi, {
      selectionIndex: 1,
      agentName: "codex",
      mode: { kind: "update", effort: "high", model: "gpt-5.4" },
    }),
    "@antigravity effort:low 和 @codex effort:high model:gpt-5.4 一起看",
  );

  // 5) Idempotent no-op returns null.
  assert.equal(
    rewriteBirthplaceSummonExpression("@antigravity effort:high", {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", effort: "high" },
    }),
    null,
  );

  // 6) Surgical stop planning: NEVER auto-deletes the host block — removes ONLY the target
  //    declaration span in place while preserving surrounding prose, sibling declarations, and block structure.
  assert.deepEqual(
    planBirthplaceStopMutation("先看文档 @antigravity:2 effort:high 再总结", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "edit", body: "先看文档 再总结" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("段落一\n\n@antigravity:2 machine:srv model:gemini-4-neon\n\n段落二", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "edit", body: "段落一\n\n段落二" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("段落一\n\n@antigravity:2 machine:srv", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "edit", body: "段落一" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("@antigravity:2 effort:high", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "edit", body: "" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("@antigravity:2 @codex:3", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "edit", body: "@codex:3" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("@antigravity:2 @codex:3", {
      ordinal: 3,
      agentName: "codex",
    }),
    { kind: "edit", body: "@antigravity:2" },
  );
  // Missing target fails closed (`keep_unchanged`).
  assert.deepEqual(
    planBirthplaceStopMutation("普通正文不含声明", {
      ordinal: 2,
      agentName: "antigravity",
    }),
    { kind: "keep_unchanged" },
  );
  assert.equal(
    rewriteBirthplaceSummonExpression("先看文档 @antigravity:2 effort:high 再总结", {
      ordinal: 2,
      agentName: "antigravity",
      mode: { kind: "remove" },
    }),
    "先看文档 再总结",
  );
  assert.equal(
    rewriteBirthplaceSummonExpression("@antigravity:2 effort:high", {
      ordinal: 2,
      agentName: "antigravity",
      mode: { kind: "remove" },
    }),
    "",
  );

  // 7) Inline collaborators fence updates or removes the matching ordinal line in place;
  //    removing the last line strips the empty fence in place (even to `""`) — NEVER deletes the block.
  const fenced = [
    "团队分工：",
    "```collaborators",
    "@antigravity:6  machine:Mac  model:opus  effort:high",
    "@codex:7  machine:srv  model:gpt-5.4",
    "```",
  ].join("\n");
  assert.equal(
    rewriteBirthplaceSummonExpression(fenced, {
      agentName: "antigravity",
      ordinal: 6,
      mode: { kind: "update", effort: "xhigh", model: "sonnet" },
    }),
    [
      "团队分工：",
      "```collaborators",
      "@antigravity:6  machine:Mac  model:sonnet  effort:xhigh",
      "@codex:7  machine:srv  model:gpt-5.4",
      "```",
    ].join("\n"),
  );
  assert.deepEqual(
    planBirthplaceStopMutation(fenced, {
      agentName: "codex",
      ordinal: 7,
    }),
    {
      kind: "edit",
      body: [
        "团队分工：",
        "```collaborators",
        "@antigravity:6  machine:Mac  model:opus  effort:high",
        "```",
      ].join("\n"),
    },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("团队分工：\n```collaborators\n@antigravity:6  machine:Mac\n```", {
      agentName: "antigravity",
      ordinal: 6,
    }),
    { kind: "edit", body: "团队分工：" },
  );
  assert.deepEqual(
    planBirthplaceStopMutation("```collaborators\n@antigravity:6  machine:Mac\n```", {
      agentName: "antigravity",
      ordinal: 6,
    }),
    { kind: "edit", body: "" },
  );

  // 8) Binding `:N` onto unbound declarations once connected (idempotent, handles @agent / @auto / @condition).
  const bindInput = {
    selectionIndex: 0,
    agentName: "antigravity",
    ordinal: 2,
    mode: { kind: "bind", agent: "antigravity", ordinal: 2, machine: "srv", model: "gemini-4-neon" },
  };
  const boundOnce = rewriteBirthplaceSummonExpression("帮我看下\n\n@antigravity machine:srv model:gemini-4-neon", bindInput);
  assert.equal(boundOnce, "帮我看下\n\n@antigravity:2 machine:srv model:gemini-4-neon");
  // Idempotent when `:2` is already bound:
  assert.equal(rewriteBirthplaceSummonExpression(boundOnce, bindInput), null);
  assert.equal(
    rewriteBirthplaceSummonExpression("@machine:srv2006562 帮我排查", {
      selectionIndex: 0,
      agentName: "antigravity",
      ordinal: 5,
      mode: { kind: "bind", agent: "antigravity", ordinal: 5, model: "gemini-4-neon" },
    }),
    "@antigravity:5 machine:srv2006562 model:gemini-4-neon 帮我排查",
  );
  // Handoff (`clearOrdinal: true`) strips old `:2` so successor shows Starting until `:3` binds:
  assert.equal(
    rewriteBirthplaceSummonExpression("正文\n\n@antigravity:2 machine:srv model:gemini-4-neon", {
      ordinal: 2,
      agentName: "antigravity",
      mode: { kind: "update", agent: "codex", clearOrdinal: true, machine: "Mac", model: "gpt-5.4" },
    }),
    "正文\n\n@codex machine:Mac model:gpt-5.4",
  );
});

test("parseBoundCollaboratorDeclarations and :N-anchored diff immune to sibling deletion/reordering", () => {
  const body = [
    "设计讨论：",
    "`@fake:9 model:x`",
    "@antigravity:2 machine:srv model:gemini-4-neon",
    "@codex:3 machine:Mac model:gpt-5.4",
    "@claude:4:handoff:@codex",
  ].join("\n");
  const parsed = parseBoundCollaboratorDeclarations(body);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].agent, "antigravity");
  assert.equal(parsed[0].ordinal, 2);
  assert.equal(parsed[0].parsed.tags.model, "gemini-4-neon");
  assert.equal(parsed[1].agent, "codex");
  assert.equal(parsed[1].ordinal, 3);
  assert.equal(hasBirthplaceDeclarationCandidates(body), true);
  assert.equal(hasBirthplaceDeclarationCandidates("普通文本"), false);

  // Deleting `@antigravity:2` from a two-collaborator block stops ONLY `:2` and never touches `:3`.
  const bornTwo = [
    { instanceId: "ch:2", selectionIndex: 0, agent: "antigravity", ordinal: 2, machine: "srv", model: "gemini-4-neon" },
    { instanceId: "ch:3", selectionIndex: 1, agent: "codex", ordinal: 3, machine: "Mac", model: "gpt-5.4" },
  ];
  const afterDeleteFirst = diffBirthplaceSummonDelta(
    "设计讨论\n@antigravity:2 machine:srv model:gemini-4-neon\n@codex:3 machine:Mac model:gpt-5.4",
    "设计讨论\n@codex:3 machine:Mac model:gpt-5.4",
    bornTwo,
  );
  assert.deepEqual(afterDeleteFirst, {
    actions: [{ kind: "stop", target: "antigravity:2", ordinal: 2, instanceId: "ch:2" }],
    modifiedSummonTexts: [],
  });

  // Same regression guard for legacy pre-`:N` blocks: deleting summon #0 (`@antigravity`) must NOT handoff to `@codex`.
  const afterDeleteLegacyFirst = diffBirthplaceSummonDelta(
    "@antigravity machine:srv\n@codex machine:Mac",
    "@codex machine:Mac",
    bornTwo,
  );
  assert.deepEqual(afterDeleteLegacyFirst, {
    actions: [{ kind: "stop", target: "antigravity:2", ordinal: 2, instanceId: "ch:2" }],
    modifiedSummonTexts: [],
  });

  // Editing bound `:2` attributes reconfigures `:2` without emitting modifiedSummonTexts (never double-launches).
  const afterModelEdit = diffBirthplaceSummonDelta(
    "@antigravity:2 machine:srv model:gemini-4-neon\n@codex:3 machine:Mac model:gpt-5.4",
    "@antigravity:2 machine:srv model:opus\n@codex:3 machine:Mac model:gpt-5.4",
    bornTwo,
  );
  assert.deepEqual(afterModelEdit, {
    actions: [{ kind: "reconfigure", target: "antigravity:2", ordinal: 2, instanceId: "ch:2", model: "opus" }],
    modifiedSummonTexts: [],
  });

  // Bound declaration with conditions buffers in LiveBlockEditor; bare prose mention `@antigravity:2 你好` does not.
  assert.equal(writtenBlockCommands("@antigravity:2 machine:srv model:gemini-4-neon").length, 1);
  assert.equal(writtenBlockCommands("@antigravity:2 你好，看下这里").length, 0);
  assert.equal(hasIncompleteAgentDeclaration("@antigravity:2 machine:srv model:"), true);
  assert.equal(hasIncompleteAgentDeclaration("@antigravity:2 你好"), false);
});

test("diffBirthplaceSummonDelta reconciles Doc -> Runtime edits on birthplace summons without double-launching", () => {
  const born = [
    {
      instanceId: "ch:6",
      selectionIndex: 0,
      agent: "antigravity",
      ordinal: 6,
      machine: "srv-a",
      model: "gemini-3-pro",
      effort: "high",
    },
  ];

  // 1) Editing surrounding prose only -> zero actions, zero modified summons.
  assert.deepEqual(
    diffBirthplaceSummonDelta(
      "@antigravity effort:high 帮我看 bug",
      "@antigravity effort:high 帮我看紧急 bug",
      born,
    ),
    { actions: [], modifiedSummonTexts: [] },
  );

  // 2) Editing effort/model in place -> reconfigure + marks summon text as modified in place.
  assert.deepEqual(
    diffBirthplaceSummonDelta(
      "@antigravity effort:high 帮我看 bug",
      "@antigravity effort:xhigh model:claude-opus-4-6 帮我看 bug",
      born,
    ),
    {
      actions: [
        {
          kind: "reconfigure",
          target: "antigravity:6",
          ordinal: 6,
          instanceId: "ch:6",
          model: "claude-opus-4-6",
          effort: "xhigh",
        },
      ],
      modifiedSummonTexts: ["@antigravity effort:xhigh model:claude-opus-4-6"],
    },
  );

  // 3) Changing harness or machine -> handoff.
  assert.deepEqual(
    diffBirthplaceSummonDelta(
      "@antigravity machine:srv-a effort:high",
      "@codex machine:srv-b effort:high",
      born,
    ),
    {
      actions: [
        {
          kind: "handoff",
          target: "antigravity:6",
          ordinal: 6,
          instanceId: "ch:6",
          to: {
            agent: "codex",
            ordinal: 6,
            machine: "srv-b",
            model: "gemini-3-pro",
            effort: "high",
          },
        },
      ],
      modifiedSummonTexts: ["@codex machine:srv-b effort:high"],
    },
  );

  // 4) Deleting the summon -> stop.
  assert.deepEqual(
    diffBirthplaceSummonDelta(
      "@antigravity effort:high 帮我看 bug",
      "我自己看 bug",
      born,
    ),
    {
      actions: [
        { kind: "stop", target: "antigravity:6", ordinal: 6, instanceId: "ch:6" },
      ],
      modifiedSummonTexts: [],
    },
  );

  // 5) Canonical unparenthesized birthplace supports in-place updates, clearing attributes to null, goal:, and restore.
  assert.equal(
    rewriteBirthplaceSummonExpression('请 @antigravity machine:Mac model:opus effort:high goal:"旧目标" 检查', {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", model: "sonnet", effort: null, goal: "新目标" },
    }),
    "请 @antigravity machine:Mac model:sonnet goal:新目标 检查",
  );
  assert.equal(
    rewriteBirthplaceSummonExpression("请 @antigravity effort:high 检查", {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", effort: null },
    }),
    "请 @antigravity 检查",
  );
  assert.equal(
    rewriteBirthplaceSummonExpression("@machine:Laptop effort:low 检查", {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "update", agent: "codex", goal: "查构建" },
    }),
    "@machine:Laptop effort:low harness:codex goal:查构建 检查",
  );
  assert.equal(
    rewriteBirthplaceSummonExpression("`~~@antigravity model:opus~~`", {
      selectionIndex: 0,
      agentName: "antigravity",
      mode: { kind: "restore" },
    }),
    "@antigravity model:opus",
  );
  const cleared = diffBirthplaceSummonDelta(
    '请 @antigravity model:opus effort:high goal:"修 bug" 检查',
    "请 @antigravity model:opus 检查",
    [{ ...born[0], goal: "修 bug" }],
  );
  assert.deepEqual(cleared.actions, [
    { kind: "reconfigure", target: "antigravity:6", ordinal: 6, instanceId: "ch:6", effort: null, goal: null },
  ]);

  // 6) Half-edited malformed birthplace summon (e.g. `model:` with empty value) ->
  //    emits zero reconcile actions AND still records modifiedSummonTexts so Hub
  //    never mis-dispatches it as a brand-new summon (`invalid_registration_launch`).
  assert.deepEqual(
    diffBirthplaceSummonDelta(
      "@antigravity machine:srv-a model:gemini-3-pro",
      "@antigravity machine:srv-a model:",
      born,
    ),
    {
      actions: [],
      modifiedSummonTexts: ["@antigravity machine:srv-a"],
    },
  );
});

test("hasIncompleteAgentDeclaration and shouldBufferCollaborationDeclarationEdit buffer declaration edits while keeping prose live", () => {
  for (const incomplete of [
    "@antigravity machine:srv-demo model:",
    "@antigravity machine:srv-demo m",
    "@antigravity machine:srv-demo mo",
    "@antigravity machine:",
    '@antigravity pwd:"/work/my',
    "@model:",
    "@codex:1:handoff:@",
    "```collaborators\n@antigravity:1 model:opus",
    "```collaborators\n@antigravity:1 model:\n```",
    "```norn run\nask(@claude model:opus, \"hi\")",
  ]) {
    assert.equal(hasIncompleteAgentDeclaration(incomplete), true, `expected incomplete: ${JSON.stringify(incomplete)}`);
  }

  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "```norn run\nask(@claude model:opus, \"a\")->wait\n```",
      "```norn run\nask(@claude model:sonnet, \"a\")->wait\n```",
    ),
    true,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "",
      "```norn run\nask(@claude model:opus, \"a\")->wait\n```",
    ),
    true,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "说明\n```norn run\nask(@claude model:opus, \"a\")->wait\n```",
      "更新说明\n```norn run\nask(@claude model:opus, \"a\")->wait\n```",
    ),
    false,
  );

  for (const complete of [
    "",
    "hello world",
    "@antigravity machine:srv-demo model:gemini-4-neon",
    "@antigravity fix this bug",
    "@antigravity review the PR",
    "```collaborators\n@antigravity:1 model:gemini-4-neon\n```",
  ]) {
    assert.equal(hasIncompleteAgentDeclaration(complete), false, `expected complete: ${JSON.stringify(complete)}`);
  }

  assert.equal(shouldBufferCollaborationDeclarationEdit("hello", "hello world"), false);
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "@antigravity machine:srv-demo model:opus 帮我看 bug",
      "@antigravity machine:srv-demo model:opus 帮我看紧急 bug",
    ),
    false,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "@antigravity machine:srv-demo model:opus",
      "@antigravity machine:srv-demo model:gemini-4-neon",
    ),
    true,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "@antigravity machine:srv-demo model:opus",
      "@antigravity machine:srv-demo m",
    ),
    true,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "@antigravity machine:srv-demo model:opus",
      "",
    ),
    true,
  );
  assert.equal(
    shouldBufferCollaborationDeclarationEdit(
      "```collaborators\n@antigravity:1 model:opus\n```",
      "```collaborators\n@antigravity:1 model:gemini-4-neon\n```",
    ),
    true,
  );
});

test("connector commands buffer like summons while their trailing prose stays live", () => {
  for (const incomplete of ["@github:", "@github:create_iss", "  @github:cre", "@github:create_issue:"]) {
    assert.equal(hasIncompleteAgentDeclaration(incomplete), true, `expected incomplete: ${JSON.stringify(incomplete)}`);
  }
  for (const notConnector of ["@unknownprovider:", "@codex:1", "see @github: later", "@github:zzz"]) {
    assert.equal(hasIncompleteAgentDeclaration(notConnector), false, `expected not incomplete: ${JSON.stringify(notConnector)}`);
  }
  const command = writtenBlockCommands("@github:create_issue Fix login\nmore detail");
  assert.deepEqual(command.map(({ kind, start, end }) => ({ kind, start, end })), [{ kind: "connector", start: 0, end: 20 }]);
  // Writing a connector command in a fresh block buffers until it lands.
  assert.equal(shouldBufferCollaborationDeclarationEdit("", "@github:create_issue Fix login"), true);
  // Editing the prose after a landed connector command stays live.
  assert.equal(
    shouldBufferCollaborationDeclarationEdit("@github:create_issue Fix login", "@github:create_issue Fix login flow"),
    false,
  );
});

test("landedCommandProjection lands prose live and holds only the commands being edited", () => {
  // A new summon in a block: the prose around it lands, the summon waits.
  assert.equal(landedCommandProjection("说明", "说明\n\n@antigravity model:opus 帮我看 bug"), "说明\n\n帮我看 bug");
  assert.equal(landedCommandProjection("", "@antigravity model:opus"), "");
  // An edited summon keeps its landed text while the prose after it lands.
  assert.equal(
    landedCommandProjection(
      "@antigravity model:opus 帮我看 bug",
      "@antigravity model:sonn 帮我看紧急 bug",
    ),
    "@antigravity model:opus 帮我看紧急 bug",
  );
  // A whole command line leaves no blank paragraph behind.
  assert.equal(landedCommandProjection("a\n\nb", "a\n\n@antigravity model:opus\n\nb"), "a\n\nb");
  // A half-written connector command never lands as prose.
  assert.equal(landedCommandProjection("", "@github:cre"), "");
  assert.equal(landedCommandProjection("", "@github:create_issue Fix login"), "Fix login");
  // An edited norn block keeps its landed program.
  const norn = (text) => `说明\n\n\`\`\`norn run\nask(@claude, "${text}")->wait\n\`\`\``;
  assert.equal(landedCommandProjection(norn("a"), norn("b").replace("说明", "更新说明")), norn("a").replace("说明", "更新说明"));
  // Nothing pending: the block lands as written.
  assert.equal(landedCommandProjection("hello", "hello world"), "hello world");
  // Deleting a landed command is a command edit with nowhere to hold it.
  assert.equal(landedCommandProjection("@antigravity model:opus fix", "fix"), null);
  // Mid-block incomplete fields (followed by prose or another paragraph) are still part of the command.
  assert.equal(
    landedCommandProjection("@antigravity 帮我看 bug", "@antigravity model: 帮我看 bug"),
    "@antigravity 帮我看 bug",
  );
  assert.equal(
    landedCommandProjection("@antigravity\n\n第二行", "@antigravity model:\n\n第二行"),
    "@antigravity\n\n第二行",
  );
  assert.equal(hasIncompleteAgentDeclaration("@antigravity model: 帮我看 bug"), true);
  assert.equal(hasIncompleteAgentDeclaration("@antigravity model:\n\n第二行"), true);
  assert.equal(hasIncompleteAgentDeclaration("@antigravity pwd:\"/work/my\n\n第二行"), true);
  assert.equal(hasIncompleteAgentDeclaration("@repo:\n\n第二行"), true);
  assert.equal(hasIncompleteAgentDeclaration("Use `@repo:` in code\n\n第二行"), false);
});

test("writtenBlockCommands and diffBlockCommands track mid-block incomplete fields, condition-first summons, and command deletions", () => {
  const midField = writtenBlockCommands("@antigravity model: 帮我看 bug");
  assert.equal(midField.length, 1);
  assert.equal(midField[0].kind, "summon");
  assert.equal("@antigravity model: 帮我看 bug".slice(midField[0].start, midField[0].end), "@antigravity model:");

  const condFirst = writtenBlockCommands("第一行 @repo:\n\n第二行");
  assert.equal(condFirst.length, 1);
  assert.equal(condFirst[0].kind, "summon");
  assert.equal("第一行 @repo:\n\n第二行".slice(condFirst[0].start, condFirst[0].end), "@repo:");

  // Deleting a landed summon is reported by diffBlockCommands().deleted so the editor can confirm via Enter.
  const removed = diffBlockCommands("修 bug @antigravity", "修 bug").deleted;
  assert.equal(removed.length, 1);
  assert.equal(removed[0].kind, "summon");
  assert.equal(diffBlockCommands("修 bug @antigravity", "修 bug @antigravity").deleted.length, 0);
  // Deleting one of two identical summons reports exactly one removal.
  assert.equal(diffBlockCommands("@antigravity\n\n@antigravity", "@antigravity").deleted.length, 1);
});

test("resolveBlockFlushPlan makes non-shortcut command landing unrepresentable across every flush reason", () => {
  const landed = "修 bug @antigravity";
  const edited = "修登录 bug @antigravity model:opus";
  for (const reason of ["pause", "keepup", "blur", "navigate", "split", "disconnect", "idle"]) {
    const plan = resolveBlockFlushPlan(reason, landed, edited);
    assert.equal(plan.action, "commit", `prose change should still commit for ${reason}`);
    assert.equal(plan.body, "修登录 bug @antigravity", `${reason} must hold edited command back`);
    assert.equal(plan.holdsCommands, true);
    assert.equal(plan.allowAutoSummon, false);

    // Command-only deletion or command-only new draft must hold outright on every non-shortcut reason.
    assert.equal(resolveBlockFlushPlan(reason, landed, "修 bug").action, "hold", `${reason} must hold command deletion`);
    assert.equal(resolveBlockFlushPlan(reason, "", "@antigravity model:opus").action, "hold", `${reason} must hold new command`);
  }

  // Only explicit shortcut lands commands, and rejects incomplete commands.
  // Explicit shortcut commits must NEVER suppress launch/notify (allowAutoSummon === true).
  const shortcutNewSummon = resolveBlockFlushPlan("shortcut", "", "@antigravity");
  assert.equal(shortcutNewSummon.action, "commit");
  assert.equal(shortcutNewSummon.body, "@antigravity");
  assert.equal(shortcutNewSummon.holdsCommands, false);
  assert.equal(shortcutNewSummon.allowAutoSummon, true);

  const shortcutEdit = resolveBlockFlushPlan("shortcut", landed, edited);
  assert.equal(shortcutEdit.action, "commit");
  assert.equal(shortcutEdit.body, edited);
  assert.equal(shortcutEdit.holdsCommands, false);
  assert.equal(shortcutEdit.allowAutoSummon, true);

  const shortcutDelete = resolveBlockFlushPlan("shortcut", landed, "修 bug");
  assert.equal(shortcutDelete.action, "commit");
  assert.equal(shortcutDelete.body, "修 bug");

  assert.equal(resolveBlockFlushPlan("shortcut", landed, "修 bug @antigravity model: 详情").action, "reject_incomplete");

  // Single diffBlockCommands source of truth keeps pending/deleted/nonShortcutBody consistent.
  const diff = diffBlockCommands(landed, "修 bug");
  assert.equal(diff.deleted.length, 1);
  assert.equal(diff.nonShortcutBody, null);
  assert.equal(diff.hasDraftCommandChanges, true);
});

test("pendingBlockCommands marks only the commands that have not landed", () => {
  const baseline = "@antigravity machine:srv-demo model:opus 帮我看 bug\n\n```norn run\nask(@claude, \"a\")->wait\n```";
  assert.deepEqual(pendingBlockCommands(baseline, baseline), []);
  assert.deepEqual(pendingBlockCommands(baseline, baseline.replace("帮我看", "帮我看紧急")), []);
  const edited = baseline.replace("model:opus", "model:sonnet");
  const pending = pendingBlockCommands(baseline, edited);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].kind, "summon");
  assert.equal(edited.slice(pending[0].start, pending[0].end).trim(), "@antigravity machine:srv-demo model:sonnet");
  const nornEdited = baseline.replace('"a"', '"b"');
  const nornPending = pendingBlockCommands(baseline, nornEdited).filter((item) => item.kind === "norn");
  assert.equal(nornPending.length, 1);
  assert.equal(nornEdited.slice(nornPending[0].start, nornPending[0].end), "```norn run\nask(@claude, \"b\")->wait\n```");
  // In a new block every command is pending.
  assert.ok(pendingBlockCommands("", baseline).some((item) => item.kind === "summon"));
});

test("extractCollaboratorDeclarationBlocks and rewriteBirthplaceSummonExpression stay O(n) on adversarial inputs", () => {
  // Tilde fences, longer backtick fences containing inner triple-backticks, and backtick-in-info rejection.
  const nestedDoc = [
    "~~~collaborators",
    "@antigravity:1  model:opus",
    "~~~",
    "````collaborators",
    "@codex:2  model:gpt-5.4",
    "```",
    "@claude:3",
    "````",
    "```collaborators`injected",
    "@gemini:4",
    "```",
  ].join("\n");
  const blocks = extractCollaboratorDeclarationBlocks(nestedDoc);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0], "@antigravity:1  model:opus");
  assert.equal(blocks[1], "@codex:2  model:gpt-5.4\n```\n@claude:3");

  // Adversarial polynomial-ReDoS payloads with 25k repeated tabs must complete in linear time.
  const tabs = "\t".repeat(25_000);
  const start = performance.now();
  assert.deepEqual(extractCollaboratorDeclarationBlocks(`\`\`\`${tabs}\r\n@antigravity:1\n\`\`\``), []);
  assert.deepEqual(
    extractCollaboratorDeclarationBlocks(`\`\`\`${tabs}collaborators${tabs}\n@antigravity:1\n\`\`\`${tabs}`),
    ["@antigravity:1"],
  );
  const stopPlan = planBirthplaceStopMutation(`prefix${tabs}@antigravity effort:high${tabs}suffix`, {
    selectionIndex: 0,
    agentName: "antigravity",
  });
  assert.equal(stopPlan.kind, "edit");
  assert.equal(stopPlan.body.startsWith("prefix") && stopPlan.body.endsWith("suffix"), true);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 2000, `expected linear-time scanning, took ${elapsedMs.toFixed(1)}ms`);

  // Adversarial payloads for #135-#137 (hasIncompleteAgentDeclaration) must also stay O(n).
  const advStart = performance.now();
  assert.equal(hasIncompleteAgentDeclaration(`\t@${"(@".repeat(12_000)}`), false);
  assert.equal(hasIncompleteAgentDeclaration(`\t@!:1:handoff:@${"(@!:1:handoff:@".repeat(3_000)}`), true);
  assert.equal(hasIncompleteAgentDeclaration(`@antigravity\tA${"ZZ".repeat(12_000)}!`), false);
  assert.equal(hasIncompleteAgentDeclaration(`@codex:1:handoff:@claude\tA${"ZZ".repeat(12_000)}!`), false);
  assert.equal(hasIncompleteAgentDeclaration(`@model:"${'""'.repeat(10_000)}`), true);
  assert.equal(hasIncompleteAgentDeclaration(`@unknown:"${'""'.repeat(10_000)}"`), false);
  const advElapsedMs = performance.now() - advStart;
  assert.ok(advElapsedMs < 500, `expected linear-time incomplete declaration checks, took ${advElapsedMs.toFixed(1)}ms`);

  // Adversarial payload for #138 (restore stopped collaborator comment) must stay O(n).
  const restoreStart = performance.now();
  const restored = rewriteBirthplaceSummonExpression(
    `\`\`\`collaborators\n  # stopped @antigravity:6  model:opus\n\`\`\``,
    { agentName: "antigravity", ordinal: 6, mode: { kind: "restore" } },
  );
  assert.equal(restored, "```collaborators\n  @antigravity:6  model:opus\n```");
  const advRestore = rewriteBirthplaceSummonExpression(
    `\`\`\`collaborators\n#stopped\t@!${"!".repeat(25_000)}\r\n\`\`\``,
    { agentName: "antigravity", ordinal: 6, mode: { kind: "restore" } },
  );
  assert.equal(advRestore, null);
  const restoreElapsedMs = performance.now() - restoreStart;
  assert.ok(restoreElapsedMs < 500, `expected linear-time restore parsing, took ${restoreElapsedMs.toFixed(1)}ms`);
});
