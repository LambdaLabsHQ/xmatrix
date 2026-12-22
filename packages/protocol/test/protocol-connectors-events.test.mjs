import assert from "node:assert/strict";
import { test } from "node:test";
import { forAll, WEIRD_VALUES } from "./pbt.mjs";
import { APP_CONNECTOR_PROVIDER_IDS } from "../dist/app-connector-provider-ids.js";
import * as P from "../dist/index.js";

test("app-connector manifests, provider IDs, commands, and receipts (seeded PBT)", () => {
  assert.ok(P.APP_CONNECTOR_PROVIDER_MANIFESTS.length >= 20);
  const ids = new Set(P.APP_CONNECTOR_PROVIDER_MANIFESTS.map((m) => m.id));
  assert.equal(ids.size, P.APP_CONNECTOR_PROVIDER_MANIFESTS.length);
  for (const id of APP_CONNECTOR_PROVIDER_IDS) {
    assert.ok(P.CONNECTOR_MANIFESTS_BY_ID.has(id) || id === "space", id);
  }
  assert.ok(P.CONNECTOR_MANIFESTS_BY_ID.get("github"));
  assert.ok(P.CONNECTOR_MANIFESTS_BY_ID.get("space"));

  const inv = P.parseConnectorInvocation("@cloudflare:query_database:acct-1/db-1 SELECT 1");
  assert.equal(inv?.provider, "cloudflare");
  assert.equal(inv?.action, "query_database");
  assert.equal(P.parseConnectorActionCommand("cloudflare", "@cloudflare:query_database:acct-1/db-1 SELECT 1")?.actionId, "query_database");
  assert.equal(P.parseConnectorInvocation("    @cloudflare:query_database:acct/db SELECT 1"), undefined);
  assert.equal(P.parseConnectorInvocation("\\@cloudflare:query_database:acct/db SELECT 1"), undefined);
  assert.equal(P.parseConnectorInvocation("`@cloudflare:query_database:acct/db SELECT 1`"), undefined);
  assert.equal(P.hasIncompleteConnectorCommand("@cloudflare:"), true);
  assert.equal(P.hasIncompleteConnectorCommand("hello world"), false);
  assert.deepEqual(P.incompleteConnectorHead("@cloudflare:"), { start: 0, end: 12 });

  const receiptBody = P.connectorReceiptBody(["GitHub comment posted", "Details line 1\nline 2"]);
  assert.equal(P.parseConnectorReceipt(receiptBody)?.length, 2);
  assert.equal(P.connectorReceiptFixesOf({ [P.CONNECTOR_RECEIPT_FIXES_KEY]: [{ providerId: "github", actionId: "settings", remedy: { kind: "reconnect" } }] }).length, 1);
});

