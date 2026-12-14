const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { SINGLE_HORIZONTAL_SPACE_END_RE, summonAtCompletion, findLaunchFieldCompletion, filterLaunchCandidates, autoLaunchCandidates, completeLaunchFragment, isSummonAlreadyLanded, launchFieldCandidates, summonConditionCandidates, summonStartCandidates, trailingSummonFields } = require("./auto-launch-completion.ts");

test("runtime picks are top-level addresses and their conditions continue at the caret", () => {
  assert.equal(completeLaunchFragment("@cod", { start: 0, tokenEnd: 4 }, { harness: "codex" }).value, "@codex ");
  const body = "@claude repo:";
  assert.equal(completeLaunchFragment(body, { start: 8, tokenEnd: body.length }, { repo: "owner/repo" }).value,
    "@claude repo:owner/repo ");
  assert.equal(summonAtCompletion("@claude ", 8).tags.harness, "claude");
});

/** Where the `@` word being completed starts, marked with `|` in the fixture. */
function at(marked) {
  const start = marked.indexOf("|");
  return { body: marked.slice(0, start) + marked.slice(start + 1), start };
}

test("a condition joins the summon it is typed onto", () => {
  const { body, start } = at("@auto repo:owner/app look at this @auto harness:codex |");
  const summon = summonAtCompletion(body, start);
  assert.equal(summon.text, "@auto harness:codex");
  assert.deepEqual(summon.tags, { harness: "codex" });
});

test("only whitespace may separate the summon from the word being completed", () => {
  // Once a word intervenes the author has moved on; the pick would otherwise
  // land on a summon they stopped writing sentences ago.
  const { body, start } = at("@auto repo:owner/app look at this |");
  assert.equal(summonAtCompletion(body, start), undefined);
  const glued = at("@auto repo:owner/app|");
  assert.equal(summonAtCompletion(glued.body, glued.start).text, "@auto repo:owner/app");
});

test("a summon later in the message wins over the first one", () => {
  const { body, start } = at("@auto repo:owner/app and @auto |");
  assert.equal(summonAtCompletion(body, start).text, "@auto");
});

test("a malformed summon takes nothing", () => {
  // Adding to a summon that already fails closed would hide the error behind a
  // condition the author cannot see was rejected.
  const { body, start } = at("@auto repo:a/b repo:c/d |");
  assert.equal(summonAtCompletion(body, start), undefined);
});

test("a message with no summon before the caret has no target", () => {
  const { body, start } = at("look at this |");
  assert.equal(summonAtCompletion(body, start), undefined);
});

test("an explicit pick changes only its active fragment", () => {
  for (const prefix of ['  prose @auto effort:high repo:"owner/app"  ', '@auto first\n@auto  ', 'before ']) {
    const body = prefix + '@model:te after  ';
    const result = completeLaunchFragment(body, { start: prefix.length, tokenEnd: prefix.length + 9 }, { model: "test-model" });
    assert.ok(result.value.startsWith(prefix));
    assert.ok(result.value.endsWith(' after  '));
  }
  const body = '@auto  @auto';
  assert.equal(completeLaunchFragment(body, { start: 7, tokenEnd: 12 }, {}).value, '@auto  @auto ');
});

const registrations = [{ key: { ownerUserId: "owner", machineId: "mac", harness: "codex" }, machineName: "Mac",
  models: ["test-model"], state: "enabled", routingReady: true,
  modelCatalog: [{ model: "test-model", efforts: [{ value: "high" }] }] }];
const targets = { repos: [{ value: "owner/project" }], workspaces: [
  { canonicalCwd: "/work/my project", ownerUserId: "owner", machineId: "mac", hostName: "Mac" }
] };

test("a directory names its Machine as the owner did, never by hostname", () => {
  const hosted = { repos: [], workspaces: [{ canonicalCwd: "/work/bot", ownerUserId: "owner", machineId: "mac", hostName: "cursor" }] };
  const named = [{ ...registrations[0], machineName: "Grok Bot Machine" }];
  const directory = autoLaunchCandidates(hosted, {}, named).find(candidate => candidate.launchTags.pwd === "/work/bot");
  assert.equal(directory.launchTags.machine, "Grok Bot Machine");
  assert.doesNotMatch(directory.name, /cursor/u);
  const unregistered = autoLaunchCandidates(hosted, {}, []).find(candidate => candidate.launchTags.pwd === "/work/bot");
  assert.equal(unregistered.launchTags.machine, "mac");
  assert.doesNotMatch(unregistered.name, /cursor/u);
});

