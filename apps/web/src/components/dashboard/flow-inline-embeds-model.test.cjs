"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  parseConnectorEmbedCode,
  parseConnectorEmbedHref,
  planMessageParagraphEmbeds,
  planProseMirrorParagraphEmbeds,
} = require("./flow-inline-embeds-model.ts");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");

const PAGE_ID = "11508c6a-df7c-420f-b240-69f172adcefc";

test("parseConnectorEmbedHref and parseConnectorEmbedCode accept valid provider ids and reject unsafe schemes", () => {
  assert.equal(parseConnectorEmbedHref("xmatrix:connector/AppStoreConnect"), "appstoreconnect");
  assert.equal(parseConnectorEmbedHref("xmatrix:connector/bad/path"), null);
  assert.equal(parseConnectorEmbedHref("javascript:alert(1)"), null);
  assert.equal(parseConnectorEmbedCode("connector:appstoreconnect"), "appstoreconnect");
  assert.equal(parseConnectorEmbedCode("connector:foo bar"), null);
});

test("planMessageParagraphEmbeds places GitHub run, Connector group, and Memory embeds at their exact bullet paragraphs with zero tail leftovers", () => {
  const body = [
    "**iOS `1.0.7`（build `1062.1`）已提交 App Store 审核**：",
    "",
    "- **正式送审包**：通过 [iOS TestFlight #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646) 构建上传。",
    "- **版本与元数据**：已通过 [App Store Connect](xmatrix:connector/appstoreconnect) 补齐五语更新说明并挂载 build。",
    `- **Memory**：已更新 \`page:${PAGE_ID}#发布\`（r335）。`,
    "- **待完成**：等待 Apple 审核结果。",
  ].join("\n");

  const runSlip = {
    kind: "workflow_run",
    item: {
      id: "message:app:github:run:48809696646:ch-1",
      messageId: "app:github:run:48809696646:ch-1",
      body: "[iOS TestFlight #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646) · 已通过",
      sentAt: "2026-12-11T15:06:43.000Z",
      senderKind: "app",
      author: "GitHub",
      face: { kind: "app", id: "github", name: "GitHub" },
    },
  };
  const connectorGroup = {
    id: "connector-calls:message:c-1",
    messageId: "c-1",
    body: "@appstoreconnect:create_version:com.madebyrobot.nomadcafe 1.0.7",
    sentAt: "2026-12-11T15:07:03.000Z",
    senderKind: "agent",
    author: "antigravity:1",
    face: { kind: "agent", id: "a-1", name: "antigravity:1" },
    connectorCalls: [
      {
        id: "message:c-1",
        messageId: "c-1",
        body: "@appstoreconnect:create_version:com.madebyrobot.nomadcafe 1.0.7",
        sentAt: "2026-12-11T15:07:03.000Z",
        senderKind: "agent",
        author: "antigravity:1",
        face: { kind: "agent", id: "a-1", name: "antigravity:1" },
        connectorResults: [
          {
            id: "message:r-1",
            messageId: "r-1",
            body: "App connector command status:\n- App Store Connect create_version: completed; Created 1.0.7 — https://appstoreconnect.apple.com/apps/6798056938/distribution.",
            sentAt: "2026-12-11T15:07:11.000Z",
            senderKind: "app",
            author: "App Store Connect",
            face: { kind: "app", id: "appstoreconnect", name: "App Store Connect" },
          },
        ],
      },
    ],
  };
  const memoryEmbed = {
    pageId: PAGE_ID,
    blockId: "发布",
    key: `${PAGE_ID}#发布`,
    activity: "updated",
  };

  const layout = planMessageParagraphEmbeds({
    body,
    memoryEmbeds: [memoryEmbed],
    ownedGitHubSlips: [runSlip],
    ownedConnectorGroups: [connectorGroup],
  });

  const orderedSlots = [...layout.byParagraphOffset.entries()].sort((a, b) => a[0] - b[0]);
  assert.equal(orderedSlots.length, 3, "each of the 3 referencing bullets gets its own in-place slot");
  assert.equal(orderedSlots[0][1].githubSlips.length, 1);
  assert.equal(orderedSlots[1][1].connectorGroups.length, 1);
  assert.equal(orderedSlots[2][1].memoryEmbeds.length, 1);
  assert.equal(layout.unplacedMemoryEmbeds.length, 0);
  assert.equal(layout.unplacedGitHubSlips.length, 0);
  assert.equal(layout.unplacedConnectorGroups.length, 0);
});

