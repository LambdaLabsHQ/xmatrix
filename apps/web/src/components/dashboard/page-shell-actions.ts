import {
  loneMessageReference,
  parseShareShortLink,
  type ChannelSnapshot,
  type SerializedSpace,
} from "@xmatrix/protocol";
import {
  appViewPath, pagesViewPath, pagesViewSelection, pushBrowserPath, replaceBrowserPath, type AppView,
} from "@/components/dashboard/workspace-shell-navigation";
import { OVERVIEW_PAGE_ID } from "@/components/pages/page-overview-model";
import { allowedInternalAppOrigins, allowedInternalShareOrigins } from "@/lib/app-address";
import { pageApi, type PageLinkAnchor } from "@/lib/pages/page-client";
import type { ConversationRequest } from "@/components/dashboard/start-conversation";
import type { DiscussionQuote } from "@/components/dashboard/selection-discussion";

export type InternalPageLink = {
  spaceKey: string | null;
  pageId: string | null;
  /** Opaque 12-char `publicId` when parsed from a unified `/p/<seg>` short link. */
  publicId?: string;
  /** Preserved `#block` / `#section:` fragment, including the leading `#`. */
  hash?: string;
};

/**
 * Parses either a workspace Page URL (`/app/<space>/pages?page=<id>(#hash)`) or a
 * unified short Page URL (`/p/<seg>(#hash)`) on an allowed internal share origin.
 */
export function parseInternalPageLink(
  href: string,
  base: string,
  allowedOrigins?: readonly string[],
): InternalPageLink | null {
  const bareReference = loneMessageReference(href);
  if (bareReference?.kind === "page") {
    return {
      spaceKey: null,
      pageId: bareReference.pageId,
      ...(bareReference.blockId ? { hash: `#${bareReference.blockId}` } : {}),
    };
  }

  let url: URL;
  let currentUrl: URL;
  try {
    currentUrl = new URL(base);
    url = new URL(href, currentUrl);
  } catch {
    return null;
  }

  const shareOrigins = allowedOrigins ?? allowedInternalShareOrigins(currentUrl.origin);
  const shortPage = parseShareShortLink(href, { base, allowedOrigins: shareOrigins });
  if (shortPage?.kind === "page") {
    return {
      spaceKey: null,
      pageId: null,
      publicId: shortPage.publicId,
      ...(shortPage.hash ? { hash: shortPage.hash } : {}),
    };
  }

  if (!allowedInternalAppOrigins(currentUrl.origin).includes(url.origin)) return null;
  const match = /^\/app\/([^/]+)\/pages\/?$/u.exec(url.pathname);
  if (!match) return null;
  const pageId = pagesViewSelection(url.href).pageId;
  if (!pageId) return null;
  let spaceKey: string | null = match[1] ?? null;
  if (spaceKey) {
    try {
      spaceKey = decodeURIComponent(spaceKey);
    } catch {
      // keep raw spaceKey
    }
  }
  return {
    spaceKey,
    pageId,
    ...(url.hash ? { hash: url.hash } : {}),
  };
}

