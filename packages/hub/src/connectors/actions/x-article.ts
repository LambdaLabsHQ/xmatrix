import { utf8ByteLength } from "@xmatrix/protocol";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { compileXArticleMarkdown } from "../x-article";
import type { XMediaCapability, XMediaSourceReference } from "../x-media";

const ACCOUNT = /^(?:[0-9]{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ACCOUNT_DRAFT = /^([0-9]{1,20}|@[A-Za-z0-9_]{1,15})\/([0-9]{1,19})$/u;
const SOURCE = /^([A-Za-z0-9_.:-]{1,200})\/([A-Za-z0-9_.:-]{1,200})$/u;
const IMAGE_KEY = /^[A-Za-z0-9_-]{1,64}$/u;
const ID = /^[0-9]{1,19}$/u;
const MAX_MARKDOWN_BYTES = 24_000;
const MAX_ARTICLE_IMAGES = 8;

interface ArticleHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
}

interface ParsedArticleSource {
  title: string;
  markdown: string;
  coverImage?: XMediaSourceReference;
  images: Record<string, XMediaSourceReference>;
}

interface FrozenArticleImages {
  cover?: Record<string, string>;
  inline: Record<string, Record<string, string>>;
}

function parseSourceRef(value: unknown): XMediaSourceReference | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.match(SOURCE);
  return match ? { messageId: match[1]!, attachmentId: match[2]! } : undefined;
}

function parseArticleJson(text: string): ParsedArticleSource | string {
  if (utf8ByteLength(text) > 28_000) return "article input is too large; keep markdown within 24,000 UTF-8 bytes";
  let body: unknown;
  try { body = JSON.parse(text); } catch { return 'supply a JSON object: {"title":"…","markdown":"…","coverImage":"optional <msg>/<att>","images":{"key":"<msg>/<att>"}}'; }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !["title", "markdown", "coverImage", "images"].includes(key))) {
    return "article JSON accepts only title, markdown, optional coverImage, and optional images";
  }
  const fields = body as Record<string, unknown>;
  if (typeof fields.title !== "string" || !fields.title.trim() || fields.title.trim().length > 200) {
    return "article title must be 1 to 200 characters";
  }
  if (typeof fields.markdown !== "string" || !fields.markdown.trim() || utf8ByteLength(fields.markdown) > MAX_MARKDOWN_BYTES) {
    return "article markdown must be nonempty and at most 24,000 UTF-8 bytes";
  }
  let coverImage: XMediaSourceReference | undefined;
  if (Object.hasOwn(fields, "coverImage")) {
    coverImage = parseSourceRef(fields.coverImage);
    if (!coverImage) return "coverImage must name a Channel image attachment as <messageId>/<attachmentId>";
  }
  const images: Record<string, XMediaSourceReference> = {};
  if (Object.hasOwn(fields, "images")) {
    if (!fields.images || typeof fields.images !== "object" || Array.isArray(fields.images)) {
      return "images must be an object mapping image keys to <messageId>/<attachmentId>";
    }
    const entries = Object.entries(fields.images as Record<string, unknown>);
    if (entries.length > MAX_ARTICLE_IMAGES) return `X Article accepts at most ${MAX_ARTICLE_IMAGES} inline images`;
    for (const [key, value] of entries) {
      if (!IMAGE_KEY.test(key)) return `invalid article image key "${key}"; use letters, digits, - or _`;
      const ref = parseSourceRef(value);
      if (!ref) return `images.${key} must name a Channel image attachment as <messageId>/<attachmentId>`;
      images[key] = ref;
    }
  }
  const compiled = compileXArticleMarkdown({
    title: fields.title,
    markdown: fields.markdown,
    declaredImageKeys: Object.keys(images),
  });
  if (compiled.error) return compiled.error;
  return { title: fields.title.trim(), markdown: fields.markdown, ...(coverImage ? { coverImage } : {}), images };
}

function mediaCapability(context: ConnectorActionContext): XMediaCapability {
  if (!context.xMedia) throw new ProviderRequestError(403, "Media uploads are unavailable in this Channel");
  return context.xMedia;
}

function responseField(payload: Record<string, unknown>, field: "id" | "post_id"): string {
  const data = payload.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ProviderRequestError(502, "X did not return a valid Article response");
  }
  const value = (data as Record<string, unknown>)[field];
  if (typeof value !== "string" || !ID.test(value)) {
    throw new ProviderRequestError(502, `X did not return a valid Article ${field}`);
  }
  return value;
}

