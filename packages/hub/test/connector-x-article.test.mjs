import assert from "node:assert/strict";
import { test } from "node:test";
import { compileXArticleMarkdown } from "../src/connectors/x-article.ts";
import { createXArticleActions } from "../src/connectors/actions/x-article.ts";
import { X_ACTIONS } from "../src/connectors/actions/x.ts";

const company = { id: "101", username: "company", generation: "company-grant-1" };
const validReceipt = `xm1.eyJ2ZXJzaW9uIjoxfQ.${"a".repeat(64)}`;

test("compileXArticleMarkdown compiles headings, lists, UTF-16 inline styles, links, code, tables, dividers, images and posts", () => {
  const md = [
    "# Main Heading",
    "",
    "🚀 **Bold** and *italic* with ~~old~~ and [docs](https://xmatrix.page).",
    "",
    "### Sub heading mapped to header-two",
    "",
    "- First item",
    "1. Ordered item",
    "> Quoted insight",
    "",
    "---",
    "",
    "```ts",
    "export const ok = true;",
    "```",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    "| Latency | 12ms |",
    "",
    "![Architecture diagram](image:arch)",
    "![Related post](post:1234567890)",
  ].join("\n");

  const compiled = compileXArticleMarkdown({
    title: "Engineering Deep Dive",
    markdown: md,
    coverMediaId: "700",
    imageMediaIds: { arch: "701" },
  });
  assert.equal(compiled.error, undefined);
  const { payload } = compiled;
  assert.equal(payload.title, "Engineering Deep Dive");
  assert.deepEqual(payload.cover_media, { media_category: "tweet_image", media_id: "700" });

  const types = payload.content_state.blocks.map(b => b.type);
  assert.deepEqual(types, [
    "header-one",
    "unstyled",
    "header-two",
    "unordered-list-item",
    "ordered-list-item",
    "blockquote",
    "atomic",
    "atomic",
    "atomic",
    "atomic",
    "atomic",
  ]);

  // Verify UTF-16 offsets after surrogate-pair emoji ("🚀 " is 3 UTF-16 code units!)
  const para = payload.content_state.blocks[1];
  assert.equal(para.text, "🚀 Bold and italic with old and docs.");
  assert.deepEqual(para.inline_style_ranges, [
    { offset: 3, length: 4, style: "bold" },
    { offset: 12, length: 6, style: "italic" },
    { offset: 24, length: 3, style: "strikethrough" },
  ]);
  assert.equal(para.entity_ranges.length, 1);
  assert.deepEqual(para.entity_ranges[0], { offset: 32, length: 4, key: 0 });
  assert.deepEqual(payload.content_state.entities[0], {
    key: "0",
    value: { type: "link", mutability: "mutable", data: { url: "https://xmatrix.page" } },
  });

  const entityTypes = payload.content_state.entities.map(e => e.value.type);
  assert.deepEqual(entityTypes, ["link", "divider", "markdown", "markdown", "image", "post"]);
  assert.deepEqual(payload.content_state.entities[4].value.data, {
    media_items: [{ media_category: "tweet_image", media_id: "701" }],
    caption: "Architecture diagram",
  });
  assert.deepEqual(payload.content_state.entities[5].value.data, { post_id: "1234567890" });
});

test("compileXArticleMarkdown rejects undeclared images, external image URLs, and unclosed code fences", () => {
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "![x](image:missing)", declaredImageKeys: [] }).error, /undeclared image:missing/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "![x](https://evil.example/a.png)" }).error, /not external URLs/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "```js\nconst x = 1;" }).error, /unclosed fenced code block/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "   " }).error, /at least one content block/u);
});

