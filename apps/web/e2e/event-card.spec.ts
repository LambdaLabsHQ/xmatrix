import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, openGeneralChannelWithHistory } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const STRIPE = { identityId: "app:stripe", kind: "app", label: "Stripe", name: "Stripe", userId: "", email: "",
  avatarUrl: "/app-connectors/stripe.svg" };
const same = (value: string) => ({ en: value, zh: value });
const link = (path: string) => ({ url: `https://dashboard.stripe.com/acct_1SbH3vRMzTj9NjJj/${path}`,
  label: { en: "Open in Stripe", zh: "在 Stripe 中查看" } });
const CARDS = [
  { tone: "good", title: { en: "Payment succeeded", zh: "付款成功" }, value: "10.00 USD",
    meta: [same("acct_…NjJj")], link: link("payments/pi_3UaIQSRMzTj9NjJj1OcxIw0Z") },
  { tone: "bad", title: { en: "Payment failed", zh: "付款失败" }, value: "20.00 USD", note: same("Your card was declined."),
    meta: [{ en: "Requires payment method", zh: "需要付款方式" }, same("acct_…NjJj")],
    link: link("payments/pi_3UafOfRMzTj9NjJj1umQQqnb") },
  { tone: "plain", title: { en: "Subscription canceled", zh: "订阅已取消" }, note: { en: "Cancellation requested", zh: "客户取消" },
    meta: [same("acct_…NjJj")], link: link("subscriptions/sub_1UInYbK7V6cbESKBrpGNxIDr") },
];

async function openEvents(page: Parameters<typeof openGeneralChannelWithHistory>[0]) {
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 3, lastMessageSequence: 3,
    historyHeadSequence: 3, updatedAt: E2E_NOW }, CARDS.map((card, index) => ({
    messageId: `stripe-${index}`, channelId: E2E_CHANNEL.id, sequence: index + 1, sentAt: E2E_NOW, from: STRIPE,
    body: `**${card.title.en}** — raw body for Agents`, metadata: { xmatrixEventCard: card },
  })));
  const cards = page.getByTestId("event-card");
  await expect(cards).toHaveCount(3, { timeout: 20_000 });
  return cards;
}

// An App event is a card: what happened and its amount first, then why, then where to look.
test("a Stripe event is drawn as a card, not as its text", async ({ page }) => {
  const cards = await openEvents(page);
  await expect(cards.nth(0)).toContainText("Payment succeeded");
  await expect(cards.nth(0)).toContainText("10.00 USD");
  await expect(cards.nth(1)).toContainText("Your card was declined.");
  await expect(cards.nth(1)).toContainText("Requires payment method");
  await expect(cards.nth(1)).toHaveAttribute("data-event-card", "bad");
  await expect(cards.nth(2).getByRole("link", { name: "Open in Stripe" })).toHaveAttribute("href",
    "https://dashboard.stripe.com/acct_1SbH3vRMzTj9NjJj/subscriptions/sub_1UInYbK7V6cbESKBrpGNxIDr");
  await expect(page.locator('[id="message:stripe-0"]')).not.toContainText("raw body for Agents");
  await page.screenshot({ path: test.info().outputPath("event-cards-en.png") });
});

test.describe("in Chinese", () => {
  test.use({ locale: "zh-CN" });
  test("the card reads in the reader's language", async ({ page }) => {
    const cards = await openEvents(page);
    await expect(cards.nth(0)).toContainText("付款成功");
    await expect(cards.nth(1)).toContainText("需要付款方式");
    await expect(cards.nth(2)).toContainText("客户取消");
    await expect(cards.nth(2).getByRole("link", { name: "在 Stripe 中查看" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("event-cards-zh.png") });
  });
});

// Messages posted before events carried a card are the same card, read out of their text.
test("an older Stripe message draws as the same card", async ({ page }) => {
  const account = "acct_1SbH3vRMzTj9NjJj";
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2,
    historyHeadSequence: 2, updatedAt: E2E_NOW }, [
    `**Stripe · ${account}** — Payment succeeded — pi_3UaIQSRMzTj9NjJj1OcxIw0Z\nAccount: ${account}\nEvent: payment_intent.succeeded\nAmount: 1000 USD (minor units)\nStatus: succeeded`,
    `**Stripe · ${account}** — payment_intent.payment_failed — pi_3UafOfRMzTj9NjJj1umQQqnb\nAccount: ${account}\nAmount: 2000 USD (minor units)\nStatus: requires_payment_method`,
  ].map((body, index) => ({ messageId: `old-${index}`, channelId: E2E_CHANNEL.id, sequence: index + 1, sentAt: E2E_NOW, from: STRIPE, body })));
  const cards = page.getByTestId("event-card");
  await expect(cards).toHaveCount(2, { timeout: 20_000 });
  await expect(cards.nth(0)).toContainText("Payment succeeded");
  await expect(cards.nth(0)).toContainText("10.00 USD");
  await expect(cards.nth(1)).toHaveAttribute("data-event-card", "bad");
  await expect(cards.nth(1)).toContainText("Requires payment method");
  await expect(page.locator('[id="message:old-0"]')).not.toContainText("minor units");
});

