import assert from "node:assert/strict";
import test from "node:test";
import { hasRetiredAgentLaunchMention, parseAutoLaunchMentions, formatAutoLaunchMention } from "../dist/agent-auto-mention.js";
import {
  addressesInstance,
  deriveHarnessInvocationSelections,
  parseMessageInteraction,
  diffBirthplaceSummonDelta,
  digestCanonicalCloneCborV1,
  parseBoundCollaboratorDeclarations,
  selectionLaunchConditions,
  summonMentions,
} from "../dist/index.js";

test("direct runtime addresses share launch conditions and reject conflicting runtimes", () => {
  for (const name of ["codex", "claude", "claude_code"]) {
    const [mention] = parseAutoLaunchMentions(`@${name} repo:owner/repo effort:high task`);
    assert.equal(mention.tags.harness, name === "claude_code" ? "claude" : name);
    assert.equal(mention.tags.repo, "owner/repo");
    assert.equal(Object.hasOwn(mention.tags, "oneshot"), false);
    assert.equal(mention.error, undefined);
  }
  assert.ok(parseAutoLaunchMentions("@codex harness:claude repo:owner/repo")[0].error);
  for (const body of ["@codex:1 task", "@claude:new:owner/repo", "`@codex repo:owner/repo`",
    "> @claude repo:owner/repo", "```\n@codex\n```", "@xMatrix task", "@unknown task"]) {
    assert.deepEqual(parseAutoLaunchMentions(body), [], body);
  }
  assert.equal(formatAutoLaunchMention({ harness: "claude_code", repo: "owner/repo" }, true),
    "@claude repo:owner/repo");
});

test("Auto tags round trip with paths, quotes, Unicode and arbitrary parameter order", () => {
  for (const pwd of ['/Users/me/My Projects', 'C:\\work\\你好', '/srv/a]b', '/srv/"quoted"']) {
    const tags = { pwd, model: "model", effort: "high", machine: "machine" };
    const text = formatAutoLaunchMention(tags);
    assert.deepEqual(parseAutoLaunchMentions(`${text} task`)[0].tags, tags);
  }
  assert.deepEqual(parseAutoLaunchMentions("@auto effort:high repo:owner/repo task")[0].tags,
    { repo: "owner/repo", effort: "high" });
  assert.deepEqual(parseAutoLaunchMentions("@auto do it")[0].tags, {});
  assert.equal(parseAutoLaunchMentions("😀 ＠auto task")[0].start, 3);
});

test("machine completion spells the scoped UUID once and preserves its exact identity", () => {
  const id = "machine:c04a3f1d-a863-477d-b169-5a089ed17971";
  const short = "c04a3f1d-a863-477d-b169-5a089ed17971";
  assert.equal(formatAutoLaunchMention({ machine: id }), `@auto machine:${short}`);
  assert.equal(parseAutoLaunchMentions(`@auto machine:${short} task`)[0].tags.machine, id);
  assert.equal(parseAutoLaunchMentions(`@auto machine:${id} task`)[0].tags.machine, id,
    "previously sent long form stays valid");
  assert.equal(formatAutoLaunchMention({ machine: "machine:custom" }), "@auto machine:machine:custom",
    "non-UUID machine identities keep their established spelling");
  assert.equal(formatAutoLaunchMention({ machine: "build01" }), "@auto machine:build01");
  assert.equal(parseAutoLaunchMentions("@auto machine:build01 Hi")[0].tags.machine, "build01");
  assert.equal(formatAutoLaunchMention({ machine: "Registered Mac" }), '@auto machine:"Registered Mac"');
});

test("invalid parameters never become an unconstrained launch", () => {
  for (const text of ["@auto repo:owner/repo pwd:/srv", "@auto model:a model:b",
    '@auto model:"" x', "@auto pwd:relative", "@auto oneshot:other"]) {
    assert.ok(parseAutoLaunchMentions(text)[0]?.error, text);
  }
  assert.equal(parseAutoLaunchMentions("@auto repo:https://user:secret@example.test/owner/repo")
    .some(mention => !mention.error), false);
});

test("quoted examples, code, links and other identities cannot invoke Auto", () => {
  for (const text of ["`@auto task`", "> @auto task", "```\n@auto task\n```", "mail@auto task",
    "[@auto task](https://example.test)", "@automatic task", "@xMatrix task", "@auto:2 task"]) {
    assert.deepEqual(parseAutoLaunchMentions(text), [], text);
  }
});

