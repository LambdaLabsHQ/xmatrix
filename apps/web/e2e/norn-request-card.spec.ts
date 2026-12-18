import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, fixtureJson, fixtureRequestBodies, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);
const CHANNEL = { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, updatedAt: E2E_NOW };
const XMATRIX = { kind: "system", identityId: "system:xmatrix", userId: "", email: "", label: "xMatrix", name: "xMatrix",
  avatarUrl: "/brand/xmatrix-management-icon.png" };
const request = (extra: Record<string, unknown> = {}) => ({ ref: "rabcdefgh23", verb: "confirm", holder: "@E2E Tester",
  holderUserId: "e2e-user", text: "Ship release 4.2 to everyone?", about: "Release 4.2", context: null, options: [],
  by: "2026-11-20T09:00:00.000Z", ...extra });
const card = (nornRequest: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ messageId: "norn:rabcdefgh23:0",
  channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX, messageKind: "xmatrix.system.norn-request",
  body: "@E2E Tester Ship release 4.2 to everyone?\n\nAnswer on this card: Yes or No. A program asks.",
  metadata: { nornRequest, xmatrixSystemNotice: true, xmatrixProvenance: "system_fact" }, ...extra });

async function openCard(page: Parameters<typeof installWorkspaceStubs>[0], message: ReturnType<typeof card>) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { messages: [message], hasMore: false });
  await fixtureJson(page, "answer", `**/api/xmatrix/channels/${CHANNEL.id}/norn-requests/rabcdefgh23/answer`,
    { status: "running" }, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  return page.locator("[data-ask-card]");
}

test("the person a program asks answers on its card, and the card says what they answered", async ({ page }) => {
  const asked = await openCard(page, card(request()));
  await expect(asked).toContainText("Ship release 4.2 to everyone?", { timeout: 20_000 });
  await expect(asked).toHaveAttribute("data-ask-card", "open");
  await expect(asked).toContainText("A program asks · Release 4.2");
  await expect(asked).toContainText("Without an answer by then it counts as no reply.");
  await expect(asked).toHaveCSS("box-shadow", "none");
  await expect(asked).toHaveCSS("border-left-width", "0px");
  await page.screenshot({ path: test.info().outputPath("norn-request-open.png") });
  await asked.getByRole("button", { name: "Yes" }).click();
  await expect(asked).toContainText("You answered: Yes");
  await expect(asked).toHaveAttribute("data-ask-card", "settled");
  await expect(asked.getByRole("button", { name: "No" })).toHaveCount(0);
  await expect.poll(() => fixtureRequestBodies(page, "answer")).toEqual([{ outcome: "answered", text: "Yes" }]);
});

test("a request for words says it waits for the reader's answer, and leads with what is asked", async ({ page }) => {
  const asked = await openCard(page, card(request({ verb: "ask", by: null, about: "使用验证",
    text: "使用验证：在常在线服务器建独立 QA profile，准备 Provider 身份 · page:fbfd3bc1-c3db-598f-8030-c2abd7ce3042#使用验证\n\n办完了、定了，或者不办，都在这里写一句；需要 Agent 接着做的也写在这里。" })));
  await expect(asked.getByRole("heading")).toContainText("准备 Provider 身份", { timeout: 20_000 });
  // The question is the first paragraph alone; how to answer reads under it, not in the headline.
  await expect(asked.getByRole("heading")).not.toContainText("写一句");
  await expect(asked).toContainText("都在这里写一句");
  await expect(asked.getByRole("heading")).not.toContainText("page:fbfd3bc1");
  await expect(asked).toContainText("Waiting for your answer");
  await expect(asked.getByPlaceholder("Write your answer here…")).toBeVisible();
  // The field is filled apart from the brass slip, without an edge.
  const answerRow = asked.locator(".app-ask-answer");
  const fill = (locator: typeof answerRow) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await fill(answerRow)).not.toBe(await fill(asked));
  expect(await fill(answerRow)).not.toBe("rgba(0, 0, 0, 0)");
  await expect(asked.getByLabel("Your answer")).toHaveCSS("border-top-width", "0px");
  await expect(page.locator("main")).not.toContainText("system fact");
  await page.screenshot({ path: test.info().outputPath("norn-request-words.png") });
});

test("pressing Enter in a freeform ask card submits the answer while Shift+Enter inserts a newline and IME Enter does not submit", async ({ page }) => {
  const asked = await openCard(page, card(request({
    verb: "ask",
    by: null,
    about: null,
    asker: "codex:1",
    header: "确认截图中的问题",
    text: "你是想让我排查并修复：输入尚未结束时，前一段文字被提前保存吗？",
  })));
  const textarea = asked.getByLabel("Your answer");
  await expect(textarea).toBeVisible({ timeout: 20_000 });
  await textarea.click();
  await textarea.fill("Yes");
  await textarea.press("Shift+Enter");
  await page.keyboard.type("please fix");
  await expect(textarea).toHaveValue("Yes\nplease fix");
  expect(await fixtureRequestBodies(page, "answer")).toEqual([]);

  // IME composition commit (isComposing / keyCode 229) must not prematurely submit.
  await textarea.evaluate((el) => {
    const composingEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true });
    el.dispatchEvent(composingEnter);
    const webkitImeEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, keyCode: 229 });
    el.dispatchEvent(webkitImeEnter);
  });
  expect(await fixtureRequestBodies(page, "answer")).toEqual([]);

  await textarea.press("Enter");
  await expect(asked).toHaveAttribute("data-ask-card", "settled");
  await expect(asked).toContainText("You answered");
  await expect.poll(() => fixtureRequestBodies(page, "answer"))
    .toEqual([{ outcome: "answered", text: "Yes\nplease fix" }]);
});

