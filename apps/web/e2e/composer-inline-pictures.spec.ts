import { channelMediaFixture } from "./channel-media-fixture";
import { createHash } from "node:crypto";
import { expect, test, type Locator, type Page } from "./fixtures";
import { expectZeroFlickerImageProbe, startImageVisibilityProbe, stopImageVisibilityProbe } from "./image-visibility-probe";
import { videoFixture } from "./recorded-video";
import { fixtureJson, fixtureRequestBodies, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_USER_SENDER, openGeneralChannelWithHistory } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

// Two pixels of different colours, so the rows show which picture is which.
const RED = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const BLUE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==";
const png = (name: string, data: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(data, "base64") });

/** Paste one PNG via DataTransfer.items (empty `files`, as some browsers do for screenshots). */
async function pasteClipboardPng(composer: Locator, data: string, name: string) {
  await composer.evaluate((el, payload) => {
    const bytes = Uint8Array.from(atob(payload.b64), (ch) => ch.charCodeAt(0));
    const file = new File([bytes], payload.name, { type: "image/png" });
    const clipboardData = {
      files: [],
      items: [{ kind: "file", type: "image/png", getAsFile: () => file }],
      getData: () => "",
    };
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
    el.dispatchEvent(event);
  }, { b64: data, name });
}

async function openComposer(
  page: Page,
  history: Parameters<typeof openGeneralChannelWithHistory>[2] = [],
  options?: { holdUploadIntent?: boolean; holdSend?: boolean; firstBody?: string },
) {
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, history);
  await fixtureRule(page, {
    id: "picture-intent",
    pattern: "**/relay-v2/private-r2/upload-intents",
    method: "POST",
    responder: { kind: "relayV2UploadIntent", ...(options?.holdUploadIntent ? { held: true } : {}) },
  });
  await fixtureJson(page, "picture-ref", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "picture-bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
  if (options?.holdSend) {
    await fixtureRule(page, {
      id: "picture-send",
      pattern: `**/channels/${E2E_CHANNEL.id}/messages`,
      method: "POST",
      responder: { kind: "deferred", status: 200, body: {} },
    });
  } else {
    const path = `**/channels/${E2E_CHANNEL.id}/messages`;
    const message = { messageId: "picture-block", channelId: E2E_CHANNEL.id, entityVersion: 1,
      sequence: history.length + 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body: options?.firstBody };
    await fixtureJson(page, "picture-send", path, { message }, { method: "POST" });
    await fixtureJson(page, "picture-bind", `${path}/picture-block/attachments`, {}, { method: "POST" });
    await fixtureRule(page, { id: "picture-edit", pattern: `${path}/picture-block`, method: "PATCH",
      responder: { kind: "messageEdit", message: { ...message, entityVersion: 2 } } });
  }
  if (history.length > 0) {
    await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  }
  return page.getByTestId("document-tail-slot").locator("[data-live-block-editor]").first();
}