test("conditions are key:value words in the grammar the rest of @ uses", () => {
  const [mention] = parseAutoLaunchMentions("@auto repo:LambdaLabsHQ/xmatrix harness:codex read the README");
  assert.equal(mention.error, undefined);
  assert.deepEqual(mention.tags, { repo: "LambdaLabsHQ/xmatrix", harness: "codex" });
  // The mention ends at the last condition; the task is everything after it.
  assert.equal(mention.text, "@auto repo:LambdaLabsHQ/xmatrix harness:codex");
  assert.equal(formatAutoLaunchMention(mention.tags), mention.text);
});

test("a value carrying whitespace is quoted with doubled quotes", () => {
  const [mention] = parseAutoLaunchMentions('@auto pwd:"/Users/me/my ""work""" do it');
  assert.equal(mention.error, undefined);
  assert.equal(mention.tags.pwd, '/Users/me/my "work"');
  assert.equal(formatAutoLaunchMention(mention.tags), '@auto pwd:"/Users/me/my ""work"""');
});

test("an unknown key is task text, and a bad known field still fails closed", () => {
  const [prose] = parseAutoLaunchMentions("@auto TODO: read the README");
  assert.equal(prose.error, undefined);
  assert.deepEqual(prose.tags, {});
  assert.equal(prose.text, "@auto");
  for (const body of ["@auto oneshot:weekly x", "@auto repo:a/b repo:c/d x", "@auto repo:a/b pwd:/tmp x"]) {
    assert.ok(parseAutoLaunchMentions(body)[0].error, `expected ${body} to fail closed`);
  }
});

test("each condition reports where it sits, so a reader marks up the author's text", () => {
  const body = "@auto repo:LambdaLabsHQ/xmatrix effort:high go";
  const [mention] = parseAutoLaunchMentions(body);
  assert.deepEqual(mention.conditions.map(item => item.field), ["repo", "effort"]);
  for (const condition of mention.conditions) {
    assert.equal(body.slice(condition.start, condition.valueStart), `${condition.field}:`);
    assert.equal(body.slice(condition.valueStart, condition.end), mention.tags[condition.field]);
  }
});

test("every horizontal space keeps the next field a condition", () => {
  // A narrower space list dropped `effort` out of the mention, so the reader
  // drew it as prose while `repo` stayed highlighted.
  for (const space of [" ", "\t", "\u00A0", "\u3000"]) {
    const body = `@auto repo:LambdaLabsHQ/xmatrix${space}effort:high go`;
    const [mention] = parseAutoLaunchMentions(body);
    assert.equal(mention.error, undefined, space);
    assert.deepEqual(mention.conditions.map(item => item.field), ["repo", "effort"]);
  }
  const nextLine = parseAutoLaunchMentions("@auto repo:LambdaLabsHQ/xmatrix\neffort:high go")[0];
  assert.deepEqual(nextLine.conditions.map(item => item.field), ["repo"]);
  assert.equal(nextLine.text, "@auto repo:LambdaLabsHQ/xmatrix");
});

test("the bracket block that shipped is not a mention at all", () => {
  // It is gone rather than tolerated: a body carrying it reads as the prose it
  // looks like and starts nothing, so there is one grammar to know.
  for (const body of ['@auto[repo="LambdaLabsHQ/xmatrix"] task', "@auto[model=a] task", "@auto[] task"]) {
    assert.deepEqual(parseAutoLaunchMentions(body), [], body);
  }
  assert.equal(formatAutoLaunchMention({ repo: "LambdaLabsHQ/xmatrix", harness: "codex" }),
    "@auto repo:LambdaLabsHQ/xmatrix harness:codex");
});

test("retired launch suffixes are detected for rejection but stay non-executable prose in literals", () => {
  for (const body of ["@grok:new:LambdaLabsHQ/xmatrix Hi", "@codex:once:/srv task",
    "＠codex:new! task", "@auto task @grok:new:owner/repo other"]) {
    assert.equal(hasRetiredAgentLaunchMention(body), true, body);
  }
  for (const body of ["`@grok:new:owner/repo`", "> @grok:new:owner/repo",
    "```\n@grok:new:owner/repo\n```", "@grok:3 task", "@grok:3:stop", "@auto repo:owner/repo go",
    "ordinary prose", "@google:create_doc:new Weekly notes", "@google:create_sheet:new Budget", "@GOOGLE:create_doc:new T"]) {
    assert.equal(hasRetiredAgentLaunchMention(body), false, body);
  }
});