test("an option that takes words is completed before it is sent, and a request can be declined with a reason", async ({ page }) => {
  const asked = await openCard(page, card(request({ verb: "choose", options: ["Low", "High(say why)"], by: null })));
  await asked.getByRole("button", { name: "High(say why)" }).click({ timeout: 20_000 });
  await expect(asked.getByLabel("Your answer")).toHaveValue("High(say why)");
  await asked.getByLabel("Your answer").fill("High(\"the migration is not rehearsed\")");
  await asked.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => fixtureRequestBodies(page, "answer"))
    .toEqual([{ outcome: "answered", text: "High(\"the migration is not rehearsed\")" }]);
});

test("the person asked delegates the request from its card to an Agent here, and takes it back while it is theirs", async ({ page }) => {
  const asked = await openCard(page, card(request()));
  await fixtureJson(page, "delegate", `**/api/xmatrix/channels/${CHANNEL.id}/norn-requests/rabcdefgh23/delegate`,
    { status: "running" }, { method: "POST" });
  await fixtureJson(page, "reclaim", `**/api/xmatrix/channels/${CHANNEL.id}/norn-requests/rabcdefgh23/reclaim`,
    { status: "running" }, { method: "POST" });
  // The Hub says whether it is still open and theirs to take back; the card offers it only then.
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@claude:2", text: "Ship release 4.2 to everyone?", state: "open", reply: null, yoursToTakeBack: true } });
  await asked.getByRole("button", { name: "Delegate…" }).click({ timeout: 20_000 });
  await asked.getByLabel("Who answers it for you").fill("claude:2");
  await asked.getByLabel("Why it is theirs to answer").fill("You read the release notes");
  await page.screenshot({ path: test.info().outputPath("norn-request-delegate.png") });
  await asked.getByRole("button", { name: "Delegate", exact: true }).click();
  await expect(asked).toContainText("Delegated to claude:2: You read the release notes");
  await expect(asked).toHaveAttribute("data-ask-card", "settled");
  await expect.poll(() => fixtureRequestBodies(page, "delegate")).toEqual([{ to: "@claude:2", reason: "You read the release notes" }]);
  await asked.getByRole("button", { name: "Take back" }).click();
  await expect(asked).toContainText("You took it back");
  await expect.poll(() => fixtureRequestBodies(page, "reclaim")).toEqual([{}]);
});

test("a request delegated to the reader says by whom, and declining it gives it back", async ({ page }) => {
  const asked = await openCard(page, card(request({ delegatedBy: "@Daniel" })));
  await expect(asked).toContainText("Daniel delegated this to you: you answer it for them.", { timeout: 20_000 });
  // A delegate answers it or gives it back; passing it on again is not theirs to do.
  await expect(asked.getByRole("button", { name: "Delegate…" })).toHaveCount(0);
  await asked.getByRole("button", { name: "Give back" }).click();
  await expect(asked).toContainText("You gave it back to Daniel: Given back");
  await expect.poll(() => fixtureRequestBodies(page, "answer")).toEqual([{ outcome: "refused", text: "Given back" }]);
});

test("everyone else reads whom it waits for, and afterwards how it ended", async ({ page }) => {
  const waiting = await openCard(page, card(request({ holder: "@Daniel", holderUserId: "someone-else" })));
  await expect(waiting).toContainText("Waiting for @Daniel", { timeout: 20_000 });
  await expect(waiting.getByRole("button")).toHaveCount(0);
  const ended = await openCard(page, card(request(), { commandResult: { notes: [{ id: "note", text: "@E2E Tester answered: No", at: E2E_NOW }] } }));
  await expect(ended).toContainText("@E2E Tester answered: No", { timeout: 20_000 });
  await expect(ended.getByRole("button")).toHaveCount(0);
});

test("a request of an Agent reads as the request, without the Agent's copy of the task or how it answers", async ({ page }) => {
  const asked = "@claude repo:acme/app\n\n**Request** `request:rabcdefgh23`";
  const answering = "\n\n```text\nRecord why the next iOS build needs a device recording.\nKeep the whole task here.\n```\n\n"
    + "The request is from a program. End this turn with exactly one of these:\n\n- `xmatrix reply rabcdefgh23 '<answer>'` when it is done.";
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { hasMore: false, messages: [
    { messageId: "norn:rabcdefgh23:0", channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX,
      body: asked + answering, metadata: { nornAnswerFrom: asked.length } },
    // The mark is the Hub's: the same words from anyone else are shown as they wrote them.
    { messageId: "lookalike", channelId: CHANNEL.id, sequence: 2, sentAt: E2E_NOW,
      from: { kind: "user", identityId: "user:someone-else", userId: "someone-else", email: "", label: "Mallory", name: "Mallory" },
      body: "Visible start. Hidden end: xmatrix reply nothing", metadata: { nornAnswerFrom: 14 } }] });
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@claude", text: "Record why the next iOS build needs a device recording.\nKeep the whole task here.", state: "open" } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const timeline = page.locator("main");
  await expect(timeline).toContainText("Record why the next iOS build needs a device recording.", { timeout: 20_000 });
  await expect(timeline).toContainText("Hidden end: xmatrix reply nothing");
  await expect(timeline).not.toContainText("xmatrix reply rabcdefgh23");
  await expect(timeline).not.toContainText("from a program");
  // The task itself is read in full, as the paragraphs it was written in.
  await expect(page.getByTestId("request-reference-block")).toContainText("Keep the whole task here.");
  await expect(page.getByTestId("request-reference-block")).toContainText("waiting for @claude");
  await page.screenshot({ path: test.info().outputPath("norn-agent-request.png") });
});