// Pictures uploaded in the borderless editor embed inline and send with their attachments.
test("attaching pictures inserts inline references and sends attachments cleanly", async ({ page }) => {
  const composer = await openComposer(page, [], { firstBody: "Before" });
  await composer.click();
  await page.keyboard.insertText("Before ");
  await expect(composer).toHaveAttribute("data-live-block-id", "picture-block");
  const input = page.locator('input[type="file"]').first();
  const files = [png("red.png", RED), png("blue.png", BLUE)];
  await input.setInputFiles(files);
  await expect(composer.getByTestId("live-block-inline-image")).toHaveCount(2);
  await expect(composer.locator('img[alt="red.png"]')).toHaveAttribute("src", /^blob:/u);
  await expect(composer.locator('img[alt="blue.png"]')).toHaveAttribute("src", /^blob:/u);
  // True WYSIWYG: raw markdown image syntax must never leak into the visible prose, and images must not duplicate below.
  await expect(composer).not.toContainText("attachment:");
  await expect(page.getByTestId("live-block-attachments")).toHaveCount(0);
  await composer.press("ControlOrMeta+Enter");
  expect(await fixtureRequestBodies(page, "picture-send")).toEqual([expect.objectContaining({ body: "Before" })]);
  await expect.poll(() => fixtureRequestBodies(page, "picture-edit")).toEqual([expect.objectContaining({ baseBody: "Before" })]);
  const body = String((await fixtureRequestBodies(page, "picture-edit"))[0]!.body);
  const bindings = await fixtureRequestBodies(page, "picture-bind");
  expect(bindings).toHaveLength(1);
  const sent = bindings[0] as {
    attachments: Array<{ attachmentId: string; name: string }>;
  };
  const pictures = files.map(({ name, buffer }) => ({ name, ...channelMediaFixture(name, buffer) }));
  expect(sent.attachments).toEqual(pictures.map(({ name, contentHash }) =>
    expect.objectContaining({ name, attachmentId: expect.any(String), contentHash })));
  // Adjacent pictures retain their order and refer to the bound content, never draft IDs.
  const ids = sent.attachments.map(item => item.attachmentId);
  expect(new Set(ids).size).toBe(2);
  expect(body.replace(/[ \t]+\n/u, "\n")).toBe(`Before\n\n${pictures.map(item => item.markdown).join("")}`);
  for (const id of ids) expect(body).not.toContain(id);
});

test("two videos keep their order and words typed while both uploads are in flight", async ({ page }) => {
  const landscape = videoFixture({ width: 1920, height: 1080 });
  const portrait = videoFixture({ width: 1080, height: 1920 });
  const words = "Keep the opening and trim the second clip.";
  const expected = `${channelMediaFixture("portrait.webm", portrait).markdown}${channelMediaFixture("landscape.webm", landscape).markdown}\n\n${words}`;
  const composer = await openComposer(page, [], { holdUploadIntent: true, firstBody: expected });
  // Finish the second selection first, even if preparing its bytes takes longer.
  await fixtureRule(page, {
    id: "portrait-intent",
    pattern: "**/relay-v2/private-r2/upload-intents",
    method: "POST",
    responder: { kind: "relayV2UploadIntent", held: true, forContentHash: createHash("sha256").update(portrait).digest("hex") },
  });
  await composer.click();
  await page.locator('input[type="file"]').first().setInputFiles([
    { name: "portrait.webm", mimeType: "video/webm", buffer: portrait },
    { name: "landscape.webm", mimeType: "video/webm", buffer: landscape },
  ]);
  await expect(composer.getByTestId("live-block-upload-placeholder")).toHaveCount(2);
  await page.keyboard.type(words);
  await expect(composer).toContainText(words);
  await releaseFixture(page, "picture-intent");
  await expect(composer.getByTestId("live-block-inline-video")).toHaveCount(1);
  await expect(composer.getByTestId("live-block-upload-placeholder")).toHaveCount(1);
  await releaseFixture(page, "portrait-intent");
  await expect(composer.getByTestId("live-block-inline-video")).toHaveCount(2);
  await expect(composer).toContainText(words);
  await composer.press("ControlOrMeta+Enter");
  await expect.poll(() => fixtureRequestBodies(page, "picture-send")).toEqual([expect.objectContaining({
    body: expected,
    attachments: [
      expect.objectContaining({ name: "portrait.webm", mimeType: "video/webm" }),
      expect.objectContaining({ name: "landscape.webm", mimeType: "video/webm" }),
    ],
  })]);
});