test("new field syntax searches exact fields as well as ordinary @ text", () => {
  const choices = autoLaunchCandidates(targets, {}, registrations);
  for (const [query, field, value] of [
    ["repo:own", "repo", "owner/project"], ["pwd:\"/work/my", "pwd", "/work/my project"],
    ["machine:mac", "machine", "Mac"], ["harness:cod", "harness", "codex"],
    ["model:test", "model", "test-model"], ["effort:high", "effort", "high"],
  ]) {
    const matches = filterLaunchCandidates(choices, query);
    assert.ok(matches.some(candidate => candidate.launchTags[field] === value), query);
    assert.ok(matches.every(candidate => candidate.launchTags[field] !== undefined), query);
  }
  assert.deepEqual(filterLaunchCandidates(choices, "mode:persistent"), []);
});

test("a fresh @ omits auto when no Agent can take work, and brings it back when one can", () => {
  const none = autoLaunchCandidates(targets, {}, []);
  assert.equal(none.some(candidate => candidate.id === "launch:auto"), false);
  assert.equal(summonStartCandidates(none).some(candidate => candidate.name === "auto"), false);
  const disabled = autoLaunchCandidates(targets, {}, [{ ...registrations[0], state: "disabled" }]);
  assert.equal(disabled.some(candidate => candidate.id === "launch:auto"), false);
  const ready = summonStartCandidates(autoLaunchCandidates(targets, {}, registrations));
  assert.equal(ready[0].name, "auto");
});

test("a fresh @ offers only runtimes; conditions wait for the summon", () => {
  const start = summonStartCandidates(autoLaunchCandidates(targets, {}, registrations));
  assert.deepEqual(start.map(candidate => candidate.name), ["auto", "@codex"]);
  assert.ok(start.every(candidate => candidate.kind === "agent"));
  const continued = autoLaunchCandidates(targets, { harness: "codex" }, registrations);
  for (const field of ["repo", "pwd", "machine", "model", "effort"]) {
    assert.ok(continued.some(candidate => candidate.launchTags[field] !== undefined), field);
  }
});

test("a condition that is already set offers none of its field's options", () => {
  const twoRepos = { repos: [{ value: "owner/one" }, { value: "owner/two" }], workspaces: [] };
  assert.deepEqual(
    autoLaunchCandidates(twoRepos, {}).filter(candidate => candidate.launchTags.repo).map(candidate => candidate.launchTags.repo),
    ["owner/one", "owner/two"],
  );
  assert.deepEqual(
    autoLaunchCandidates(twoRepos, { repo: "owner/one" }).filter(candidate => candidate.launchTags.repo),
    [],
    "the set repo hides every repo option, not only the one chosen",
  );
  const twoDirectories = { repos: [], workspaces: [
    { canonicalCwd: "/work/a", machineId: "mac", hostName: "Mac" },
    { canonicalCwd: "/work/b", machineId: "mac", hostName: "Mac" },
  ] };
  assert.deepEqual(
    autoLaunchCandidates(twoDirectories, { pwd: "/work/a" })
      .filter(candidate => candidate.launchTags.pwd).map(candidate => candidate.launchTags.pwd),
    [],
    "the set directory hides every directory option",
  );
});

test("a repository and a directory exclude each other", () => {
  const both = { repos: [{ value: "owner/one" }], workspaces: [
    { canonicalCwd: "/work/a", machineId: "mac", hostName: "Mac" },
  ] };
  const where = candidates => candidates.filter(candidate => candidate.launchTags.repo || candidate.launchTags.pwd);
  assert.equal(where(autoLaunchCandidates(both, {})).length, 2);
  assert.deepEqual(where(autoLaunchCandidates(both, { repo: "owner/one" })), [], "a set repo offers no directory");
  assert.deepEqual(where(autoLaunchCandidates(both, { pwd: "/work/a" })), [], "a set directory offers no repo");
});

test("machine completion writes the host name, and an unnamed machine keeps its scoped ID", () => {
  const id = "machine:c04a3f1d-a863-477d-b169-5a089ed17971";
  const short = id.slice("machine:".length);
  const { parseAutoLaunchMentions } = require("@xmatrix/protocol");
  const draft = "@auto machine:";
  const named = autoLaunchCandidates(undefined, {}, [{ ...registrations[0], key: { machineId: id, harness: "codex" }, machineName: "Workstation" }])
    .find(candidate => candidate.launchTags.machine === "Workstation");
  const completed = completeLaunchFragment(draft, { start: 6, tokenEnd: draft.length }, named.launchTags);
  assert.equal(completed.value, "@auto machine:Workstation ");
  assert.equal(parseAutoLaunchMentions(completed.value)[0].tags.machine, "Workstation");
  const unnamed = autoLaunchCandidates(undefined, {}, [{ ...registrations[0], key: { machineId: id, harness: "codex" }, machineName: "" }])
    .find(candidate => candidate.launchTags.machine === id);
  const scoped = completeLaunchFragment(draft, { start: 6, tokenEnd: draft.length }, unnamed.launchTags);
  assert.equal(scoped.value, `@auto machine:${short} `);
  assert.equal(parseAutoLaunchMentions(scoped.value)[0].tags.machine, id);
});

