import assert from "node:assert/strict";
import test from "node:test";
import {
  inferSelectedValuesFromAnswer,
  mergeCommandResult,
  parseNornCardPresentation,
  parseNornFormAnswers,
  parseNornRequestCardMetadata,
  parseNornRequestOptionShorthand,
  parseNornRequestResolution,
  serializeNornCardPresentation,
} from "../dist/index.js";

test("parseNornRequestOptionShorthand parses rich natural-language options with recommendation and description", () => {
  assert.deepEqual(
    parseNornRequestOptionShorthand("[推荐] 保留未选项淡化对比 :: 3项以内直接展开"),
    { value: "保留未选项淡化对比", label: "保留未选项淡化对比", description: "3项以内直接展开", recommended: true },
  );
  assert.deepEqual(
    parseNornRequestOptionShorthand("KeepOpen=保留未选项 :: 适合文档对照 (Recommended)"),
    { value: "KeepOpen", label: "保留未选项", description: "适合文档对照", recommended: true },
  );
  assert.deepEqual(
    parseNornRequestOptionShorthand("High(say why)"),
    { value: "High(say why)", label: "High(say why)", takesWords: true },
  );
});

test("serializeNornCardPresentation and parseNornCardPresentation round-trip cleanly as Norn comments", () => {
  const presentation = {
    header: "展开度",
    selectionMode: "multiple",
    allowOther: true,
    richOptions: [
      { value: "A", label: "方案 A", description: "保留未选项淡化", recommended: true, preview: "```md\n- [x] A\n```" },
      { value: "B", label: "方案 B", description: "折叠成单行" },
    ],
  };
  const comment = serializeNornCardPresentation(presentation);
  assert.ok(comment?.startsWith("// @xmatrix-card "));
  const source = `${comment}\nask(@Daniel, "怎么展示？")->wait`;
  assert.deepEqual(parseNornCardPresentation(source), presentation);
});

test("parseNornRequestCardMetadata supports symmetric human and agent holders", () => {
  const agentCard = parseNornRequestCardMetadata({
    nornRequest: {
      ref: "rabcdefgh23",
      verb: "choose",
      holder: "@claude:2",
      holderKind: "agent",
      holderUserId: null,
      holderInstanceId: "chan:2",
      text: "选哪个方案？",
      about: null,
      context: null,
      options: ["A", "B"],
      by: null,
      asker: "Daniel",
      otherwise: null,
      delegatedBy: null,
      header: "架构拍板",
      selectionMode: "single",
      richOptions: [
        { value: "A", label: "统一账本", recommended: true },
        { value: "B", label: "分轨处理" },
      ],
    },
  });
  assert.equal(agentCard?.holderKind, "agent");
  assert.equal(agentCard?.holderUserId, null);
  assert.equal(agentCard?.holderInstanceId, "chan:2");
  assert.equal(agentCard?.header, "架构拍板");
  assert.equal(agentCard?.richOptions?.length, 2);
});

test("mergeCommandResult preserves structured nornResolution on CommandResultNote", () => {
  const resolution = {
    status: "answered",
    actorKind: "agent",
    actorLabel: "@claude:2",
    actorId: "chan:2",
    selectedValues: ["A"],
    text: "A",
    delegatedBy: "@Daniel",
    answerMessageId: "norn-answer:r1:0",
  };
  assert.deepEqual(parseNornRequestResolution(resolution), resolution);
  const merged = mergeCommandResult(undefined, "cmd:m1:norn-request", {
    note: { text: "@claude:2 answered: A", at: "2026-12-04T08:00:00Z", nornResolution: resolution },
  });
  assert.deepEqual(merged.notes?.[0]?.nornResolution, resolution);
});

test("inferSelectedValuesFromAnswer matches single, parameterized, and multi-select values", () => {
  const options = [
    { value: "A", label: "方案 A" },
    { value: "B", label: "方案 B" },
    { value: "High(say why)", label: "High(say why)", takesWords: true },
  ];
  assert.deepEqual(inferSelectedValuesFromAnswer("方案 A", options, "single"), ["A"]);
  assert.deepEqual(inferSelectedValuesFromAnswer('High("risky")', options, "single"), ["High(say why)"]);
  assert.deepEqual(inferSelectedValuesFromAnswer("方案 A, 方案 B", options, "multiple"), ["A", "B"]);
});