const APP_STORE = {
  identityId: "app:appstoreconnect", kind: "app", label: "App Store Connect", name: "App Store Connect",
  userId: "", email: "", avatarUrl: "/app-connectors/appstoreconnect.svg",
};
const VERCEL = {
  identityId: "app:vercel", kind: "app", label: "Vercel", name: "Vercel",
  userId: "", email: "", avatarUrl: "/app-connectors/vercel.svg",
};
const GCP = {
  identityId: "app:gcp", kind: "app", label: "Google Cloud", name: "Google Cloud",
  userId: "", email: "", avatarUrl: "/app-connectors/gcp.svg",
};
const USER = {
  identityId: "user:e2e-user", kind: "user", label: "E2E Tester", name: "E2E Tester",
  userId: "e2e-user", email: "e2e@xmatrix.test",
};

async function openEventMessages(
  page: Parameters<typeof openGeneralChannelWithHistory>[0],
  messages: Parameters<typeof openGeneralChannelWithHistory>[2],
) {
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length,
    historyHeadSequence: messages.length, updatedAt: E2E_NOW,
  }, messages);
}

// All connector inbound events (App Store Connect, Vercel, GCP, …) render as unified EventCards
// — including historical text-only deliveries — and connector commands keep their app icon and clean preview.
test("App Store Connect and other connector events and commands render uniformly", async ({ page }) => {
  const ascUrl = "https://appstoreconnect.apple.com/apps/6766625147/distribution";
  const messages = [
    {
      messageId: "asc-1", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: APP_STORE,
      body: `**App Store Connect · sh.xmatrix.app** — Version state DEVELOPER_REJECTED → PREPARE_FOR_SUBMISSION\n${ascUrl}`,
    },
    {
      messageId: "cmd-submit", channelId: E2E_CHANNEL.id, sequence: 2, sentAt: E2E_NOW, from: USER,
      body: "@appstoreconnect:submit:sh.xmatrix.app 5.0.1",
    },
    {
      messageId: "rcpt-submit", channelId: E2E_CHANNEL.id, sequence: 3, sentAt: E2E_NOW, from: APP_STORE,
      replyToMessageId: "cmd-submit", metadata: { xmatrixProvenance: "system_fact" },
      body: "App connector command status:\n- App Store Connect submit: completed; Submitted sh.xmatrix.app 5.0.1 (build 48507494436) for App Review; the submission is WAITING_FOR_REVIEW. Approval is Apple's decision.",
    },
    {
      messageId: "asc-2", channelId: E2E_CHANNEL.id, sequence: 4, sentAt: E2E_NOW, from: APP_STORE,
      body: `**App Store Connect · sh.xmatrix.app** — Version state READY_FOR_REVIEW → WAITING_FOR_REVIEW\n${ascUrl}\nsubmitted; waiting for App Review`,
    },
    {
      messageId: "asc-3", channelId: E2E_CHANNEL.id, sequence: 5, sentAt: E2E_NOW, from: APP_STORE,
      body: `**App Store Connect · sh.xmatrix.app** — Version state IN_REVIEW → PENDING_DEVELOPER_RELEASE\n${ascUrl}\napproved; waiting for you to release it`,
    },
    {
      messageId: "vercel-1", channelId: E2E_CHANNEL.id, sequence: 6, sentAt: E2E_NOW, from: VERCEL,
      body: "**Vercel · xmatrix-web** — production deployment ready\nhttps://vercel.com/team/xmatrix-web/dpl_1",
    },
    {
      messageId: "gcp-1", channelId: E2E_CHANNEL.id, sequence: 7, sentAt: E2E_NOW, from: GCP,
      body: "**Google Cloud** — 🔴 Fired · High CPU\nhttps://console.cloud.google.com/monitoring/alerting/incidents/inc-1?project=prod-1\nprod-1 · gce_instance · web-1\n```\nCPU above 95% for 5m\n```",
    },
    {
      messageId: "cmd-status", channelId: E2E_CHANNEL.id, sequence: 8, sentAt: E2E_NOW, from: USER,
      body: "@appstoreconnect:status:sh.xmatrix.app",
    },
  ];
  await openEventMessages(page, messages);

  const cards = page.getByTestId("event-card");
  await expect(cards).toHaveCount(5, { timeout: 20_000 });
  await expect(cards.nth(0)).toContainText("Prepare for submission");
  await expect(cards.nth(0)).toContainText("From Withdrawn from review");
  await expect(cards.nth(0)).not.toContainText("PREPARE_FOR_SUBMISSION");
  await expect(cards.nth(0).getByRole("link", { name: "Open in App Store Connect" })).toHaveAttribute("href", ascUrl);

  await expect(cards.nth(1)).toContainText("Waiting for review");
  await expect(cards.nth(2)).toHaveAttribute("data-event-card", "good");
  await expect(cards.nth(2)).toContainText("Approved · ready to release");

  await expect(cards.nth(3)).toHaveAttribute("data-event-card", "good");
  await expect(cards.nth(3)).toContainText("Production deployment ready");
  await expect(cards.nth(3).getByRole("link", { name: "Open in Vercel" })).toBeVisible();

  await expect(cards.nth(4)).toHaveAttribute("data-event-card", "bad");
  await expect(cards.nth(4)).toContainText("Fired · High CPU");
  await expect(cards.nth(4)).toContainText("CPU above 95% for 5m");

  // Both completed and pending connector commands keep their leading app mark cleanly.
  const submitChip = page.locator('[id="message:cmd-submit"] .app-mention-invocation');
  await expect(submitChip).toContainText("Done");
  await expect(submitChip.locator(".app-mention-chip-avatar")).toHaveCount(1);
  const statusChip = page.locator('[id="message:cmd-status"] .app-connector-command-chip');
  await expect(statusChip.locator(".app-mention-chip-avatar")).toHaveCount(1);

  await page.screenshot({ path: test.info().outputPath("unified-connector-rendering-desktop.png") });
});

