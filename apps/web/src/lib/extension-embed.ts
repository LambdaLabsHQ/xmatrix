"use client";

import * as rlm from "#mbt/relay_and_lib_models";
import {
  browserPageMetadata, browserPageOf, CLIENT_COMPATIBILITY_POLICY, clientCompatibilityHeaders,
  type AgentInvocationSelections, type AuthUser, type SerializedChannel,
} from "@xmatrix/protocol";
import canonicalVersion from "../../../../version.json" with { type: "json" };
import { extensionEmbedParent, EXTENSION_ID } from "./extension-embed-origins";

export { extensionEmbedParent };

const PROTOCOL = "xmatrix-embed/1";
export const EXTENSION_CLIENT_PLATFORM = "chrome-extension";
const MAX_PASSAGE_CHARS = 20_000;
const MAX_LABEL_CHARS = 300;
const MAX_HREF_CHARS = 2_000;

export type EmbedSession = { token: string; user?: AuthUser };
export type EmbedStartConversation = {
  id: string; body: string; requestKey?: string; clientMessageId?: string; rawQuestion?: string;
  title?: string; spaceId?: string; href?: string; label?: string; launch?: boolean;
  invocationSelections?: AgentInvocationSelections;
};
export type EmbedOutboxChannelCreate = {
  requestKey: string; spaceId?: string; name?: string; body?: string;
  mode: "open" | "closed"; memberName: string; metadata?: Record<string, unknown>;
};
export type EmbedOutboxEntry = {
  clientMessageId: string; userId?: string; channelId?: string; spaceId?: string;
  channelCreate?: EmbedOutboxChannelCreate; body: string; launch?: boolean;
  invocationSelections?: AgentInvocationSelections; metadata?: Record<string, unknown>;
  replyToMessageId?: string; appMentions?: unknown[]; title?: string; href?: string; draftMutable?: boolean;
};
export type EmbedStagedQuote = { id: number; text: string; label: string; href: string; html?: string };
export type EmbedQuoteState = "staged" | "latched" | "none";
export type EmbedPendingMessage = { clientMessageId: string; body: string; metadata?: Record<string, unknown> };
export type EmbedPage = { title: string; href: string; path?: string };
export type EmbedRecent = { path: string; title: string; href: string };
export type EmbedBoundTab = { tabId: number; title: string; href: string; current?: boolean; active?: boolean };
export type EmbedBrowserReadApproval = { requestId: string; agentName: string; title: string; href: string };
export type PlayConsoleBucketResult =
  | { status: "found"; buckets: string[] }
  | { status: "not-found"; downloadReportsUrl?: string }
  | { status: "no-tab" }
  | { status: "no-permission" }
  | { status: "unavailable" };

type AddressOpener = (path: string, channel?: SerializedChannel, pending?: EmbedPendingMessage) => boolean;
type ChromeExternalRuntime = {
  lastError?: { message?: string };
  sendMessage(message: Record<string, unknown>): Promise<unknown>;
  sendMessage(extensionId: string, message: Record<string, unknown>, callback: (response?: { ok?: boolean; value?: unknown }) => void): void;
};

let inlineHostTabId: number | null = null;
const addressOpeners = new Set<AddressOpener>();
let pageBesidePanel: { title: string; href: string } | null = null;
let leftOutPage: string | null = null;
const browserPageListeners = new Set<() => void>();
let askSurface = false;
let askToken: string | null = null;

function fromParent(event: MessageEvent, parent: string): Record<string, unknown> | null {
  if (event.source !== window.parent || event.origin !== parent) return null;
  const data = event.data as unknown;
  return data && typeof data === "object" && (data as { protocol?: unknown }).protocol === PROTOCOL ? (data as Record<string, unknown>) : null;
}

function postToParent(parent: string, message: Record<string, unknown>) { window.parent.postMessage({ protocol: PROTOCOL, ...message }, parent); }
function postIfEmbedded(message: Record<string, unknown>): boolean { const p = extensionEmbedParent(); if (!p) return false; postToParent(p, message); return true; }

