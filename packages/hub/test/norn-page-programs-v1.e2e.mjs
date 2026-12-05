import { describe } from "node:test";
import { answerNornRequest, isSpawnOf } from "./agent-launch-postgres.fixture.mjs";
import { assert, channelHistory, mintAgentRunToken, MOCK_TOKEN, test } from "./agent-mention-spawn.fixture.mjs";
import { block, pageScene, REVIEW } from "./norn-page-programs.fixture.mjs";

describe("norn page programs v1", { concurrency: 4 }, () => {
test("moving a page block between norn run, norn 1 run and an unsupported edition preserves an open request across upgrade and rollback", () => pageScene("norn-edition", async ({ worker, scenario, daemon, call, pages, until }) => {
  const { page } = await call(pages, "POST", { title: "Edition", body: `# Edition\n\n${block(REVIEW, "norn run review")}\n` });
  const programs = async () => (await call(`${pages}/${page.pageId}/programs`)).programs;
  const edit = async (body, extra = {}) => call(`${pages}/${page.pageId}`, "PUT",
    { body, baseRevision: (await call(`${pages}/${page.pageId}`)).page.headRevision, ...extra });
  const running = await until(async () => (await programs()).find(program => program.state === "running" && program.requests.length), "the program");
  const spawn = await daemon.inbox.waitFor(message => message.type === "machine_spawn_agent" &&
    message.channelId === running.channelId && isSpawnOf(message, scenario.registration), "the holder's spawn");
  const history = await channelHistory(worker, MOCK_TOKEN, running.channelId, 20);
  const delivery = history.messages.find(message => message.body.startsWith("@codex\n"));
  const requestRef = /`request:(r[a-z0-9]+)`/u.exec(delivery.body)[1];

  // Upgrade header to `norn 1 run review`: same running program, same open request, no stop.
  await edit(`# Edition\n\n${block(REVIEW, "norn 1 run review")}\n`);
  const upgraded = await programs();
  assert.deepEqual(upgraded.map(p => [p.name, p.channelId, p.state, p.problem]), [["review", running.channelId, "running", undefined]]);

  // Unsupported edition (`norn 2 run review`): keeps running program alive and explains why it cannot update yet.
  const unsupportedSave = await edit(`# Edition\n\n${block(REVIEW, "norn 2 run review")}\n`);
  assert.equal(unsupportedSave.scheduleProblems.length, 1);
  assert.equal(unsupportedSave.scheduleProblems[0].source, "```norn 2 run review");
  assert.match(unsupportedSave.scheduleProblems[0].problem, /does not support yet/u);
  const kept = await programs();
  assert.equal(kept[0].state, "running");
  assert.equal(kept[0].channelId, running.channelId);
  assert.match(kept[0].problem ?? "", /does not support yet/u);

  // Roll back header to `norn run review` and settle using the original request reference.
  await edit(`# Edition\n\n${block(REVIEW, "norn run review")}\n`);
  const runToken = await mintAgentRunToken(worker, daemon, spawn, running.channelId);
  assert.equal((await answerNornRequest(worker, runToken, requestRef, "Sound")).status, 200);
  const ended = await until(async () => (await programs()).find(program => program.state === "completed"), "the program's end");
  assert.equal(ended.channelId, running.channelId);

  // A brand-new page created directly with `norn 1 run` starts its program on creation.
  const created = await call(pages, "POST", { title: "V1 Direct", body: `# V1\n\n${block(`say(@codex, "Edition 1 live")`, "norn 1 run direct")}\n` });
  const direct = await until(async () => (await call(`${pages}/${created.page.pageId}/programs`)).programs.find(p => p.state === "completed"), "v1 direct start");
  assert.equal(direct.name, "direct");
}));

test("a page program resolves Space libraries from another page, stays pinned across library edits, and adopts updates explicitly", () => pageScene("norn-cross-lib", async ({ call, pages, until }) => {
  const libBody = (prefix) => `# Libraries\n\n\`\`\`norn 1 lib Products\npub type item = { name: string }\npub let nameOf = (p: item): string => p.name\n\`\`\`\n\n\`\`\`norn 1 lib Prompts\nneeds Products\npub let daily = (p: Products.item): string => "${prefix} " ++ Products.nameOf(p)\n\`\`\`\n`;
  const { page: libPage } = await call(pages, "POST", { title: "Libraries", body: libBody("Report for") });

  const progSource = `needs Products\nneeds Prompts\nask(@codex, Prompts.daily({ name: "xMatrix" }))->wait`;
  const { page: progPage } = await call(pages, "POST", {
    title: "Ops",
    body: `# Ops\n\n${block(progSource, "norn 1 run daily")}\n`,
  });
  const programs = async () => (await call(`${pages}/${progPage.pageId}/programs`)).programs;
  const running = await until(async () => (await programs()).find(p => p.state === "running" && p.requests.length), "cross-page library program");
  assert.deepEqual(running.requests.map(r => r.text), ["Report for xMatrix"]);

  // Editing prose on the program page resolves Space libraries cleanly with zero false warnings.
  const proseSaved = await call(`${pages}/${progPage.pageId}`, "PUT", {
    baseRevision: (await call(`${pages}/${progPage.pageId}`)).page.headRevision,
    body: `# Ops\n\nNote.\n\n${block(progSource, "norn 1 run daily")}\n`,
  });
  assert.deepEqual(proseSaved.scheduleProblems, []);

  // Editing the library on another page leaves the running program pinned until explicitly adopted.
  await call(`${pages}/${libPage.pageId}`, "PUT", {
    baseRevision: (await call(`${pages}/${libPage.pageId}`)).page.headRevision,
    body: libBody("Updated report for"),
  });
  assert.deepEqual((await programs())[0].requests.map(r => r.text), ["Report for xMatrix"]);

  // Preview reports the library change and requires explicit adoption.
  const { previews } = await call(`${pages}/${progPage.pageId}/programs/preview`, "POST", {});
  assert.equal(previews.length, 1);
  assert.equal(previews[0].upgrade.requiresExplicitAdoption, true);
  assert.ok(previews[0].upgrade.interfaces.some(i => i.library === "Prompts" && i.definitionChanged));

  // Explicit adoption revises the running program to the updated Space libraries.
  const adopted = await call(`${pages}/${progPage.pageId}/programs/adopt`, "POST", { names: ["daily"] });
  assert.deepEqual(adopted.adopted, [{ name: "daily", libraries: ["Products", "Prompts"] }]);
  const afterAdopt = await until(
    async () => (await programs()).find(p => p.requests.some(r => r.text === "Updated report for xMatrix")),
    "adopted library request",
  );
  assert.equal(afterAdopt.channelId, running.channelId);
}, { withDaemon: false }));

test("keyed branches of a page program run in isolated conversations with separate Agent instances and per-branch status", () => pageScene("norn-branches", async ({
  worker, daemon, scenario, call, pages, until,
}) => {
  const source = [
    `let a = spawn(~key="alpha", () => ask(@codex, "Report for alpha")->wait)`,
    `let b = spawn(~key="beta", () => ask(@codex, "Report for beta")->wait)`,
    `ignore(a->wait)`,
    `b->wait`,
  ].join("\n");
  const { page } = await call(pages, "POST", {
    title: "Products",
    body: `# Products\n\n${block(source, "norn 1 run users")}\n`,
  });
  const programs = async () => (await call(`${pages}/${page.pageId}/programs`)).programs;
  const running = await until(
    async () => (await programs()).find(p => p.state === "running" && p.branches?.length === 2),
    "two running branches",
  );
  const alpha = running.branches.find(b => b.label === "alpha");
  const beta = running.branches.find(b => b.label === "beta");
  assert.ok(alpha && beta);
  assert.notEqual(alpha.channelId, beta.channelId);
  assert.notEqual(alpha.channelId, running.channelId);
  assert.notEqual(beta.channelId, running.channelId);
  assert.deepEqual(alpha.requests.map(r => r.text), ["Report for alpha"]);
  assert.deepEqual(beta.requests.map(r => r.text), ["Report for beta"]);

  // Each branch conversation spawns its own isolated Agent instance.
  const [spawnAlpha, spawnBeta] = await Promise.all([
    daemon.inbox.waitFor(m => m.type === "machine_spawn_agent" && m.channelId === alpha.channelId && isSpawnOf(m, scenario.registration), "alpha spawn"),
    daemon.inbox.waitFor(m => m.type === "machine_spawn_agent" && m.channelId === beta.channelId && isSpawnOf(m, scenario.registration), "beta spawn"),
  ]);
  assert.notEqual(spawnAlpha.runId, spawnBeta.runId);

  const refIn = async (channelId) => {
    const history = await channelHistory(worker, MOCK_TOKEN, channelId, 20);
    const delivery = history.messages.find(m => m.body.startsWith("@codex\n"));
    return /`request:(r[a-z0-9]+)`/u.exec(delivery.body)[1];
  };
  const [refAlpha, refBeta] = await Promise.all([refIn(alpha.channelId), refIn(beta.channelId)]);

  // Answering alpha completes only alpha while beta stays running.
  const alphaToken = await mintAgentRunToken(worker, daemon, spawnAlpha, alpha.channelId);
  assert.equal((await answerNornRequest(worker, alphaToken, refAlpha, "Alpha OK")).status, 200);
  const mid = await until(
    async () => {
      const p = (await programs())[0];
      return p.branches?.find(b => b.label === "alpha")?.state === "completed" ? p : null;
    },
    "alpha branch completed",
  );
  assert.equal(mid.state, "running");
  assert.equal(mid.branches.find(b => b.label === "beta")?.state, "running");

  // Answering beta completes both beta and the parent program.
  const betaToken = await mintAgentRunToken(worker, daemon, spawnBeta, beta.channelId);
  assert.equal((await answerNornRequest(worker, betaToken, refBeta, "Beta OK")).status, 200);
  const done = await until(async () => (await programs()).find(p => p.state === "completed"), "parent program completed");
  assert.deepEqual(done.branches.map(b => [b.label, b.state]), [["alpha", "completed"], ["beta", "completed"]]);
}));

test("Page norn 1 facts feed Holds into Std.each branches on start, creation, edit, and removal without prose triggers", () => pageScene("norn-page-facts", async ({
  call, pages, until,
}) => {
  // 1. Space library declaring the product fact type.
  await call(pages, "POST", {
    title: "Libraries",
    body: `# Libraries\n\n\`\`\`norn 1 lib Products\npub type site = { name: string }\n\`\`\`\n`,
  });

  // 2. Existing product Page A created BEFORE the program starts.
  const { page: pageA } = await call(pages, "POST", {
    title: "Alpha Product",
    body: `# Alpha Product\n\nNotes.\n\n\`\`\`norn 1 facts Products.site\n{ name: "Alpha" }\n\`\`\`\n`,
  });

  // 3. Program using Std.each over Holds.kind("page", "Products.site") starts and immediately seeds Page A!
  const progSource = [
    `open Std`,
    `needs Products`,
    `let sites = Holds.kind("page", "Products.site")`,
    `each(sites, site => {`,
    `  switch site->Holds.sample {`,
    `  | Some(s) =>`,
    `    ignore(ask(@codex, "Daily report for " ++ s.name)->wait)`,
    `    ()`,
    `  | None => ()`,
    `  }`,
    `})`,
  ].join("\n");
  const { page: opsPage } = await call(pages, "POST", {
    title: "Onboarding",
    body: `# Onboarding\n\n${block(progSource, "norn 1 run users")}\n`,
  });
  const programs = async () => (await call(`${pages}/${opsPage.pageId}/programs`)).programs;

  const seeded = await until(
    async () => (await programs()).find(p => p.state === "running" && p.branches?.length === 1),
    "initial Page A seeded into Std.each branch",
  );
  assert.equal(seeded.branches[0].label, "Alpha Product");
  assert.deepEqual(seeded.branches[0].requests.map(r => r.text), ["Daily report for Alpha"]);

  // 4. Creating a second product Page B automatically spawns a second isolated branch!
  const { page: pageB } = await call(pages, "POST", {
    title: "Beta Product",
    body: `# Beta Product\n\n\`\`\`norn 1 facts Products.site\n{ name: "Beta" }\n\`\`\`\n`,
  });
  const twoBranches = await until(
    async () => (await programs()).find(p => p.branches?.length === 2),
    "Page B branch spawned",
  );
  const alphaBranch = twoBranches.branches.find(b => b.label === "Alpha Product");
  const betaBranch = twoBranches.branches.find(b => b.label === "Beta Product");
  assert.ok(alphaBranch && betaBranch);
  assert.notEqual(alphaBranch.channelId, betaBranch.channelId);
  assert.deepEqual(betaBranch.requests.map(r => r.text), ["Daily report for Beta"]);

  // 5. Prose-only edit on Page A leaves branches and open requests untouched.
  const headA = (await call(`${pages}/${pageA.pageId}`)).page.headRevision;
  const proseEdit = await call(`${pages}/${pageA.pageId}`, "PUT", {
    baseRevision: headA,
    body: `# Alpha Product\n\nUpdated narrative only.\n\n\`\`\`norn 1 facts Products.site\n{ name: "Alpha" }\n\`\`\`\n`,
  });
  assert.deepEqual(proseEdit.scheduleProblems, []);

  // 6. Broken fact block on Page B reports scheduleProblems and does NOT cancel Beta's active branch!
  const headB = (await call(`${pages}/${pageB.pageId}`)).page.headRevision;
  const brokenEdit = await call(`${pages}/${pageB.pageId}`, "PUT", {
    baseRevision: headB,
    body: `# Beta Product\n\n\`\`\`norn 1 facts Products.site\n{ name: 123 }\n\`\`\`\n`,
  });
  assert.equal(brokenEdit.scheduleProblems.length, 1);
  assert.equal(brokenEdit.scheduleProblems[0].source, "```norn 1 facts Products.site");
  const afterBroken = (await programs())[0].branches.find(b => b.label === "Beta Product");
  assert.equal(afterBroken.state, "running");
  assert.equal(afterBroken.requests[0].outcome, null);

  // 7. Removing the fact block from Page B cancels Beta's branch while Alpha stays running!
  const headB2 = (await call(`${pages}/${pageB.pageId}`)).page.headRevision;
  await call(`${pages}/${pageB.pageId}`, "PUT", {
    baseRevision: headB2,
    body: `# Beta Product\n\nPaused.\n`,
  });
  const afterRemove = await until(
    async () => {
      const p = (await programs())[0];
      const b = p.branches?.find(branch => branch.label === "Beta Product");
      return b?.requests.some(r => r.outcome === "cancelled") ? p : null;
    },
    "Beta branch cancelled on fact removal",
  );
  assert.equal(afterRemove.branches.find(b => b.label === "Alpha Product").requests[0].outcome, null);
  assert.equal(afterRemove.branches.find(b => b.label === "Beta Product").requests[0].outcome, "cancelled");
}));
});