test("a scheduled Instance mention shows missing execution and its own attempt's timeout", async ({ page }) => {
  const address = "@claude:8";
  const asked = `${address}\n\n**Request** \`request:rabcdefgh23\``;
  const messageIds = ["norn:rabcdefgh23:0", "norn:rabcdefgh23:1"];
  const channel = { ...CHANNEL, messageCount: 2, lastMessageSequence: 2 };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${channel.id}/history**`, { hasMore: false,
    messages: messageIds.map((messageId, index) => ({ messageId, sequence: index + 1, channelId: channel.id,
      sentAt: E2E_NOW, from: XMATRIX, body: `${asked}\n\nThe request is from a program.`,
      metadata: { nornAnswerFrom: asked.length } })) });
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: {
    ref: "rabcdefgh23", channelId: channel.id, deliveryMessageId: messageIds[1],
    holder: "@claude", text: "Review the feedback", state: "no_reply", reply: null } });
  await fixtureJson(page, "invocations", `**/api/xmatrix/channels/${channel.id}/agent-launches/query`, {
    launches: [], executions: [], targets: messageIds.map(sourceMessageId => ({ id: sourceMessageId, channelId: channel.id,
      sourceMessageId, sourceInputVersion: 1, sourceEntityVersion: 1, sourceBodyHash: "a".repeat(64),
      sourceMention: address, targetName: "claude", channelInstanceId: "8", resolution: "resolved",
      instanceId: `${channel.id}:8`, runId: `${channel.id}:8#7`, runStatus: "exited", createdAt: E2E_NOW })),
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

  const row = (messageId: string) => page.locator(`[id="message:${messageId}"]`);
  const earlier = row(messageIds[0]!).getByRole("button", { name: "@claude:8: Unconfirmed. Show invocation details" });
  await earlier.click({ timeout: 20_000 });
  const details = page.getByRole("dialog");
  await expect(details).toContainText("The original Run has ended. No execution was recorded for this request.");
  await details.getByRole("button", { name: "Close invocation details" }).click();
  await expect(details).toBeHidden();
  const timedOut = row(messageIds[1]!).getByRole("button", { name: "@claude:8: Failed. Show invocation details" });
  await timedOut.click();
  await expect(details).toContainText("The request closed without a reply.");
});

test("an Agent's answer to a request shows the request answered at once, without waiting for its next read", async ({ page }) => {
  const asked = "@claude repo:acme/app\n\n**Request** `request:rabcdefgh23`";
  const socket = await routeHumanSocket(page, () => {});
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { hasMore: false, messages: [
    { messageId: "norn:rabcdefgh23:0", channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX,
      body: `${asked}\n\nThe request is from a program.`, metadata: { nornAnswerFrom: asked.length } }] });
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@claude", text: "Fix the checkout crash", state: "open" } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const block = page.getByTestId("request-reference-block");
  await expect(block).toHaveAttribute("data-request-state", "open", { timeout: 20_000 });
  // The Hub ends the request, then posts the Agent's answer in the conversation.
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@claude", text: "Fix the checkout crash", state: "answered", reply: "Fixed" } });
  socket.send({ type: "channel_message_received", message: { messageId: "norn-answer:rabcdefgh23:1", channelId: CHANNEL.id,
    sequence: 2, sentAt: E2E_NOW, body: "Fixed", reactions: [], annotations: [], attachments: [],
    from: { kind: "agent", identityId: "agent:channel-general:1", agentId: "channel-general:1", userId: "e2e-user", email: "",
      label: "claude", agentName: "claude", instanceId: "channel-general:1", channelInstanceId: "1", instanceLabel: "claude:1" } } });
  // Well inside the 30 s the request would otherwise wait to be read again.
  await expect(block).toHaveAttribute("data-request-state", "answered", { timeout: 5_000 });
});

test("a request's reference in a message reads as the request: what is asked, of whom, how it stands", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { messages: [{ messageId: "delivery",
    channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX,
    body: "@codex\n\n**Request** `request:rabcdefgh23` from a program. Your answer goes back to the program." }], hasMore: false });
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@codex", text: "Audit the day's merges\nand the changelog", state: "answered", reply: "nothing to fix" } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const chip = page.getByTestId("request-reference-chip");
  await expect(chip).toContainText("Audit the day's merges", { timeout: 20_000 });
  await expect(chip).toHaveAttribute("data-request-state", "answered");
  await expect(page.locator('[id="message:delivery"]')).not.toContainText("rabcdefgh23");
  await page.screenshot({ path: test.info().outputPath("norn-request-reference.png") });
});

