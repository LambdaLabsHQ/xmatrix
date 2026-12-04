const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  applyComposerLaunchToSend,
  canHandOverExplicitPreview,
  composerLaunchOptions,
  effectivePreviewTags,
  reconcileComposerOverrides,
  resolveComposerLaunchIntent,
} = require("./composer-launch-preview.ts");

function registration(overrides = {}) {
  return {
    key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine:m1", harness: "claude" },
    machineName: "MacBook",
    state: "enabled",
    routingReady: true,
    models: [],
    nativeModels: true,
    parameterModel: "claude-opus-4-6",
    modelCatalog: [
      {
        model: "claude-opus-4-6",
        description: "Flagship",
        isDefault: true,
        efforts: [{ value: "medium", description: "Balanced" }, { value: "high", description: "Deep" }],
      },
      {
        model: "claude-sonnet-4-6",
        description: "Fast",
        efforts: [{ value: "low", description: "Quick" }, { value: "medium", description: "Balanced" }],
      },
    ],
    live: { machine: { online: true } },
    ...overrides,
  };
}

test("resolveComposerLaunchIntent activates on new conversation drafts and explicit summons only", () => {
  const newConv = resolveComposerLaunchIntent({
    draft: "Fix the OAuth redirect loop",
    startsConversation: true,
  });
  assert.equal(newConv?.mode, "new-conversation");
  assert.equal(newConv?.askToStart, true);

  // Ordinary follow-up in an existing channel without a summon stays quiet.
  assert.equal(resolveComposerLaunchIntent({
    draft: "Looks good, please merge",
    startsConversation: false,
    hasChannelHistory: true,
  }), null);

  // Slash commands and incomplete @ typing do not trigger preview.
  assert.equal(resolveComposerLaunchIntent({ draft: "/model opus", startsConversation: true }), null);
  assert.equal(resolveComposerLaunchIntent({ draft: "@cl", startsConversation: true }), null);
  assert.equal(resolveComposerLaunchIntent({ draft: "@claude", startsConversation: false }), null);

  // Explicit @auto or @claude summon triggers immediately once completed with a trailing space.
  const immediateAuto = resolveComposerLaunchIntent({ draft: "@auto ", startsConversation: false });
  assert.equal(immediateAuto?.mode, "explicit-summon");
  assert.equal(immediateAuto?.summonSpan?.text, "@auto");
  const immediateClaude = resolveComposerLaunchIntent({ draft: "@claude ", startsConversation: false });
  assert.equal(immediateClaude?.mode, "explicit-summon");
  assert.deepEqual(immediateClaude?.writtenTags, { harness: "claude" });

  // Explicit @auto or @claude summon also triggers in any channel with prose.
  const explicit = resolveComposerLaunchIntent({
    draft: "@auto fix the flaky test",
    startsConversation: false,
    hasChannelHistory: true,
  });
  assert.equal(explicit?.mode, "explicit-summon");
  assert.equal(explicit?.askToStart, false);
  assert.deepEqual(explicit?.writtenTags, {});
  assert.equal(explicit?.summonSpan?.text, "@auto");

  const direct = resolveComposerLaunchIntent({
    draft: "@claude effort:high inspect logs",
    startsConversation: false,
  });
  assert.equal(direct?.mode, "explicit-summon");
  assert.deepEqual(direct?.writtenTags, { harness: "claude", effort: "high" });

  // Prose BEFORE a trailing bare summon in a new channel activates explicit-summon even without trailing space.
  const trailingAfterProse = resolveComposerLaunchIntent({
    draft: "粘贴图片/视频到新频道，会经历图片/视频暂时消失的情况\n\n@antigravity",
    startsConversation: true,
    hasChannelHistory: false,
  });
  assert.equal(trailingAfterProse?.mode, "explicit-summon");
  assert.deepEqual(trailingAfterProse?.writtenTags, { harness: "antigravity" });
  assert.equal(trailingAfterProse?.summonSpan?.text, "@antigravity");
});

test("reconcileComposerOverrides drops incompatible downstream pins when switching harness or model", () => {
  const regs = [
    registration(),
    registration({
      key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine:m2", harness: "codex" },
      machineName: "LinuxBox",
      models: ["gpt-5.4"],
      nativeModels: false,
      modelCatalog: [{ model: "gpt-5.4", description: "Codex", efforts: [{ value: "xhigh", description: "Max" }] }],
    }),
  ];
  const initial = { harness: "claude", machine: "MacBook", model: "claude-opus-4-6", effort: "high" };
  const switched = reconcileComposerOverrides(initial, { harness: "codex" }, regs);
  assert.deepEqual(switched, { harness: "codex" });

  // Switching model within claude drops effort not supported by the new model.
  const modelSwitched = reconcileComposerOverrides(initial, { model: "claude-sonnet-4-6" }, regs);
  assert.deepEqual(modelSwitched, { harness: "claude", machine: "MacBook", model: "claude-sonnet-4-6" });

  // Disabling clears pins; picking a harness re-enables.
  const disabled = reconcileComposerOverrides(initial, { disabled: true }, regs);
  assert.deepEqual(disabled, { disabled: true });
  assert.deepEqual(reconcileComposerOverrides(disabled, { harness: "codex" }, regs), { harness: "codex" });
});