function articleFixture(responses = {}) {
  const calls = [], uploads = [];
  let nextMedia = 800;
  const context = {
    authorizeWrite: async () => undefined,
    x: {
      accounts: async () => [company],
      request: async (account, method, path, body) => {
        calls.push({ account, method, path, body });
        if (path === "/2/articles/draft") {
          if (responses.draft instanceof Error) throw responses.draft;
          return responses.draft ?? { data: { id: "9001", title: "My Article" } };
        }
        if (path.endsWith("/publish")) {
          if (responses.publish instanceof Error) throw responses.publish;
          return responses.publish ?? { data: { post_id: "9002" } };
        }
        throw new Error(`unexpected ${method} ${path}`);
      },
    },
    xMedia: {
      prepareUpload: async (_account, ref, options) => {
        assert.equal(options?.allow, "image");
        return { messageId: ref.messageId, attachmentId: ref.attachmentId, sourceName: `${ref.attachmentId}.png`,
          sourceSize: "1024", sourceHash: "a".repeat(64), sourceVersion: "1", sourceMimeType: "image/png" };
      },
      upload: async (_account, prepared) => {
        uploads.push(prepared);
        return { mediaId: String(++nextMedia), state: "succeeded", kind: "image", mediaCategory: "tweet_image", receipt: `xm1.r.${"a".repeat(64)}` };
      },
    },
  };
  return { context, calls, uploads };
}

test("X draft_article and publish_article freeze images, compile content_state, and publish or recover draft ID", async () => {
  const f = articleFixture();
  const body = JSON.stringify({
    title: "My Article",
    markdown: "# Intro\n\nHello world.\n\n![Chart](image:fig1)",
    coverImage: "m1/cover",
    images: { fig1: "m1/fig1" },
  });
  const parsed = X_ACTIONS.draft_article.parse({ target: "@company", text: body });
  assert.equal(typeof parsed, "object");
  const prepared = await X_ACTIONS.draft_article.prepare(f.context, parsed);
  assert.equal(prepared.imageCount, "2");
  assert.equal(f.uploads.length, 0, "prepare uploads nothing");
  const draft = await X_ACTIONS.draft_article.execute(f.context, prepared);
  assert.equal(f.uploads.length, 2);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].path, "/2/articles/draft");
  assert.deepEqual(f.calls[0].body.cover_media, { media_category: "tweet_image", media_id: "801" });
  assert.match(draft.summary, /Created X Article draft 9001/u);

  // One-step publish_article from markdown
  const pub = articleFixture();
  const pubPrepared = await X_ACTIONS.publish_article.prepare(pub.context, X_ACTIONS.publish_article.parse({ target: "@company", text: body }));
  const published = await X_ACTIONS.publish_article.execute(pub.context, pubPrepared);
  assert.deepEqual(pub.calls.map(c => c.path), ["/2/articles/draft", "/2/articles/9001/publish"]);
  assert.equal(published.url, "https://x.com/company/status/9002");

  // Publish existing draft by ID
  const byId = articleFixture();
  const byIdPrepared = await X_ACTIONS.publish_article.prepare(byId.context, X_ACTIONS.publish_article.parse({ target: "@company/9001", text: "" }));
  const byIdResult = await X_ACTIONS.publish_article.execute(byId.context, byIdPrepared);
  assert.deepEqual(byId.calls.map(c => c.path), ["/2/articles/9001/publish"]);
  assert.equal(byIdResult.url, "https://x.com/company/status/9002");

  // Partial failure after draft creation preserves the draft ID in the error
  const partial = articleFixture({ publish: new Error("X Premium required") });
  const partialPrepared = await X_ACTIONS.publish_article.prepare(partial.context, X_ACTIONS.publish_article.parse({ target: "@company", text: body }));
  await assert.rejects(X_ACTIONS.publish_article.execute(partial.context, partialPrepared), /Created X Article draft 9001.*publish_article:101\/9001/u);
});