test("plain fields complete only at the summon boundary, preserving quoted token spans", () => {
  for (const text of ["repo:", "model:tes", "effort:h", "rep"]) {
    assert.equal(findLaunchFieldCompletion("@auto " + text, text.length + 6).query, text);
    assert.equal(findLaunchFieldCompletion(text, text.length), null);
  }
  const body = '@auto pwd:"/work/my project" task';
  const cursor = body.indexOf("my") + 2;
  const active = findLaunchFieldCompletion(body, cursor);
  assert.equal(body.slice(active.start, active.tokenEnd), 'pwd:"/work/my project"');
  for (const text of ["Explain repo:", "@auto Explain repo:", "@codex:new:repo", "mode:once"]) {
    assert.equal(findLaunchFieldCompletion(text, text.length), null, text);
  }
});

test("condition picks serialize only the supported launch grammar", () => {
  const { formatAutoLaunchMention, parseAutoLaunchMentions } = require("@xmatrix/protocol");
  const choices = autoLaunchCandidates(targets, {}, registrations);
  let tags = {};
  for (const query of ["harness:cod", "pwd:\"/work/my", "effort:high"]) {
    tags = { ...tags, ...filterLaunchCandidates(choices, query)[0].launchTags };
  }
  const body = formatAutoLaunchMention(tags) + " Check tests";
  const parsed = parseAutoLaunchMentions(body)[0];
  assert.equal(parsed.error, undefined);
  assert.deepEqual(parsed.tags, { harness: "codex", pwd: "/work/my project", machine: "Mac", effort: "high" });
  assert.doesNotMatch(body, /:(?:new|once)|mode:/u);
});


test("registration facts respect explicit constraints", () => {
  const catalog = [
    { key: { machineId: "new-mac", harness: "codex" }, machineName: "New Mac", models: ["new-model"], state: "enabled", routingReady: true },
    { key: { machineId: "other", harness: "claude" }, machineName: "Other", models: ["other-model"], state: "enabled", routingReady: true },
    { key: { machineId: "revoked", harness: "codex" }, machineName: "Revoked", models: ["secret-model"], state: "revoked", routingReady: true },
  ];
  const choices = autoLaunchCandidates(targets, { harness: "codex" }, catalog);
  // This catalog has no name for the directory's Machine, so it is spoken by id, never by hostname.
  assert.deepEqual(choices.filter(item => item.launchTags.machine).map(item => item.launchTags.machine), ["mac", "New Mac"]);
  assert.deepEqual(choices.filter(item => item.launchTags.model).map(item => item.launchTags.model), ["new-model"]);
  assert.deepEqual(autoLaunchCandidates(undefined, {}, []).filter(item => item.launchTags.model), []);
});


test("an offline machine stays listed and cannot be chosen", () => {
  const offline = { ...registrations[0], machineName: "Laptop", key: { ...registrations[0].key, machineId: "laptop" },
    live: { machine: { online: false }, running: [] } };
  const online = { ...registrations[0], machineName: "Studio", key: { ...registrations[0].key, machineId: "studio" },
    live: { machine: { online: true }, running: [] } };
  const rows = autoLaunchCandidates(undefined, {}, [offline, online]);
  const laptop = rows.find(candidate => candidate.launchTags.machine === "Laptop");
  const studio = rows.find(candidate => candidate.launchTags.machine === "Studio");
  assert.equal(laptop.unavailable, "Offline");
  assert.equal(laptop.description, "Offline");
  assert.equal(studio.unavailable, undefined);
  const directory = autoLaunchCandidates({ repos: [], workspaces: [
    { canonicalCwd: "/work/laptop", ownerUserId: "owner", machineId: "laptop", hostName: "laptop" },
  ] }, {}, [offline]).find(candidate => candidate.launchTags.pwd === "/work/laptop");
  assert.equal(directory.unavailable, "Offline");
});

test("an empty model list offers no model, only the default model's efforts; the harness is never a model", () => {
  const registration = { key: { machineId: "mac", harness: "claude" }, machineName: "Mac",
    models: [], state: "enabled", routingReady: true,
    modelCatalog: [{ model: "claude-opus-4-6", efforts: [{ value: "high" }] }] };
  const tags = (rows, field) => rows.filter(item => item.launchTags[field]).map(item => item.launchTags[field]);
  const rows = autoLaunchCandidates(undefined, {}, [registration]);
  assert.deepEqual(tags(rows, "model"), []);
  assert.deepEqual(tags(rows, "effort"), []);
  assert.deepEqual(tags(rows, "harness"), ["claude"]);
  const onDefault = autoLaunchCandidates(undefined, {}, [{ ...registration, parameterModel: "claude-opus-4-6" }]);
  assert.deepEqual(tags(onDefault, "model"), [], "the runtime default model is not a choice");
  assert.deepEqual(tags(onDefault, "effort"), ["high"], "its efforts are");
  assert.deepEqual(tags(autoLaunchCandidates(undefined, { model: "claude" }, [registration]), "machine"), [],
    "a registration with no allowed model cannot satisfy a model constraint");
});