function subscribeParent(type: string, onData: (data: Record<string, unknown>) => void): () => void {
  const parent = extensionEmbedParent();
  if (!parent) return () => undefined;
  const onMessage = (event: MessageEvent) => { const data = fromParent(event, parent); if (data?.type === type) onData(data); };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

function webAddress(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_HREF_CHARS) return null;
  try { const u = new URL(value); return (u.protocol === "https:" || u.protocol === "http:") && u.href.length <= MAX_HREF_CHARS ? u.href : null; }
  catch { return null; }
}

function embedTitle(value: unknown): string { return typeof value === "string" ? rlm.eeFormatEmbedTitle(value) : ""; }

function parseEmbedUser(value: unknown): AuthUser | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { id, email, name, avatarUrl } = value as Record<string, unknown>;
  const r = rlm.eeValidateUser(
    typeof id === "string", typeof id === "string" ? id : "",
    typeof email === "string", typeof email === "string" ? email : "",
    typeof name === "string", typeof name === "string" ? name : "",
    typeof avatarUrl === "string", typeof avatarUrl === "string" ? avatarUrl : "",
  );
  return r.valid ? { id: r.id, email: r.email, ...(r.name ? { name: r.name } : {}), ...(r.avatar_url ? { avatarUrl: r.avatar_url } : {}) } : undefined;
}

export function requestEmbedSession(parent: string, { renew = false, timeoutMs = 10_000 }: { renew?: boolean; timeoutMs?: number } = {}): Promise<EmbedSession | null> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const done = (result: EmbedSession | null | Error) => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      if (result instanceof Error) reject(result); else resolve(result);
    };
    const unavailable = () => done(new Error("The extension session is temporarily unavailable."));
    const onMessage = (event: MessageEvent) => {
      const data = fromParent(event, parent);
      if (!data || data.id !== id) return;
      const kind = rlm.eeClassifySessionReply(typeof data.type === "string" ? data.type : "", typeof data.token === "string", typeof data.token === "string" ? data.token.length : 0);
      if (kind === "session") { const user = parseEmbedUser(data.user); done({ token: data.token as string, ...(user ? { user } : {}) }); }
      else if (kind === "signed-out") done(null);
      else if (kind === "session-unavailable") unavailable();
    };
    const timer = window.setTimeout(unavailable, timeoutMs);
    window.addEventListener("message", onMessage);
    postToParent(parent, { type: "session-request", id, ...(renew ? { renew: true } : {}) });
  });
}

export function announceEmbedAccount(parent: string, user: AuthUser) { postToParent(parent, { type: "account", user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl } }); }
export function announceEmbedSpace(space: { id: string; name: string }) { postIfEmbedded({ type: "space", space: { id: space.id, name: space.name.slice(0, MAX_LABEL_CHARS) } }); }
export function announceEmbedSignOut(parent: string) { postToParent(parent, { type: "signed-out" }); }
export function announceEmbedUpgradeRequired(parent: string) { postToParent(parent, { type: "upgrade-required" }); }
export function requestEmbedSignIn(): boolean { return postIfEmbedded({ type: "sign-in-request" }); }
export function announceEmbedReady(): void { postIfEmbedded({ type: "ready" }); }
export function announceEmbedMinimize() { postIfEmbedded({ type: "minimize" }); }
export function announceEmbedEngaged() { postIfEmbedded({ type: "engaged" }); }
export function announceEmbedEditingState(active: boolean) { postIfEmbedded({ type: "editing-state", active }); }
export function announceEmbedComposerReady(ready: boolean) { postIfEmbedded({ type: "composer-ready", ready }); }
export function announceEmbedComposerFocused() { postIfEmbedded({ type: "composer-focused" }); }
export function announceEmbedQuoteState(state: EmbedQuoteState, id?: number) { postIfEmbedded({ type: "quote-state", state, ...(typeof id === "number" ? { id } : {}) }); }
export function announceEmbedPendingSends(count: number) { postIfEmbedded({ type: "pending-sends", count: rlm.eeClampPendingSends(count) }); }
export function announceEmbedChannelDisplayed(path: string) { if (rlm.eeIsAppConversationPath(path)) postIfEmbedded({ type: "channel-displayed", path }); }
export function announceEmbedContentHeight(height: number) { const h = rlm.eeClampContentHeight(height); if (h > 0) postIfEmbedded({ type: "content-height", height: h }); }
export function announceEmbedDetachTab(tabId: number) { if (Number.isInteger(tabId) && tabId > 0) postIfEmbedded({ type: "detach-tab", tabId }); }
export function announceEmbedPageThread(thread: { path: string; title: string; href: string; recordRecent?: boolean }) { if (rlm.eeIsAppConversationPath(thread.path)) postIfEmbedded({ type: "page-thread", ...thread }); }
export function forwardEmbedBrowserRead(request: { requestId: string; channelId: string; target: string; agentName: string }) { postIfEmbedded({ type: "browser-read", ...request }); }
export function answerEmbedBrowserReadApproval(requestId: string, allow: boolean) { postIfEmbedded({ type: "browser-read-approval", requestId, allow }); }
export function openEmbedInTab(href: string) { if (webAddress(href)) postIfEmbedded({ type: "open-tab", href }); }
export function markExtensionAskSurface(token: string) { askSurface = true; askToken = token; }
export function extensionAskToken(): string | null { return askSurface ? askToken : null; }
export function isExtensionCompanion(): boolean { return extensionEmbedParent() !== null; }
export function isExtensionInlinePopover(): boolean { return typeof document !== "undefined" && document.documentElement.dataset.inlinePopover === "true"; }