test("compileXArticleMarkdown compiles inline video, GIF, generic media, coverMedia, and single/multi-line display LaTeX", () => {
  const md = [
    "# Release Notes",
    "",
    "$$E = mc^2$$",
    "",
    "$$",
    "\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}",
    "$$",
    "",
    "![Walkthrough clip](video:demo)",
    "![Animated loop](gif:loop)",
    "![Flexible slot](media:anyclip)",
  ].join("\n");

  const compiled = compileXArticleMarkdown({
    title: "Media & Math Article",
    markdown: md,
    coverMedia: { mediaId: "700", mediaCategory: "tweet_image" },
    mediaItems: {
      demo: { mediaId: "701", mediaCategory: "tweet_video" },
      loop: { mediaId: "702", mediaCategory: "tweet_gif" },
      anyclip: { mediaId: "703", mediaCategory: "tweet_video" },
    },
  });
  assert.equal(compiled.error, undefined);
  const { payload, referencedMedia } = compiled;
  assert.deepEqual(referencedMedia, { demo: "video", loop: "gif", anyclip: "media" });
  assert.deepEqual(payload.cover_media, { media_category: "tweet_image", media_id: "700" });

  // Verify LaTeX atomic blocks carry LaTeX source in block.text and empty data object
  const singleTex = payload.content_state.blocks[1];
  assert.equal(singleTex.type, "atomic");
  assert.equal(singleTex.text, "E = mc^2");
  assert.deepEqual(singleTex.entity_ranges, [{ offset: 0, length: 8, key: 0 }]);
  assert.deepEqual(payload.content_state.entities[0], {
    key: "0",
    value: { type: "latex", mutability: "immutable", data: {} },
  });

  const multiTex = payload.content_state.blocks[2];
  assert.equal(multiTex.type, "atomic");
  assert.equal(multiTex.text, "\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}");
  assert.deepEqual(multiTex.entity_ranges, [{ offset: 0, length: multiTex.text.length, key: 1 }]);
  assert.deepEqual(payload.content_state.entities[1], {
    key: "1",
    value: { type: "latex", mutability: "immutable", data: {} },
  });

  // Verify inline video, GIF, and generic media compile to X's OpenAPI type:"image" with exact media_category
  assert.deepEqual(payload.content_state.entities[2], {
    key: "2",
    value: {
      type: "image",
      mutability: "immutable",
      data: { media_items: [{ media_category: "tweet_video", media_id: "701" }], caption: "Walkthrough clip" },
    },
  });
  assert.deepEqual(payload.content_state.entities[3], {
    key: "3",
    value: {
      type: "image",
      mutability: "immutable",
      data: { media_items: [{ media_category: "tweet_gif", media_id: "702" }], caption: "Animated loop" },
    },
  });
  assert.deepEqual(payload.content_state.entities[4], {
    key: "4",
    value: {
      type: "image",
      mutability: "immutable",
      data: { media_items: [{ media_category: "tweet_video", media_id: "703" }], caption: "Flexible slot" },
    },
  });
});

test("compileXArticleMarkdown rejects undeclared video/gif/media, mismatched schemes, and invalid LaTeX blocks", () => {
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "![x](video:missing)", declaredMediaKeys: [] }).error, /undeclared video:missing/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "![x](gif:missing)", declaredMediaKeys: [] }).error, /undeclared gif:missing/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "![x](media:missing)", declaredMediaKeys: [] }).error, /undeclared media:missing/u);
  assert.match(
    compileXArticleMarkdown({ title: "T", markdown: "![x](video:fig1)", declaredImageKeys: ["fig1"] }).error,
    /declared in images/u,
  );
  assert.match(
    compileXArticleMarkdown({ title: "T", markdown: "![a](image:k)\n![b](video:k)", declaredMediaKeys: ["k"] }).error,
    /both image: and video:/u,
  );
  assert.match(
    compileXArticleMarkdown({
      title: "T",
      markdown: "![a](video:clip)",
      mediaItems: { clip: { mediaId: "1", mediaCategory: "tweet_image" } },
    }).error,
    /expected tweet_video/u,
  );
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "$$\nE = mc^2" }).error, /unclosed LaTeX block/u);
  assert.match(compileXArticleMarkdown({ title: "T", markdown: "$$   $$" }).error, /LaTeX block.*nonempty/u);
});

