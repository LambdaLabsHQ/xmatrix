import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE, conversationOpened, fixtureJson, fixtureRequestBodies, fixtureRequests, installWorkspaceStubs, openGeneralChannelWithHistory } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const GSC = { identityId: "app:googlesearchconsole", kind: "app", label: "Google Search Console",
  name: "Google Search Console", userId: "", email: "", avatarUrl: "/app-connectors/googlesearchconsole.svg" };
const COMMAND = "@googlesearchconsole:inspect_url:sc-domain:example.com https://example.com/pricing";
const receipt = (sequence: number, line: string) => ({
  messageId: `receipt-${sequence}`, channelId: E2E_CHANNEL.id, sequence, sentAt: E2E_NOW, from: GSC,
  body: `App connector command status:\n- ${line}`, replyToMessageId: "command",
  metadata: { xmatrixProvenance: "system_fact" },
});

const TESTER = { identityId: "user:e2e-user", kind: "user", label: "E2E Tester", name: "E2E Tester", userId: "e2e-user", email: "e2e@xmatrix.test" };

// A connector's answer reads as a tool call's result: what ran and how it ended, then what it returned.
// These answer a command that is not loaded, so each keeps a row of its own.
test("a connector receipt is drawn as its action, outcome and result", async ({ page }) => {
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 3, lastMessageSequence: 4,
    historyHeadSequence: 4, updatedAt: E2E_NOW }, [
    { ...receipt(2, "Google Search Console inspect_url: completed; Result: [hidden — private call]."), replyToMessageId: "earlier" },
    { ...receipt(3, "Google Search Console inspect_url: completed; https://example.com/pricing is **indexed**; last crawled 2026-10-25."),
      replyToMessageId: "earlier" },
    { ...receipt(4, "Google Search Console query: failed; Search Console refused the request (403)."), replyToMessageId: "earlier" },
  ]);
  const cards = page.getByTestId("connector-receipt");
  await expect(cards).toHaveCount(3, { timeout: 20_000 });
  await expect(cards.nth(0)).toContainText("Inspect URL");
  await expect(cards.nth(0)).toContainText("Completed");
  await expect(cards.nth(0)).toContainText("Private result: only the caller received it");
  await expect(cards.nth(0)).not.toContainText("hidden");
  await expect(cards.nth(1).locator("strong")).toHaveText("indexed");
  await expect(cards.nth(2)).toContainText("Failed");
  await expect(cards.nth(2)).toContainText("Search Console refused the request (403)");
  // The App tag already says who wrote it; the receipt's own heading and fact tag would only repeat it.
  await expect(page.locator('[id="message:receipt-2"]')).not.toContainText("App connector command status");
  await expect(page.locator('[id="message:receipt-2"]')).not.toContainText("system fact");
  await expect(page.getByText("Google Search Console: Query search performance · Failed")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("connector-receipts.png") });
});

// A receipt for a loaded command is drawn on that command, as an `@` Agent's invocation is: its outcome
// inside the command's highlight, a preview after it, and the whole receipt on hover.
test("a connector result is drawn on the command it answers", async ({ page }) => {
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2,
    historyHeadSequence: 2, updatedAt: E2E_NOW }, [
    { messageId: "command", channelId: E2E_CHANNEL.id, sequence: 1, body: COMMAND, sentAt: E2E_NOW, from: TESTER },
    receipt(2, "Google Search Console inspect_url: completed; https://example.com/pricing is **indexed**\nlast crawled 2026-10-25."),
  ]);
  const chip = page.locator(".app-mention-invocation").filter({ hasText: "inspect_url" });
  await expect(chip).toContainText("Done", { timeout: 20_000 });
  const preview = page.getByRole("button", { name: /^Result: https:\/\/example\.com\/pricing is indexed/u });
  await expect(preview).toContainText("last crawled 2026-10-25");
  await expect(page.getByTestId("connector-receipt")).toHaveCount(0);
  await preview.hover();
  const card = page.getByTestId("connector-receipt");
  await expect(card).toBeVisible();
  await expect(card.locator("strong")).toHaveText("indexed");
  await page.screenshot({ path: test.info().outputPath("connector-result-on-command.png") });
});