test("planMessageParagraphEmbeds places two distant sections of the same page in separate paragraphs and deduplicates repeated mentions", () => {
  const body = [
    `First we updated \`page:${PAGE_ID}#架构\` for Mainland China GCJ-02.`,
    "",
    `Then we also mentioned \`page:${PAGE_ID}#架构\` again without duplicating.`,
    "",
    `Finally we updated \`page:${PAGE_ID}#发布\` for iOS 1.0.7.`,
  ].join("\n");

  const layout = planMessageParagraphEmbeds({
    body,
    memoryEmbeds: [
      { pageId: PAGE_ID, blockId: "架构", key: `${PAGE_ID}#架构` },
      { pageId: PAGE_ID, blockId: "发布", key: `${PAGE_ID}#发布` },
      { pageId: PAGE_ID, blockId: "未提及节", key: `${PAGE_ID}#未提及节` },
    ],
  });

  const orderedSlots = [...layout.byParagraphOffset.entries()].sort((a, b) => a[0] - b[0]);
  assert.equal(orderedSlots.length, 2);
  assert.deepEqual(orderedSlots[0][1].memoryEmbeds.map((m) => m.blockId), ["架构"]);
  assert.deepEqual(orderedSlots[1][1].memoryEmbeds.map((m) => m.blockId), ["发布"]);
  assert.deepEqual(layout.unplacedMemoryEmbeds.map((m) => m.blockId), ["未提及节"]);
});

test("planProseMirrorParagraphEmbeds matches planMessageParagraphEmbeds 1-to-1 with identical slotKeys and ordering", () => {
  const body = [
    "Intro paragraph without embeds.",
    "",
    `- Updated \`page:${PAGE_ID}#架构\` and [App Store Connect](xmatrix:connector/appstoreconnect).`,
    `- Built via [Run #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646).`,
    "",
    "Final paragraph below all embeds where the user clicks to edit.",
  ].join("\n");

  const items = {
    memoryEmbeds: [{ pageId: PAGE_ID, blockId: "架构", key: `${PAGE_ID}#架构`, activity: "updated" }],
    ownedGitHubSlips: [{
      kind: "workflow_run",
      item: {
        id: "message:app:github:run:48809696646:ch-1",
        messageId: "app:github:run:48809696646:ch-1",
        body: "[Run #62](https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/48809696646)",
        sentAt: "2026-12-11T15:06:43.000Z",
        senderKind: "app",
        author: "GitHub",
        face: { kind: "app", id: "github", name: "GitHub" },
      },
    }],
    ownedConnectorGroups: [{
      id: "connector-calls:message:c-1",
      messageId: "c-1",
      body: "@appstoreconnect:create_version:com.madebyrobot.nomadcafe 1.0.7",
      sentAt: "2026-12-11T15:07:03.000Z",
      senderKind: "agent",
      author: "antigravity:1",
      face: { kind: "agent", id: "a-1", name: "antigravity:1" },
    }],
  };

  const readLayout = planMessageParagraphEmbeds({ body, ...items });
  const pmDoc = markdownToPageDoc(body);
  const editPlacements = planProseMirrorParagraphEmbeds(pmDoc, items);

  assert.equal(editPlacements.length, readLayout.orderedSlots.length);
  assert.deepEqual(
    editPlacements.map((p) => p.slot.slotKey),
    readLayout.orderedSlots.map((s) => s.slotKey),
  );
  assert.ok(editPlacements.every((p) => p.paraEndPos > 0 && p.paraEndPos <= pmDoc.content.size));
});