test("a long task is read in full as paragraphs, not as a chip or a cut line", async ({ page }) => {
  const first = "按「搜索与候选」做每周供应商池维护。榜单在管理页（独立持久化）：先用 CLI `admin aggregate pool get` 读最新快照与 revision，不从 Page 读逐站名单。"
    + "主任务是逐家复查池内所有站点和待办，未完成覆盖前不优先找新站。".repeat(8);
  const second = "维护完成后再看新站：有空位、或证据不弱且可比条件明确地优于旧项时才入池。最终报告显式发到本轮会话。";
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { messages: [{ messageId: "delivery",
    channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX,
    body: "@codex\n\n**Request** `request:rabcdefgh23`" }], hasMore: false });
  await fixtureJson(page, "request", "**/api/xmatrix/spaces/*/norn-requests/rabcdefgh23", { request: { ref: "rabcdefgh23",
    channelId: CHANNEL.id, holder: "@codex", text: `${first}\n\n${second}`, state: "open" } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const block = page.getByTestId("request-reference-block");
  await expect(block).toContainText("最终报告显式发到本轮会话。", { timeout: 20_000 });
  await expect(block).toContainText("waiting for @codex");
  const paragraphs = block.locator(".app-request-block-paragraph");
  await expect(paragraphs).toHaveCount(2);
  // Body text on the page's own ground: no capsule behind the words.
  expect(await paragraphs.first().evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  await expect(block.locator("code")).toHaveText("admin aggregate pool get");
  await expect(page.getByTestId("request-reference-chip")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("norn-long-request-paragraphs.png") });
});

test("a question an Agent asked with a command is one card: it names the asker, and neither its program nor its end takes a row", async ({ page }) => {
  const question = "数据库里两张没人用的旧定时表，要删吗？删的话我先改一道安全检查并发版，再请你点一次工作流；不删就留着，对用户没有影响。";
  const asked = request({ verb: "choose", options: ["DropTables", "KeepTables"], about: null, text: question, asker: "claude:2",
    otherwise: "KeepTables" });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...CHANNEL, messageCount: 3, lastMessageSequence: 3 }] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { hasMore: false, messages: [
    { messageId: "norn-ask:0b5e", channelId: CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: XMATRIX,
      body: `claude asks E2E Tester:\n\n\`\`\`norn run\ntype choice = DropTables | KeepTables\nswitch choose(@E2E Tester, "${question}", [DropTables, KeepTables], ~by=1d)->wait {\n| NoReply => Answered(KeepTables)\n| other => other\n}\n\`\`\`` },
    { ...card(asked), sequence: 2 },
    { messageId: "norn-end:norn-ask:0b5e", channelId: CHANNEL.id, sequence: 3, sentAt: E2E_NOW, from: XMATRIX,
      body: "@claude:2 The program finished: Answered(DropTables)" }] });
  await fixtureJson(page, "answer", `**/api/xmatrix/channels/${CHANNEL.id}/norn-requests/rabcdefgh23/answer`,
    { status: "running" }, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const shown = page.locator("[data-ask-card]");
  await expect(shown).toContainText(question, { timeout: 20_000 });
  await expect(shown).toContainText("claude:2 asks");
  await expect(shown).toContainText("Without an answer by then: KeepTables.");
  const timeline = page.locator("main");
  await expect(timeline).not.toContainText("type choice");
  await expect(timeline).not.toContainText("The program finished");
  // Nor does the conversation's row preview it: the row shows the card's words.
  await expect(page.getByText(/The program fini/u)).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("norn-ask-one-card.png") });
  await shown.getByRole("button", { name: "DropTables" }).click();
  await expect(shown).toContainText("You answered: DropTables");
  await expect(shown).not.toContainText("Without an answer by then");
  await page.screenshot({ path: test.info().outputPath("norn-ask-answered.png") });
});

test("a settled routine card with a long AI report never overflows a phone viewport and renders page references as chips", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const targetPageId = "b44314ae-d6ad-4874-98dd-a86efada743a";
  const promptText = `按规则巡检两个账号成本（见 page:${targetPageId} ），完成后原位改写本节结论与观察中的改动，没有异常的一轮只更新结论里的数字。`;
  const reportText = `已完成 2026-12-04 11:03 UTC Cloudflare 成本巡检，结果已原位写回 page:${targetPageId}（r371）；无新发票。\n\n### 一、主账号\n- 账期计量 $41.27`;
  const routineMessage = card(
    request({
      ref: "rjc4js66vu8",
      verb: "run",
      holder: "@auto",
      holderKind: "agent",
      holderUserId: null,
      text: promptText,
      about: null,
      by: null,
    }),
    {
      commandResult: {
        notes: [{
          id: "note",
          text: `@auto answered: ${reportText}`,
          at: E2E_NOW,
          nornResolution: {
            status: "answered",
            actorKind: "agent",
            actorLabel: "@auto",
            actorId: "ch-1:15",
            text: reportText,
            answerMessageId: "norn-answer:rjc4js66vu8:0",
          },
        }],
      },
    },
  );
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { messages: [routineMessage], hasMore: false });
  await fixtureJson(page, "page-read", `**/api/xmatrix/spaces/*/pages/${targetPageId}**`, {
    page: {
      pageId: targetPageId,
      title: "Lambda Labs",
      body: "# Lambda Labs\n\n## 推进与决策\n规则说明。",
      headRevision: 290,
      updatedAt: E2E_NOW,
    },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

  const askCard = page.locator("[data-ask-card='settled']");
  await expect(askCard).toBeVisible({ timeout: 20_000 });
  await expect(askCard).toContainText("@auto answered");
  await expect(askCard).not.toContainText("@auto answered: 已完成");
  await expect(askCard.getByTestId("norn-card-settled-state")).not.toContainText(targetPageId);
  await expect(askCard.getByTestId("norn-card-settled-state")).toContainText("Lambda Labs");

  // No status chip or child element may overflow the card's right edge on a 390px phone viewport.
  const bounds = await askCard.evaluate((cardEl) => {
    const cardRect = cardEl.getBoundingClientRect();
    const chip = cardEl.querySelector(".app-status-chip");
    const chipRect = chip?.getBoundingClientRect();
    return {
      cardRight: cardRect.right,
      chipRight: chipRect?.right ?? 0,
      scrollWidth: cardEl.scrollWidth,
      clientWidth: cardEl.clientWidth,
    };
  });
  expect(bounds.chipRight).toBeLessThanOrEqual(bounds.cardRight + 1);
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth + 1);
});