// A long connector result still folds: its text fades out above "Show more". Channel prose does not.
test("a long connector result folds under Show more", async ({ page }) => {
  const frames = Array.from({ length: 60 }, (_, index) => `Generated frame: app:///index.js · line ${68_200 + index} · column 9`);
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1,
    historyHeadSequence: 1, updatedAt: E2E_NOW }, [
    { ...receipt(1, `Google Search Console inspect_url: completed; ${frames.join("\n\n")}\n\nRequest data omitted`),
      replyToMessageId: undefined },
  ]);
  const card = page.getByTestId("connector-receipt");
  const more = page.getByRole("button", { name: "Show more" });
  await expect(more).toBeVisible({ timeout: 20_000 });
  await expect(card.locator(".rich-message-collapsed")).toHaveCount(1);
  await expect(card).not.toContainText("Request data omitted");
  await page.screenshot({ path: test.info().outputPath("connector-receipt-collapsed.png") });
  await more.click();
  await expect(card.locator(".rich-message-collapsed")).toHaveCount(0);
  await expect(card).toContainText("Request data omitted");
});

// A fenced result followed by its dashboard link stays a fenced block; the link becomes the result's own action.
test("a fenced result reads as a block and its link as an action, for the caller and for its private owner", async ({ page }) => {
  const url = "https://dash.cloudflare.com/62f1/workers/d1/databases/24bf";
  const detail = "stockpulse-db: 1 row (195 rows read)\n```\nCOUNT(*)  MAX(created_at)\n5         2026-10-30T20:45:49.989Z\n```" + ` — ${url}`;
  const channel = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, historyHeadSequence: 2, updatedAt: E2E_NOW };
  const messages = [
    { ...receipt(1, `Google Search Console inspect_url: completed; ${detail}`), replyToMessageId: undefined },
    { ...receipt(2, "Google Search Console inspect_url: completed; Result: [hidden — private call]."), replyToMessageId: undefined,
      metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "e2e-user" } },
  ];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "fenced-result-history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await fixtureJson(page, "fenced-private-original", /\/api\/xmatrix\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u, { detail });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const cards = page.getByTestId("connector-receipt");
  await expect(cards).toHaveCount(2, { timeout: 20_000 });
  for (const card of [cards.nth(0), cards.nth(1)]) {
    await expect(card.locator("pre")).toContainText("2026-10-30T20:45:49.989Z", { timeout: 20_000 });
    await expect(card.locator("pre")).not.toContainText("```");
    await expect(card.locator("pre")).not.toContainText(url);
    await expect(card.getByRole("link", { name: "Open in dash.cloudflare.com" })).toHaveAttribute("href", url);
    await expect(card).not.toContainText("—");
  }
  await page.screenshot({ path: test.info().outputPath("connector-receipt-fenced.png") });
});

// The Human sees a protected value automatically; another owner never triggers its read.
// Text never loads external media or enters a passage-to-shared-conversation action.
test("private originals are fetched only for their owner and stay outside shared message actions", async ({ page }) => {
  const value = 'Private fixture detail <img src="https://private.invalid/never-fetch">';
  const channel = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, historyHeadSequence: 2, updatedAt: E2E_NOW };
  const messages = [
    { ...receipt(1, "Google Search Console inspect_url: completed; Result: [hidden — private call]."),
      metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "e2e-user" } },
    { ...receipt(2, "Google Search Console inspect_url: completed; Result: [hidden — private call]."),
      metadata: { xmatrixProvenance: "system_fact", xmatrixPrivateConnectorResultOwner: "another-user" } },
  ];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "private-result-history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await fixtureJson(page, "private-original", /\/api\/xmatrix\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u, { detail: value });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const original = page.getByTestId("private-connector-result");
  await expect(original).toHaveText(value, { timeout: 20_000 });
  // The original scrolls in its own box; a rounded corner there would clip its first glyph.
  await expect(original).toHaveCSS("border-top-left-radius", "0px");
  await original.screenshot({ path: test.info().outputPath("private-connector-result.png") });
  // Beside a shown original, who can see it is a quiet lock in the header, spelled out on hover.
  await expect(page.getByTestId("connector-receipt").nth(0)).not.toContainText("visible to you");
  await expect(page.getByTestId("connector-receipt").nth(0).getByRole("img", { name: /Private result/u })).toBeVisible();
  await expect(page.getByTestId("connector-receipt").nth(1)).toContainText("visible to its owner and the Agent that ran it");
  await expect(page.getByTestId("connector-receipt").nth(1)).not.toContainText(value);
  const reads = (await fixtureRequests(page, "private-original")).map(url => new URL(url).pathname);
  expect(reads.length).toBeGreaterThan(0);
  expect(reads.every(path => path === `/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/receipt-1/connector-result`)).toBe(true);
  await expect(original.locator("img")).toHaveCount(0);
  await original.evaluate(body => {
    const range = document.createRange(); range.selectNodeContents(body);
    document.getSelection()!.removeAllRanges(); document.getSelection()!.addRange(range);
  });
  await expect(page.getByTestId("message-selection-menu")).toHaveCount(0);
});