export function subscribeEmbedSignOut(parent: string, onSignedOut: () => void): () => void {
  const onMessage = (event: MessageEvent) => { const d = fromParent(event, parent); if (d?.type === "signed-out" && d.id === undefined) onSignedOut(); };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

export function subscribeEmbedSession(parent: string, onSession: (session: EmbedSession) => void): () => void {
  const onMessage = (event: MessageEvent) => {
    const d = fromParent(event, parent);
    if (!d || d.id !== undefined) return;
    if (rlm.eeClassifySessionReply(typeof d.type === "string" ? d.type : "", typeof d.token === "string", typeof d.token === "string" ? d.token.length : 0) !== "session") return;
    const user = parseEmbedUser(d.user);
    onSession({ token: d.token as string, ...(user ? { user } : {}) });
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

export function parseEmbedStartConversation(data: Record<string, unknown>): EmbedStartConversation | null {
  const { id, body, requestKey, clientMessageId, rawQuestion, title, spaceId, href, label, launch, invocationSelections } = data;
  if (typeof id !== "string" || typeof body !== "string") return null;
  const v = rlm.eeValidateStartConversation(
    id, body,
    typeof requestKey === "string", typeof requestKey === "string" ? requestKey : "",
    typeof clientMessageId === "string", typeof clientMessageId === "string" ? clientMessageId : "",
    typeof rawQuestion === "string", typeof rawQuestion === "string" ? rawQuestion.length : 0,
    typeof title === "string", typeof title === "string" ? title : "",
    typeof spaceId === "string", typeof spaceId === "string" ? spaceId : "",
    typeof label === "string", typeof label === "string" ? label : "",
  );
  if (!v.valid) return null;
  const cleanHref = href === undefined ? undefined : webAddress(href) ?? undefined;
  return {
    id, body,
    ...(v.has_request_key ? { requestKey: requestKey as string } : {}),
    ...(v.has_client_message_id ? { clientMessageId: clientMessageId as string } : {}),
    ...(v.has_raw_question ? { rawQuestion: rawQuestion as string } : {}),
    ...(v.has_title ? { title: v.title } : {}),
    ...(v.has_space_id ? { spaceId: spaceId as string } : {}),
    ...(cleanHref ? { href: cleanHref } : {}),
    ...(v.has_label ? { label: v.label } : {}),
    ...(launch === false ? { launch: false } : {}),
    ...(invocationSelections && typeof invocationSelections === "object" ? { invocationSelections: invocationSelections as AgentInvocationSelections } : {}),
  };
}

function sendInlineOutbox(type: "outboxRegister" | "outboxAck", args: Record<string, unknown>): boolean {
  if (!isExtensionInlinePopover()) return false;
  const runtime = browserExtensionRuntime();
  if (!runtime) return false;
  try { void runtime.sendMessage({ type, args }).catch(() => undefined); return true; }
  catch { return false; }
}

export function announceEmbedOutboxRegister(entry: EmbedOutboxEntry) {
  const hostTabId = isExtensionInlinePopover() ? resolveInlineHostTabId() : null;
  if (sendInlineOutbox("outboxRegister", { ...entry, ...(hostTabId !== null ? { tabId: hostTabId } : {}), source: "inline" })) return;
  postIfEmbedded({ type: "outbox-register", entry });
}

export function announceEmbedOutboxAck(clientMessageId: string) {
  if (!clientMessageId || sendInlineOutbox("outboxAck", { clientMessageId })) return;
  postIfEmbedded({ type: "outbox-ack", clientMessageId });
}

export function subscribeEmbedStartConversation(onStart: (start: EmbedStartConversation) => void): () => void {
  return subscribeParent("start-conversation", (data) => { const p = parseEmbedStartConversation(data); if (p) onStart(p); });
}

export function parseEmbedStageQuote(data: Record<string, unknown>): EmbedStagedQuote | null {
  if (typeof data.text !== "string") return null;
  const href = webAddress(data.href);
  if (!href) return null;
  let host = "";
  try { host = new URL(href).host; } catch { host = ""; }
  const q = rlm.eeBuildStageQuote(
    data.text, href, host, typeof data.label === "string" ? data.label : "",
    typeof data.html === "string", typeof data.html === "string" ? data.html : "",
    typeof data.id === "number", typeof data.id === "number" ? data.id : 0, Date.now(),
  );
  return q.valid ? { id: q.id, text: q.text, label: q.label, href: q.href, ...(q.has_html ? { html: q.html } : {}) } : null;
}

export function subscribeEmbedStageQuote(handlers: {
  onStage: (quote: EmbedStagedQuote) => void;
  onUnstage: (options?: { readonly soft?: boolean }) => void;
  onHostSelectionCleared?: () => void;
}): () => void {
  const s1 = subscribeParent("stage-quote", (d) => { const p = parseEmbedStageQuote(d); if (p) handlers.onStage(p); });
  const s2 = subscribeParent("unstage-quote", (d) => handlers.onUnstage({ soft: d.soft === true }));
  const s3 = subscribeParent("host-selection-cleared", () => handlers.onHostSelectionCleared?.());
  return () => { s1(); s2(); s3(); };
}

function shellIsComposing(): boolean {
  return Boolean(extensionEmbedParent() && window.parent.document?.getElementById("ask-input")?.dataset.composing === "true");
}

export function subscribeEmbedEarlyInput(onInput: (input: { text: string; focus?: boolean; appendAtEnd?: boolean }) => void): () => void {
  return subscribeParent("seed-early-input", (data) => {
    if (typeof data.text !== "string") return;
    const d = rlm.eeValidateEarlyInput(data.text.length, data.focus === true, shellIsComposing(), data.appendAtEnd === true);
    if (d.valid) onInput({ text: data.text, ...(d.focus ? { focus: true } : {}), ...(d.append_at_end ? { appendAtEnd: true } : {}) });
  });
}

export function subscribeEmbedFocusComposer(onFocus: () => void): () => void {
  return subscribeParent("focus-composer", () => { if (!shellIsComposing()) onFocus(); });
}

function resolveInlineHostTabId(): number | null {
  if (inlineHostTabId !== null) return inlineHostTabId;
  const search = typeof window !== "undefined" ? window.location?.search : undefined;
  if (!search) return null;
  const parsed = rlm.eeParsePositiveIntParam(new URLSearchParams(search).get("tab") ?? "");
  return parsed > 0 ? parsed : null;
}

export function openEmbedSidePanel(options?: { spaceId?: string; channelId?: string; messageId?: string }) {
  const cleanMessageId = typeof options?.messageId === "string" && rlm.eeIsValidMessageId(options.messageId) ? options.messageId : undefined;
  postIfEmbedded({
    type: "dock-to-panel",
    ...(options?.spaceId ? { spaceId: options.spaceId } : {}),
    ...(options?.channelId ? { channelId: options.channelId } : {}),
    ...(cleanMessageId ? { messageId: cleanMessageId } : {}),
  });
  const hostTabId = resolveInlineHostTabId();
  if (hostTabId !== null) {
    const sidePanel = (globalThis as unknown as { chrome?: { sidePanel?: { open?: (opts: { tabId: number }) => Promise<void> } } }).chrome?.sidePanel;
    void sidePanel?.open?.({ tabId: hostTabId })?.catch?.(() => undefined);
  }
}

export function parseEmbedPendingMessage(value: unknown): EmbedPendingMessage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { clientMessageId, body, metadata } = value as Record<string, unknown>;
  if (typeof clientMessageId !== "string" || !rlm.eeIsValidClientMessageId(clientMessageId)) return undefined;
  if (typeof body !== "string" || !body.trim() || body.length > 64 * 1024) return undefined;
  const page = browserPageOf(metadata);
  return { clientMessageId, body, ...(page ? { metadata: browserPageMetadata(page) } : {}) };
}

function parseOpenedChannel(value: unknown, path: string): SerializedChannel | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { id, spaceId } = value as { id?: unknown; spaceId?: unknown };
  if (typeof id !== "string" || typeof spaceId !== "string") return undefined;
  return rlm.eeValidateOpenedChannel(id, spaceId, path, JSON.stringify(value).length) ? (value as SerializedChannel) : undefined;
}

export function subscribeEmbedOpen(onOpen: AddressOpener): () => void {
  addressOpeners.add(onOpen);
  const stop = subscribeParent("open", (d) => {
    if (typeof d.path === "string" && rlm.eeIsAppConversationOpenPath(d.path)) {
      onOpen(d.path, parseOpenedChannel(d.channel, d.path), parseEmbedPendingMessage(d.pending));
    }
  });
  const stopHostTab = subscribeParent("host-tab", (d) => {
    if (typeof d.tabId === "number" && Number.isInteger(d.tabId) && d.tabId > 0) inlineHostTabId = d.tabId;
  });
  return () => { addressOpeners.delete(onOpen); stop(); stopHostTab(); };
}

export function openEmbedAddress(path: string): boolean {
  for (const open of addressOpeners) if (open(path)) return true;
  return false;
}

export function parseEmbedPage(data: Record<string, unknown>): EmbedPage | null {
  const href = webAddress(data.href);
  if (!href) return null;
  const path = typeof data.path === "string" && rlm.eeIsAppConversationPath(data.path) ? data.path : undefined;
  return { title: embedTitle(data.title), href, ...(path ? { path } : {}) };
}

export function parseEmbedRecent(value: unknown): EmbedRecent[] {
  if (!Array.isArray(value)) return [];
  const rows = value.slice(0, 10).map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}));
  return rlm.eeFilterRecentItems(
    rows.map((r) => (typeof r.path === "string" ? r.path : "")),
    rows.map((r) => webAddress(r.href) ?? ""),
    rows.map((r) => (typeof r.title === "string" ? r.title : "")),
  );
}