test("applyComposerLaunchToSend materializes canonical summon for instant launch or declines cleanly", () => {
  const regs = [registration()];
  const newConv = resolveComposerLaunchIntent({ draft: "Fix the OAuth redirect loop", startsConversation: true });
  const summonPreview = (selection) => ({
    spaceId: "space-1",
    decision: "summon",
    selection: { harness: "claude", machineId: "machine:m1", machineName: "MacBook", source: "jev", ...selection },
  });

  // Jev selected claude + defaultModel on MacBook -> prepends canonical summon including writable native defaultModel.
  const fromJev = applyComposerLaunchToSend({
    body: "Fix the OAuth redirect loop",
    intent: newConv,
    preview: summonPreview({ defaultModel: "claude-opus-4-6", useRuntimeDefaultModel: true, effort: "high" }),
    overrides: {},
    registrations: regs,
  });
  assert.equal(fromJev.launch, true);
  assert.equal(fromJev.rewritten, true);
  assert.equal(fromJev.body, "@claude machine:MacBook model:claude-opus-4-6 effort:high Fix the OAuth redirect loop");

  // Author edits effort to medium -> author override wins.
  const edited = applyComposerLaunchToSend({
    body: "Fix the OAuth redirect loop",
    intent: newConv,
    preview: summonPreview({ model: "claude-opus-4-6", effort: "high" }),
    overrides: { effort: "medium" },
    registrations: regs,
  });
  assert.equal(edited.body, "@claude machine:MacBook model:claude-opus-4-6 effort:medium Fix the OAuth redirect loop");

  // Author clicks "Don't start" -> keeps plain text and sends launch: false.
  const declined = applyComposerLaunchToSend({
    body: "Just checking in",
    intent: newConv,
    preview: null,
    overrides: { disabled: true },
    registrations: regs,
  });
  assert.deepEqual(declined, { body: "Just checking in", launch: false, rewritten: false });

  // Jev read as conversation with no manual pin -> launch: false, no summon prepended.
  const conversation = applyComposerLaunchToSend({
    body: "Thanks everyone!",
    intent: newConv,
    preview: { spaceId: "space-1", decision: "conversation" },
    overrides: {},
    registrations: regs,
  });
  assert.deepEqual(conversation, { body: "Thanks everyone!", launch: false, rewritten: false });

  // Fast send before preview returns -> falls back cleanly with launch: true.
  const fastSend = applyComposerLaunchToSend({
    body: "Quick question",
    intent: newConv,
    preview: null,
    overrides: {},
    registrations: regs,
  });
  assert.deepEqual(fastSend, { body: "Quick question", launch: true, rewritten: false });

  // Explicit @auto summon rewritten in place with Jev + author choices.
  const explicitIntent = resolveComposerLaunchIntent({ draft: "@auto fix login", startsConversation: false });
  const explicitApplied = applyComposerLaunchToSend({
    body: "@auto fix login",
    intent: explicitIntent,
    preview: {
      spaceId: "space-1",
      decision: "summon",
      selection: {
        harness: "claude",
        machineId: "machine:m1",
        machineName: "MacBook",
        model: "claude-sonnet-4-6",
        source: "jev",
      },
    },
    overrides: { effort: "low" },
    registrations: regs,
  });
  assert.equal(explicitApplied.rewritten, true);
  assert.equal(explicitApplied.body, "@claude machine:MacBook model:claude-sonnet-4-6 effort:low fix login");

  // Explicit @auto summon also carries preview-selected parameters so Hub does not re-run Jev.
  const explicitWithParams = applyComposerLaunchToSend({
    body: "@auto fix login",
    intent: explicitIntent,
    preview: summonPreview({ parameters: { thinking: "high" } }),
    overrides: {},
    registrations: regs,
  });
  assert.equal(explicitWithParams.rewritten, true);
  assert.equal(explicitWithParams.body, "@claude machine:MacBook param.thinking:high fix login");

  // Quoted reply shifts offsets in draftedBody relative to localDraft; summon still rewrites cleanly.
  const quotedIntent = resolveComposerLaunchIntent({ draft: "@claude fix login", startsConversation: false });
  const quotedApplied = applyComposerLaunchToSend({
    body: "> Prior message\n\n@claude fix login",
    intent: quotedIntent,
    preview: summonPreview({ model: "claude-sonnet-4-6" }),
    overrides: {},
    registrations: regs,
  });
  assert.equal(quotedApplied.rewritten, true);
  assert.equal(quotedApplied.body, "> Prior message\n\n@claude machine:MacBook model:claude-sonnet-4-6 fix login");

  // Explicit summon in-flight handover reuses matching harness or prose previews instead of aborting.
  const claudeTags = JSON.stringify({ harness: "claude" });
  assert.equal(canHandOverExplicitPreview({
    activeBody: "@claude ",
    activeTagsKey: claudeTags,
    body: "@claude check CI logs",
    tagsKey: claudeTags,
    hasFixedHarness: true,
  }), true);
  assert.equal(canHandOverExplicitPreview({
    activeBody: "@auto fix login",
    activeTagsKey: "{}",
    body: "@auto fix login redirect",
    tagsKey: "{}",
    hasFixedHarness: false,
  }), true);
  assert.equal(canHandOverExplicitPreview({
    activeBody: "@auto ",
    activeTagsKey: "{}",
    body: "@auto fix ios build",
    tagsKey: "{}",
    hasFixedHarness: false,
  }), false);
  assert.equal(canHandOverExplicitPreview({
    activeBody: "@claude check CI",
    activeTagsKey: claudeTags,
    body: "@claude machine:MacBook check CI",
    tagsKey: JSON.stringify({ harness: "claude", machine: "MacBook" }),
    hasFixedHarness: true,
  }), false);

  // Options derive strictly from authoritative registrations.
  const opts = composerLaunchOptions(regs, undefined, { harness: "claude" });
  assert.deepEqual(opts.harnesses.map(h => h.harness), ["claude"]);
  assert.deepEqual(opts.models.map(m => m.value), ["claude-opus-4-6", "claude-sonnet-4-6"]);
  assert.deepEqual(effectivePreviewTags({ harness: "claude" }, { effort: "high", model: "" }), { harness: "claude", effort: "high" });
});