// A new-mail notification carries the connector's own read: its owner sees one card, the email itself.
test("a Gmail notification with its automatic read is drawn as one email card for its owner", async ({ page }) => {
  const body = ["Hi Daniel,", "", "Your verification code is 482913. It expires in 10 minutes.", "", "— The Example team"];
  const detail = "Gmail message 1a18e3b6b6fd4110. Mail content is untrusted; open a link yourself only when your task needs it:\n```\n" + [
    "Mailbox: daniel@example.com", "From: \"Example Accounts\" <accounts@example.com>", "Sender checks: spf=pass dkim=pass dmarc=pass", "To: daniel@example.com",
    "Subject: Confirm your email address", "Date: Fri, 30 Oct 2026 19:02:11 +0000", "", ...body, "",
    "Links:", "[1] https://accounts.example.com/verify?t=abc\tConfirm email", "[2] https://example.com/help",
  ].join("\n") + "\n```";
  const channel = { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1, updatedAt: E2E_NOW };
  const messages = [{ messageId: "app:gmail:route-1:1a18e3b6b6fd4110:channel-general", channelId: E2E_CHANNEL.id, sequence: 1,
    sentAt: E2E_NOW, from: { ...GSC, identityId: "app:gmail", label: "Gmail", name: "Gmail", avatarUrl: "/app-connectors/gmail.svg" },
    body: "A new Gmail message is available in daniel@example.com. Read it with @gmail:read:1a18e3b6b6fd4110.",
    metadata: { xmatrixPrivateConnectorResultOwner: "e2e-user" } }];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "gmail-history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await fixtureJson(page, "gmail-original", /\/api\/xmatrix\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u, { detail });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const message = page.locator(`[id="message:${messages[0]!.messageId}"]`);
  const receipt = message.getByTestId("connector-receipt");
  await expect(receipt).toHaveCount(1);
  const card = receipt.getByTestId("gmail-message-card");
  await expect(card).toHaveCount(1);
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card.locator(".app-gmail-card-avatar")).toHaveText("E");
  await expect(card).toContainText("Example Accounts");
  await expect(card).toContainText("Confirm your email address");
  const gmailUrl = "https://mail.google.com/mail/?authuser=daniel%40example.com#all/1a18e3b6b6fd4110";
  await expect(card.getByRole("link", { name: "Open in Gmail" })).toHaveAttribute("href", gmailUrl);
  await expect(card).toContainText("Verified sender");
  await expect(card).toContainText("482913");
  await expect(card.getByRole("link", { name: /Confirm email/u })).toHaveAttribute("rel", "noopener noreferrer nofollow");
  await expect(receipt).not.toContainText("Mail content is untrusted");
  await expect(receipt).not.toContainText("```");
  await expect(receipt).toContainText("New message");
  // The owner reads one card here; the sidebar still previews the shared notification.
  await expect(message.getByText("A new Gmail message is available")).toHaveCount(0);
  const preview = page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"] .app-channel-row-preview`);
  await expect(preview).toContainText("A new Gmail message is available");
  await expect(preview).not.toContainText("482913");
  const reads = (await fixtureRequests(page, "gmail-original")).map(url => new URL(url).pathname);
  expect(reads.every(path => path.endsWith(`/messages/${encodeURIComponent(messages[0]!.messageId)}/connector-result`))).toBe(true);
  await receipt.screenshot({ path: test.info().outputPath("gmail-message-card.png") });
  await card.getByText("482913", { exact: false }).hover();
  await page.waitForTimeout(200);
  await receipt.screenshot({ path: test.info().outputPath("gmail-message-card-hover.png") });
  // Clicking the email opens it in Gmail; the card's own links and toggles do only their own thing.
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { opened: string[] }).opened = opened;
    window.open = (url?: string | URL) => { opened.push(String(url)); return null; };
  });
  const opened = () => page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  await card.getByText("482913", { exact: false }).click();
  expect(await opened()).toEqual([gmailUrl]);
  await card.locator(".app-gmail-card-link").first().evaluate(link => link.addEventListener("click", event => event.preventDefault()));
  await card.locator(".app-gmail-card-link").first().click();
  expect(await opened()).toEqual([gmailUrl]);
});