export function parseEmbedBoundTabs(value: unknown): EmbedBoundTab[] {
  if (!Array.isArray(value)) return [];
  const rows = value.slice(0, 12).map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}));
  return rlm.eeFilterBoundTabs(
    rows.map((r) => (typeof r.tabId === "number" ? r.tabId : -1)),
    rows.map((r) => webAddress(r.href) ?? ""),
    rows.map((r) => (typeof r.title === "string" ? r.title : "")),
    rows.map((r) => r.current === true),
    rows.map((r) => r.active === true),
  ).map((t) => ({ tabId: t.tab_id, title: t.title, href: t.href, ...(t.current ? { current: true } : {}), ...(t.active ? { active: true } : {}) }));
}

function notifyBrowserPage() { for (const listener of browserPageListeners) listener(); }

export function subscribeEmbedPage(onPage: (page: EmbedPage | null) => void): () => void {
  return subscribeParent("page", (data) => {
    const page = parseEmbedPage(data);
    if (pageBesidePanel?.href !== page?.href || pageBesidePanel?.title !== page?.title) {
      pageBesidePanel = page ? { title: page.title, href: page.href } : null;
      notifyBrowserPage();
    }
    onPage(page);
  });
}

export function embedBrowserPage(): { title: string; href: string } | null { return !extensionEmbedParent() || !pageBesidePanel || pageBesidePanel.href === leftOutPage ? null : pageBesidePanel; }
export function embedRawBrowserPage(): { title: string; href: string } | null { return !extensionEmbedParent() || !pageBesidePanel ? null : pageBesidePanel; }
export function leaveOutEmbedBrowserPage() { if (pageBesidePanel) { leftOutPage = pageBesidePanel.href; notifyBrowserPage(); } }
export function restoreEmbedBrowserPage() { if (leftOutPage !== null) { leftOutPage = null; notifyBrowserPage(); } }
export function subscribeEmbedBrowserPage(onChange: () => void): () => void { browserPageListeners.add(onChange); return () => browserPageListeners.delete(onChange); }
export function subscribeEmbedRecent(onRecent: (recent: EmbedRecent[]) => void): () => void { return subscribeParent("recent", (d) => onRecent(parseEmbedRecent(d.recent))); }