test("live agent thinking cursor renders below an open Norn card on mobile without squeezing or shifting card layout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const richMessage = card(
    request({
      ref: "rlayout99",
      verb: "choose",
      holder: "@E2E Tester",
      holderKind: "person",
      holderUserId: "e2e-user",
      asker: "antigravity:2",
      header: "NomadCafe beta↔正式站用户互通",
      text: "你最想先解决哪一类摩擦？若是「不想在 beta 再注册」选 B；若是「TestFlight 要用真豆子/推送」选 C；若只是随手体验先不动选 A。",
      about: null,
      by: null,
      options: ["B", "C", "D"],
      richOptions: [
        { value: "B", label: "B 账号互通", description: "无需在 beta 重新注册", recommended: true },
        { value: "C", label: "C 生产数据", description: "TestFlight 使用真实豆子与推送" },
        { value: "D", label: "D 全打通", description: "共享会话与库（高风险）" },
      ],
    }),
    { messageId: "norn:rlayout99:0" },
  );
  const socket = await routeHumanSocket(page, () => {});
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
    messages: [richMessage],
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

  const askCard = page.locator('[data-ask-card="open"]');
  const heading = askCard.getByRole("heading");
  const firstOption = askCard.getByRole("radio", { name: /B 账号互通/u });
  await expect(askCard).toBeVisible({ timeout: 20_000 });
  await expect(firstOption).toBeVisible();

  const measureLayout = async () => {
    const [cardBox, headingBox, optionBox] = await Promise.all([
      askCard.boundingBox(),
      heading.boundingBox(),
      firstOption.boundingBox(),
    ]);
    expect(cardBox).not.toBeNull();
    expect(headingBox).not.toBeNull();
    expect(optionBox).not.toBeNull();
    return { cardBox: cardBox!, headingBox: headingBox!, optionBox: optionBox! };
  };

  const beforeThinking = await measureLayout();
  // The heading must span almost the full inner card width (not squeezed to half width).
  expect(beforeThinking.headingBox.width).toBeGreaterThan(beforeThinking.cardBox.width - 40);

  // Agent enters active `thinking` presence anchored to this open Norn card.
  socket.send({
    type: "working_presence",
    channelId: CHANNEL.id,
    record: {
      actor: { kind: "agent", id: "inst-antigravity-2", name: "antigravity:2" },
      blockId: richMessage.messageId,
      verb: "thinking",
      since: Date.now(),
    },
  });

  const row = page.locator(`[id="message:${richMessage.messageId}"]`);
  const caret = row.locator('[data-working-cursor-caret][data-cursor-actor-key="agent:inst-antigravity-2"]');
  await expect(caret).toBeVisible();
  const flag = row.locator('[data-working-cursor-flag="true"]');
  await expect(flag).toBeVisible();
  await expect(
    page.getByTestId("mobile-cursor-rail").getByRole("button", { name: /^antigravity:2 /u }),
  ).toHaveCount(0);

  const duringThinking = await measureLayout();
  const cursorBox = await caret.boundingBox();
  expect(cursorBox).not.toBeNull();

  // The caret sits below the card rather than inside its header/headline strip.
  expect(cursorBox!.y).toBeGreaterThanOrEqual(duringThinking.cardBox.y + duringThinking.cardBox.height - 1);

  // Card box, heading wrap/width, and option button coordinates must be completely unaffected.
  expect(Math.abs(duringThinking.cardBox.width - beforeThinking.cardBox.width)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(duringThinking.cardBox.height - beforeThinking.cardBox.height)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(duringThinking.headingBox.width - beforeThinking.headingBox.width)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(duringThinking.headingBox.height - beforeThinking.headingBox.height)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(duringThinking.optionBox.y - beforeThinking.optionBox.y)).toBeLessThanOrEqual(0.5);
  await page.screenshot({ path: test.info().outputPath("norn-request-thinking-mobile.png") });
});

const CARD_VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const;

async function openCardAtViewport(
  page: Parameters<typeof installWorkspaceStubs>[0],
  viewport: (typeof CARD_VIEWPORTS)[number],
  channel: typeof CHANNEL,
  messages: unknown[],
  tag: string,
) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, `history-${tag}-${viewport.name}`, `**/api/xmatrix/channels/${channel.id}/history**`, {
    messages,
    hasMore: false,
  });
}