// A message draws the pictures its words name where they were put, adjacent ones as one row; others stay under it.
test("a message draws its pictures where its words put them", async ({ page }) => {
  const attachment = (id: string, name: string, data: string) => ({ id, kind: "image", name, mimeType: "image/png", size: 68,
    dataUrl: `data:image/png;base64,${data}` });
  await openComposer(page, [{ messageId: "m-pictures", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER,
    body: "看这两张：\n\n![red.png](attachment:1)\n![blue.png](attachment:2)\n\n还有这张\n\n![third.png](attachment:3)\n\n完",
    attachments: [attachment("a1", "red.png", RED), attachment("a2", "blue.png", BLUE), attachment("a3", "third.png", RED),
      attachment("a4", "extra.png", BLUE)] }]);
  const body = page.locator("[data-message-body='m-pictures']");
  const rows = body.locator(".message-picture-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator(".message-picture")).toHaveCount(2);
  await expect(rows.nth(1).locator(".message-picture")).toHaveCount(1);
  const order = await body.locator(".rich-message > *").evaluateAll((nodes) => nodes.map((node) =>
    node.classList.contains("message-picture-row") ? `row:${node.querySelectorAll(".message-picture").length}` : node.textContent?.trim()));
  expect(order).toEqual(["看这两张：", "row:2", "还有这张", "row:1", "完"]);
  // The attachment the words do not name stays under them.
  await expect(page.getByRole("button", { name: "Open extra.png" })).toHaveCount(1);
  await expect(body.getByRole("button", { name: "Open extra.png" })).toHaveCount(0);
  await body.locator("..").screenshot({ path: test.info().outputPath("message-pictures.png") });
});

// Attachment fallback follows the pictures actually rendered, including Markdown
// literals, references and the disclosure/plain-text paths.
test("literal picture syntax and quoted passages keep their attachments available", async ({ page }) => {
  const bodies = [
    "```md\n![red.png](attachment:1)\n```",
    "    ![red.png](attachment:1)",
    "> ![red.png](attachment:1)\n\n— [Elsewhere](https://xmatrix.sh/app/s/channels/c#message:m1)\n\nWords",
  ];
  await openComposer(page, bodies.map((body, index) => ({ messageId: `literal-${index}`, channelId: E2E_CHANNEL.id,
    sequence: index + 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body,
    attachments: [{ id: `literal-file-${index}`, kind: "image", name: "red.png", mimeType: "image/png", size: 68,
      dataUrl: `data:image/png;base64,${RED}` }] })));
  for (let index = 0; index < bodies.length; index += 1) {
    const row = page.locator(`[id="message:literal-${index}"]`);
    await expect(row.getByRole("button", { name: "Open red.png" })).toHaveCount(1);
    await expect(row.locator(".message-picture")).toHaveCount(0);
  }
});

test("Markdown image references consume a file once where they render", async ({ page }) => {
  await openComposer(page, [{ messageId: "reference-picture", channelId: E2E_CHANNEL.id, sequence: 1,
    sentAt: E2E_NOW, from: E2E_USER_SENDER, body: "![red.png][photo]\n\n[photo]: attachment:1",
    attachments: [{ id: "reference-file", kind: "image", name: "red.png", mimeType: "image/png", size: 68,
      dataUrl: `data:image/png;base64,${RED}` }] }]);
  const row = page.locator('[id="message:reference-picture"]');
  await expect(row.locator(".message-picture").getByRole("button", { name: "Open red.png" })).toHaveCount(1);
  await expect(row.getByRole("button", { name: "Open red.png" })).toHaveCount(1);
});

test("a picture on a huge message stays one attachment in plain text", async ({ page }) => {
  await openComposer(page, [{ messageId: "long-picture", channelId: E2E_CHANNEL.id, sequence: 1,
    sentAt: E2E_NOW, from: E2E_USER_SENDER, body: `${"Long message. ".repeat(4_000)}\n\n![red.png](attachment:1)`,
    attachments: [{ id: "long-file", kind: "image", name: "red.png", mimeType: "image/png", size: 68,
      dataUrl: `data:image/png;base64,${RED}` }] }]);
  const row = page.locator('[id="message:long-picture"]');
  await expect(row.getByRole("button", { name: "Show more" })).toHaveCount(0);
  await expect(row.locator(".message-plain-text")).toHaveCount(1);
  await expect(row.getByRole("button", { name: "Open red.png" })).toHaveCount(1);
});

// The borderless editor must not turn an example in code into a picture attachment.
test("attachment examples in literal Markdown remain text through editing and sending", async ({ page }) => {
  const composer = await openComposer(page, [], { firstBody: "`" });
  await composer.click();
  await page.keyboard.type("```md ");
  await page.keyboard.type("![example.png](attachment:1)");
  await expect(composer).toContainText("![example.png](attachment:1)");
  await composer.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "picture-edit")).at(-1)?.body)
    .toContain("![example.png](attachment:1)");
  for (const edit of await fixtureRequestBodies(page, "picture-edit")) expect(edit.attachments ?? []).toEqual([]);
});

