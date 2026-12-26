import { channelEditInlineCodeRefPromoted } from "@xmatrix/core-mbt";
import {
  AGENT_PRESETS, agentFaceUrl, faceInitials, loneMessageReference, mentionAddressTokens, messageReferenceSpans, scanMentionAddresses,
  type MessageReferenceSpan,
} from "@xmatrix/protocol";
import { pageSchema } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { identityStatusDotClass } from "@/components/dashboard/identity-avatar";
import {
  MENTION_CHIP_AVATAR_CLASS,
  MENTION_CHIP_AVATAR_FACE_CLASS,
  MENTION_CHIP_CLASS,
  MENTION_CHIP_INITIAL_CLASS,
  MENTION_CHIP_LABEL_CLASS,
} from "@/components/dashboard/mention-chip-face";
import { mentionChipLabel } from "@/components/dashboard/mention-read-state";
import {
  buildMentionDirectory,
  createMentionAddressResolver,
  type MentionDirectory,
} from "@/components/dashboard/mention-directory";
import {
  CONNECTOR_EMBED_LINK_CLASS,
  CONNECTOR_EMBED_SCHEME,
  parseConnectorEmbedHref,
} from "@/components/dashboard/flow-inline-embeds-model";
import {
  PAGE_REFERENCE_CHIP_CLASS,
  PAGE_REFERENCE_CHIP_ICON_CLASS,
  PAGE_REFERENCE_CHIP_LABEL_CLASS,
  PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS,
  sanitizePageChipTitle,
  splitChipLead,
} from "@/components/dashboard/page-reference-chip";

/**
 * `page:<id>` and `channel:<id>` in a page's text
 * (docs/design/pages-and-conversations.md §4.3) read as they do in a message:
 * a chip with the target's current name that opens it. The id stays the text
 * of the document, so a rename never breaks it; the reference the caret
 * touches shows as typed, like the markdown markers do. An `@` naming an
 * Agent or a member of the Space reads as a message's mention chip does: its
 * face and name.
 */
export interface PageReferenceTargets {
  /** The title of a page this reader can see. */
  pageTitle: (pageId: string) => string | null;
  pageSectionTitle?: (pageId: string, blockId: string) => string;
  /** The current head revision of a page, when known (matches Channel read-mode `· rN` badge). */
  pageRevision?: (pageId: string) => number | null;
  /** The name of a channel this reader can see. */
  channelName: (channelId: string) => string | null;
  openPage: (pageId: string, blockId: string | null) => void;
  openChannel: (channelId: string) => void;
  /** Opens a connector pill (`[label](xmatrix:connector/<provider>)`) in the Apps view. */
  openConnector?: (provider: string, href: string) => void;
  /** Whom an `@` in the text can name. */
  mentions?: PageMentions;
  /** An `@` at `from`…`to` this reader called an Agent with: drawn instead with the state of that call. */
  summonAt?: (state: EditorState, from: number, to: number) => SummonedMention | null;
  /** Whether the Instance `name` live in a conversation is free or busy now; null once it is not live there. */
  instanceStatus?: (conversationId: string, name: string) => string | null;
  /** Promote lone backticked `page:<id>` / `channel:<id>` inline code spans to chips (matches Channel read mode). */
  promoteInlineCodeReferences?: boolean;
  /** Request batched Hub resolution for a channel missing from `channelName`. */
  resolveChannel?: (channelId: string) => void;
  /** Whether a channel missing from `channelName` is still resolving. */
  isChannelResolving?: (channelId: string) => boolean;
}

/** The chip of an `@` that called an Agent, which another part of the page draws into. */
export interface SummonedMention { key: string; draw: () => HTMLElement; destroy: (element: HTMLElement) => void }

/** Someone an `@` names: the name and picture its chip shows. */
export interface PageMention { label: string; imageUrl: string | undefined }

/** Token → whom it names, tokens longest first as the shared grammar wants them. */
export interface PageMentions {
  tokens: readonly string[];
  byToken: ReadonlyMap<string, PageMention>;
  directory?: MentionDirectory<PageMention>;
}