test("connector-event-card, event-card, stripe-event-card, and legacy card parsers (seeded PBT)", () => {
  for (const input of [
    { kind: "version", app: "com.acme.app", previous: "IN_REVIEW", next: "READY_FOR_SALE", url: "https://appstoreconnect.apple.com/apps/1" },
    { kind: "build", app: "com.acme.app", next: "VALID" },
    { kind: "beta", app: "com.acme.app", previous: "WAITING_FOR_REVIEW", next: "APPROVED" },
    { kind: "feedback", app: "com.acme.app", feedbackKind: "crash", comment: "Crash on launch" },
    { kind: "commerce", app: "com.acme.app", productKind: "subscription", productId: "pro_monthly", previous: "IN_REVIEW", next: "APPROVED" },
  ]) {
    const card = P.appStoreConnectEventCard(input);
    assert.ok(card.title.en && card.title.zh);
    assert.equal(P.eventCardOf({ [P.EVENT_CARD_METADATA_KEY]: card })?.provider, "appstoreconnect");
    assert.equal(P.hasValidAppMessagePresentation({ [P.EVENT_CARD_METADATA_KEY]: card }), true);
  }

  assert.equal(P.legacyConnectorEventCard("app:appstoreconnect", "**App Store Connect · MyApp** — App Store version IN_REVIEW → READY_FOR_SALE")?.provider, "appstoreconnect");
  assert.equal(P.legacyConnectorEventCard("app:appstoreconnect", "**App Store Connect · MyApp** — Build processing COMPLETE")?.tone, "good");
  assert.equal(P.legacyConnectorEventCard("app:appstoreconnect", "**App Store Connect · MyApp** — TestFlight beta review IN_REVIEW → REJECTED")?.tone, "bad");
  assert.equal(P.legacyConnectorEventCard("app:appstoreconnect", "**App Store Connect · MyApp** — TestFlight crash feedback\n```\nstack\n```")?.excerpt, "stack");
  assert.equal(P.legacyConnectorEventCard("app:appstoreconnect", "**App Store Connect · MyApp** — subscription IN_REVIEW → APPROVED\nProduct: pro_monthly")?.provider, "appstoreconnect");
  assert.equal(P.legacyConnectorEventCard("app:vercel", "**Vercel · web** — Deployment ready\nhttps://vercel.com/d/1")?.provider, "vercel");
  const ghLegacy = P.legacyConnectorEventCard("app:github", "release [xMatrix v5.0](https://github.com/acme/app/releases/1) in [acme/app](https://github.com/acme/app): published.");
  assert.equal(ghLegacy?.provider, "github");
  assert.equal(P.legacyConnectorEventFactIdentity("app:github", "release [xMatrix v5.0](https://github.com/acme/app/releases/1) in [acme/app](https://github.com/acme/app): published.")?.factKey, "release:acme/app:xmatrix v5.0");

  assert.equal(P.stripeAmountText(2000, "usd"), "20.00 USD");
  assert.ok(P.stripeDashboardUrl("in_123", false)?.includes("in_123"));
  assert.ok(P.stripeEventWords({ type: "invoice.paid", id: "in_123", amount: 2000, currency: "usd" })?.label.en);
  assert.ok(P.legacyStripeEventFacts("**Stripe** — Invoice paid — in_123\nEvent: invoice.paid\nAmount: 2000 USD (minor units)\nStatus: paid"));

  assert.equal(P.hasValidAppMessagePresentation({}), false);
  for (const w of WEIRD_VALUES) assert.equal(P.eventCardOf(w), undefined);
});