export function createXArticleActions(helpers: ArticleHelpers): Record<string, ConnectorAction> {
  async function prepareArticle(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>> {
    const prepared = await helpers.prepareAccount(context, input);
    if (input.draftId) return prepared;
    const account = await helpers.frozenAccount(context, prepared);
    const coverRef = input.coverImageRef ? JSON.parse(input.coverImageRef) as XMediaSourceReference : undefined;
    const inlineRefs = input.imageRefs ? JSON.parse(input.imageRefs) as Record<string, XMediaSourceReference> : {};
    const frozen: FrozenArticleImages = { inline: {} };
    if (coverRef) {
      frozen.cover = await mediaCapability(context).prepareUpload(account, coverRef, { allow: "image" });
    }
    for (const [key, ref] of Object.entries(inlineRefs)) {
      frozen.inline[key] = await mediaCapability(context).prepareUpload(account, ref, { allow: "image" });
    }
    const imageCount = (frozen.cover ? 1 : 0) + Object.keys(frozen.inline).length;
    return {
      ...prepared,
      ...(imageCount ? { frozenImages: JSON.stringify(frozen), imageCount: String(imageCount) } : {}),
    };
  }

  async function uploadArticleImage(context: ConnectorActionContext, account: XAccountView, preparedImage: Record<string, string>, label: string): Promise<string> {
    const uploaded = await mediaCapability(context).upload(account, preparedImage);
    if (uploaded.mediaCategory !== "tweet_image") {
      throw new ProviderRequestError(400, `Article ${label} must be a PNG, JPEG, or WebP image`);
    }
    return uploaded.mediaId;
  }

  async function createDraft(context: ConnectorActionContext, account: XAccountView, input: Record<string, string>): Promise<{ id: string; title: string }> {
    const title = input.title ?? "";
    const markdown = input.markdown ?? "";
    const frozen: FrozenArticleImages = input.frozenImages ? JSON.parse(input.frozenImages) as FrozenArticleImages : { inline: {} };
    const coverMediaId = frozen.cover ? await uploadArticleImage(context, account, frozen.cover, "coverImage") : undefined;
    const imageMediaIds: Record<string, string> = {};
    for (const [key, preparedImage] of Object.entries(frozen.inline)) {
      imageMediaIds[key] = await uploadArticleImage(context, account, preparedImage, `image "${key}"`);
    }
    const compiled = compileXArticleMarkdown({
      title,
      markdown,
      ...(coverMediaId ? { coverMediaId } : {}),
      imageMediaIds,
    });
    if (compiled.error || !compiled.payload) {
      throw new ProviderRequestError(400, compiled.error ?? "Article markdown is invalid");
    }
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const response = await helpers.capability(context).request(
      account,
      "POST",
      "/2/articles/draft",
      compiled.payload as unknown as Record<string, unknown>,
    );
    return { id: responseField(response, "id"), title: compiled.payload.title };
  }

  async function publishDraft(context: ConnectorActionContext, account: XAccountView, draftId: string): Promise<{ postId: string; url: string }> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    await context.authorizeWrite();
    const response = await helpers.capability(context).request(account, "POST", `/2/articles/${draftId}/publish`);
    const postId = responseField(response, "post_id");
    return { postId, url: `https://x.com/${account.username}/status/${postId}` };
  }

  function parseMarkdownStatement(statement: ConnectorActionStatement): Record<string, string> | string {
    if (!ACCOUNT.test(statement.target)) {
      return "name an explicit X account ID or @handle; there is no default account";
    }
    const parsed = parseArticleJson(statement.text);
    if (typeof parsed === "string") return parsed;
    return {
      account: statement.target,
      title: parsed.title,
      markdown: parsed.markdown,
      ...(parsed.coverImage ? { coverImageRef: JSON.stringify(parsed.coverImage) } : {}),
      ...(Object.keys(parsed.images).length ? { imageRefs: JSON.stringify(parsed.images) } : {}),
    };
  }

  async function requireArticleAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView> {
    if (!context.authorizeWrite) throw new ProviderRequestError(403, "X writes require current Channel authorization");
    return helpers.frozenAccount(context, input);
  }

  return {
    draft_article: {
      effect: "write",
      requires: [],
      parse: parseMarkdownStatement,
      prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        const draft = await createDraft(context, account, input);
        return {
          summary: `Created X Article draft ${draft.id} ("${draft.title}") as @${account.username} (X account ${account.id}). ` +
            `Publish with @x:publish_article:${account.id}/${draft.id} or review it in X Articles drafts.`,
        };
      },
    },
    publish_article: {
      effect: "write",
      requires: [],
      parse(statement) {
        const draftMatch = statement.target.match(ACCOUNT_DRAFT);
        if (draftMatch) {
          return statement.text.trim()
            ? "publishing an existing Article draft takes no extra text: @x:publish_article:<account>/<draftId>"
            : { account: draftMatch[1]!, draftId: draftMatch[2]! };
        }
        return parseMarkdownStatement(statement);
      },
      prepare: prepareArticle,
      async execute(context, input) {
        const account = await requireArticleAccount(context, input);
        if (input.draftId) {
          if (!ID.test(input.draftId)) throw new ProviderRequestError(400, "Name a valid X Article draft ID");
          const published = await publishDraft(context, account, input.draftId);
          return {
            summary: `Published X Article draft ${input.draftId} as @${account.username} (X account ${account.id}): post ${published.postId}`,
            url: published.url,
          };
        }
        const draft = await createDraft(context, account, input);
        try {
          const published = await publishDraft(context, account, draft.id);
          return {
            summary: `Published X Article "${draft.title}" (draft ${draft.id}) as @${account.username} (X account ${account.id}): post ${published.postId}`,
            url: published.url,
          };
        } catch (error) {
          const reason = error instanceof ProviderRequestError ? error.message : "publishing the created draft failed";
          throw new ProviderRequestError(
            error instanceof ProviderRequestError ? error.status : 502,
            `Created X Article draft ${draft.id}, but publishing failed (${reason}). Publish it later with @x:publish_article:${account.id}/${draft.id}.`,
          );
        }
      },
    },
  };
}