/** A member of the Space as an `@` names them: their name, their handle, and where their picture is read. */
export interface PageMentionMember { name?: string; handle?: string; imageUrl?: string }

/**
 * Whom a page's `@` can name: every Agent runtime by its harness, with its vendor face, and the Space's
 * members by their name and handle. A token two members share names no one.
 */
export function pageMentions(members: readonly PageMentionMember[], harnesses: readonly string[]): PageMentions {
  const agents = [...AGENT_PRESETS.filter((preset) => preset.id !== "custom").map((preset) => preset.id), ...harnesses];
  const entries: Array<{ name: string; aliases?: readonly string[]; target: PageMention }> = [];
  const harnessSeen = new Set<string>();
  for (const harness of agents) {
    const key = harness.trim().toLowerCase();
    if (!key || harnessSeen.has(key)) continue;
    harnessSeen.add(key);
    entries.push({ name: harness, target: { label: harness, imageUrl: agentFaceUrl(harness) } });
  }
  for (const member of members) {
    const label = member.name?.trim() || member.handle;
    if (!label) continue;
    entries.push({
      name: label,
      ...(member.handle ? { aliases: [member.handle] } : {}),
      target: { label, imageUrl: member.imageUrl },
    });
  }
  const directory = buildMentionDirectory(
    entries,
    (target) => `${target.label}\0${target.imageUrl ?? ""}`,
  );
  const byToken = new Map(directory.byName);
  return { tokens: mentionAddressTokens(byToken.keys()), byToken, directory };
}

const ICONS = {
  page: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>'
    + '<path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  channel: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/>'
    + '<line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
} as const;

/** The references a page draws as chips: its pages and conversations. A request reads as its program's steps there. */
type PageSideReference = Exclude<MessageReferenceSpan, { kind: "request" }>;

/** Missing targets still hide their locator; editing the source remains an explicit caret action. */
function referenceLabel(span: PageSideReference, targets: PageReferenceTargets): string {
  if (span.kind === "channel") {
    const name = targets.channelName(span.channelId);
    if (name !== null) return name || "Channel";
    targets.resolveChannel?.(span.channelId);
    return targets.isChannelResolving?.(span.channelId) ? "…" : "Channel";
  }
  const rawTitle = targets.pageTitle(span.pageId);
  const title = rawTitle ? sanitizePageChipTitle(rawTitle) : "Page";
  const heading = span.blockId
    ? `${title} › ${targets.pageSectionTitle?.(span.pageId, span.blockId) ?? span.blockId}`
    : title;
  const revision = span.revision ?? targets.pageRevision?.(span.pageId) ?? null;
  return revision === null ? heading : `${heading} · r${revision}`;
}

/** Binds click/keyboard activation on an inline chip while keeping editor selection intact on mousedown. */
function bindChipOpenHandler(chip: HTMLElement, onOpen: () => void): void {
  chip.addEventListener("mousedown", (event) => event.preventDefault());
  const open = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    onOpen();
  };
  chip.addEventListener("click", open);
  chip.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") open(event);
  });
}