test("X draft_article uploads inline MP4/MOV video & GIF attachments, polls processing status, and accepts pre-uploaded receipts", async () => {
  const prepareCalls = [], statusCalls = [], pauses = [];
  let nextMedia = 900;
  let statusChecks = 0;

  const actions = createXArticleActions({
    capability: context => context.x,
    prepareAccount: async (_ctx, input) => ({ ...input, accountId: company.id, accountGeneration: company.generation, accountUsername: company.username }),
    frozenAccount: async () => company,
    pause: async ms => { pauses.push(ms); },
  });

  const base = articleFixture({ draft: { data: { id: "9501", title: "Video + GIF + Receipt Article" } } });
  const calls = base.calls;
  const mediaTypes = {
    cover: { mime: "image/png", kind: "image", cat: "tweet_image" },
    clip: { mime: "video/quicktime", kind: "video", cat: "tweet_video" },
    anim: { mime: "image/gif", kind: "gif", cat: "tweet_gif" },
  };
  const context = {
    ...base.context,
    xMedia: {
      prepareUpload: async (_account, ref, options) => {
        prepareCalls.push({ ref, allow: options?.allow });
        const meta = mediaTypes[ref.attachmentId];
        return {
          messageId: ref.messageId,
          attachmentId: ref.attachmentId,
          sourceName: `${ref.attachmentId}.bin`,
          sourceSize: "2048",
          sourceHash: "b".repeat(64),
          sourceVersion: "1",
          sourceMimeType: meta.mime,
        };
      },
      upload: async (_account, prepared) => {
        const meta = mediaTypes[prepared.attachmentId];
        const mediaId = String(++nextMedia);
        return {
          mediaId,
          state: meta.kind === "image" ? "succeeded" : "pending",
          ...(meta.kind === "image" ? {} : { checkAfterSeconds: 2 }),
          kind: meta.kind,
          mediaCategory: meta.cat,
          receipt: `xm1.eyJtIjoi${mediaId}In0.${"c".repeat(64)}`,
        };
      },
      status: async (_account, receipt) => {
        statusCalls.push(receipt);
        statusChecks += 1;
        return { mediaId: "902", state: statusChecks === 1 ? "in_progress" : "succeeded", checkAfterSeconds: 1 };
      },
      readyInfo: async (_account, receipt) => {
        assert.equal(receipt, validReceipt);
        return { mediaId: "999", kind: "video", mediaCategory: "tweet_video" };
      },
      ready: async () => "999",
    },
  };

  const body = JSON.stringify({
    title: "Video + GIF + Receipt Article",
    markdown: [
      "# Demo",
      "",
      "![MOV demo](video:clip)",
      "![GIF demo](gif:anim)",
      "![Pre-uploaded](video:pre)",
    ].join("\n"),
    coverImage: "m1/cover",
    media: {
      clip: "m1/clip",
      anim: "m1/anim",
      pre: validReceipt,
    },
  });

  const parsed = actions.draft_article.parse({ target: "@company", text: body });
  assert.equal(typeof parsed, "object", typeof parsed === "string" ? parsed : "");
  const prepared = await actions.draft_article.prepare(context, parsed);
  assert.equal(prepared.mediaCount, "4");
  assert.equal(prepared.imageCount, "1");
  assert.deepEqual(prepareCalls, [
    { ref: { messageId: "m1", attachmentId: "cover" }, allow: "image" },
    { ref: { messageId: "m1", attachmentId: "clip" }, allow: "video" },
    { ref: { messageId: "m1", attachmentId: "anim" }, allow: "gif" },
  ]);
  assert.equal(calls.length, 0, "prepare makes zero provider API calls");

  const result = await actions.draft_article.execute(context, prepared);
  assert.match(result.summary, /Created X Article draft 9501/u);
  assert.ok(statusCalls.length >= 2, "async video and GIF uploads poll processing status before drafting");
  assert.deepEqual(pauses, [2_000, 1_000, 2_000]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body.cover_media, { media_category: "tweet_image", media_id: "901" });
  assert.deepEqual(calls[0].body.content_state.entities, [
    { key: "0", value: { type: "image", mutability: "immutable", data: { media_items: [{ media_category: "tweet_video", media_id: "902" }], caption: "MOV demo" } } },
    { key: "1", value: { type: "image", mutability: "immutable", data: { media_items: [{ media_category: "tweet_gif", media_id: "903" }], caption: "GIF demo" } } },
    { key: "2", value: { type: "image", mutability: "immutable", data: { media_items: [{ media_category: "tweet_video", media_id: "999" }], caption: "Pre-uploaded" } } },
  ]);

  // Failed video processing creates no draft
  const failContext = {
    ...context,
    xMedia: {
      ...context.xMedia,
      status: async () => ({ mediaId: "902", state: "failed" }),
    },
  };
  calls.length = 0;
  await assert.rejects(
    actions.draft_article.execute(failContext, prepared),
    error => error.status === 422 && /no draft was created/u.test(error.message),
  );
  assert.equal(calls.length, 0);

  // Mismatched receipt category fails closed (no draft created)
  const wrongReceiptCtx = {
    ...context,
    xMedia: {
      ...context.xMedia,
      readyInfo: async () => ({ mediaId: "999", kind: "image", mediaCategory: "tweet_image" }),
    },
  };
  const receiptOnly = actions.draft_article.parse({
    target: "@company",
    text: JSON.stringify({ title: "Bad receipt", markdown: "![x](video:pre)", media: { pre: validReceipt } }),
  });
  const receiptPrepared = await actions.draft_article.prepare(wrongReceiptCtx, receiptOnly);
  await assert.rejects(
    actions.draft_article.execute(wrongReceiptCtx, receiptPrepared),
    error => error.status === 400 && /MP4 or MOV video/u.test(error.message),
  );
  assert.equal(calls.length, 0);
});