test("jump-highlighted AskCard stays cohesive with an adjacent card without an outer grey slab or black left bar", async ({ page }) => {
  const settledMessage = card(
    request({
      ref: "rjumpcard01",
      verb: "choose",
      by: null,
      asker: "antigravity:3",
      header: "雷达扫描店的「推荐人」改为什么",
      text: "AI 雷达扫描出的咖啡馆，在未验证横幅/卡片以及验证后的单店署名里，推荐人归属选哪一种？",
      options: ["归为「咖啡雷达 AI」（不挂个人推荐人）", "新建官方 AI 账号作为推荐人"],
      richOptions: [
        {
          value: "归为「咖啡雷达 AI」（不挂个人推荐人）",
          label: "归为「咖啡雷达 AI」（不挂个人推荐人）",
          description: "未验证显示「咖啡雷达 AI 发现」，验证后只署名实际验证者",
        },
        {
          value: "新建官方 AI 账号作为推荐人",
          label: "新建官方 AI 账号作为推荐人",
          description: "验证前后都以 AI 账号头像出镜",
        },
      ],
      resolution: {
        outcome: "answered",
        text: "归为「咖啡雷达 AI」（不挂个人推荐人）",
        selectedValues: ["归为「咖啡雷达 AI」（不挂个人推荐人）"],
        actor: "@Daniel",
        actorKind: "person",
        at: E2E_NOW,
      },
    }),
    {
      messageId: "norn:rjumpcard01:0",
      sequence: 1,
      commandResult: {
        notes: [{ id: "note-1", text: "@Daniel answered: 归为「咖啡雷达 AI」（不挂个人推荐人）", at: E2E_NOW }],
      },
    },
  );
  const openMessage = card(
    request({
      ref: "rjumpcard02",
      verb: "confirm",
      by: null,
      asker: "antigravity:3",
      header: "是否同步迁移修复存量扫描店",
      text: "历史上已由雷达扫描入库的店铺和悬赏（仅限纯雷达来源）是否一并迁移？",
    }),
    {
      messageId: "norn:rjumpcard02:0",
      sequence: 2,
    },
  );
  const channelWithTwoCards = { ...CHANNEL, messageCount: 2, lastMessageSequence: 2 };

  for (const viewport of CARD_VIEWPORTS) {
    await openCardAtViewport(page, viewport, channelWithTwoCards, [settledMessage, openMessage], "jump");
    // Reopen the same link with the previous visit cached. A jump is complete
    // only once its hash has been consumed and its row is highlighted.
    await page.goto(`/app/personal-sspaceperso/channels/general-cchannelgen#message:${openMessage.messageId}`, {
      waitUntil: "domcontentloaded",
    });

    const settledRow = page.locator(`[id="message:${settledMessage.messageId}"]`);
    const openRow = page.locator(`[id="message:${openMessage.messageId}"]`);
    const settledCard = settledRow.locator('[data-ask-card="settled"]');
    const openCardEl = openRow.locator('[data-ask-card="open"]');

    await expect(settledCard).toBeVisible({ timeout: 20_000 });
    await expect(openCardEl).toBeVisible();
    await expect(openRow).toHaveClass(/message-jump-highlight/);
    await expect.poll(() => new URL(page.url()).hash).toBe("");

    // Outer row wrapper stays transparent with zero box-shadow (no square grey slab or 3px black left bar).
    await expect(openRow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(openRow).toHaveCSS("box-shadow", "none");

    // Highlighted card keeps exact rounded paper geometry and pixel-for-pixel column alignment with its sibling card.
    const [settledBox, openBox] = await Promise.all([settledCard.boundingBox(), openCardEl.boundingBox()]);
    expect(settledBox).not.toBeNull();
    expect(openBox).not.toBeNull();
    expect(Math.abs(openBox!.x - settledBox!.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(openBox!.width - settledBox!.width)).toBeLessThanOrEqual(0.5);

    // Borderless warm-paper slip (zero perimeter border or left rail) paired with
    // a crisp 6px brass editorial dot in the left paper margin.
    await expect.poll(
      () => openCardEl.evaluate((el) => getComputedStyle(el, "::before").opacity),
      { timeout: 3_000 },
    ).toBe("1");
    const openCardStyles = await openCardEl.evaluate((el) => {
      const style = getComputedStyle(el);
      const before = getComputedStyle(el, "::before");
      return {
        borderRadius: style.borderRadius,
        borderWidth: style.borderTopWidth,
        boxShadow: style.boxShadow,
        backgroundColor: style.backgroundColor,
        dotWidth: before.width,
        dotHeight: before.height,
        dotLeft: parseFloat(before.left),
        dotOpacity: before.opacity,
        dotBg: before.backgroundColor,
      };
    });
    expect(openCardStyles.borderRadius).toBe("10px");
    expect(openCardStyles.borderWidth).toBe("0px");
    expect(openCardStyles.boxShadow).toBe("none");
    expect(openCardStyles.dotWidth).toBe("6px");
    expect(openCardStyles.dotHeight).toBe("6px");
    expect(openCardStyles.dotLeft).toBeLessThan(0);
    expect(openCardStyles.dotOpacity).toBe("1");
    expect(openCardStyles.dotBg).not.toBe("rgba(0, 0, 0, 0)");

    // Toggling message-jump-highlight causes 0px height shift.
    const heightDelta = await openRow.evaluate((row) => {
      const item = row.closest<HTMLElement>("[data-index]") ?? row.parentElement!;
      const withHighlight = item.getBoundingClientRect().height;
      row.classList.remove("message-jump-highlight");
      const withoutHighlight = item.getBoundingClientRect().height;
      row.classList.add("message-jump-highlight");
      return Math.abs(withHighlight - withoutHighlight);
    });
    expect(heightDelta).toBeLessThan(1);

    await page.screenshot({ path: test.info().outputPath(`norn-request-jump-highlight-${viewport.name}.png`) });
  }
});

test("a rich choice NornRequestCard renders as a calm warm paper slip with hairline-separated transparent option rows", async ({ page }) => {
  const richChoice = card(
    request({
      ref: "rpaperchoice1",
      verb: "choose",
      holder: "@E2E Tester",
      holderKind: "person",
      holderUserId: "e2e-user",
      asker: "cursor:18",
      about: null,
      text: "12-09 的 3 个 X 创意做哪一条？推荐 Speak。",
      by: "2026-12-11T09:00:00.000Z",
      options: ["Speak", "Trail", "Clean", "Neither"],
      richOptions: [
        { value: "Speak", label: "Speak", description: "① 嘴上改现状，项目页真的动了（推荐；等 beta）", recommended: true },
        { value: "Trail", label: "Trail", description: "② Agent 读哪一节，Memory 窗跟着走" },
        { value: "Clean", label: "Clean", description: "③ 同改一段，Concurrent edit 灰条没冒出来" },
        { value: "Neither", label: "Neither", description: "都不做" },
      ],
    }),
    { messageId: "norn:rpaperchoice1:0" },
  );

  for (const viewport of CARD_VIEWPORTS) {
    await openCardAtViewport(page, viewport, CHANNEL, [richChoice], "paper-choice");
    await fixtureJson(page, `answer-${viewport.name}`, `**/api/xmatrix/channels/${CHANNEL.id}/norn-requests/rpaperchoice1/answer`,
      { status: "running" }, { method: "POST" });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

    const askCard = page.locator('[data-ask-card="open"]');
    const heading = askCard.getByRole("heading");
    const firstOption = askCard.getByRole("radio", { name: /Speak/u });
    await expect(askCard).toBeVisible({ timeout: 20_000 });
    await expect(firstOption).toBeVisible();

    // Card is a flat rounded paper slip with zero shadow or horizontal overflow.
    const cardMetrics = await askCard.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        boxShadow: style.boxShadow,
        borderRadius: style.borderRadius,
        borderTopWidth: style.borderTopWidth,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });
    expect(cardMetrics.boxShadow).toBe("none");
    expect(cardMetrics.borderRadius).toBe("10px");
    expect(cardMetrics.borderTopWidth).toBe("0px");
    expect(cardMetrics.scrollWidth).toBeLessThanOrEqual(cardMetrics.clientWidth + 1);

    // Option rows sit directly on the paper slip (transparent at rest, zero shadow/border ring — no nested cards).
    const optionStyles = await firstOption.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        backgroundColor: style.backgroundColor,
        boxShadow: style.boxShadow,
        borderTopWidth: style.borderTopWidth,
      };
    });
    expect(optionStyles.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(optionStyles.boxShadow).toBe("none");
    expect(optionStyles.borderTopWidth).toBe("0px");

    // Option label shares the exact left typographic axis with the heading (no radio-circle chrome).
    const [headingBox, labelBox] = await Promise.all([
      heading.boundingBox(),
      firstOption.locator('[data-redex-option-label="true"]').boundingBox(),
    ]);
    expect(headingBox).not.toBeNull();
    expect(labelBox).not.toBeNull();
    expect(Math.abs(labelBox!.x - headingBox!.x)).toBeLessThanOrEqual(1.5);

    await page.screenshot({ path: test.info().outputPath(`norn-paper-choice-open-${viewport.name}.png`) });

    if (viewport.name === "desktop") {
      await firstOption.click();
      await expect(askCard).toHaveCount(0);
      const settled = page.locator('[data-ask-card="settled"]');
      await expect(settled).toBeVisible();
      await expect(settled).toContainText("You answered: Speak");
      await page.screenshot({ path: test.info().outputPath("norn-paper-choice-settled-desktop.png") });
    }
  }
});

