import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import type { Locator, Page } from "@playwright/test";
import * as Y from "yjs";

import { expect, test } from "./fixtures";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { pageDocument } from "./page-document-fixture";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  installWorkspaceStubs,
} from "./workspace-fixtures";

const PAGE_ID_GUIDE = "22222222-2222-4222-8222-222222222201";

const GUIDE_BODY = [
  "# Release Guide",
  "",
  "## 1. Rollout Order",
  "",
  "Deploy Hub first when authority changes are included, then ship Web to beta.xmatrix.sh.",
  "",
  "## 2. Canary Ratio",
  "",
  "Hold 5% traffic for 2 hours and watch 5xx rates before expanding to 20% and 100%.",
  "",
  "## 3. Verification",
  "",
  "Confirm the live Worker revision matches the released commit and verify inline comments.",
  "",
].join("\n");

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
});

async function mountOutlinePageSocket(browser: Page, doc: Y.Doc) {
  await browser.routeWebSocket(/\/ws\/pages\//u, async (ws) => {
    const pushBinary = (payload: Uint8Array) => ws.send(Buffer.from(payload));
    pushBinary(encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, doc)));
    const sessionFrame = encoding.createEncoder();
    encoding.writeVarUint(sessionFrame, 2);
    encoding.writeVarString(sessionFrame, JSON.stringify({ type: "session", headRevision: 2, canEdit: true }));
    pushBinary(encoding.toUint8Array(sessionFrame));
    ws.onMessage((incoming) => {
      if (typeof incoming === "string") return;
      const dec = decoding.createDecoder(new Uint8Array(incoming));
      if (decoding.readVarUint(dec) !== 0) return;
      const out = encoding.createEncoder();
      encoding.writeVarUint(out, 0);
      syncProtocol.readSyncMessage(dec, out, doc, ws);
      if (encoding.length(out) > 1) pushBinary(encoding.toUint8Array(out));
    });
  });
}

async function expectFlatRightOutline(outline: Locator, expectedHeadings: readonly string[]) {
  await expect(outline).toBeVisible({ timeout: 20_000 });
  await expect(outline.getByTestId("outline-heading-item")).toHaveText([...expectedHeadings]);
  const computed = await outline.evaluate((el) => {
    const style = getComputedStyle(el);
    return { float: style.float, boxShadow: style.boxShadow };
  });
  expect(computed.float).toBe("right");
  expect(computed.boxShadow).toBe("none");
}