test("an explicit model list offers its observed models, else the list itself, compared literally", () => {
  const registration = { key: { machineId: "mac", harness: "claude" }, machineName: "Mac",
    models: ["claude-opus-4-6", "claude-sonnet-4-6"], state: "enabled", routingReady: true,
    modelCatalog: [{ model: "claude-opus-4-6", efforts: [{ value: "high" }] }, { model: "other", efforts: [{ value: "max" }] }] };
  const tags = (rows, field) => rows.filter(item => item.launchTags[field]).map(item => item.launchTags[field]);
  const rows = autoLaunchCandidates(undefined, {}, [registration]);
  assert.deepEqual(tags(rows, "model"), ["claude-opus-4-6"]);
  assert.deepEqual(tags(rows, "effort"), ["high"]);
  assert.deepEqual(tags(autoLaunchCandidates(undefined, {}, [{ ...registration, modelCatalog: undefined }]), "model"),
    ["claude-opus-4-6", "claude-sonnet-4-6"]);
});

test("registration effort suggestions use only the selected authorized model observation", () => {
  const registration = { key: { machineId: "mac", harness: "codex" }, machineName: "Mac",
    models: ["a", "b"], state: "enabled", routingReady: true,
    modelCatalog: [
      { model: "a", efforts: [{ value: "high" }] },
      { model: "b", efforts: [{ value: "low" }] },
      { model: "private", efforts: [{ value: "max" }] },
    ] };
  const efforts = rows => rows.filter(item => item.launchTags.effort).map(item => item.launchTags.effort);
  assert.deepEqual(efforts(autoLaunchCandidates(undefined, { model: "a" }, [registration])), ["high"]);
  assert.deepEqual(efforts(autoLaunchCandidates(undefined, {}, [{ ...registration, modelCatalog: undefined }])), []);
});


test("future parameter choices complete for any harness and preserve other tags", () => {
  const registration = { key: { machineId: "machine", harness: "kimi" }, state: "enabled", routingReady: true,
    machineName: "Machine", models: ["model"], parameters: [{ id: "future-speed", label: "Speed", options: ["turbo", "very fast"] }], parameterModel: "model" };
  const candidates = autoLaunchCandidates(undefined, { harness: "kimi" }, [registration]);
  const body = "@kimi param.future-speed:very";
  const active = findLaunchFieldCompletion(body, body.length);
  const picked = filterLaunchCandidates(candidates, active.query);
  assert.equal(picked.length, 1);
  const result = completeLaunchFragment(body, active, picked[0].launchTags);
  assert.equal(result.value, '@kimi param.future-speed:"very fast" ');
  assert.equal(autoLaunchCandidates(undefined, { parameters: JSON.stringify({ "future-speed": "turbo" }) }, [registration])
    .some(candidate => candidate.launchTags?.parameters), false);
  assert.equal(autoLaunchCandidates(undefined, { model: "other" }, [registration]).some(candidate => candidate.launchTags?.parameters), false);
});


test("machine field completion excludes directories carrying a machine constraint", () => {
  const catalog = [{ ...registrations[0], machineName: "srv1234567" }];
  const choices = autoLaunchCandidates(targets, { harness: "codex" }, catalog);
  for (const value of ["", "s", "srv", "srv123", "srv1234567"]) {
    const body = "@codex machine:" + value;
    const active = findLaunchFieldCompletion(body, body.length);
    const matches = filterLaunchCandidates(choices, active.query);
    assert.deepEqual(matches.map(row => row.name), ["machine:srv1234567"]);
    assert.equal(completeLaunchFragment(body, active, matches[0].launchTags).value,
      "@codex machine:srv1234567 ");
  }
});

test("a machine selected by name keeps that machine's remaining field choices", () => {
  const selected = { harness: "codex", machine: "Mac" };
  const choices = autoLaunchCandidates(targets, selected, registrations);
  assert.ok(choices.some(row => row.launchTags.pwd === "/work/my project"));
  assert.ok(choices.some(row => row.launchTags.model === "test-model"));
  assert.ok(choices.some(row => row.launchTags.effort === "high"));
  assert.equal(choices.some(row => row.launchField === "machine"), false);
  const other = autoLaunchCandidates(targets, { ...selected, machine: "Other" }, registrations);
  assert.equal(other.some(row => ["pwd", "model", "effort"].includes(row.launchField)), false);
});