export function subscribeEmbedBoundTabs(onBoundTabs: (update: { channelId: string; tabs: EmbedBoundTab[] }) => void): () => void {
  return subscribeParent("bound-tabs", (d) => onBoundTabs({
    channelId: typeof d.channelId === "string" && d.channelId.length <= 128 ? d.channelId : "",
    tabs: parseEmbedBoundTabs(d.tabs),
  }));
}

export function announceEmbedAttachCurrentTab(thread: { spaceId: string; channelId: string; title?: string }) {
  if (!thread.spaceId || !thread.channelId) return;
  const path = `/app/${encodeURIComponent(thread.spaceId)}/channels/${encodeURIComponent(thread.channelId)}`;
  if (!rlm.eeIsAppConversationPath(path)) return;
  postIfEmbedded({ type: "attach-current-tab", spaceId: thread.spaceId, channelId: thread.channelId, ...(typeof thread.title === "string" ? { title: embedTitle(thread.title) } : {}) });
}

export function announceEmbedClearPageThread(options?: { draft?: string; error?: string }) {
  postIfEmbedded({
    type: "clear-page-thread",
    ...(typeof options?.draft === "string" && options.draft ? { draft: options.draft.slice(0, MAX_PASSAGE_CHARS) } : {}),
    ...(typeof options?.error === "string" && options.error ? { error: options.error.slice(0, 500) } : {}),
  });
}