test("github-pull-request-fact, github-workflow-run-fact, space-flow-subscription, space-live-overview, public-share-url (seeded PBT)", () => {
  const prFact = {
    repository: "acme/app", number: 42, event: "status", title: "Fix bug",
    state: "open", url: "https://github.com/acme/app/pull/42",
    author: "ada", headRef: "fix", baseRef: "main", updatedAt: "2026-06-01T10:00:00Z",
  };
  assert.equal(P.githubPullRequestFactOf({ [P.GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: prFact })?.number, 42);
  assert.ok(P.formatGitHubPullRequestStatusBody(prFact).includes("#42"));

  const wfFact = {
    repository: "acme/app", kind: "group", commitSha: "a".repeat(40),
    state: "passed",
    runs: [{ runId: 99, name: "CI", status: "passed", verdict: "passed", url: "https://github.com/acme/app/actions/runs/99" }],
  };
  assert.equal(P.githubWorkflowRunFactOf({ [P.GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: wfFact })?.kind, "group");
  assert.ok(P.formatGitHubWorkflowRunFact(wfFact).includes("CI"));

  const flowFeed = P.mergeSpaceFlowFeedFact(undefined, {
    spaceId: "s1", at: "2026-06-01T10:00:00Z",
    item: { channelId: "c1", name: "Release", kind: "created", at: "2026-06-01T10:00:00Z", summary: "Ready" },
  });
  assert.ok(flowFeed.body.includes("Release"));
  assert.ok(P.formatSpaceFlowFeedBody(flowFeed.fact).includes("Release"));
  const pageFeed = P.mergeSpacePageFeedFact(undefined, {
    spaceId: "s1", at: "2026-06-01T10:00:00Z",
    item: { pageId: "p1", title: "Roadmap", kind: "updated", at: "2026-06-01T10:00:00Z", summary: "Q3" },
  });
  assert.ok(pageFeed.body.includes("Roadmap"));
  assert.ok(P.formatSpacePageFeedBody(pageFeed.fact).includes("Roadmap"));
  assert.equal(P.isSpaceLiveSourceMetadata(flowFeed.appMetadata), true);

  assert.equal(P.isLiveOverviewChannel({ id: "c1", metadata: { createdBy: P.LIVE_OVERVIEW_CHANNEL_CREATED_BY } }), true);
  assert.equal(P.isLiveOverviewTimeline({ id: "c2" }, { liveOverviewChannelId: "c2" }, []), true);
  const digest = P.extractLiveOverviewDigest([
    {
      messageId: "m1",
      body: "## 需要你决定\n- **发布窗口**：决定是否今晚发布 v5.1.0 (channel:11111111-2222-4333-a444-555555555555)\n## 近期进展\n- **构建**：已上线 99.5%",
      sentAt: "2026-06-01T10:00:00Z",
    },
  ]);
  assert.equal(digest?.topCall?.title, "发布窗口");
  assert.equal(digest?.items[0]?.tone, "risk");
  assert.equal(digest?.items[1]?.tone, "win");
  assert.equal(P.extractLiveOverviewDocumentBlocks([{ messageId: "m1", body: "Hello", sentAt: "2026-06-01T10:00:00Z" }]).length, 1);

  forAll(501, 60, (r) => ({
    kind: r.pick(["page", "channel"]),
    publicId: r.str(12, 12, "abcdefghijklmnopqrstuvwxyz0123456789"),
    slug: r.chance(0.6, () => `${r.pick(["roadmap", "spec", "notes"])}-${r.int(1, 99)}`),
  }), ({ kind, publicId, slug }) => {
    const p = P.publicSharePath(kind, { publicId, slug, title: "Doc" });
    const parsed = P.parsePublicShareSegment(p.split("/").pop());
    assert.equal(parsed?.publicId, publicId);
    const matches = P.extractShareShortLinkMatches(`See https://xmatrix.page${p}`, kind);
    assert.equal(matches[0]?.publicId, publicId);
  });

  // Extra github-pull-request-fact, github-workflow-run-fact, space-flow-subscription, connector-event-card branches
  for (const state of ["open", "ci_running", "ci_passed", "ci_failed", "merged", "closed"]) {
    const f = {
      repository: "acme/app", number: 7, event: "status", title: "PR", state,
      url: "https://github.com/acme/app/pull/7", author: "ada", headRef: "feat", baseRef: "main",
      updatedAt: "2026-06-01T10:00:00Z",
    };
    assert.ok(P.githubPullRequestFactOf({ [P.GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: f }));
    assert.ok(P.formatGitHubPullRequestStatusBody(f).includes("#7"));
  }
  const runRef = { name: "CI", url: "https://github.com/acme/app/actions/runs/10" };
  const runRef2 = { name: "CI", url: "https://github.com/acme/app/actions/runs/11" };
  for (const wf of [
    { kind: "completed", repository: "acme/app", run: runRef, verdict: "passed" },
    { kind: "handed_off", repository: "acme/app", run: runRef, replacedBy: runRef2 },
    { kind: "replaced_and_completed", repository: "acme/app", run: runRef, replacedBy: runRef2, verdict: "failed" },
    { kind: "group", repository: "acme/app", commitSha: "b".repeat(40), state: "running", runs: [{ runId: 10, name: "CI", status: "running", url: runRef.url }] },
    { kind: "group", repository: "acme/app", commitSha: "b".repeat(40), state: "failed", lastAlertedFailureKey: "k1", runs: [{ runId: 10, name: "CI", status: "failed", verdict: "failed", url: runRef.url }] },
    { kind: "group", repository: "acme/app", state: "cancelled", runs: [{ runId: 10, name: "CI", status: "cancelled", url: runRef.url }] },
  ]) {
    assert.equal(P.githubWorkflowRunFactOf({ [P.GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: wf })?.kind, wf.kind);
    assert.ok(P.formatGitHubWorkflowRunFact(wf).includes("CI"));
  }
  for (const st of ["running", "passed", "failed", "cancelled"]) assert.ok(P.githubWorkflowRunGroupStateLabel(st));

  // Space flow & page feed wake coalescing, updates, dedup, and max items
  let flowMeta;
  for (let i = 0; i < 15; i++) {
    const res = P.mergeSpaceFlowFeedFact(flowMeta, {
      spaceId: "s1", at: new Date(Date.parse("2026-06-01T10:00:00Z") + i * 60_000).toISOString(),
      item: { channelId: `c${i}`, name: `Flow ${i}`, kind: i % 2 === 0 ? "created" : "summary", at: new Date(Date.parse("2026-06-01T10:00:00Z") + i * 60_000).toISOString(), summary: `Sum ${i}` },
    });
    flowMeta = res.appMetadata;
  }
  assert.equal(P.spaceFlowFeedFactOf(flowMeta)?.items.length, P.SPACE_FLOW_FEED_MAX_ITEMS);
  let pageMeta;
  for (const [idx, kind] of ["problem", "done", "status"].entries()) {
    const res = P.mergeSpacePageFeedFact(pageMeta, {
      spaceId: "s1", at: "2026-06-01T10:05:00Z", urgent: kind === "problem",
      item: { pageId: `p-${kind}`, title: `Page ${kind}`, revision: idx + 1, resultKind: kind, at: "2026-06-01T10:05:00Z", summary: kind },
    });
    pageMeta = res.appMetadata;
  }
  assert.ok(P.spacePageFeedFactOf(pageMeta)?.items.length >= 1);

  // Additional legacy connector cards (GitHub PR/issue/push/workflow, Netlify, Sentry, Linear, GitLab, CircleCI, Buildkite, PagerDuty, Cloudflare)
  for (const [sender, body] of [
    ["app:github", "pull request [#42 Fix bug](https://github.com/acme/app/pull/42) in [acme/app](https://github.com/acme/app): opened."],
    ["app:github", "issue [#9 Crash](https://github.com/acme/app/issues/9) in [acme/app](https://github.com/acme/app): closed."],
    ["app:github", "pushed 3 commits to `main` in [acme/app](https://github.com/acme/app) ([compare](https://github.com/acme/app/compare/a...b))."],
    ["app:github", "workflow **CI** in [acme/app](https://github.com/acme/app): completed (failure). [Run](https://github.com/acme/app/actions/runs/9)"],
    ["app:sentry", "**Sentry · web** — TypeError: boom\nhttps://sentry.io/issues/1"],
    ["app:linear", "**Linear · ENG-42** — Fix race condition\nhttps://linear.app/acme/issue/ENG-42"],
    ["app:netlify", "**Netlify · docs** — Deploy failed\nhttps://app.netlify.com/sites/docs/deploys/1"],
    ["app:cloudflare", "**Cloudflare · workers** — Build succeeded\nhttps://dash.cloudflare.com/1"],
    ["app:pagerduty", "**PagerDuty** — Incident triggered: API down\nhttps://acme.pagerduty.com/incidents/1"],
    ["app:stripe", "**Stripe** — Invoice payment failed — in_99\nEvent: invoice.payment_failed\nAmount: 5000 USD (minor units)\nStatus: open"],
  ]) {
    const card = P.legacyConnectorEventCard(sender, body);
    assert.ok(card, `${sender}: ${body}`);
  }
});