test("launch:force is a launch condition with one value", async () => {
  const [forced] = parseAutoLaunchMentions("@claude repo:owner/repo launch:force fix the build");
  assert.equal(forced.error, undefined);
  assert.deepEqual(forced.tags, { harness: "claude", repo: "owner/repo", launch: "force" });
  const [invalid] = parseAutoLaunchMentions("@claude launch:now fix the build");
  assert.match(invalid.error, /Launch must be force/);
});


test("retired lifetime conditions fail closed without executing a different launch", () => {
  for (const body of ["@auto oneshot:on task", "@codex repo:o/r oneshot:off task", "@auto oneshot:maybe task"]) {
    assert.match(parseAutoLaunchMentions(body)[0].error, /lifecycle option was removed/);
  }
});

test("a condition can be a summon's first word: Auto narrowed by it", () => {
  const [mention] = parseAutoLaunchMentions("please @machine:Laptop effort:high fix the build");
  assert.equal(mention.text, "@machine:Laptop effort:high");
  assert.equal(mention.start, 7);
  assert.deepEqual(mention.tags, { machine: "Laptop", effort: "high" });
  assert.deepEqual(mention.conditions.map(item => [item.field, item.start]), [["machine", 8], ["effort", 23]]);
  assert.equal(mention.error, undefined);
  assert.deepEqual(parseAutoLaunchMentions('＠pwd:"/Users/me/my work" go')[0].tags, { pwd: "/Users/me/my work" });
  assert.deepEqual(parseAutoLaunchMentions("@harness:codex go")[0].tags, { harness: "codex" });
  // Repeats still fail closed; a field with no value, an unknown key, code and quotes are prose.
  assert.ok(parseAutoLaunchMentions("@machine:a machine:b go")[0].error);
  for (const body of ["@repo: go", "@colour:red go", "`@machine:Laptop`", "> @machine:Laptop", "mail@machine:Laptop"]) {
    assert.deepEqual(parseAutoLaunchMentions(body), [], body);
  }
  const both = parseAutoLaunchMentions("@codex repo:a/b then @model:m");
  assert.deepEqual(both.map(item => item.text), ["@codex repo:a/b", "@model:m"]);
});

test("canonical unparenthesized @agent k:v syntax supports repo, model, effort, goal, and param.*", () => {
  const [summon] = parseAutoLaunchMentions('请 @claude repo:LambdaLabsHQ/xmatrix model:opus effort:high goal:"修 bug" param.fast:on 看一下');
  assert.equal(summon.error, undefined);
  assert.equal(summon.text, '@claude repo:LambdaLabsHQ/xmatrix model:opus effort:high goal:"修 bug" param.fast:on');
  assert.deepEqual(summon.tags, {
    harness: "claude",
    repo: "LambdaLabsHQ/xmatrix",
    model: "opus",
    effort: "high",
    goal: "修 bug",
    parameters: '{"fast":"on"}',
  });

  // Natural parenthetical prose after @agent stays ordinary prose.
  const [proseParen] = parseAutoLaunchMentions("@claude(看这里) 请检查");
  assert.equal(proseParen.error, undefined);
  assert.equal(proseParen.text, "@claude");
  assert.deepEqual(proseParen.tags, { harness: "claude" });
});