/** The message chip's markup (page-reference-chip.tsx), built for a place React does not draw. */
function referenceChip(
  span: PageSideReference,
  label: string,
  targets: PageReferenceTargets,
  options?: { readonly allowCustomOpen?: boolean },
): HTMLSpanElement {
  // A span, not a <button>: a button is always an atomic inline box, so a label that wraps
  // (a narrow table column) became one tall pill instead of a capsule per line.
  const chip = document.createElement("span");
  const available = span.kind === "page"
    ? Boolean(options?.allowCustomOpen || targets.pageTitle(span.pageId) !== null)
    : targets.channelName(span.channelId) !== null;
  if (available) {
    chip.setAttribute("role", "button");
    chip.tabIndex = 0;
  }
  chip.className = available ? PAGE_REFERENCE_CHIP_CLASS : PAGE_REFERENCE_CHIP_UNAVAILABLE_CLASS;
  chip.contentEditable = "false";
  chip.dataset.testid = `${span.kind}-reference-chip`;
  if (span.kind === "page") chip.dataset.pageId = span.pageId;
  else chip.dataset.channelId = span.channelId;
  chip.setAttribute("aria-label", available ? `Open ${span.kind} ${label}` : label);
  const iconHtml = `<span class="${PAGE_REFERENCE_CHIP_ICON_CLASS}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" `
    + `stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[span.kind]}</svg></span>`;
  const lead = splitChipLead(label);
  if (lead) {
    const head = document.createElement("span");
    head.className = "whitespace-nowrap";
    head.innerHTML = iconHtml;
    const headText = document.createElement("span");
    headText.className = PAGE_REFERENCE_CHIP_LABEL_CLASS;
    headText.textContent = lead[0];
    head.append(headText);
    chip.append(head);
    if (lead[1]) {
      const rest = document.createElement("span");
      rest.className = PAGE_REFERENCE_CHIP_LABEL_CLASS;
      rest.textContent = lead[1];
      chip.append(rest);
    }
  } else {
    chip.innerHTML = iconHtml;
    const text = document.createElement("span");
    text.className = PAGE_REFERENCE_CHIP_LABEL_CLASS;
    text.textContent = label;
    chip.append(text);
  }
  if (!available) return chip;
  bindChipOpenHandler(chip, () => {
    if (span.kind === "page") targets.openPage(span.pageId, span.blockId);
    else targets.openChannel(span.channelId);
  });
  return chip;
}

/** Inline pill markup for `[label](xmatrix:connector/<provider>)`, unified across Flow and Memory. */
function connectorChip(
  label: string,
  provider: string,
  href: string,
  targets: PageReferenceTargets,
): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = CONNECTOR_EMBED_LINK_CLASS;
  chip.contentEditable = "false";
  chip.dataset.connectorEmbedRef = provider;
  chip.textContent = label;
  if (!targets.openConnector) return chip;
  chip.setAttribute("role", "button");
  chip.tabIndex = 0;
  chip.setAttribute("aria-label", label);
  bindChipOpenHandler(chip, () => targets.openConnector?.(provider, href));
  return chip;
}

function buildLinkChip(
  href: string,
  rawText: string,
  targets: PageReferenceTargets,
): TextChip | null {
  if (href.startsWith(CONNECTOR_EMBED_SCHEME)) {
    const provider = parseConnectorEmbedHref(href);
    if (!provider) return null;
    const label = rawText || provider;
    return {
      start: 0,
      end: rawText.length,
      key: `connector-link:${provider}:${label}:${targets.openConnector ? "1" : "0"}`,
      draw: () => connectorChip(label, provider, href, targets),
    };
  }
  const refSpan = loneMessageReference(href);
  if (!refSpan || refSpan.kind === "request") return null;
  const trimmed = rawText.trim();
  const customLabel = trimmed && trimmed !== href.trim() ? trimmed : undefined;
  const resolvedAvailable = refSpan.kind === "page"
    ? Boolean(customLabel || targets.pageTitle(refSpan.pageId) !== null)
    : targets.channelName(refSpan.channelId) !== null;
  const fallbackLabel = referenceLabel(refSpan, targets);
  const label = customLabel && resolvedAvailable ? customLabel : fallbackLabel;
  return {
    start: 0,
    end: rawText.length,
    key: `reference-link:${refSpan.text}:${label}:${resolvedAvailable ? "1" : "0"}`,
    draw: () => referenceChip(refSpan, label, targets, { allowCustomOpen: Boolean(customLabel) }),
  };
}