test("Channel renders a flat-paper float-right TOC from real headings, collapses cleanly, and preserves outer details", async ({ page }) => {
  const channelWithHeadings = {
    ...E2E_CHANNEL,
    id: "channel-toc",
    name: "release-outline",
    title: "release-outline",
    summary: "Canary stays at 5% for 2 hours before expanding.",
    messageCount: 2,
    historyHeadSequence: 2,
  };
  const channelWithoutHeadings = {
    ...E2E_CHANNEL,
    id: "channel-plain",
    name: "plain-chat",
    title: "plain-chat",
    messageCount: 1,
    historyHeadSequence: 1,
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channelWithHeadings, channelWithoutHeadings],
  });

  await fixtureJson(page, "history-toc", "**/api/xmatrix/channels/channel-toc/history**", {
    messages: [
      {
        messageId: "m-1",
        channelId: "channel-toc",
        sequence: 1,
        body: [
          "## 1. Background",
          "",
          "```bash",
          "# shell comment must not appear in outline",
          "```",
          "",
          "Initial rollout preparation is green across CI and staging checks.",
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-2",
        channelId: "channel-toc",
        sequence: 2,
        body: [
          "## 2. Rollout Plan",
          "",
          "Start with 5% traffic for 2 hours, then widen to 20% and full production.",
          "",
          "### 2.1 Rollback Guard",
          "",
          "Revert immediately if 5xx exceeds 0.5% or P99 latency doubles.",
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });

  await fixtureJson(page, "history-plain", "**/api/xmatrix/channels/channel-plain/history**", {
    messages: [
      {
        messageId: "m-plain-1",
        channelId: "channel-plain",
        sequence: 1,
        body: "Just a quick status check without headings.",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-toc");
  const outline = page.getByTestId("document-heading-outline");
  await expectFlatRightOutline(outline, ["1. Background", "2. Rollout Plan", "2.1 Rollback Guard"]);

  // Outer right-hand Summary & Collaborators remain visible alongside the outline
  await expect(
    page.getByRole("complementary", { name: "Channel details" }).getByText("Canary stays at 5% for 2 hours"),
  ).toBeVisible();

  // Manual collapse shrinks to hairline ticks and expands back cleanly
  await page.getByTestId("outline-collapse-btn").click();
  const collapsed = page.getByTestId("document-heading-outline-collapsed");
  await expect(collapsed).toBeVisible();
  expect(await collapsed.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");

  await page.getByTestId("outline-expand-btn").click();
  await expect(outline).toBeVisible();

  // Clicking a heading selects it without error
  await outline.getByTestId("outline-heading-item").nth(2).click();
  await expect(
    page.locator(".app-message-timeline").getByText("Revert immediately if 5xx exceeds 0.5%"),
  ).toBeVisible();

  // Switching to a plain channel (< 2 headings) hides the TOC
  await page.locator("[data-channel-row-id='channel-plain']").click();
  await expect(
    page.locator(".app-message-timeline").getByText("Just a quick status check without headings."),
  ).toBeVisible();
  await expect(page.getByTestId("document-heading-outline")).toHaveCount(0);
});

test("Page renders a flat-paper float-right TOC projected from live headings with collapse and jump", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });

  const guideMeta = {
    pageId: PAGE_ID_GUIDE,
    parentPageId: null,
    title: "Release Guide",
    position: "V",
    accessMode: "open",
    headRevision: 2,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: E2E_NOW,
  };

  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [guideMeta],
  });
  await fixtureJson(page, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links(?:\?.*)?$/u, {
    links: [],
  });
  await fixtureJson(page, "page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/live$/u, {
    protocol: "xmatrix-page-v2.ticket",
    socketPath: `/ws/pages/space-personal/${PAGE_ID_GUIDE}`,
    canEdit: true,
    headRevision: 2,
  });
  await fixtureJson(page, "page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/read$/u, { revision: 2 });
  await fixtureJson(page, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: PAGE_ID_GUIDE,
    headRevision: 2,
    blocks: [],
  });
  await fixtureJson(page, "page-doc", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${PAGE_ID_GUIDE}$`, "u"), {
    page: {
      ...guideMeta,
      body: GUIDE_BODY,
      revisionInfo: { revision: 2, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  });

  await mountOutlinePageSocket(page, pageDocument(GUIDE_BODY));

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Pages", exact: true }).first().click();
  await page.getByTestId("page-tree").locator(".app-page-row-title", { hasText: "Release Guide" }).click();
  await expect(page.locator(".page-document")).toBeVisible({ timeout: 20_000 });

  const outline = page.getByTestId("document-heading-outline");
  await expectFlatRightOutline(outline, ["Release Guide", "1. Rollout Order", "2. Canary Ratio", "3. Verification"]);

  // Outer right-hand Summary & Collaborators drawer renders alongside the float-right TOC
  const pageDetails = page.getByTestId("page-details-drawer");
  await expect(pageDetails).toBeVisible();
  await expect(pageDetails.getByText("Deploy Hub first when authority changes are included")).toBeVisible();
  await expect(pageDetails.getByText("E2E Tester")).toBeVisible();

  await outline.getByTestId("outline-heading-item").nth(3).click();
  await page.getByTestId("outline-collapse-btn").click();
  await expect(page.getByTestId("document-heading-outline-collapsed")).toBeVisible();
  await page.getByTestId("outline-expand-btn").click();
  await expect(outline).toBeVisible();

  // Toggling Page details hides and restores the outer drawer cleanly
  const detailsBtn = page.getByRole("button", { name: "Page details" });
  await detailsBtn.click();
  await expect(pageDetails).toHaveCount(0);
  await detailsBtn.click();
  await expect(pageDetails).toBeVisible();
});
