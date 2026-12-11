import assert from "node:assert/strict";
import { test } from "node:test";
import { compileXArticleMarkdown } from "../src/connectors/x-article.ts";
import { X_ACTIONS } from "../src/connectors/actions/x.ts";

const company = { id: "101", username: "company", generation: "company-grant-1" };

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