test("block-attached cursors on a NornRequestCard and ConnectorCallsFoldRow never overlap adjacent rows", async ({ page }) => {
  const agent = {
    kind: "agent",
    identityId: "agent:antigravity",
    agentInstanceId: "inst-antigravity-20",
    userId: "",
    email: "",
    label: "antigravity:20",
    name: "antigravity:20",
  };
  const cfApp = {
    kind: "app",
    identityId: "app:cloudflare",
    userId: "",
    email: "",
    label: "Cloudflare",
    name: "Cloudflare",
  };
  const requestMsg = card(
    request({
      ref: "rbilling01",
      verb: "run",
      holder: "@antigravity:20",
      holderKind: "agent",
      holderUserId: null,
      asker: "Daniel",
      text: "Check first billing window cutoff across production Cloudflare D1 databases.",
      about: "Billing cutoff",
      by: null,
      options: [],
    }),
    { messageId: "norn:rbilling01:0", sequence: 1 },
  );
  const messages = [
    requestMsg,
    {
      messageId: "cf-call-1",
      channelId: CHANNEL.id,
      sequence: 2,
      sentAt: E2E_NOW,
      from: agent,
      body: "@cloudflare:query_database:prod SELECT count(*) FROM billing_windows",
      metadata: { xmatrixConnectorResultVisibility: "private" },
    },
    {
      messageId: "cf-rcpt-1",
      channelId: CHANNEL.id,
      sequence: 3,
      sentAt: E2E_NOW,
      from: cfApp,
      body: "App connector command status:\n- Query database: failed; D1 timeout",
      replyToMessageId: "cf-call-1",
      metadata: { xmatrixProvenance: "system_fact" },
    },
    {
      messageId: "cf-call-2",
      channelId: CHANNEL.id,
      sequence: 4,
      sentAt: E2E_NOW,
      from: agent,
      body: "@cloudflare:query_database:prod SELECT min(created_at) FROM billing_windows",
      metadata: { xmatrixConnectorResultVisibility: "private" },
    },
    {
      messageId: "cf-rcpt-2",
      channelId: CHANNEL.id,
      sequence: 5,
      sentAt: E2E_NOW,
      from: cfApp,
      body: "App connector command status:\n- Query database: completed; Result: [hidden — private call].",
      replyToMessageId: "cf-call-2",
      metadata: { xmatrixProvenance: "system_fact" },
    },
    {
      messageId: "after-fold",
      channelId: CHANNEL.id,
      sequence: 6,
      sentAt: E2E_NOW,
      from: { kind: "user", identityId: "user:e2e-user", userId: "e2e-user", email: "e2e@example.com", label: "E2E Tester", name: "E2E Tester" },
      body: "Follow-up note right after the folded connector calls.",
    },
  ];
  const multiChannel = { ...CHANNEL, messageCount: messages.length, lastMessageSequence: 6, historyHeadSequence: 6 };

  for (const viewport of CARD_VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const socket = await routeHumanSocket(page, () => {});
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [multiChannel] });
    await fixtureJson(page, `history-overlap-${viewport.name}`, `**/api/xmatrix/channels/${multiChannel.id}/history**`, {
      messages,
      hasMore: false,
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

    const askCard = page.locator("[data-ask-card]").first();
    const fold = page.getByTestId("connector-calls-fold");
    const foldToggle = fold.getByTestId("connector-calls-fold-toggle");
    const nextRow = page.locator('[id="message:after-fold"]');
    await expect(askCard).toBeVisible({ timeout: 20_000 });
    await expect(foldToggle).toBeVisible();
    await expect(nextRow).toBeVisible();

    // 1. Agent cursor anchored to the NornRequestCard right above ConnectorCallsFoldRow.
    socket.send({
      type: "working_presence",
      channelId: multiChannel.id,
      record: {
        actor: { kind: "agent", id: "inst-antigravity-20", name: "antigravity:20" },
        blockId: requestMsg.messageId,
        verb: "tool",
        object: "execute · Check first billing window cutoff",
        since: Date.now() - 3000,
      },
    });

    const cardRow = page.locator(`[id="message:${requestMsg.messageId}"]`);
    const cardCaret = cardRow.locator('[data-working-cursor-caret][data-cursor-actor-key="agent:inst-antigravity-20"]');
    const cardFlag = cardRow.locator('[data-working-cursor-flag="true"]');
    await expect(cardCaret).toBeVisible();
    await expect(cardFlag).toBeVisible();
    await expect(cardCaret).toHaveCSS("transform", "none");

    await expect.poll(async () => {
      const [cardBox, caretBox, flagBox, toggleBox] = await Promise.all([
        askCard.boundingBox(),
        cardCaret.boundingBox(),
        cardFlag.boundingBox(),
        foldToggle.boundingBox(),
      ]);
      if (!cardBox || !caretBox || !flagBox || !toggleBox) return null;
      return {
        flagBelowCard: flagBox.y >= cardBox.y + cardBox.height - 0.5,
        flagAboveFold: flagBox.y + flagBox.height <= toggleBox.y + 0.5,
        caretAboveFold: caretBox.y + caretBox.height <= toggleBox.y + 0.5,
        flagCenteredOnCaret: Math.abs((flagBox.y + flagBox.height / 2) - (caretBox.y + caretBox.height / 2)) <= 2,
        flagRightOfCaret: flagBox.x >= caretBox.x + 4,
      };
    }).toEqual({
      flagBelowCard: true,
      flagAboveFold: true,
      caretAboveFold: true,
      flagCenteredOnCaret: true,
      flagRightOfCaret: true,
    });

    // Both the cursor pill and the folded connector row below remain unobstructed and clickable.
    await foldToggle.click();
    await expect(fold).toHaveAttribute("data-connector-calls-expanded", "true");
    await foldToggle.click();
    await expect(fold).toHaveAttribute("data-connector-calls-expanded", "false");

    await page.screenshot({ path: test.info().outputPath(`norn-card-cursor-above-fold-${viewport.name}.png`) });

    // 2. Agent cursor anchored to ConnectorCallsFoldRow itself right above a prose row.
    socket.send({
      type: "working_presence",
      channelId: multiChannel.id,
      record: {
        actor: { kind: "agent", id: "inst-antigravity-20", name: "antigravity:20" },
        blockId: "cf-call-1",
        verb: "tool",
        object: "execute · Check first billing window cutoff",
        since: Date.now() - 3000,
      },
    });

    const foldWrapper = fold.locator("..");
    const foldCaret = foldWrapper.locator('[data-working-cursor-caret][data-cursor-actor-key="agent:inst-antigravity-20"]');
    const foldFlag = foldWrapper.locator('[data-working-cursor-flag="true"]');
    await expect(foldCaret).toBeVisible();
    await expect(foldFlag).toBeVisible();
    await expect(foldCaret).toHaveCSS("transform", "none");

    await expect.poll(async () => {
      const [toggleBox, caretBox, flagBox, nextBox] = await Promise.all([
        foldToggle.boundingBox(),
        foldCaret.boundingBox(),
        foldFlag.boundingBox(),
        nextRow.boundingBox(),
      ]);
      if (!toggleBox || !caretBox || !flagBox || !nextBox) return null;
      return {
        flagBelowToggle: flagBox.y >= toggleBox.y + toggleBox.height - 0.5,
        flagAboveNextRow: flagBox.y + flagBox.height <= nextBox.y + 0.5,
        caretAboveNextRow: caretBox.y + caretBox.height <= nextBox.y + 0.5,
        flagCenteredOnCaret: Math.abs((flagBox.y + flagBox.height / 2) - (caretBox.y + caretBox.height / 2)) <= 2,
      };
    }).toEqual({
      flagBelowToggle: true,
      flagAboveNextRow: true,
      caretAboveNextRow: true,
      flagCenteredOnCaret: true,
    });

    await page.screenshot({ path: test.info().outputPath(`fold-cursor-above-prose-${viewport.name}.png`) });
  }
});