test("unified Markdown emphasis, Unicode brackets/punctuation, and spaceless scripts", () => {
  const boldAndCjk = parseAutoLaunchMentions("**@cursor**、（@grok）请同步看下");
  assert.deepEqual(
    boldAndCjk.map((m) => ({ text: m.text, harness: m.tags.harness })),
    [
      { text: "@cursor", harness: "cursor" },
      { text: "@grok", harness: "grok" },
    ],
  );

  // Emphasis and brackets with launch conditions stop before closing delimiters.
  for (const body of [
    "**@cursor model:gpt-5.4**",
    "（@cursor model:gpt-5.4）",
    "_@cursor model:gpt-5.4_",
    "@cursor model:gpt-5.4，请看",
  ]) {
    const [m] = parseAutoLaunchMentions(body);
    assert.ok(m, body);
    assert.equal(m.error, undefined, body);
    assert.equal(m.text, "@cursor model:gpt-5.4", body);
    assert.deepEqual(m.tags, { harness: "cursor", model: "gpt-5.4" }, body);
  }

  // Condition-first summons inside bold/brackets.
  for (const body of ["**@machine:Laptop effort:high**", "（@machine:Laptop effort:high）"]) {
    const [m] = parseAutoLaunchMentions(body);
    assert.ok(m, body);
    assert.equal(m.error, undefined, body);
    assert.deepEqual(m.tags, { machine: "Laptop", effort: "high" }, body);
  }

  // Spaceless scripts (Han, Japanese, Thai) and Unicode quotes/brackets open and close mentions.
  for (const [body, harness] of [
    ["请@claude看下", "claude"],
    ["確認@claudeお願い", "claude"],
    ["ให้@claudeดู", "claude"],
    ["«@claude»", "claude"],
    ["【P0】@cursor 负责前端", "cursor"],
    ["*@claude*", "claude"],
    ["_@claude_", "claude"],
    ["***@claude***", "claude"],
    ["**_@claude_**", "claude"],
    ["**@claude?**", "claude"],
    ["（@claude?）", "claude"],
  ]) {
    const [m] = parseAutoLaunchMentions(body);
    assert.ok(m, `expected summon in ${body}`);
    assert.equal(m.tags.harness, harness, body);
    if (body.includes("?")) assert.equal(m.tags.reuse, "idle", body);
  }

  // Counterexamples that must NEVER summon:
  // - fullwidth question mark (even outside closing emphasis)
  // - internationalized emails (RFC 6531) and domain/path continuations
  // - space-delimited scripts immediately preceding `@`
  // - unbalanced/literal `*`/`_` that do not form AST emphasis/strong nodes
  // - handoff tails and retired `@auto[…]`
  for (const body of [
    "要不要叫 @claude？",
    "**@claude**？",
    "_@claude_？",
    "**@cursor model:gpt-5.4**？",
    "用户@claude.com",
    "**@claude**.com",
    "**@claude**/pkg",
    "@cursor/pkg",
    "müller@claude",
    "иван@claude",
    "철수@claude",
    "foo_@claude_",
    "foo**@claude**",
    "2*@claude",
    " *@claude",
    " _@claude",
    "@claude*",
    "@claude_",
    "**@claude*",
    "\\*@claude\\*",
    "@codex:1:handoff:@claude",
    "@auto[model=a]",
  ]) {
    assert.deepEqual(parseAutoLaunchMentions(body), [], `must not summon: ${body}`);
  }
});

test("summonMentions and deriveHarnessInvocationSelections ignore @ mentions inside quoted condition values", async () => {
  const goalBody = '@auto goal:"先请 @codex 看看"';
  assert.deepEqual(summonMentions(goalBody), [
    { start: 0, end: goalBody.length, text: goalBody },
  ]);
  const goalDerived = deriveHarnessInvocationSelections({
    spaceId: "space-1",
    body: goalBody,
    bodyHash: await digestCanonicalCloneCborV1(goalBody),
    revision: 1,
  });
  assert.equal(goalDerived.selections.length, 1);
  assert.equal(goalDerived.selections[0].text, "@auto");
  assert.deepEqual(goalDerived.selections[0].target, { kind: "auto" });

  const machineBody = '@machine:"请 @claude 查看"';
  assert.deepEqual(summonMentions(machineBody), [
    { start: 0, end: machineBody.length, text: machineBody },
  ]);
  const machineDerived = deriveHarnessInvocationSelections({
    spaceId: "space-1",
    body: machineBody,
    bodyHash: await digestCanonicalCloneCborV1(machineBody),
    revision: 1,
  });
  assert.equal(machineDerived.selections.length, 1);
  assert.equal(machineDerived.selections[0].text, machineBody);
  assert.deepEqual(machineDerived.selections[0].target, { kind: "auto" });
});