test("pasting a clipboard image via DataTransfer.items (with empty files) uploads, previews, and sends in LiveBlockEditor", async ({ page }) => {
  const composer = await openComposer(page, [], {
    firstBody: channelMediaFixture("clipboard-shot.png", Buffer.from(RED, "base64")).markdown,
  });
  await composer.click();
  await pasteClipboardPng(composer, RED, "clipboard-shot.png");
  await expect(composer.getByTestId("live-block-inline-image")).toHaveCount(1);
  await expect(composer.locator('img[alt="clipboard-shot.png"]')).toHaveAttribute("src", /^blob:/u);
  await expect(composer).not.toContainText("attachment:");
  await expect(page.getByTestId("live-block-attachments")).toHaveCount(0);
  await expect(page.getByTestId("live-block-send-button")).toHaveCount(0);
  await expect.poll(() => fixtureRequestBodies(page, "picture-send"), { timeout: 5_000 }).toEqual([expect.objectContaining({
    body: channelMediaFixture("clipboard-shot.png", Buffer.from(RED, "base64")).markdown,
    attachments: [expect.objectContaining({ name: "clipboard-shot.png" })],
  })]);
});

test("attaching a video in LiveBlockEditor renders an inline document video node and sends it", async ({ page }) => {
  const composer = await openComposer(page, [], { firstBody: "Demo clip" });
  await composer.click();
  await page.keyboard.insertText("Demo clip");
  await expect(composer).toHaveAttribute("data-live-block-id", "picture-block");
  const input = page.locator('input[type="file"]').first();
  const buffer = Buffer.from("00000018667479706d703432", "hex");
  await input.setInputFiles({ name: "demo.mp4", mimeType: "video/mp4", buffer });
  const preview = composer.getByTestId("live-block-inline-video");
  await expect(preview).toBeVisible();
  await expect(preview.locator("video")).toHaveAttribute("src", /^blob:/u);
  await expect(page.getByTestId("live-block-attachments")).toHaveCount(0);
  await expect(page.getByTestId("live-block-send-button")).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "picture-send")).toEqual([expect.objectContaining({ body: "Demo clip" })]);
  await expect.poll(() => fixtureRequestBodies(page, "picture-edit"), { timeout: 6_000 }).toEqual([expect.objectContaining({
    baseBody: "Demo clip", body: `Demo clip\n\n${channelMediaFixture("demo.mp4", buffer).markdown}`,
  })]);
  expect(await fixtureRequestBodies(page, "picture-bind")).toEqual([expect.objectContaining({
    attachments: [expect.objectContaining({ name: "demo.mp4", mimeType: "video/mp4" })],
  })]);
});

test("video upload shows an inline placeholder with live progress immediately and keeps typing below", async ({ page }) => {
  const composer = await openComposer(page, [], { holdUploadIntent: true, holdSend: true });
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({ name: "in-flight.mp4", mimeType: "video/mp4", buffer: Buffer.from("00000018667479706d703432", "hex") });

  const placeholder = composer.getByTestId("live-block-upload-placeholder");
  await expect(placeholder).toBeVisible();
  await expect(placeholder.locator("video")).toHaveAttribute("src", /^blob:/u);
  await expect(placeholder.getByRole("progressbar")).toBeVisible();
  await expect(placeholder.getByRole("progressbar")).toHaveAttribute("aria-label", /in-flight\.mp4/u);

  // Caret is below the placeholder: typing must work while upload is in flight.
  await page.keyboard.type("while uploading");
  await expect(composer).toContainText("while uploading");

  // Blurring the editor while a video is uploading must not cancel or hide the placeholder.
  await composer.evaluate((el) => (el as HTMLElement).blur());
  await expect(placeholder).toBeVisible();

  await releaseFixture(page, "picture-intent");
  await expect(composer.getByTestId("live-block-inline-video")).toBeVisible();
  await expect(composer.getByTestId("live-block-upload-placeholder")).toHaveCount(0);
});

