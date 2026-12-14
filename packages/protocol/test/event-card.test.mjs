import assert from "node:assert/strict";
import { test } from "node:test";
import { EVENT_CARD_METADATA_KEY, eventCardOf } from "../dist/index.js";

test("a message's event card is read whole or not at all", () => {
  const words = value => ({ en: value, zh: value });
  const card = { tone: "good", title: words("Paid"), value: "10.00 USD", meta: [words("acct"), "loose", { en: "only" }],
    link: { url: "https://dashboard.stripe.com/payments/pi_1", label: words("Open") } };
  assert.deepEqual(eventCardOf({ [EVENT_CARD_METADATA_KEY]: card }), { ...card, meta: [words("acct")] });
  // A link that is not https, or has no words, is dropped; the card still draws.
  assert.equal(eventCardOf({ [EVENT_CARD_METADATA_KEY]: { ...card, link: { url: "javascript:alert(1)", label: words("Open") } } }).link, undefined);
  for (const broken of [undefined, {}, { [EVENT_CARD_METADATA_KEY]: { ...card, tone: "loud" } },
    { [EVENT_CARD_METADATA_KEY]: { ...card, title: { en: "Paid" } } }]) assert.equal(eventCardOf(broken), undefined);
});

test("a Stripe message from before cards reads back into the same card", async () => {
  const { legacyStripeEventFacts, stripeEventWords } = await import("../dist/index.js");
  const account = "acct_1SbH3vRMzTj9NjJj";
  const paid = legacyStripeEventFacts(`**Stripe · ${account}** — Payment succeeded — pi_3UaIQSRMzTj9NjJj1OcxIw0Z\nAccount: ${account}\nEvent: payment_intent.succeeded\nAmount: 1000 USD (minor units)\nStatus: succeeded`);
  assert.deepEqual(paid, { type: "payment_intent.succeeded", id: "pi_3UaIQSRMzTj9NjJj1OcxIw0Z", account, amount: 1000, currency: "USD", status: "succeeded" });
  assert.deepEqual(stripeEventWords(paid).card, { tone: "good", title: { en: "Payment succeeded", zh: "付款成功" }, value: "10.00 USD",
    meta: [{ en: "acct_…NjJj", zh: "acct_…NjJj" }],
    link: { url: `https://dashboard.stripe.com/${account}/payments/pi_3UaIQSRMzTj9NjJj1OcxIw0Z`, label: { en: "Open in Stripe", zh: "在 Stripe 中查看" } } });
  // A type that had no label then was its own title, with no Event line.
  const failed = stripeEventWords(legacyStripeEventFacts(`**Stripe · ${account}** — payment_intent.payment_failed — pi_3UafOfRMzTj9NjJj1umQQqnb\nAccount: ${account}\nAmount: 2000 USD (minor units)\nStatus: requires_payment_method`)).card;
  assert.equal(failed.tone, "bad");
  assert.deepEqual([failed.title.zh, failed.value, failed.meta[0].zh], ["付款失败", "20.00 USD", "需要付款方式"]);
  const canceled = stripeEventWords(legacyStripeEventFacts(`**Stripe · ${account}** — customer.subscription.deleted — sub_1UInYbK7V6cbESKBrpGNxIDr\nAccount: ${account}\nStatus: canceled`)).card;
  assert.deepEqual([canceled.title.en, canceled.meta.length], ["Subscription canceled", 1]);
  // Today's text, and anything else an App wrote, is not that record.
  for (const other of ["**Payment succeeded** — 10.00 USD\n[pi_1](https://dashboard.stripe.com/payments/pi_1)", "**Stripe** — hello", ""])
    assert.equal(legacyStripeEventFacts(other), undefined);
});

test("eventCardOf validates optional provider and excerpt fields while omitting absent ones", () => {
  const words = value => ({ en: value, zh: value });
  const card = eventCardOf({
    [EVENT_CARD_METADATA_KEY]: {
      tone: "bad",
      provider: "appstoreconnect",
      title: words("App Review rejected"),
      excerpt: "  Guideline 2.1 - Performance  ",
      meta: [words("sh.xmatrix.app")],
    },
  });
  assert.deepEqual(card, {
    tone: "bad",
    provider: "appstoreconnect",
    title: words("App Review rejected"),
    excerpt: "Guideline 2.1 - Performance",
    meta: [words("sh.xmatrix.app")],
  });
  // Invalid provider id is dropped cleanly.
  const stripped = eventCardOf({
    [EVENT_CARD_METADATA_KEY]: { tone: "plain", provider: "INVALID PROVIDER!", title: words("Update"), meta: [] },
  });
  assert.equal("provider" in stripped, false);
});