/** How the workspace shell opens pages and starts conversations about them. */
export function pageShellActions(input: {
  token: string | null | undefined;
  user: { name?: string | null; email?: string | null } | null | undefined;
  /** Shows a new conversation at once; `created` settles when the Hub has made it. */
  beginConversation: (request: ConversationRequest) =>
    Promise<{ channel: ChannelSnapshot; created: Promise<ChannelSnapshot> }>;
  view: AppView;
  selectedPageId: string | null;
  /** The conversation open beside the page, when one is. */
  selectedChannelId: string | null;
  /** The repository document read in the page's place, when one is. */
  currentSpaceId: string | null;
  spaces: SerializedSpace[];
  setView: (view: AppView) => void;
  setSelectedPageId: (pageId: string | null) => void;
  setSelectedChannelId: (channelId: string | null) => void;
  setBrowserPath: (path: string) => void;
  setBrowserHash?: (hash: string) => void;
  setWorkingSpaceId?: (spaceId: string) => void;
  setPendingExplicitSpaceId?: (spaceId: string) => void;
  /** Puts the cursor in the conversation's composer. */
  focusComposer: (channelId: string) => void;
  /**
   * Readies a new conversation's composer, for when it opens: the passage it
   * discusses, which its first message carries.
   */
  seedComposer: (conversationId: string, seed: { quote?: DiscussionQuote }) => void;
  /** Brings a message of the conversation into view, wherever its history has it. */
  jumpToMessage: (conversationId: string, messageId: string, sequence?: number) => void;
  /** Runs a phone list <-> detail push/pop transition when available. */
  runMobileScreenTransition?: (direction: "forward" | "back", update: () => void) => void;
  /**
   * Sends a message as the composer does: its row shows in the conversation at once and goes out as soon as the
   * conversation exists, kept there to send again if it fails. Answers its stored id, or null when it was not confirmed.
   */
  deliver: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
}) {
  const pagesPath = (pageId: string | null, conversationId: string | null, spaceId = input.currentSpaceId) =>
    pagesViewPath(appViewPath(null, "pages", spaceId, input.spaces), pageId, conversationId);

  /** Opens a page in the Pages view; the URL names it so the link can be shared. */
  function openPage(pageId: string, options: { replace?: boolean; spaceId?: string; hash?: string } = {}) {
    const targetSpaceId = options.spaceId || input.currentSpaceId;
    const hash = options.hash ? (options.hash.startsWith("#") ? options.hash : `#${options.hash}`) : "";
    const currentHash = typeof window !== "undefined" ? window.location.hash : "";
    // Any navigation to a different view, page, space, or section hash pushes a
    // viewing-stack entry on desktop (mobile's pushBrowserPath still replaces).
    const step = !options.replace && (
      input.view !== "pages"
      || !input.selectedPageId
      || pageId !== input.selectedPageId
      || Boolean(hash && hash !== currentHash)
      || (Boolean(options.spaceId) && options.spaceId !== input.currentSpaceId)
    );
    const pushFromList = !options.replace
      && (!input.selectedPageId || (input.view !== "pages" && pageId === OVERVIEW_PAGE_ID));
    const commit = () => {
      if (options.spaceId && options.spaceId !== input.currentSpaceId) {
        input.setPendingExplicitSpaceId?.(options.spaceId);
        input.setWorkingSpaceId?.(options.spaceId);
      }
      input.setSelectedPageId(pageId);
      input.setView("pages");
      input.setSelectedChannelId(null);
      const nextPath = `${pagesPath(pageId, null, targetSpaceId)}${hash}`;
      if (step) pushBrowserPath(nextPath);
      else replaceBrowserPath(nextPath);
      input.setBrowserPath(nextPath);
      if (hash) input.setBrowserHash?.(hash);
    };
    if (pushFromList && input.runMobileScreenTransition) {
      input.runMobileScreenTransition("forward", commit);
      return;
    }
    commit();
  }

  /** Back to the page list, or back to Flow when closing the phone's Flow-hosted Overview. */
  function closePage(options: { toFlow?: boolean } = {}) {
    const commit = () => {
      input.setSelectedPageId(null);
      input.setSelectedChannelId(null);
      if (options.toFlow) {
        input.setView("messages");
        const nextPath = appViewPath(null, "messages", input.currentSpaceId, input.spaces);
        replaceBrowserPath(nextPath);
        input.setBrowserPath(nextPath);
        return;
      }
      const nextPath = pagesPath(null, null);
      replaceBrowserPath(nextPath);
      input.setBrowserPath(nextPath);
    };
    if (input.runMobileScreenTransition) {
      input.runMobileScreenTransition("back", commit);
      return;
    }
    commit();
  }

  /**
   * Opens a conversation beside the page it is about (pages-live-document.md
   * §4.4): the page stays, and Back closes the conversation.
   */
  function openPageConversation(conversationId: string,
    options: { focus?: boolean; at?: { messageId: string; sequence?: number } } = {}) {
    if (!input.selectedPageId) return;
    if (options.at) input.jumpToMessage(conversationId, options.at.messageId, options.at.sequence);
    const nextPath = pagesPath(input.selectedPageId, conversationId);
    if (input.selectedChannelId !== conversationId) {
      input.setSelectedChannelId(conversationId);
      // Moving from one conversation to another keeps a single step to go Back from.
      if (input.selectedChannelId) replaceBrowserPath(nextPath);
      else pushBrowserPath(nextPath, {});
      input.setBrowserPath(nextPath);
    }
    if (options.focus) input.focusComposer(conversationId);
  }

  /** Closes the conversation beside the page, as Back does. */
  function closePageConversation() {
    input.setSelectedChannelId(null);
    const nextPath = pagesPath(input.selectedPageId, null);
    replaceBrowserPath(nextPath);
    input.setBrowserPath(nextPath);
  }

  /** A link to a page of this app (`/app/<space>/pages?page=<id>`) names that page. */
  function internalPageLink(href: string, base: string): string | null {
    try {
      const url = new URL(href, base);
      if (!allowedInternalAppOrigins(new URL(base).origin).includes(url.origin) || !/^\/app\/[^/]+\/pages\/?$/u.test(url.pathname)) return null;
      return pagesViewSelection(url.href).pageId;
    } catch {
      return null;
    }
  }

  /**
   * "Discuss" on a page section: a conversation linked to that section so the
   * page shows it and the conversation shows the page. Comments with an existing
   * destination use that conversation and its ordinary message delivery directly.
   * It opens at once, holding its passage, as a Google Docs comment does; the
   * Hub creates and links it meanwhile (`planned` hears its id first, so the
   * page can show the discussion before the link lands), and the answer
   * settles when both are done.
   * A conversation about a restricted page is closed, like the page. One about
   * a passage is named by it only until its first message names it by what was
   * written, as a new conversation is.
   */
  async function startPageConversation(page: {
    spaceId: string; pageId?: string; pageIds?: readonly string[]; blockId?: string; name: string; restricted: boolean;
    anchor?: PageLinkAnchor; autoName?: boolean;
  }, options: {
    open?: boolean; firstMessage?: string; quote?: DiscussionQuote; coWrite?: boolean;
    planned?: (conversationId: string) => void;
    /** Hears the first message's stored id once it is sent, or null when it was not confirmed. */
    sent?: (messageId: string | null) => void;
    /** Continues this conversation instead of creating one, keeping its existing Instances. */
    existing?: ChannelSnapshot;
  } = {}): Promise<string | null> {
    const { token, user } = input;
    if (!token || !user) return null;
    const linkedPageIds = [...new Set([...(page.pageId ? [page.pageId] : []), ...(page.pageIds ?? [])].filter(Boolean))];
    const primaryPageId = linkedPageIds[0];
    const { channel, created } = options.existing
      ? { channel: options.existing, created: Promise.resolve(options.existing) }
      : await input.beginConversation({ spaceId: page.spaceId,
      memberName: user.name || user.email || "Human", name: page.name, mode: page.restricted ? "closed" : "open",
      metadata: { ...(primaryPageId ? { fromPageId: primaryPageId } : {}), ...(page.anchor || page.autoName ? { autoName: true } : {}) } });
    options.planned?.(channel.id);
    // A comment is sent the moment it is written, as in the conversation itself: its message waits only for the
    // conversation, not for the page's link to it. Co-writing waits for the Hub's instruction to be there first.
    const delivered = options.firstMessage && !options.coWrite ? input.deliver(channel, options.firstMessage) : null;
    if (options.quote) input.seedComposer(channel.id, { quote: options.quote });
    // A discussion opens beside the page it is about, ready to write in, before it exists.
    // Machinery attached to a page lives in its own conversation; the page stays open.
    const opened = options.open !== false && !options.firstMessage;
    if (opened) openPageConversation(channel.id, { focus: true });
    try {
      await created;
      for (let index = 0; index < linkedPageIds.length; index += 1) {
        const linkedPageId = linkedPageIds[index]!;
        await pageApi.link(page.spaceId, token, {
          conversationId: channel.id,
          pageId: linkedPageId,
          ...(index === 0 && page.blockId ? { blockId: page.blockId } : {}),
          ...(index === 0 && page.anchor ? { anchor: page.anchor } : {}),
        });
      }
    } catch (error) {
      // It never came to be: close it, unless the reader has moved on.
      if (opened && window.location.href.includes(channel.id)) closePageConversation();
      throw error;
    }
    // Co-writing starts before its Agent is called, so the Hub's instruction to co-write the page live is
    // in the conversation when the Agent joins it.
    if (options.coWrite && primaryPageId) await pageApi.startCoWriting(page.spaceId, primaryPageId, token, channel.id);
    if (options.firstMessage) {
      const messageId = await (delivered ?? input.deliver(channel, options.firstMessage));
      options.sent?.(messageId);
      if (options.open !== false) openPageConversation(channel.id, { focus: false });
    }
    return channel.id;
  }

  return { openPage, closePage, internalPageLink, startPageConversation, openPageConversation, closePageConversation };
}