test("pasting an image into a new channel leaves a typing line below the placeholder", async ({ page }) => {
  const composer = await openComposer(page, [], { holdUploadIntent: true, holdSend: true });
  await composer.click();
  await pasteClipboardPng(composer, RED, "shot.png");
  await expect(composer.getByTestId("live-block-inline-image")).toHaveCount(1);
  await expect(composer.getByTestId("live-block-uploading")).toBeVisible();
  await page.keyboard.type("caption under image");
  await expect(composer).toContainText("caption under image");
  await releaseFixture(page, "picture-intent");
});

test("pasted in-editor image tiles match uploaded read-mode tiles with zero glass shadow or fill drift", async ({ page }) => {
  const composer = await openComposer(page, [{
    messageId: "m-uploaded-parity",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "![uploaded.png](attachment:1)",
    attachments: [{
      id: "uploaded-parity-img",
      kind: "image",
      name: "uploaded.png",
      mimeType: "image/png",
      size: 68,
      dataUrl: `data:image/png;base64,${RED}`,
    }],
  }], { holdSend: true });
  await composer.click();
  await pasteClipboardPng(composer, BLUE, "pasted.png");
  const readTile = page.locator("[data-message-body='m-uploaded-parity'] .message-image-attachment").first();
  const editTile = composer.getByTestId("live-block-inline-image").first();
  await expect(readTile).toBeVisible();
  await expect(editTile).toBeVisible();
  await expect(editTile.locator('img[alt="pasted.png"]')).toHaveAttribute("src", /^blob:/u);
  const measure = (el: HTMLElement) => {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      boxShadow: cs.boxShadow,
      backdropFilter: cs.backdropFilter,
      backgroundColor: cs.backgroundColor,
      borderRadius: cs.borderRadius,
      borderTopWidth: cs.borderTopWidth,
      borderTopColor: cs.borderTopColor,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  };
  const readStyle = await readTile.evaluate(measure);
  const editStyle = await editTile.evaluate(measure);
  expect(readStyle.boxShadow).toBe("none");
  expect(editStyle.boxShadow).toBe("none");
  expect(readStyle.backdropFilter).toBe("none");
  expect(editStyle.backdropFilter).toBe("none");
  expect(readStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(editStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(editStyle).toEqual(readStyle);
});

test("pasting an image into an existing Flow block never disappears or flashes a skeleton across upload and auto-commit", async ({ page }) => {
  const shot = channelMediaFixture("edit-shot.png", Buffer.from(RED, "base64"));
  const savedBody = `Original block text\n\n${shot.markdown}`;
  const existingMessage = {
    messageId: "m-edit-paste",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    entityVersion: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "Original block text",
    reactions: [],
    annotations: [],
  };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [existingMessage]);
  await fixtureRule(page, {
    id: "edit-paste-intent",
    pattern: "**/relay-v2/private-r2/upload-intents",
    method: "POST",
    responder: { kind: "relayV2UploadIntent" },
  });
  await fixtureJson(page, "edit-paste-ref", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "edit-paste-bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
  await fixtureJson(
    page,
    "edit-paste-attach",
    `**/channels/${E2E_CHANNEL.id}/messages/m-edit-paste/attachments`,
    { ok: true },
    { method: "POST" },
  );
  await fixtureJson(
    page,
    "edit-paste-patch",
    `**/channels/${E2E_CHANNEL.id}/messages/m-edit-paste`,
    {
      message: {
        ...existingMessage,
        entityVersion: 2,
        editedAt: E2E_NOW,
        body: savedBody,
      },
    },
    { method: "PATCH" },
  );

  // Promote the resting block to the live editor and paste an image.
  const row = page.locator('[id="message:m-edit-paste"]');
  await row.getByText("Original block text").click();
  const editor = row.locator('[data-live-block-editor="edit"]');
  await expect(editor).toBeVisible();
  await pasteClipboardPng(editor, RED, "edit-shot.png");

  const imgLocator = row.locator('img[alt="edit-shot.png"]');
  await expect(imgLocator).toBeVisible();

  // Monitor every animation frame + DOM mutation across upload, auto-commit, and server reply.
  await startImageVisibilityProbe(page, {
    key: "edit-paste",
    alt: "edit-shot.png",
    rootSelector: '[id="message:m-edit-paste"]',
    observeMutations: true,
  });

  // Wait for auto-commit (attach + PATCH) to finish and settle.
  await expect.poll(async () => (await fixtureRequestBodies(page, "edit-paste-attach")).length, { timeout: 6_000 }).toBe(1);
  await expect.poll(() => fixtureRequestBodies(page, "edit-paste-patch"), { timeout: 6_000 })
    .toEqual([expect.objectContaining({ body: savedBody })]);
  await page.waitForTimeout(300);

  const probe = await stopImageVisibilityProbe(page, "edit-paste");
  expectZeroFlickerImageProbe(probe, { requireSameElement: true });
});

test("pasting an image in the tail editor and sending via Cmd+Enter hands off to the timeline row with zero disappearance or skeleton flash", async ({ page }) => {
  const bytes = Buffer.from(BLUE, "base64");
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, []);
  await fixtureRule(page, {
    id: "picture-intent",
    pattern: "**/relay-v2/private-r2/upload-intents",
    method: "POST",
    responder: { kind: "relayV2UploadIntent" },
  });
  await fixtureJson(page, "picture-ref", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "picture-bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
  await fixtureRule(page, {
    id: "picture-send",
    pattern: `**/channels/${E2E_CHANNEL.id}/messages`,
    method: "POST",
    responder: {
      kind: "deferred",
      status: 200,
      json: {
        message: {
          messageId: "m-tail-paste-1",
          channelId: E2E_CHANNEL.id,
          sequence: 1,
          entityVersion: 1,
          sentAt: E2E_NOW,
          from: E2E_USER_SENDER,
          body: channelMediaFixture("tail-shot.png", bytes).markdown,
          reactions: [],
          annotations: [],
          attachments: [{
            id: "att-tail-server-1",
            kind: "image",
            name: "tail-shot.png",
            mimeType: "image/png",
            size: bytes.length,
            version: 1,
            contentHash,
            objectKey: `objects/${contentHash}`,
          }],
        },
      },
    },
  });
  const composer = page.locator('[data-live-block-editor="insert"]').first();
  await composer.click();
  await pasteClipboardPng(composer, BLUE, "tail-shot.png");
  await expect(composer.locator('img[alt="tail-shot.png"]')).toBeVisible();
  await expect(composer.getByTestId("live-block-uploading")).toHaveCount(0);

  // Start frame-level probe across the entire tail -> pending row -> confirmed row handoff.
  await startImageVisibilityProbe(page, { key: "tail-paste", alt: "tail-shot.png" });

  await composer.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "picture-send")).length, { timeout: 5_000 }).toBe(1);
  // Give the pending row several animation frames while POST /messages is held.
  await page.waitForTimeout(200);
  await releaseFixture(page, "picture-send");
  await expect(page.locator('[id="message:m-tail-paste-1"] img[alt="tail-shot.png"]')).toBeVisible();
  await page.waitForTimeout(250);

  const probe = await stopImageVisibilityProbe(page, "tail-paste");
  expectZeroFlickerImageProbe(probe);
});