test("parseNornRequestCardMetadata and parseNornRequestResolution support multi-question harness forms and revisions", () => {
  const formCard = parseNornRequestCardMetadata({
    nornRequest: {
      ref: "rform123456",
      verb: "ask",
      holder: "@Daniel",
      holderKind: "person",
      holderUserId: "u-daniel",
      text: "确认发布方案",
      about: "Claude Code",
      context: null,
      options: [],
      by: null,
      asker: "@claude:2",
      otherwise: null,
      delegatedBy: null,
      questions: [
        {
          id: "q1",
          header: "环境",
          label: "发到哪个环境？",
          selectionMode: "single",
          allowOther: false,
          options: [{ value: "beta", label: "Beta", recommended: true }, { value: "prod", label: "Prod" }],
        },
        {
          id: "q2",
          header: "组件",
          label: "包含哪些组件？",
          selectionMode: "multiple",
          allowOther: true,
          options: [{ value: "hub", label: "Hub" }, { value: "web", label: "Web" }],
        },
      ],
      harnessBridge: { requestKey: "hq-1", harness: "claude", source: "ask_user_question" },
    },
  });
  assert.equal(formCard?.questions?.length, 2);
  assert.deepEqual(formCard?.harnessBridge, { requestKey: "hq-1", harness: "claude", source: "ask_user_question" });

  const revisedResolution = parseNornRequestResolution({
    status: "answered",
    actorKind: "person",
    actorLabel: "Daniel",
    selectedValues: ["prod"],
    text: "Prod",
    revised: true,
    previousText: "Beta",
    formAnswers: { q1: ["prod"], q2: ["hub", "web"] },
  });
  assert.equal(revisedResolution?.revised, true);
  assert.equal(revisedResolution?.previousText, "Beta");
  assert.deepEqual(revisedResolution?.formAnswers, { q1: ["prod"], q2: ["hub", "web"] });
  assert.deepEqual(parseNornFormAnswers("环境: prod\n组件: hub, web", formCard.questions), { q1: ["prod"], q2: ["hub", "web"] });
});

test("norn request card parsers handle badge/delimiter variants and stay O(n) on adversarial tab runs", () => {
  assert.deepEqual(
    parseNornRequestOptionShorthand("KeepOpen=保留未选项 (推荐) :: 适合对比"),
    { value: "KeepOpen", label: "保留未选项", description: "适合对比", recommended: true },
  );
  assert.deepEqual(
    parseNornRequestOptionShorthand("方案 A [RECOMMENDED]"),
    { value: "方案 A", label: "方案 A", recommended: true },
  );

  const singleMultiQ = [{
    id: "q1",
    label: "组件",
    selectionMode: "multiple",
    allowOther: true,
    options: [{ value: "hub", label: "Hub" }, { value: "web", label: "Web" }],
  }];
  assert.deepEqual(parseNornFormAnswers("hub； web\ncli，desktop", singleMultiQ), {
    q1: ["hub", "web", "cli", "desktop"],
  });

  const options = [
    { value: "A", label: "方案 A" },
    { value: "B", label: "方案 B" },
    { value: "C", label: "方案 C" },
  ];
  assert.deepEqual(inferSelectedValuesFromAnswer("方案 A、方案 B；方案 C", options, "multiple"), ["A", "B", "C"]);

  // Adversarial polynomial-ReDoS payloads (#129-#133) with 25k tabs must complete linearly.
  const tabs = "\t".repeat(25_000);
  const start = performance.now();
  assert.deepEqual(parseNornRequestOptionShorthand(`OptionA${tabs}x`), {
    value: `OptionA${tabs}x`.slice(0, 200),
    label: `OptionA${tabs}x`.slice(0, 200),
  });
  assert.deepEqual(parseNornRequestOptionShorthand(`Val=Label${tabs}x`), {
    value: "Val",
    label: `Label${tabs}x`.slice(0, 200),
  });
  assert.deepEqual(parseNornFormAnswers(`hub${tabs}x`, singleMultiQ), { q1: [`hub${tabs}x`] });
  assert.deepEqual(
    parseNornFormAnswers(`q1: hub${tabs}x`, [
      ...singleMultiQ,
      { id: "q2", label: "环境", selectionMode: "single", allowOther: false, options: [] },
    ]),
    { q1: [`hub${tabs}x`] },
  );
  assert.deepEqual(inferSelectedValuesFromAnswer(`方案 A${tabs}x`, options, "multiple"), []);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 500, `expected linear-time norn card parsing, took ${elapsedMs.toFixed(1)}ms`);
});