test("X draft_article parser rejects conflicting cover/media declarations, raw media IDs, and excess inline media, while supporting legacy frozenImages", async () => {
  assert.match(
    X_ACTIONS.draft_article.parse({
      target: "@company",
      text: JSON.stringify({ title: "T", markdown: "Hello", coverImage: "m1/a", coverMedia: "m1/b" }),
    }),
    /either coverImage or coverMedia/u,
  );
  assert.match(
    X_ACTIONS.draft_article.parse({
      target: "@company",
      text: JSON.stringify({ title: "T", markdown: "![a](image:k)", images: { k: "m1/a" }, media: { k: "m1/b" } }),
    }),
    /duplicate article media key "k"/u,
  );
  assert.match(
    X_ACTIONS.draft_article.parse({
      target: "@company",
      text: JSON.stringify({ title: "T", markdown: "![a](video:v)", media: { v: "1234567890" } }),
    }),
    /Channel attachment.*or an upload_media\/upload_video receipt/u,
  );
  const tooMany = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`m${i}`, `msg/a${i}`]));
  assert.match(
    X_ACTIONS.draft_article.parse({
      target: "@company",
      text: JSON.stringify({ title: "T", markdown: "Hello", media: tooMany }),
    }),
    /at most 8 inline media/u,
  );

  // Legacy frozenImages pending approval created before upgrade still executes cleanly
  const f = articleFixture();
  const legacyPrepared = {
    account: "@company",
    accountId: company.id,
    accountGeneration: company.generation,
    accountUsername: company.username,
    title: "Legacy Draft",
    markdown: "![Chart](image:fig1)",
    frozenImages: JSON.stringify({
      inline: {
        fig1: { messageId: "m1", attachmentId: "fig1", sourceName: "fig1.png", sourceSize: "1024", sourceHash: "a".repeat(64), sourceVersion: "1", sourceMimeType: "image/png" },
      },
    }),
  };
  const result = await X_ACTIONS.draft_article.execute(f.context, legacyPrepared);
  assert.match(result.summary, /Created X Article draft 9001/u);
  assert.equal(f.uploads.length, 1);
});