test("a summon's first condition rows name each kind before a second of any", () => {
  const many = { repos: Array.from({ length: 30 }, (_, index) => ({ value: `owner/repo-${index}` })), workspaces: targets.workspaces };
  // The runtime's own default model: its efforts are offered, no model is.
  const runtimeDefault = [{ ...registrations[0], models: [], parameterModel: "test-model" }];
  const fields = autoLaunchCandidates(many, { harness: "codex" }, runtimeDefault)
    .filter(candidate => candidate.id !== "launch:auto").slice(0, 6).map(candidate => candidate.launchField);
  assert.deepEqual(fields, ["repo", "pwd", "machine", "effort", "reuse", "repo"]);
});

test("reuse:idle and reuse:any complete on summons and @auto? suppresses duplicate reuse suggestions", () => {
  const choices = autoLaunchCandidates(targets, { harness: "codex" }, registrations);
  assert.deepEqual(
    launchFieldCandidates(choices, "reuse").map(row => row.name),
    ["reuse:idle", "reuse:any"],
  );
  const afterSugar = autoLaunchCandidates(targets, { harness: "codex", reuse: "idle" }, registrations);
  assert.equal(afterSugar.some(row => row.launchField === "reuse"), false);
});

test("a fresh @ offers a condition by its value, and picking it opens the summon with it", () => {
  const registrations = [{ key: { spaceId: "s", ownerUserId: "u", machineId: "machine:1", harness: "codex" },
    machineName: "Laptop", state: "enabled", routingReady: true, models: [], modelCatalog: [],
    live: { machine: { online: true } } }];
  const all = autoLaunchCandidates({ repos: [{ value: "owner/lapis" }], workspaces: [] }, {}, registrations);
  const offered = summonConditionCandidates(all, "Lap").map(item => item.name);
  assert.deepEqual(offered, ["@repo:owner/lapis", "@machine:Laptop"]);
  assert.deepEqual(summonConditionCandidates(all, "mach").map(item => item.name), ["@machine:Laptop"]);
  assert.deepEqual(summonConditionCandidates(all, "machine:lap").map(item => item.name), ["@machine:Laptop"]);
  // A bare `@` lists who to summon; Auto and runtimes are never conditions here.
  assert.deepEqual(summonConditionCandidates(all, ""), []);
  assert.deepEqual(summonConditionCandidates(all, "codex"), []);
  const machine = all.find(item => item.launchField === "machine");
  const picked = completeLaunchFragment("run @Lap tests", { start: 4, tokenEnd: 8 }, machine.launchTags);
  assert.equal(picked.value, "run @machine:Laptop tests");
  // The picked word is a summon, so the next conditions continue it.
  assert.deepEqual(summonAtCompletion("@machine:Laptop ", 16).tags, { machine: "Laptop" });
  const next = completeLaunchFragment("@machine:Laptop ", { start: 16, tokenEnd: 16 }, { effort: "high" });
  assert.equal(next.value, "@machine:Laptop effort:high ");
});

test("a native model whose id is an opaque selector is written by its catalog name", () => {
  // DeepSeek Harness selects a model with a JSON pair; the summon must not carry it quoted.
  const selector = model => JSON.stringify(["deepseek-official", model]);
  const registration = { key: { machineId: "mac", harness: "deepseek" }, machineName: "Mac",
    models: [], nativeModels: true, state: "enabled", routingReady: true,
    modelCatalog: [
      { model: selector("deepseek-flash"), names: ["DeepSeek-V4.1-Flash"], efforts: [{ value: "high" }] },
      { model: selector("deepseek-v4-pro"), names: ["DeepSeek V4 Pro"], efforts: [] },
      { model: selector("a"), names: ["Shared"], efforts: [] },
      { model: selector("b"), names: ["Shared"], efforts: [] },
      { model: "plain-id", names: ["Plain"], efforts: [] },
    ] };
  const tags = (rows, field) => rows.filter(item => item.launchField === field).map(item => item.launchTags[field]);
  assert.deepEqual(tags(autoLaunchCandidates(undefined, {}, [registration]), "model"), [
    "DeepSeek-V4.1-Flash",
    "DeepSeek V4 Pro", // quoted as written, still read as the name
    selector("a"), selector("b"), // a name two entries share names neither
    "plain-id",
  ]);
  const body = "@deepseek model:";
  assert.equal(completeLaunchFragment(body, { start: 10, tokenEnd: body.length }, { model: "DeepSeek-V4.1-Flash" }).value,
    "@deepseek model:DeepSeek-V4.1-Flash ");
  assert.equal(completeLaunchFragment(body, { start: 10, tokenEnd: body.length }, { model: "DeepSeek V4 Pro" }).value,
    '@deepseek model:"DeepSeek V4 Pro" ');
  assert.deepEqual(tags(autoLaunchCandidates(undefined, { model: "DeepSeek-V4.1-Flash" }, [registration]), "effort"), ["high"],
    "the written name still selects its own entry's efforts");
});