test("appStoreConnectEventCard humanizes states, tones, and bilingual labels", async () => {
  const { appStoreConnectEventCard, legacyConnectorEventCard } = await import("../dist/index.js");
  const url = "https://appstoreconnect.apple.com/apps/6766625147/distribution";

  const waiting = appStoreConnectEventCard({
    kind: "version",
    app: "sh.xmatrix.app",
    previous: "READY_FOR_REVIEW",
    next: "WAITING_FOR_REVIEW",
    url,
  });
  assert.equal(waiting.tone, "plain");
  assert.equal(waiting.provider, "appstoreconnect");
  assert.deepEqual(waiting.title, { en: "Waiting for review", zh: "等待审核" });
  assert.deepEqual(waiting.note, {
    en: "Submitted; waiting for App Review · From Ready for review",
    zh: "已提交，等待 App Store 审核 · 原状态：待送审",
  });
  assert.deepEqual(waiting.meta, [
    { en: "sh.xmatrix.app", zh: "sh.xmatrix.app" },
    { en: "App Store version", zh: "App Store 版本" },
  ]);
  assert.deepEqual(waiting.link, { url, label: { en: "Open in App Store Connect", zh: "在 App Store Connect 中查看" } });

  const approved = appStoreConnectEventCard({
    kind: "version",
    app: "sh.xmatrix.app",
    previous: "IN_REVIEW",
    next: "PENDING_DEVELOPER_RELEASE",
    url,
  });
  assert.equal(approved.tone, "good");
  assert.equal(approved.title.en, "Approved · ready to release");

  const rejected = appStoreConnectEventCard({ kind: "version", app: "sh.xmatrix.app", next: "REJECTED" });
  assert.equal(rejected.tone, "bad");

  // Historical App Store Connect messages parse back into the exact same rich card.
  const legacy = legacyConnectorEventCard(
    "app:appstoreconnect",
    [
      "**App Store Connect · sh.xmatrix.app** — Version state DEVELOPER_REJECTED → PREPARE_FOR_SUBMISSION",
      url,
    ].join("\n"),
  );
  assert.deepEqual(legacy, appStoreConnectEventCard({
    kind: "version",
    app: "sh.xmatrix.app",
    previous: "DEVELOPER_REJECTED",
    next: "PREPARE_FOR_SUBMISSION",
    url,
  }));

  const crashCard = appStoreConnectEventCard({
    kind: "feedback",
    app: "sh.xmatrix.app",
    feedbackKind: "crash",
    feedbackId: "AMzLqmV7_D7FitD4WeCZSH4",
    build: "48842105188",
    device: "iPhone18,4",
    os: "IOS 27.2.1",
    comment: "Crashed when opening from notification",
    url: "https://appstoreconnect.apple.com/apps/6766625147/testflight/crashes",
  });
  assert.equal(crashCard.tone, "bad");
  assert.deepEqual(crashCard.title, { en: "TestFlight crash report", zh: "收到 TestFlight 崩溃报告" });
  assert.equal(crashCard.excerpt, "Crashed when opening from notification");
  assert.deepEqual(crashCard.meta, [
    { en: "sh.xmatrix.app", zh: "sh.xmatrix.app" },
    { en: "TestFlight", zh: "TestFlight" },
    { en: "Build 48842105188", zh: "构建 48842105188" },
    { en: "iPhone18,4", zh: "iPhone18,4" },
    { en: "IOS 27.2.1", zh: "IOS 27.2.1" },
    { en: "AMzLqmV7_D7FitD4WeCZSH4", zh: "AMzLqmV7_D7FitD4WeCZSH4" },
  ]);

  const screenshotCard = appStoreConnectEventCard({
    kind: "feedback",
    app: "sh.xmatrix.app",
    feedbackKind: "screenshot",
    screenshotCount: 2,
    url: "https://appstoreconnect.apple.com/apps/6766625147/testflight/screenshots",
  });
  assert.equal(screenshotCard.tone, "plain");
  assert.deepEqual(screenshotCard.title, { en: "TestFlight screenshot feedback", zh: "收到 TestFlight 截图反馈" });
  assert.ok(screenshotCard.meta.some((m) => m.en === "2 screenshots" && m.zh === "2 张截图"));
});