/** The message mention chip's markup (mention-read-chip.tsx), built for a place React does not draw. */
function mentionChip(text: string, mention: PageMention, token: string): HTMLSpanElement {
  const label = mentionChipLabel(text, mention.label, token);
  const chip = document.createElement("span");
  chip.className = MENTION_CHIP_CLASS;
  chip.contentEditable = "false";
  chip.dataset.testid = "page-mention-chip";
  chip.title = `@${label}`;
  const avatar = document.createElement("span");
  avatar.className = MENTION_CHIP_AVATAR_CLASS;
  avatar.setAttribute("aria-hidden", "true");
  avatar.contentEditable = "false";
  const face = document.createElement("span");
  face.className = MENTION_CHIP_AVATAR_FACE_CLASS;
  const initialText = Array.from(faceInitials(mention.label))[0] ?? "@";
  const showInitial = () => {
    face.replaceChildren();
    const letter = document.createElement("span");
    letter.className = MENTION_CHIP_INITIAL_CLASS;
    letter.dataset.initial = initialText;
    face.append(letter);
  };
  if (mention.imageUrl) {
    const img = document.createElement("img");
    img.src = mention.imageUrl;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.draggable = false;
    img.className = "size-full rounded-full object-cover";
    img.addEventListener("error", showInitial, { once: true });
    face.append(img);
  } else {
    showInitial();
  }
  avatar.append(face);
  const name = document.createElement("span");
  name.className = MENTION_CHIP_LABEL_CLASS;
  name.textContent = `@${label}`;
  chip.append(avatar, name);
  return chip;
}

/**
 * An `@` that called a live Instance, which the page writes as its name and its conversation (page-instances.ts): one
 * chip, its avatar and status dot when live, its name, and the conversation it was called in.
 */
function instanceChip(mention: HTMLSpanElement, channelId: string, targets: PageReferenceTargets, name: string,
  status: string | null): HTMLSpanElement {
  mention.classList.add("app-mention-chip-instance");
  mention.dataset.testid = "page-instance-chip";
  if (status) {
    const dot = document.createElement("span");
    dot.className = `app-mention-chip-status app-presence-status-dot ${identityStatusDotClass(status)}`;
    dot.setAttribute("aria-hidden", "true");
    const labelEl = mention.querySelector(".app-mention-chip-label");
    if (labelEl) labelEl.before(dot);
    else mention.prepend(dot);
  }
  const conversation = targets.channelName(channelId);
  if (conversation === null) targets.resolveChannel?.(channelId);
  const where = document.createElement("span");
  where.className = "app-mention-chip-conversation";
  where.textContent = `# ${conversation ?? (targets.isChannelResolving?.(channelId) ? "…" : "Conversation")}`;
  mention.title = `@${name} in # ${conversation ?? "a conversation you can't open"}${status === "busy" ? " · Busy" : ""}`;
  mention.append(where);
  if (conversation === null) return mention;
  mention.setAttribute("role", "button");
  mention.tabIndex = 0;
  mention.setAttribute("aria-label", `Open @${name} in # ${conversation}`);
  bindChipOpenHandler(mention, () => targets.openChannel(channelId));
  return mention;
}

/** A reference or a mention in a run of text, and the chip it reads as; null where it stays as typed. */
interface TextChip { start: number; end: number; key: string; draw: () => HTMLElement; mention?: true }