test("retired imperative :handoff: mentions do not trigger launch-condition completion", () => {
  const afterNamed = "@claude:1:handoff:@codex ";
  assert.equal(summonAtCompletion(afterNamed, afterNamed.length), undefined);
  const afterCond = "@claude:1:handoff:@machine:Mac ";
  assert.equal(summonAtCompletion(afterCond, afterCond.length), undefined);
});

test("a later condition completes from its value alone, like the first", () => {
  const { launchFieldCandidates } = require("./auto-launch-completion.ts");
  const registrations = [{ key: { spaceId: "s", ownerUserId: "u", machineId: "machine:1", harness: "codex" },
    machineName: "Laptop", state: "enabled", routingReady: true, models: ["gpt-5.5"], modelCatalog: [],
    live: { machine: { online: true } } }];
  const targets = { repos: [{ value: "owner/lapis" }, { value: "owner/web" }], workspaces: [] };
  for (const body of ["@codex repo:owner/web Lap", "@machine:Laptop repo:owner/web gpt", "@auto effort:high 高"]) {
    const active = findLaunchFieldCompletion(body, body.length);
    assert.ok(active, body);
    assert.equal(active.query, body.slice(body.lastIndexOf(" ") + 1));
  }
  // Prose after a word, or an unknown field, is still not a condition.
  assert.equal(findLaunchFieldCompletion("@codex Fix the Lap", 18), null);
  assert.equal(findLaunchFieldCompletion("@codex mode:once", 16), null);
  assert.equal(findLaunchFieldCompletion("Lap", 3), null);

  const all = autoLaunchCandidates(targets, { harness: "codex", repo: "owner/web" }, registrations);
  assert.deepEqual(launchFieldCandidates(all, "Lap").map(item => item.name), ["machine:Laptop"]);
  assert.deepEqual(launchFieldCandidates(all, "gpt").map(item => item.name), ["model:gpt-5.5"]);
  assert.deepEqual(launchFieldCandidates(all, "zzz"), []);
  // Field names still work, and a value starting like a field is offered too.
  assert.ok(launchFieldCandidates(all, "mach").some(item => item.name === "machine:Laptop"));
  const fresh = autoLaunchCandidates(targets, { harness: "codex" }, registrations);
  assert.deepEqual(launchFieldCandidates(fresh, "lap").map(item => item.name).sort(), ["machine:Laptop", "repo:owner/lapis"]);
  const body = "@codex repo:owner/web Lap";
  const picked = completeLaunchFragment(body, findLaunchFieldCompletion(body, body.length),
    launchFieldCandidates(all, "Lap")[0].launchTags);
  assert.equal(picked.value, "@codex repo:owner/web machine:Laptop ");
});

test("newlines end summon continuation so later lines never reopen launch conditions", () => {
  for (const draft of [
    "@antigravity\n",
    "@antigravity\n\n",
    "@antigravity \n",
    "@antigravity\n\n\n\n",
  ]) {
    assert.equal(summonAtCompletion(draft, draft.length), undefined, draft);
  }
  for (const draft of [
    "@antigravity\nWashington",
    "@antigravity\n\n\n\nWashington",
    "@antigravity\n\nrepo:owner/web",
    "@codex \n\nmodel:gpt",
  ]) {
    assert.equal(findLaunchFieldCompletion(draft, draft.length), null, draft);
  }
  // Horizontal spaces (ASCII space, tab, CJK full-width space) still continue on the same line.
  for (const space of [" ", "\t", "\u3000"]) {
    const draft = `@codex${space}`;
    assert.equal(summonAtCompletion(draft, draft.length)?.tags.harness, "codex");
    assert.equal(findLaunchFieldCompletion(`${draft}repo:`, draft.length + 5)?.query, "repo:");
    assert.equal(SINGLE_HORIZONTAL_SPACE_END_RE.test(draft), true, `single space matches: ${JSON.stringify(draft)}`);
    assert.equal(SINGLE_HORIZONTAL_SPACE_END_RE.test(`${draft}${space}`), false, `double space stops boundary continuation: ${JSON.stringify(draft + space)}`);
  }
});