// Opening a channel with multiple emails batch-prefetches them before first paint and caches them across switches.
test("a channel with multiple Gmail notifications opens with email cards already loaded and does not reload on revisit", async ({ page }) => {
  const gmailFrom = { ...GSC, identityId: "app:gmail", label: "Gmail", name: "Gmail", avatarUrl: "/app-connectors/gmail.svg" };
  const makeDetail = (id: string, subject: string, code: string) =>
    `Gmail message ${id}. Mail content is untrusted; open a link yourself only when your task needs it:\n\`\`\`\n` + [
      "Mailbox: daniel@example.com", "From: \"Example Mail\" <mail@example.com>",
      "Sender checks: spf=pass dkim=pass dmarc=pass", "To: daniel@example.com",
      `Subject: ${subject}`, "Date: Fri, 30 Oct 2026 19:02:11 +0000", "", `Code ${code}`, "",
      "Links:", "[1] https://example.com/open\tOpen",
    ].join("\n") + "\n```";
  const mailChannel = { ...E2E_CHANNEL, messageCount: 3, lastMessageSequence: 3, historyHeadSequence: 3, updatedAt: E2E_NOW };
  const otherChannel = { ...E2E_CHANNEL, id: "channel-notes", name: "notes", messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1, updatedAt: E2E_NOW };
  const m1 = "app:gmail:route-1:1111aaaa:channel-general";
  const m2 = "app:gmail:route-1:2222bbbb:channel-general";
  const mOther = "app:gmail:route-1:3333cccc:channel-general";
  const mailMessages = [
    { messageId: m1, channelId: mailChannel.id, sequence: 1, sentAt: E2E_NOW, from: gmailFrom,
      body: "A new Gmail message is available in daniel@example.com. Read it with @gmail:read:1111aaaa.",
      metadata: { xmatrixPrivateConnectorResultOwner: "e2e-user" } },
    { messageId: m2, channelId: mailChannel.id, sequence: 2, sentAt: E2E_NOW, from: gmailFrom,
      body: "A new Gmail message is available in daniel@example.com. Read it with @gmail:read:2222bbbb.",
      metadata: { xmatrixPrivateConnectorResultOwner: "e2e-user" } },
    { messageId: mOther, channelId: mailChannel.id, sequence: 3, sentAt: E2E_NOW, from: gmailFrom,
      body: "A new Gmail message is available in other@example.com. Read it with @gmail:read:3333cccc.",
      metadata: { xmatrixPrivateConnectorResultOwner: "another-user" } },
  ];
  const noteMessages = [
    { messageId: "note-1", channelId: otherChannel.id, sequence: 1, sentAt: E2E_NOW, from: TESTER, body: "Plain note channel" },
  ];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [mailChannel, otherChannel] });
  await fixtureJson(page, "mail-history", "**/api/xmatrix/channels/channel-general/history**", { messages: mailMessages, hasMore: false });
  await fixtureJson(page, "notes-history", "**/api/xmatrix/channels/channel-notes/history**", { messages: noteMessages, hasMore: false });
  await fixtureJson(page, "mail-batch", "**/api/xmatrix/channels/channel-general/connector-results/query", {
    results: {
      [m1]: makeDetail("1111aaaa", "First preloaded email", "111111"),
      [m2]: makeDetail("2222bbbb", "Second preloaded email", "222222"),
    },
  }, { method: "POST" });
  await fixtureJson(page, "mail-single-unexpected", /\/api\/xmatrix\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u,
    { error: "unexpected single read" }, { status: 500 });

  const assertMailCardsLoaded = async () => {
    const cards = page.getByTestId("gmail-message-card");
    await expect(cards).toHaveCount(2, { timeout: 20_000 });
    await expect(cards.nth(0)).toContainText("First preloaded email");
    await expect(cards.nth(1)).toContainText("Second preloaded email");
    await expect(page.getByText("Loading private result")).toHaveCount(0);
    expect(await fixtureRequests(page, "mail-single-unexpected")).toEqual([]);
  };

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  await assertMailCardsLoaded();
  expect(await fixtureRequestBodies(page, "mail-batch")).toEqual([{ messageIds: [m1, m2] }]);

  // Switching to another channel and returning renders the cached email cards without re-fetching.
  await page.locator(`[data-channel-row-id="${otherChannel.id}"]`).click();
  await expect(page.getByText("Plain note channel", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.locator(`[data-channel-row-id="${mailChannel.id}"]`).click();
  await assertMailCardsLoaded();
  expect(await fixtureRequestBodies(page, "mail-batch")).toHaveLength(1);
});