function textChips(value: string, targets: PageReferenceTargets): TextChip[] {
  const chips: TextChip[] = [];
  for (const span of messageReferenceSpans(value)) {
    if (span.kind === "request") continue;
    const label = referenceLabel(span, targets);
    chips.push({ start: span.start, end: span.end, key: `reference:${span.text}:${label}`,
      draw: () => referenceChip(span, label, targets) });
  }
  const mentions = targets.mentions;
  if (mentions && /[@＠]/u.test(value)) {
    const resolveMention = mentions.directory ? createMentionAddressResolver(mentions.directory) : null;
    for (const match of scanMentionAddresses(value, mentions.tokens)) {
      const text = value.slice(match.start, match.end);
      const ordinalMatch = /[:：]([1-9]\d*)(?:$|\b)/u.exec(text.slice(match.token.length + 1));
      const mention = resolveMention
        ? resolveMention({
            name: match.token,
            ordinal: ordinalMatch?.[1],
            isOperational: true,
          }).target
        : mentions.byToken.get(match.token);
      if (!mention) continue;
      // An `@` followed by its conversation called the Instance there: the two read as one chip.
      const called = /^ channel:([0-9a-f-]{36})\b/u.exec(value.slice(match.end));
      if (called) {
        const channelId = called[1]!;
        const name = text.replace(/^[@＠]/u, "");
        const status = targets.instanceStatus?.(channelId, name) ?? null;
        const end = match.end + called[0].length;
        for (let index = chips.length - 1; index >= 0; index--) {
          if (chips[index]!.start >= match.end && chips[index]!.end <= end) chips.splice(index, 1);
        }
        const instanceChannelName = targets.channelName(channelId);
        if (instanceChannelName === null) targets.resolveChannel?.(channelId);
        chips.push({ start: match.start, end,
          key: `instance:${text}:${channelId}:${instanceChannelName ?? (targets.isChannelResolving?.(channelId) ? "…" : "")}:${status ?? ""}:${mention.imageUrl ?? ""}`,
          draw: () => instanceChip(mentionChip(text, mention, match.token), channelId, targets, name, status), mention: true });
        continue;
      }
      chips.push({ start: match.start, end: match.end, key: `mention:${text}:${mention.label}:${mention.imageUrl ?? ""}`,
        draw: () => mentionChip(text, mention, match.token), mention: true });
    }
  }
  return chips.sort((a, b) => a.start - b.start);
}

/** The references in a rendered page (its preview, before the editor has synced), drawn as chips. */
export function drawPageReferences(target: HTMLElement, targets: PageReferenceTargets): void {
  for (const anchor of Array.from(target.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
    const href = anchor.getAttribute("href") ?? "";
    const chip = buildLinkChip(href, anchor.textContent ?? "", targets);
    if (chip) anchor.replaceWith(chip.draw());
  }
  const walker = target.ownerDocument.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest("code, pre, a")) texts.push(node as Text);
  }
  for (const text of texts) {
    const value = text.data;
    const pieces: (string | Node)[] = [];
    let cursor = 0;
    for (const chip of textChips(value, targets)) {
      pieces.push(value.slice(cursor, chip.start), chip.draw());
      cursor = chip.end;
    }
    if (cursor) text.replaceWith(...pieces, value.slice(cursor));
  }
}

interface DocReference { chip: TextChip; from: number; to: number }

function docReferences(doc: DocNode, targets: PageReferenceTargets): DocReference[] {
  const found: DocReference[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code) return false;
    const contentStart = pos + 1;
    let activeLink: { href: string; from: number; to: number; text: string } | null = null;
    const flushLink = () => {
      if (!activeLink) return;
      const chip = buildLinkChip(activeLink.href, activeLink.text, targets);
      if (chip) found.push({ chip, from: activeLink.from, to: activeLink.to });
      activeLink = null;
    };
    node.forEach((child, offset) => {
      const childFrom = contentStart + offset;
      const childTo = childFrom + child.nodeSize;
      if (!child.isText) {
        flushLink();
        return;
      }
      const linkMark = pageSchema.marks.link.isInSet(child.marks);
      const linkHref = typeof linkMark?.attrs?.href === "string" ? linkMark.attrs.href : "";
      if (linkHref && (linkHref.startsWith(CONNECTOR_EMBED_SCHEME) || loneMessageReference(linkHref))) {
        const raw = child.text ?? "";
        if (activeLink && activeLink.href === linkHref && activeLink.to === childFrom) {
          activeLink.to = childTo;
          activeLink.text += raw;
        } else {
          flushLink();
          activeLink = { href: linkHref, from: childFrom, to: childTo, text: raw };
        }
        return;
      }
      flushLink();
      if (linkMark) return;
      if (pageSchema.marks.code.isInSet(child.marks)) {
        if (!targets.promoteInlineCodeReferences) return;
        const raw = child.text ?? "";
        const span = loneMessageReference(raw);
        if (span && channelEditInlineCodeRefPromoted(true, span.kind === "request", false) && span.kind !== "request") {
          const label = referenceLabel(span, targets);
          found.push({
            chip: {
              start: 0,
              end: raw.length,
              key: `code-reference:${span.text}:${label}`,
              draw: () => referenceChip(span, label, targets),
            },
            from: childFrom,
            to: childTo,
          });
        }
        return;
      }
      for (const chip of textChips(child.text ?? "", targets)) {
        found.push({ chip, from: childFrom + chip.start, to: childFrom + chip.end });
      }
    });
    flushLink();
    return false;
  });
  return found;
}

