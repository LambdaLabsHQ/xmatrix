import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  fixtureJson,
  fixtureRequestBodies,
  openWorkspaceWithStubs,
} from "./workspace-fixtures";

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const codexSender = {
  identityId: "agent:codex",
  kind: "agent",
  label: "Codex",
  userId: "agent-owner",
  email: "codex@xmatrix.test",
  agentName: "Codex",
};

// As the Run posts Codex's own request_user_input.
const questionCard = {
  messageId: "message-question",
  channelId: "channel-general",
  sequence: 1,
  body: "Codex asks: Which branch should I merge?\n1. main\n2. release",
  sentAt: E2E_NOW,
  from: codexSender,
  metadata: {
    kind: "xmatrix.questionnaire.v1",
    source: "codex",
    harness: "Codex",
    requestKey: "call_merge",
    selectionMode: "single",
    questions: [{
      id: "branch",
      label: "Which branch should I merge?",
      header: "Branch",
      selectionMode: "single",
      allowOther: true,
      options: [
        { id: "o1", label: "main", description: "The default branch." },
        { id: "o2", label: "release", description: "The release branch." },
      ],
    }],
  },
};

async function openChannel(page: import("@playwright/test").Page, messages: unknown[]) {
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length, updatedAt: E2E_NOW }],
  });
  await fixtureJson(page, "history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await fixtureJson(page, "answer", "**/api/xmatrix/channels/channel-general/messages",
    {
      ok: true,
      cardMessageId: "message-question",
      questionnaireState: { state: "answered", answers: { branch: ["release"] } },
    }, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
}

test("a harness question card answers its request with the picked option", async ({ page }) => {
  await openChannel(page, [questionCard]);
  const card = page.locator('[data-questionnaire-card="open"]');
  await expect(card.getByText("Codex asks · Branch")).toBeVisible();
  await expect(card.getByRole("heading", { name: "Which branch should I merge?" })).toBeVisible();
  const send = card.getByRole("button", { name: "Send answer" });
  await expect(send).toBeDisabled();

  await card.getByText("release", { exact: true }).click();
  await send.click();

  await expect.poll(async () => (await fixtureRequestBodies(page, "answer")).length).toBe(1);
  expect((await fixtureRequestBodies(page, "answer"))[0]).toEqual({
    body: "release",
    replyToMessageId: "message-question",
    metadata: {
      kind: "xmatrix.questionnaire_answer.v1",
      questionnaireMessageId: "message-question",
      requestKey: "call_merge",
      answers: { branch: ["release"] },
    },
  });
  await expect(page.locator('[data-questionnaire-card="answered"]')).toBeVisible();
});

test("an answered card stays closed, shows its answer in place, and its runtime wake never renders as prose", async ({ page }) => {
  await openChannel(page, [{
    ...questionCard,
    questionnaireState: { state: "answered", answers: { branch: ["staging"] } },
  }, {
    messageId: "norn-harness-answer:rq-1",
    channelId: "channel-general",
    sequence: 2,
    body: "staging",
    sentAt: E2E_NOW,
    replyToMessageId: "message-question",
    from: { identityId: "user:owner", kind: "user", label: "Owner", userId: "owner", email: "owner@xmatrix.test" },
    metadata: {
      kind: "xmatrix.questionnaire_answer.v1",
      questionnaireMessageId: "message-question",
      requestKey: "call_merge",
      answers: { branch: ["staging"] },
    },
  }]);
  const card = page.locator('[data-questionnaire-card="answered"]');
  // The typed answer shows once, as the chosen line on the card; the runtime wake is not a Document Block.
  await expect(card.getByText("staging", { exact: true })).toBeVisible();
  await expect(page.getByText("staging", { exact: true })).toHaveCount(1);
  await expect(card.getByRole("radio", { name: /release/ })).not.toBeChecked();
  await expect(card.getByRole("button", { name: "Send answer" })).toHaveCount(0);
  await expect(card.getByRole("textbox")).toHaveCount(0);
});

test("a card the Hub settled shows its answer though the answer message is not loaded", async ({ page }) => {
  await openChannel(page, [{ ...questionCard, questionnaireState: { state: "answered", answers: { branch: ["main"] } } }]);
  const card = page.locator('[data-questionnaire-card="answered"]');
  await expect(card.getByRole("radio", { name: /main/ })).toBeChecked();
  await expect(card.getByRole("button", { name: "Send answer" })).toHaveCount(0);
});

test("a withdrawn card takes no answer", async ({ page }) => {
  await openChannel(page, [{ ...questionCard, questionnaireState: { state: "cancelled" } }]);
  const card = page.locator('[data-questionnaire-card="withdrawn"]');
  await expect(card.getByText("Withdrawn")).toBeVisible();
  await expect(card.getByRole("button", { name: "Send answer" })).toHaveCount(0);
});

test("a historical Hub withdrawal notice closes its card in place without leaking a prose row", async ({ page }) => {
  await openChannel(page, [questionCard, {
    messageId: "questionnaire-withdrawn:message-question",
    channelId: "channel-general",
    sequence: 2,
    body: "Codex withdrew this question and is no longer waiting for an answer here.",
    sentAt: E2E_NOW,
    replyToMessageId: "message-question",
    from: { identityId: "user:owner", kind: "user", label: "xMatrix", userId: "owner", email: "owner@xmatrix.test" },
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      xmatrixQuestionnaireState: { messageId: "message-question", state: "cancelled" } },
  }]);
  await expect(page.locator('[data-questionnaire-card="withdrawn"]')).toBeVisible();
  await expect(page.locator('[data-questionnaire-card="open"]')).toHaveCount(0);
  await expect(page.getByText("Codex withdrew this question and is no longer waiting for an answer here.")).toHaveCount(0);
});