test("typing a field prefix like m after machine: ranks model: first instead of unrelated repos, directories, or param.*", () => {
  const catalog = [
    {
      key: { ownerUserId: "u", machineId: "machine:srv", harness: "antigravity" },
      machineName: "srv-demo",
      state: "enabled",
      routingReady: true,
      models: ["gemini-4-neon"],
      parameterModel: "gemini-4-neon",
      modelCatalog: [{ model: "gemini-4-neon", efforts: [{ value: "medium" }, { value: "high" }] }],
      parameters: [
        { id: "thought_level", label: "Thought", options: ["low", "medium", "high"] },
        { id: "mode", label: "Mode", options: ["default", "plan"] },
      ],
    },
  ];
  const spaceTargets = {
    repos: [
      { value: "org/xmatrix" },
      { value: "org/deepmarket" },
      { value: "org/monorepo" },
    ],
    workspaces: [
      { canonicalCwd: "/work/xmatrix", ownerUserId: "u", machineId: "machine:srv", hostName: "srv-demo" },
    ],
  };
  const choices = autoLaunchCandidates(spaceTargets, { harness: "antigravity", machine: "srv-demo" }, catalog)
    .filter(item => item.id !== "launch:auto");
  const forM = launchFieldCandidates(choices, "m").map(item => item.name);
  assert.equal(forM[0], "model:gemini-4-neon");
  assert.ok(!forM.includes("repo:org/xmatrix"), "substring m inside repo name must not bury model:");
  assert.ok(!forM.includes("param.thought_level:low"), "substring m inside param. prefix must not match thought_level");
  assert.ok(forM.includes("param.mode:default"), "param.mode matches m via its parameter id");
  assert.ok(forM.includes("effort:medium"), "effort:medium matches m via its value prefix");

  // Mid-summon edits detect trailing fields so already-set conditions are never offered twice.
  const midEdit = "@antigravity m model:gemini-4-neon effort:high";
  const active = findLaunchFieldCompletion(midEdit, "@antigravity m".length);
  assert.ok(active);
  assert.deepEqual([...trailingSummonFields(midEdit, active.tokenEnd)], ["model", "effort"]);
  assert.deepEqual([...trailingSummonFields("@antigravity m\nmodel:gemini-4-neon", "@antigravity m".length)], []);
});

test("completeLaunchFragment appends a space before newlines and advances past existing horizontal spaces", () => {
  const eolHarness = completeLaunchFragment("第一行 @antigravity\n\n第二行", {
    start: 4,
    tokenEnd: 16,
  }, { harness: "antigravity" });
  assert.deepEqual(eolHarness, { value: "第一行 @antigravity \n\n第二行", cursor: 17 });
  assert.equal(findLaunchFieldCompletion(eolHarness.value, eolHarness.cursor), null);
  assert.equal(summonAtCompletion(eolHarness.value.slice(0, eolHarness.cursor), eolHarness.cursor)?.text, "@antigravity");

  const eolField = completeLaunchFragment("第一行 @antigravity model:opus\n\n第二行", {
    start: 17,
    tokenEnd: 27,
  }, { model: "opus" });
  assert.deepEqual(eolField, { value: "第一行 @antigravity model:opus \n\n第二行", cursor: 28 });
  assert.equal(findLaunchFieldCompletion(eolField.value, eolField.cursor), null);

  const beforeSpace = completeLaunchFragment("第一行 @antigravity model:op 第二行", {
    start: 17,
    tokenEnd: 25,
  }, { model: "opus" });
  assert.deepEqual(beforeSpace, { value: "第一行 @antigravity model:opus 第二行", cursor: 28 });
  assert.equal(findLaunchFieldCompletion(beforeSpace.value, beforeSpace.cursor), null);
});

test("isSummonAlreadyLanded suppresses passive continuation for landed summons while allowing new or edited summons", () => {
  const line = "当前 频道标题和 summary 的更新不及时，看看同类竞品怎么做的 @antigravity ";
  const summon = summonAtCompletion(line, line.length);
  assert.ok(summon);

  // Unlanded draft (empty or prose-only baseline): summon is still pending.
  assert.equal(isSummonAlreadyLanded(undefined, line, summon), false);
  assert.equal(isSummonAlreadyLanded("", line, summon), false);
  assert.equal(isSummonAlreadyLanded("当前 频道标题和 summary 的更新不及时，看看同类竞品怎么做的", line, summon), false);

  // Once landed on the server (with or without trailing space), passive continuation stops.
  assert.equal(isSummonAlreadyLanded(line.trimEnd(), line, summon), true);
  assert.equal(isSummonAlreadyLanded(line, line, summon), true);

  // Adding a second identical summon on a later line keeps the second one pending while line 1 stays landed.
  const twoLines = `${line}\n\n@antigravity `;
  const secondSummon = summonAtCompletion(twoLines, twoLines.length);
  assert.ok(secondSummon);
  assert.equal(isSummonAlreadyLanded(line.trimEnd(), twoLines, summon), true);
  assert.equal(isSummonAlreadyLanded(line.trimEnd(), twoLines, secondSummon), false);

  // Editing a landed summon with a new condition makes it pending again until landed.
  const edited = `${line}model:gemini-4-neon-high `;
  const editedSummon = summonAtCompletion(edited, edited.length);
  assert.ok(editedSummon);
  assert.equal(isSummonAlreadyLanded(line.trimEnd(), edited, editedSummon), false);
});