test("parseBoundCollaboratorDeclarations honors unified emphasis, CJK brackets, and question-mark boundaries", () => {
  for (const body of [
    "**@codex:7 machine:Laptop**",
    "（@codex:7 machine:Laptop）",
    "_@codex:7 machine:Laptop_",
    "请@codex:7 machine:Laptop，看下",
  ]) {
    const [decl] = parseBoundCollaboratorDeclarations(body);
    assert.ok(decl, `expected bound declaration in ${body}`);
    assert.equal(decl.agent, "codex", body);
    assert.equal(decl.ordinal, 7, body);
    assert.equal(decl.parsed.error, undefined, body);
    assert.deepEqual(decl.parsed.tags, { machine: "Laptop" }, body);
  }

  for (const body of [
    "**@codex:7**？",
    "**@codex:7 machine:Laptop**？",
    "foo_@codex:7_",
    "@codex:7*",
    "用户@codex:7.com",
  ]) {
    assert.deepEqual(parseBoundCollaboratorDeclarations(body), [], `must ignore: ${body}`);
  }
});

test("quoted conditions stay opaque even when their outer invocation is declined", () => {
  for (const body of ['@codex goal:"先请 @claude 看看"？', '**@machine:"请 @claude 查看"**？']) {
    assert.deepEqual(summonMentions(body), [], body);
    assert.deepEqual(deriveHarnessInvocationSelections({
      spaceId: "space-1", body, bodyHash: "0".repeat(64), revision: 1,
    }).selections, [], body);
  }
});

test("condition delimiters round trip for generated fields and harness parameters", () => {
  for (const value of ["工作（主）", "Mac,Book", "a;b", "x*y", "«local»", "O'Brien", "host[2]"]) {
    const tags = { machine: value, parameters: JSON.stringify({ profile: value }) };
    const body = formatAutoLaunchMention(tags);
    assert.deepEqual(parseAutoLaunchMentions(body).map(m => m.tags), [tags], body);
  }
});

test("derived launch conditions stop at the same delimiters as the written invocation", () => {
  for (const body of ["_@claude model:opus_", "«@claude model:opus»", "「@model:opus」",
    "@claude model:opus,@grok", "@claude model:opus;@grok"]) {
    const selections = deriveHarnessInvocationSelections({
      spaceId: "space-1", body, bodyHash: "0".repeat(64), revision: 1,
    }).selections;
    assert.equal(selections.length, body.includes("@grok") ? 2 : 1, body);
    assert.equal(selectionLaunchConditions(body, selections[0]).tags.model, "opus", body);
    assert.equal(parseAutoLaunchMentions(body)[0].tags.model, "opus", body);
  }
});

test("formatting a bound address preserves the running collaborator", () => {
  const instances = [{ instanceId: "ch:7", agent: "codex", ordinal: 7, machine: "Laptop" }];
  const before = "@codex:7 machine:Laptop";
  for (const after of ["**" + before + "**", "（" + before + "）", "请" + before + "，继续"]) {
    assert.deepEqual(diffBirthplaceSummonDelta(before, after, instances).actions, [], after);
  }
  assert.equal(parseBoundCollaboratorDeclarations("Ask @codex:7.")[0].ordinal, 7);
  assert.deepEqual(parseBoundCollaboratorDeclarations("@codex:7.dev"), []);
});

test("emphasis removes only Markdown delimiters from condition values", () => {
  assert.deepEqual(parseAutoLaunchMentions("_@codex model:local__"), []);
  assert.equal(parseAutoLaunchMentions("__@codex model:local_v2__")[0].tags.model, "local_v2");
  assert.equal(parseAutoLaunchMentions("_@machine:main_")[0].tags.machine, "main");
});

test("quoted values cannot address or reconfigure an existing instance", () => {
  const target = { names: ["claude"], ordinal: 7 };
  for (const body of [
    '@auto goal:"请 @claude:7 看看"',
    '@codex goal:"请 @claude:7 machine:Other 看看"？',
    '@machine:"请 @claude:7 查看"',
    '@codex:1 goal:"请 @claude:7 看看"',
  ]) {
    assert.equal(addressesInstance(body, target), false, body);
    assert.equal(parseBoundCollaboratorDeclarations(body).some(d => d.agent === "claude"), false, body);
    assert.equal(addressesInstance(body + "，@claude:7", target), true, body);
  }
  assert.equal(parseMessageInteraction('@codex goal:"示例 @claude:7:reborn"').refused, undefined);
  assert.equal(addressesInstance('“@claude:7”', target), true);
});