const GITHUB = {
  identityId: "app:github", kind: "app", label: "GitHub", name: "GitHub",
  userId: "", email: "", avatarUrl: "/app-connectors/github.svg",
};

test("historical GitHub repository release storms coalesce into one unified EventCard per release", async ({ page }) => {
  const messages = [
    {
      messageId: "gh-rel-11-pre", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): prereleased ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-11)).",
    },
    {
      messageId: "gh-rel-11-cre", channelId: E2E_CHANNEL.id, sequence: 2, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): created ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-11)).",
    },
    {
      messageId: "gh-rel-11-pub", channelId: E2E_CHANNEL.id, sequence: 3, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.11 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.11)).",
    },
    {
      messageId: "gh-rel-13-cre", channelId: E2E_CHANNEL.id, sequence: 4, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): created ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-13)).",
    },
    {
      messageId: "gh-rel-13-pub", channelId: E2E_CHANNEL.id, sequence: 5, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.13)).",
    },
    {
      messageId: "gh-rel-13-pre", channelId: E2E_CHANNEL.id, sequence: 6, sentAt: E2E_NOW, from: GITHUB,
      body: "GitHub release xMatrix v5.0.5-beta.13 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): prereleased ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-13)).",
    },
  ];
  await openEventMessages(page, messages);

  const cards = page.getByTestId("event-card");
  await expect(cards).toHaveCount(2, { timeout: 20_000 });
  await expect(cards.nth(0)).toHaveAttribute("data-event-card", "good");
  await expect(cards.nth(0)).toHaveAttribute("data-event-provider", "github");
  await expect(cards.nth(0)).toContainText("Release xMatrix v5.0.5-beta.11 · published");
  await expect(cards.nth(0).getByRole("link", { name: "Open in GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.11",
  );
  await expect(cards.nth(1)).toHaveAttribute("data-event-card", "good");
  await expect(cards.nth(1)).toContainText("Release xMatrix v5.0.5-beta.13 · published");
  await expect(cards.nth(1).getByRole("link", { name: "Open in GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.13",
  );
});