test("completeLaunchFragment prepends a space when completing @ directly after CJK text or punctuation so Hub parses the summon", () => {
  const { parseAutoLaunchMentions } = require("@xmatrix/protocol");

  const afterCjk = completeLaunchFragment("帮我看下@", { start: 4, tokenEnd: 5 }, { harness: "antigravity" });
  assert.deepEqual(afterCjk, { value: "帮我看下 @antigravity ", cursor: "帮我看下 @antigravity ".length });
  assert.equal(parseAutoLaunchMentions(afterCjk.value)[0]?.tags.harness, "antigravity");
  assert.equal(summonAtCompletion(afterCjk.value, afterCjk.cursor)?.tags.harness, "antigravity");

  const afterCommaAuto = completeLaunchFragment("有时候打完艾特他不出，@", { start: 11, tokenEnd: 12 }, {});
  assert.deepEqual(afterCommaAuto, { value: "有时候打完艾特他不出， @auto ", cursor: "有时候打完艾特他不出， @auto ".length });
  assert.equal(parseAutoLaunchMentions(afterCommaAuto.value).length, 1);

  const afterCjkCond = completeLaunchFragment("帮我看下@Lap", { start: 4, tokenEnd: 8 }, { machine: "Laptop" });
  assert.deepEqual(afterCjkCond, { value: "帮我看下 @machine:Laptop ", cursor: "帮我看下 @machine:Laptop ".length });
  assert.equal(parseAutoLaunchMentions(afterCjkCond.value)[0]?.tags.machine, "Laptop");
});

test("condition-first and post-parameter value completion match multi-segment word boundaries, parameter names, and fresh @ after a summon", () => {
  const regs = [{
    key: { spaceId: "s", ownerUserId: "u", machineId: "machine:1", harness: "antigravity" },
    machineName: "Laptop",
    state: "enabled",
    routingReady: true,
    models: [],
    nativeModels: true,
    parameterModel: "gemini-4-neon-high",
    modelCatalog: [
      { model: "gemini-4-neon-high", names: ["Gemini 4 Neon (High)"], efforts: [{ value: "high" }] },
      { model: "claude-opus-5-5-high", names: ["Claude Opus 5.5 (High)"], efforts: [] },
      { model: "gpt-6.3-astra", names: ["GPT-6.3-Astra"], efforts: [] },
    ],
    parameters: [
      { id: "thought_level", label: "Thought level", options: ["low", "high"] },
      { id: "mode", label: "Mode", options: ["default", "plan"] },
    ],
    live: { machine: { online: true } },
  }];
  const spaceTargets = { repos: [{ value: "LambdaLabsHQ/xmatrix" }], workspaces: [] };
  const all = autoLaunchCandidates(spaceTargets, {}, regs);

  // Multi-segment value fragments after `@` (condition-first) and after a parameter.
  assert.deepEqual(summonConditionCandidates(all, "neon-high").map(item => item.name), ["@model:gemini-4-neon-high"]);
  assert.deepEqual(summonConditionCandidates(all, "opus-5").map(item => item.name), ["@model:claude-opus-5-5-high"]);
  assert.deepEqual(summonConditionCandidates(all, "6.3").map(item => item.name), ["@model:gpt-6.3-astra"]);
  assert.deepEqual(summonConditionCandidates(all, "mat"), []);

  const afterRepo = autoLaunchCandidates(spaceTargets, { harness: "antigravity", repo: "LambdaLabsHQ/xmatrix" }, regs);
  assert.deepEqual(launchFieldCandidates(afterRepo, "neon-high").map(item => item.name), ["model:gemini-4-neon-high"]);
  assert.deepEqual(launchFieldCandidates(afterRepo, "opus-5").map(item => item.name), ["model:claude-opus-5-5-high"]);
  assert.deepEqual(launchFieldCandidates(afterRepo, "6.3").map(item => item.name), ["model:gpt-6.3-astra"]);
  assert.deepEqual(launchFieldCandidates(afterRepo, "mat"), []);

  // Parameter names without `param.` prefix match both after `@` and after a parameter.
  assert.deepEqual(
    summonConditionCandidates(all, "thought").map(item => item.name),
    ["@param.thought_level:low", "@param.thought_level:high"],
  );
  assert.deepEqual(
    launchFieldCandidates(afterRepo, "thought").map(item => item.name),
    ["param.thought_level:low", "param.thought_level:high"],
  );

  // A fresh `@` right after an existing summon starts a separate summon instead of merging into the first.
  const secondCond = completeLaunchFragment("@antigravity @Lap", { start: 13, tokenEnd: 17 }, { machine: "Laptop" });
  assert.equal(secondCond.value, "@antigravity @machine:Laptop ");
  const secondAgent = completeLaunchFragment("@auto @anti", { start: 6, tokenEnd: 11 }, { harness: "antigravity" });
  assert.equal(secondAgent.value, "@auto @antigravity ");
});