test("genericConnectorEventCard and legacyConnectorEventCard unify all connector event messages", async () => {
  const { genericConnectorEventCard, legacyConnectorEventCard } = await import("../dist/index.js");

  const vercel = genericConnectorEventCard({
    providerId: "vercel",
    providerLabel: "Vercel · xmatrix-web",
    feature: "succeeded",
    title: "production deployment ready",
    url: "https://vercel.com/team/xmatrix-web/dpl_1",
  });
  assert.equal(vercel.tone, "good");
  assert.equal(vercel.provider, "vercel");
  assert.equal(vercel.title.en, "Production deployment ready");
  assert.deepEqual(vercel.meta, [{ en: "xmatrix-web", zh: "xmatrix-web" }]);
  assert.equal(vercel.link?.label.en, "Open in Vercel");

  const gcpLegacy = legacyConnectorEventCard(
    "app:gcp",
    [
      "**Google Cloud** — 🔴 Fired · High CPU",
      "https://console.cloud.google.com/monitoring/alerting/incidents/inc-1?project=prod-1",
      "prod-1 · gce_instance · web-1",
      "```",
      "CPU above 95% for 5m",
      "```",
    ].join("\n"),
  );
  assert.equal(gcpLegacy?.tone, "bad");
  assert.equal(gcpLegacy?.provider, "gcp");
  assert.equal(gcpLegacy?.title.en, "Fired · High CPU");
  assert.equal(gcpLegacy?.excerpt, "CPU above 95% for 5m");
  assert.equal(gcpLegacy?.link?.label.en, "Open in Google Cloud");

  // Provider-agnostic fallback parses all providers (including GitHub repository events) while ignoring linkless plain prose.
  const ghLegacyHeader = legacyConnectorEventCard("app:github", "**GitHub** — PR #1 opened");
  assert.equal(ghLegacyHeader?.provider, "github");
  assert.equal(ghLegacyHeader?.title.en, "PR #1 opened");

  const ghReleasePublished = legacyConnectorEventCard(
    "app:github",
    "GitHub release xMatrix v5.0.5-beta.18 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18)).",
  );
  assert.equal(ghReleasePublished?.provider, "github");
  assert.equal(ghReleasePublished?.tone, "good");
  assert.equal(ghReleasePublished?.title.en, "Release xMatrix v5.0.5-beta.18 · published");
  assert.deepEqual(ghReleasePublished?.meta, [{ en: "LambdaLabsHQ/xmatrix", zh: "LambdaLabsHQ/xmatrix" }]);
  assert.deepEqual(ghReleasePublished?.link, {
    url: "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18",
    label: { en: "Open in GitHub", zh: "在 GitHub 中查看" },
  });

  const ghReleasePrereleased = legacyConnectorEventCard(
    "app:github",
    "GitHub release xMatrix v5.0.5-beta.18 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): prereleased ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-6f3d351d)).",
  );
  assert.equal(ghReleasePrereleased?.tone, "plain");
  assert.equal(ghReleasePrereleased?.title.en, "Release xMatrix v5.0.5-beta.18 · prereleased");

  const ghPush = legacyConnectorEventCard(
    "app:github",
    [
      "octocat pushed 2 commits to [main](https://github.com/acme/app/compare/a...b) in [acme/app](https://github.com/acme/app)",
      "- [abcdef1](https://github.com/acme/app/commit/abcdef1) Fix bug",
    ].join("\n"),
  );
  assert.equal(ghPush?.provider, "github");
  assert.equal(ghPush?.title.en, "Octocat pushed 2 commits to main");
  assert.deepEqual(ghPush?.meta, [{ en: "acme/app", zh: "acme/app" }]);
  assert.equal(ghPush?.excerpt, "- abcdef1 Fix bug");
  assert.equal(ghPush?.link?.url, "https://github.com/acme/app/compare/a...b");

  const { legacyConnectorEventFactIdentity } = await import("../dist/index.js");
  assert.deepEqual(
    legacyConnectorEventFactIdentity(
      "app:github",
      "GitHub release xMatrix v5.0.5-beta.18 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): created ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-1)).",
    ),
    { factKey: "release:lambdalabshq/xmatrix:xmatrix v5.0.5-beta.18", factRank: 10 },
  );
  assert.deepEqual(
    legacyConnectorEventFactIdentity(
      "app:github",
      "GitHub release xMatrix v5.0.5-beta.18 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published ([details](https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18)).",
    ),
    { factKey: "release:lambdalabshq/xmatrix:xmatrix v5.0.5-beta.18", factRank: 30 },
  );

  assert.equal(legacyConnectorEventCard("app:vercel", "Plain message without header"), undefined);

  // Inline facts (key-value, code, transition, attribution) populate meta while long adversarial details stay linear.
  const withFacts = genericConnectorEventCard({
    providerId: "vercel",
    providerLabel: "Vercel",
    title: "Deployment updated",
    details: [
      "Branch: main",
      "`prod-build`",
      "BUILDING → READY",
      "By Daniel",
      `Status:${"\t".repeat(25_000)}\n`,
    ],
  });
  assert.deepEqual(withFacts.meta.map((item) => item.en), ["Branch: main", "prod-build", "BUILDING → READY", "By Daniel"]);
});