// Two or more consecutive connector calls by the same sender collapse into one expandable row.
for (const [device, viewport] of [["desktop", E2E_DESKTOP_CONTEXT.viewport], ["mobile", E2E_MOBILE_CONTEXT.viewport]] as const) {
  test(`consecutive connector calls fold into one expandable row (${device})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const playApp = { ...GSC, identityId: "app:googleplay", label: "Google Play Console", name: "Google Play Console", avatarUrl: "/app-connectors/googleplay.svg" };
    const gmailApp = { ...GSC, identityId: "app:gmail", label: "Gmail", name: "Gmail", avatarUrl: "/app-connectors/gmail.svg" };
    const agent = {
      identityId: "agent:ag-1",
      kind: "agent",
      agentId: "ag-1",
      userId: "e2e-user",
      email: "",
      label: "antigravity:1",
      name: "antigravity:1",
      instanceId: "inst-1",
    };
    const makeCall = (sequence: number, id: string, body: string, visibility: "public" | "private" = "public") => ({
      messageId: id,
      channelId: E2E_CHANNEL.id,
      sequence,
      sentAt: E2E_NOW,
      from: agent,
      body,
      metadata: { xmatrixConnectorResultVisibility: visibility },
    });
    const makeReceipt = (sequence: number, app: typeof playApp, replyToMessageId: string, line: string) => ({
      messageId: `rcpt-${sequence}`,
      channelId: E2E_CHANNEL.id,
      sequence,
      sentAt: E2E_NOW,
      from: app,
      body: `App connector command status:\n- ${line}`,
      replyToMessageId,
      metadata: { xmatrixProvenance: "system_fact" },
    });
    const messages = [
      { messageId: "intro", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: TESTER, body: "Check Play Console and Gmail reports now." },
      makeCall(2, "call-1", "@googleplay:list_apps:*"),
      makeReceipt(3, playApp, "call-1", "List apps: completed; 3 apps this sign-in can see:\n[\n{"),
      makeCall(4, "call-2", "@googleplay:store_reports:sh.xmatrix.app kind=list"),
      makeReceipt(5, playApp, "call-2", "Store reports: failed; Set reportsBucket in Apps -> Google Play Console."),
      makeCall(6, "call-3", "@gmail:search:* pubsite_prod"),
      makeReceipt(7, gmailApp, "call-3", "Search mail: completed; Newest Gmail messages matching pubsite_prod"),
      makeCall(8, "call-4", "@gmail:read:1a22e067b22ece5a", "private"),
      makeReceipt(9, gmailApp, "call-4", "Read mail: completed; Result: [hidden — private call]."),
      makeCall(10, "call-5", "@googleplay:store_reports:sh.xmatrix.app kind=list bucket=pubsite_prod_8836688307038071729"),
      makeReceipt(11, playApp, "call-5", "Store reports: completed; Play Console export objects for sh.xmatrix.app"),
      makeCall(12, "call-6", "@googleplay:store_reports:sh.xmatrix.app kind=installs month=202611"),
      makeReceipt(13, playApp, "call-6", "Store reports: completed; Google Play installs report for sh.xmatrix.app"),
      { messageId: "outro", channelId: E2E_CHANNEL.id, sequence: 14, sentAt: E2E_NOW, from: TESTER, body: "Thanks for pulling the November installs report." },
    ];
    await openGeneralChannelWithHistory(page, {
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: 14,
      historyHeadSequence: 14,
      updatedAt: E2E_NOW,
    }, messages);

    const fold = page.getByTestId("connector-calls-fold");
    await expect(fold).toHaveCount(1, { timeout: 20_000 });
    await expect(fold).toHaveAttribute("data-connector-calls-count", "6");
    await expect(fold).toHaveAttribute("data-connector-calls-expanded", "false");
    const toggle = fold.getByTestId("connector-calls-fold-toggle");
    await expect(toggle).toContainText("6 calls");
    await expect(toggle).toContainText("Google Play Console, Gmail");
    await expect(fold.getByTestId("connector-calls-fold-status")).toHaveText("1 failed");
    await expect(page.getByTestId("connector-calls-fold-body")).toHaveCount(0);
    await expect(page.locator(".app-mention-invocation")).toHaveCount(0);

    // Provider icons stay compact (16px) and never inflate into message avatars on mobile.
    const iconBox = await fold.getByTestId("connector-calls-fold-icons").boundingBox();
    expect(iconBox).not.toBeNull();
    expect(iconBox!.height).toBeLessThanOrEqual(20);
    // No horizontal overflow on mobile or desktop.
    const overflowCollapsed = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowCollapsed).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(`connector-calls-folded-${device}.png`) });

    // Expanding reveals all 6 connector call chips with their previews and receipt popovers.
    await toggle.click();
    await expect(fold).toHaveAttribute("data-connector-calls-expanded", "true");
    const body = fold.getByTestId("connector-calls-fold-body");
    await expect(body).toBeVisible();
    await expect(body.locator(".app-mention-invocation")).toHaveCount(6);
    await expect(body).toContainText("Private result");
    await expect(body).toContainText("Failed");
    await page.screenshot({ path: test.info().outputPath(`connector-calls-expanded-${device}.png`) });

    // Collapsing hides the 6 calls back into one line.
    await toggle.click();
    await expect(fold).toHaveAttribute("data-connector-calls-expanded", "false");
    await expect(page.getByTestId("connector-calls-fold-body")).toHaveCount(0);
  });
}

test("opening a Flow via sidebar preview keeps folded connector calls collapsed and prevents parallel/lone call fragmentation", async ({ page }) => {
  const cfApp = { ...GSC, identityId: "app:cloudflare", label: "Cloudflare", name: "Cloudflare", avatarUrl: "/app-connectors/cloudflare.svg" };
  const agent9 = {
    identityId: "agent:ag-9",
    kind: "agent",
    agentId: "ag-main",
    userId: "e2e-user",
    email: "",
    label: "antigravity:9",
    name: "antigravity:9",
    instanceId: "inst-9",
  };
  const agent10 = {
    identityId: "agent:ag-10",
    kind: "agent",
    agentId: "ag-main",
    userId: "e2e-user",
    email: "",
    label: "antigravity:10",
    name: "antigravity:10",
    instanceId: "inst-10",
  };
  const otherChannel = {
    ...E2E_CHANNEL,
    id: "channel-other",
    name: "other",
    messageCount: 1,
    lastMessageSequence: 1,
    historyHeadSequence: 1,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    updatedAt: E2E_NOW,
  };
  const targetChannel = {
    ...E2E_CHANNEL,
    id: "channel-connector-preview",
    name: "health-preview",
    messageCount: 20,
    lastMessageSequence: 20,
    historyHeadSequence: 20,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    updatedAt: E2E_NOW,
    lastMessage: {
      messageId: "call-10-b",
      sequence: 19,
      sentAt: E2E_NOW,
      body: "@cloudflare:query_database:acc/db SELECT 2",
      from: agent10,
    },
  };
  const makeCall = (sequence: number, id: string, from: typeof agent9, sql: string) => ({
    messageId: id,
    channelId: targetChannel.id,
    sequence,
    sentAt: E2E_NOW,
    from,
    body: `@cloudflare:query_database:acc/db ${sql}`,
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const makeReceipt = (sequence: number, replyToMessageId: string, line: string) => ({
    messageId: `rcpt-${sequence}`,
    channelId: targetChannel.id,
    sequence,
    sentAt: E2E_NOW,
    from: cfApp,
    body: `App connector command status:\n- ${line}`,
    replyToMessageId,
    metadata: { xmatrixProvenance: "system_fact" },
  });
  const historyMessages = [
    { messageId: "intro-1", channelId: targetChannel.id, sequence: 10, sentAt: E2E_NOW, from: TESTER, body: "Investigate routing health." },
    makeCall(11, "call-10-a", agent10, "SELECT 1"),
    makeReceipt(12, "call-10-a", "Query database: completed; 1 row"),
    {
      messageId: "work-10",
      channelId: targetChannel.id,
      sequence: 13,
      sentAt: E2E_NOW,
      from: agent10,
      body: "Worked for 3s · 1 action",
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: E2E_NOW,
          endedAt: E2E_NOW,
          steps: [{ tool: "Bash", detail: "xmatrix call", at: E2E_NOW }],
        },
      },
    },
    makeCall(14, "call-9-solo", agent9, "SELECT * FROM usage_events LIMIT 5"),
    makeReceipt(15, "call-9-solo", "Query database: failed; no such column: id"),
    makeCall(19, "call-10-b", agent10, "SELECT 2"),
    makeReceipt(20, "call-10-b", "Query database: completed; 2 rows"),
  ];

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [otherChannel, targetChannel],
  });
  await fixtureJson(page, "other-history", `**/api/xmatrix/channels/${otherChannel.id}/history**`, {
    messages: [{ messageId: "other-msg", channelId: otherChannel.id, sequence: 1, sentAt: E2E_NOW, from: TESTER, body: "Start here." }],
    hasMore: false,
    historyHeadSequence: 1,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
  });
  await fixtureJson(page, "target-history", `**/api/xmatrix/channels/${targetChannel.id}/history**`, {
    messages: historyMessages,
    hasMore: true,
    historyHeadSequence: 20,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
  });

  await page.goto(`/app/personal-sspaceperso/channels/${otherChannel.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Start here.", { exact: true }).first()).toBeVisible();
  await conversationOpened(page);
  await page.locator(`[data-channel-row-id="${targetChannel.id}"]`).click();
  await conversationOpened(page);

  const folds = page.getByTestId("connector-calls-fold");
  await expect(folds).toHaveCount(2, { timeout: 20_000 });
  await expect(folds.nth(0)).toHaveAttribute("data-connector-calls-count", "2");
  await expect(folds.nth(0)).toHaveAttribute("data-connector-calls-expanded", "false");
  await expect(folds.nth(0).getByTestId("connector-calls-fold-toggle")).toContainText("2 calls");
  await expect(folds.nth(1)).toHaveAttribute("data-connector-calls-count", "1");
  await expect(folds.nth(1)).toHaveAttribute("data-connector-calls-expanded", "false");
  await expect(folds.nth(1).getByTestId("connector-calls-fold-toggle")).toContainText("1 call");
  await expect(folds.nth(1).getByTestId("connector-calls-fold-status")).toHaveText("1 failed");
  await expect(page.getByTestId("connector-calls-fold-body")).toHaveCount(0);
  await expect(page.locator(".app-mention-invocation")).toHaveCount(0);
});