export function subscribeEmbedBrowserReadApprovals(onApproval: (approval: EmbedBrowserReadApproval) => void): () => void {
  return subscribeParent("browser-read-approve", (d) => {
    const href = webAddress(d.href);
    if (typeof d.requestId === "string" && d.requestId.length <= 80 && href && typeof d.agentName === "string" && d.agentName.length <= MAX_LABEL_CHARS) {
      onApproval({ requestId: d.requestId, agentName: d.agentName, title: embedTitle(d.title), href });
    }
  });
}

function playConsoleAddress(value: unknown): string | undefined {
  const clean = webAddress(value);
  if (!clean) return undefined;
  try { const p = new URL(clean); return rlm.eeIsPlayConsoleUrl(p.protocol, p.hostname, p.pathname) ? p.toString() : undefined; }
  catch { return undefined; }
}

function browserExtensionRuntime(): ChromeExternalRuntime | null {
  if (typeof window === "undefined") return null;
  const runtime = (window as unknown as { chrome?: { runtime?: Partial<ChromeExternalRuntime> } }).chrome?.runtime;
  return typeof runtime?.sendMessage === "function" ? (runtime as ChromeExternalRuntime) : null;
}

export function requestPlayConsoleBucket({ timeoutMs = 5_000 }: { timeoutMs?: number } = {}): Promise<PlayConsoleBucketResult> {
  const runtime = browserExtensionRuntime();
  if (!runtime) return Promise.resolve({ status: "unavailable" });
  return new Promise((resolve) => {
    let settled = false;
    const done = (r: PlayConsoleBucketResult) => { if (!settled) { settled = true; window.clearTimeout(timer); resolve(r); } };
    const timer = window.setTimeout(() => done({ status: "unavailable" }), timeoutMs);
    try {
      runtime.sendMessage(EXTENSION_ID, { protocol: PROTOCOL, type: "google-play-bucket" }, (response) => {
        if (runtime.lastError || !response?.ok || !response.value || typeof response.value !== "object") { done({ status: "unavailable" }); return; }
        const v = response.value as Record<string, unknown>;
        if (v.status === "found" && Array.isArray(v.buckets)) {
          const buckets = rlm.eeFilterPlayBuckets(v.buckets.filter((item): item is string => typeof item === "string"));
          done(buckets.length > 0 ? { status: "found", buckets } : { status: "not-found" });
        } else if (v.status === "not-found") {
          const url = playConsoleAddress(v.downloadReportsUrl);
          done({ status: "not-found", ...(url ? { downloadReportsUrl: url } : {}) });
        } else {
          done(v.status === "no-tab" || v.status === "no-permission" ? { status: v.status } : { status: "unavailable" });
        }
      });
    } catch { done({ status: "unavailable" }); }
  });
}