export const referencesKey = new PluginKey("page-references");

interface ResolvedDocReference extends DocReference {
  readonly summon: SummonedMention | null;
}

/** Binary search for the first reference whose `to >= from` (references are sorted by `from`). */
function firstOverlappingReferenceIndex(found: readonly ResolvedDocReference[], from: number): number {
  let lo = 0;
  let hi = found.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (found[mid]!.to < from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** `targets` is read on every draw; a transaction carrying `referencesKey` draws again when the names changed. */
export function referenceChips(targets: () => PageReferenceTargets | undefined): Plugin {
  let editable = () => false;
  let references: { doc: DocNode; names: number; found: readonly ResolvedDocReference[] } | null = null;
  let drawn: { doc: DocNode; names: number; touchedKey: string; set: DecorationSet } | null = null;
  let names = 0;
  const decorations = (state: EditorState): DecorationSet => {
    const current = targets();
    if (!current) return DecorationSet.empty;
    if (references?.doc !== state.doc || references.names !== names) {
      const raw = docReferences(state.doc, current);
      const found: ResolvedDocReference[] = raw.map((entry) => ({
        ...entry,
        summon: entry.chip.mention ? current.summonAt?.(state, entry.from, entry.to) ?? null : null,
      }));
      references = { doc: state.doc, names, found };
    }
    const found = references.found;
    if (found.length === 0) {
      return DecorationSet.empty;
    }
    let touchedKey = "";
    const isEditable = editable();
    if (isEditable) {
      const { from, to } = state.selection;
      for (let i = firstOverlappingReferenceIndex(found, from); i < found.length; i += 1) {
        const ref = found[i]!;
        if (ref.from > to) break;
        if (from <= ref.to && to >= ref.from) {
          touchedKey += touchedKey ? `,${i}` : `${i}`;
        }
      }
    }
    if (drawn?.doc === state.doc && drawn.names === names && drawn.touchedKey === touchedKey) {
      return drawn.set;
    }
    const { from, to } = state.selection;
    const set: Decoration[] = [];
    for (let i = 0; i < found.length; i += 1) {
      const entry = found[i]!;
      if (isEditable && from <= entry.to && to >= entry.from) continue;
      set.push(Decoration.inline(entry.from, entry.to, { class: "page-reference-source" }));
      const summon = entry.summon;
      set.push(summon
        ? Decoration.widget(entry.from, summon.draw, { side: -1, ignoreSelection: true, stopEvent: () => true, marks: [], key: summon.key,
          destroy: (node) => summon.destroy(node as HTMLElement) })
        : Decoration.widget(entry.from, entry.chip.draw, {
          side: -1,
          ignoreSelection: true,
          stopEvent: (event) => event.target instanceof Element && Boolean(event.target.closest("[role='button'], button, a")),
          marks: [],
          key: entry.chip.key,
        }));
    }
    drawn = { doc: state.doc, names, touchedKey, set: DecorationSet.create(state.doc, set) };
    return drawn.set;
  };
  return new Plugin({
    key: referencesKey,
    state: {
      init: () => 0,
      apply(tr, value) {
        if (tr.getMeta(referencesKey) === undefined) return value;
        names += 1;
        return names;
      },
    },
    view(editor) {
      editable = () => editor.editable;
      return {};
    },
    props: { decorations },
  });
}