export function showEmbedWebPage(href: string): boolean {
  const clean = webAddress(href);
  if (!clean) return false;
  if (postIfEmbedded({ type: "show-page", href: clean })) return true;
  const runtime = browserExtensionRuntime();
  if (!runtime) return false;
  try {
    runtime.sendMessage(EXTENSION_ID, { protocol: PROTOCOL, type: "show-page", href: clean }, (r) => {
      if (runtime.lastError || !r?.ok) window.open(clean, "_blank", "noopener,noreferrer");
    });
    return true;
  } catch { return false; }
}

export function openWebPageLink(
  event: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; preventDefault: () => void },
  href: string,
) {
  if (rlm.eeIsPlainLeftClick(event.button, event.metaKey, event.ctrlKey, event.shiftKey, event.altKey) && showEmbedWebPage(href)) event.preventDefault();
}

export function deliverExtensionSignInCode(input: { code: string; state: string }): Promise<{ ok: true } | { ok: false; error?: string }> {
  const runtime = browserExtensionRuntime();
  if (!runtime) return Promise.resolve({ ok: false, error: "Chrome extension messaging is unavailable in this browser." });
  return new Promise((resolve) => {
    try {
      runtime.sendMessage(EXTENSION_ID, { protocol: PROTOCOL, type: "auth-code", code: input.code, state: input.state }, (response) => {
        const respErr = (response as { error?: unknown } | undefined)?.error;
        const c = rlm.eeClassifyDeliverSignIn(
          Boolean(runtime.lastError), runtime.lastError?.message ?? "",
          Boolean(response?.ok), typeof respErr === "string", typeof respErr === "string" ? respErr : "",
        );
        resolve(c.ok ? { ok: true } : { ok: false, error: c.error });
      });
    } catch { resolve({ ok: false, error: "Couldn't reach the xMatrix Chrome extension." }); }
  });
}

export function embedClientCompatibilityHeaders(): Record<string, string> {
  if (!extensionEmbedParent() && !askSurface) return {};
  return clientCompatibilityHeaders({
    component: "app", version: canonicalVersion.version,
    protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion, platform: EXTENSION_CLIENT_PLATFORM,
  });
}

export function copyHostPassage(event: ClipboardEvent, passage: { text: string; html?: string | null }) {
  const active = document.activeElement;
  if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) && (active.selectionStart ?? 0) !== (active.selectionEnd ?? 0)) return;
  const selection = window.getSelection();
  if ((selection && !selection.isCollapsed && selection.toString().length > 0) || !event.clipboardData) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", passage.text);
  if (passage.html) event.clipboardData.setData("text/html", passage.html);
}
