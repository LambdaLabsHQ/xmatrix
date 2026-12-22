// Service worker runtime for the xMatrix Chrome extension.
// Owns the extension's session (the refresh token never leaves here), queues
// passages picked on web pages, arbitrates `xmatrix browse` page reads, and
// drives the durable outbox and per-tab conversation bindings.

import {
  HubError,
  accountFrom,
  answerBrowserRead,
  createConversation,
  createPkcePair,
  listSpaces,
  readConnectorCredentials,
  redeemAppSignInCode,
  saveConnectorCredentials,
  sameSession,
  sendMessage,
  freshAccessToken,
  hubUrl,
  signOut,
  tokenExpiresAt,
  tryExtensionCookieSignIn,
  withSession,
} from "./hub-client.js";
import { OWN_WEB_APP_EXCLUDE_MATCHES, isOwnWebAppUrl } from "./own-web-app.js";
import { askablePageUrl, capturableUrl, discussionTitle, pagePassage, pageTitle } from "./passage.js";
import { OUTBOX_ALARM_NAME, createOutbox } from "./outbox.js";
import {
  clearAllTabThreads,
  clearTabThread,
  continuableThreads,
  conversationTabs,
  isTrustedWebAppOrigin,
  migrateTabThread,
  pageKey,
  readTabSnapshot,
  selectBrowserReadTab,
  setTabThread,
  showWebPage,
  tabPageThread,
} from "./page-tab.js";
import {
  PLAY_BUCKET_PATTERN,
  findOpenPlayConsoleBuckets,
  isPlayConsoleUrl,
  isPlayDownloadReportsUrl,
  playDownloadReportsUrl,
  readPlayBucketsFromTab,
} from "./play-reports-bucket.js";

const SIGN_IN_TTL_MS = 10 * 60 * 1000;
const MENU_ASK = "ask";
const MENU_PAGE = "ask-page";
const MENU_PLAY_BUCKET = "sync-play-bucket";
const SELECTION_SCRIPT = "selection-chip";
const WEB_ORIGINS = ["https://*/*", "http://*/*"];

/**
 * Registers all MV3 service-worker listeners against an injected Chrome API
 * surface so the production runtime and tests share the exact same boundary.
 */
export function initBackgroundRuntime({
  chrome,
  fetch: fetchFn = (...args) => globalThis.fetch(...args),
  crypto: cryptoApi = globalThis.crypto,
  setTimeout: setTimeoutFn = (...args) => globalThis.setTimeout(...args),
  clearTimeout: clearTimeoutFn = (id) => globalThis.clearTimeout(id),
  now = () => Date.now(),
} = {}) {
  const manifest = chrome.runtime.getManifest();
  const deps = {
    fetch: (...args) => fetchFn(...args),
    hubUrl: hubUrl(manifest),
    version: manifest.version_name || manifest.version,
  };

  async function markUpgradeRequired() {
    await chrome.storage.session.set({ upgradeRequired: true }).catch(() => undefined);
  }

  let pendingWrite = Promise.resolve();
  const store = {
    async get() {
      const { session } = await chrome.storage.local.get("session");
      return session ?? null;
    },
    set(session, expected) {
      // Check inside the write queue. A sign-out or a new sign-in can finish
      // while a panel or outbox renewal is waiting on the network.
      const write = pendingWrite.then(async () => {
        if (expected && !sameSession(await store.get(), expected)) return false;
        if (session) await chrome.storage.local.set({ session });
        else await chrome.storage.local.remove("session");
        return true;
      });
      pendingWrite = write.catch(() => undefined);
      return write;
    },
    setIfEmptyAndNotSignedOut(session) {
      const write = pendingWrite.then(async () => {
        const { signedOutExplicitly = false, session: current } =
          await chrome.storage.local.get(["signedOutExplicitly", "session"]);
        if (signedOutExplicitly === true || current) return false;
        await chrome.storage.local.set({ session });
        return true;
      });
      pendingWrite = write.catch(() => undefined);
      return write;
    },
  };

  const authed = (call) => withSession(deps, store, call);

  // ---- Sign-in: silent cookie reuse first, falling back to Web `/login` + PKCE over externally_connectable.

  let silentSignInPromise = null;

  function fallbackWebLoginUrl(hubOrigin) {
    try {
      const parsed = new URL(hubOrigin);
      // Canonical browser login is `.page` (`.sh` App/login routes 302 there).
      if (parsed.hostname === "xmatrix-hub.xmatrix.sh" || parsed.hostname === "hub.xmatrix.page") {
        return "https://xmatrix.page/login";
      }
      if (parsed.hostname === "beta-hub.xmatrix.sh" || parsed.hostname === "beta-hub.xmatrix.page") {
        return "https://beta.xmatrix.page/login";
      }
      return new URL("/login", parsed.origin).toString();
    } catch {
      return "https://xmatrix.page/login";
    }
  }

  async function isExplicitlySignedOut() {
    const { signedOutExplicitly = false } = await chrome.storage.local.get("signedOutExplicitly");
    return signedOutExplicitly === true;
  }

  /**
   * Attempts to establish a session silently from the browser's existing xMatrix web session cookie.
   * Deduplicates concurrent callers and skips after an explicit extension sign-out so account switching works.
   */
  async function trySilentSignIn({ expectedUserId = null } = {}) {
    const existing = await store.get();
    if (existing) {
      if (expectedUserId && existing.user?.id !== expectedUserId) return { signedIn: false, loginUrl: null };
      return { signedIn: true, session: existing };
    }
    if (await isExplicitlySignedOut()) return { signedIn: false, loginUrl: null };
    if (!silentSignInPromise) {
      silentSignInPromise = (async () => {
        try {
          return await tryExtensionCookieSignIn(deps, { silent: true });
        } catch (error) {
          if (error instanceof HubError && error.status === 426) {
            await markUpgradeRequired();
          }
          return { signedIn: false, loginUrl: null };
        }
      })().finally(() => {
        silentSignInPromise = null;
      });
    }
    const result = await silentSignInPromise;
    if (!result?.signedIn || !result.session) {
      return { signedIn: false, loginUrl: result?.loginUrl ?? null };
    }
    if (expectedUserId && result.session.user?.id !== expectedUserId) {
      return { signedIn: false, loginUrl: null };
    }
    const persisted = await store.setIfEmptyAndNotSignedOut(result.session);
    if (!persisted) {
      const current = await store.get();
      if (current && (!expectedUserId || current.user?.id === expectedUserId)) {
        return { signedIn: true, session: current };
      }
      return { signedIn: false, loginUrl: null };
    }
    await chrome.storage.session.remove("signIn").catch(() => undefined);
    return { signedIn: true, session: result.session };
  }

  async function openSignInWindow(url) {
    if (typeof chrome.windows?.create === "function") {
      try {
        const created = await chrome.windows.create({
          url,
          type: "popup",
          width: 460,
          height: 680,
          focused: true,
        });
        const tabId = created?.tabs?.[0]?.id;
        return { tabId: Number.isInteger(tabId) ? tabId : null, windowId: Number.isInteger(created?.id) ? created.id : null };
      } catch {
        // Fall through to opening a normal tab.
      }
    }
    const tab = await chrome.tabs.create({ url });
    return { tabId: Number.isInteger(tab?.id) ? tab.id : null, windowId: Number.isInteger(tab?.windowId) ? tab.windowId : null };
  }

  async function beginSignIn() {
    const switchAccount = await isExplicitlySignedOut();
    let loginUrl = null;
    if (!switchAccount) {
      try {
        const cookieResult = await tryExtensionCookieSignIn(deps, { silent: true });
        if (cookieResult.signedIn && cookieResult.session) {
          await store.set(cookieResult.session);
          await chrome.storage.local.remove("signedOutExplicitly").catch(() => undefined);
          await chrome.storage.session.remove("signIn").catch(() => undefined);
          return { signedIn: true };
        }
        loginUrl = cookieResult.loginUrl;
      } catch (error) {
        if (error instanceof HubError && error.status === 426) throw error;
        // Fall through to interactive Web login with fallback URL.
      }
    } else {
      try {
        const meta = await tryExtensionCookieSignIn(deps, { silent: false });
        loginUrl = meta.loginUrl;
      } catch {
        // Use fallback Web login URL.
      }
    }

    const { codeVerifier, codeChallenge, state } = await createPkcePair(cryptoApi);
    const target = new URL(loginUrl || fallbackWebLoginUrl(deps.hubUrl));
    target.searchParams.set("extension_auth", "1");
    target.searchParams.set("code_challenge", codeChallenge);
    target.searchParams.set("code_challenge_method", "S256");
    target.searchParams.set("state", state);
    if (switchAccount) target.searchParams.set("switch_account", "1");

    const opened = await openSignInWindow(target.toString());
    await chrome.storage.session.set({
      signIn: {
        state,
        codeVerifier,
        expiresAt: now() + SIGN_IN_TTL_MS,
        ...(opened.tabId !== null ? { tabId: opened.tabId } : {}),
        ...(opened.windowId !== null ? { windowId: opened.windowId } : {}),
      },
    });
    return { pending: true };
  }

  async function completeExternalSignIn({ code, state }, senderTabId) {
    if (typeof code !== "string" || !code || typeof state !== "string" || !state) {
      throw new Error("Invalid sign-in callback.");
    }
    const { signIn } = await chrome.storage.session.get("signIn");
    if (!signIn || signIn.error || signIn.state !== state || typeof signIn.codeVerifier !== "string") {
      throw new Error("This sign-in request does not match or already ended.");
    }
    if (now() > signIn.expiresAt) {
      await chrome.storage.session.set({
        signIn: { ...signIn, error: "The sign-in request expired. Start again." },
      });
      throw new Error("The sign-in request expired. Start again.");
    }
    const session = await redeemAppSignInCode(deps, { code, codeVerifier: signIn.codeVerifier });
    await store.set(session);
    await chrome.storage.local.remove("signedOutExplicitly").catch(() => undefined);
    await chrome.storage.session.remove("signIn").catch(() => undefined);
    if (Number.isInteger(senderTabId) && senderTabId === signIn.tabId) {
      await chrome.tabs.remove(senderTabId).catch(() => undefined);
    }
    return { ok: true };
  }

  // ---- Passages: picked on a page, waiting for the panel's app to take them.

  /** Per-resource FIFO serializer so concurrent storage read-modify-write operations never interleave. */
  const storageQueues = new Map();
  function serializeKey(key, fn) {
    const prev = storageQueues.get(key) ?? Promise.resolve();
    const next = prev.then(fn);
    const tail = next.then(() => undefined, () => undefined).finally(() => {
      if (storageQueues.get(key) === tail) storageQueues.delete(key);
    });
    storageQueues.set(key, tail);
    return next;
  }

  function setOpenPath(tabId, value) {
    const key = `openPath:${tabId}`;
    return serializeKey(key, () => chrome.storage.session.set({ [key]: value }));
  }

  function clearOpenPath(tabId) {
    const key = `openPath:${tabId}`;
    return serializeKey(key, () => chrome.storage.session.remove(key).catch(() => undefined));
  }

  const PASSAGE_TTL_MS = 60_000;

  function passagesKey(tabId) {
    return Number.isInteger(tabId) ? `passages:${tabId}` : "passages";
  }

  async function queuePassage(passage, tabId = null) {
    if (!passage) return;
    const key = passagesKey(tabId);
    return serializeKey(key, async () => {
      const stored = await chrome.storage.session.get(key);
      const existing = Array.isArray(stored?.[key]) ? stored[key] : [];
      const current = now();
      const fresh = existing.filter((item) => !item?._queuedAt || current - item._queuedAt < PASSAGE_TTL_MS);
      await chrome.storage.session.set({ [key]: [...fresh.slice(-4), { ...passage, _queuedAt: current }] });
    });
  }

  async function takePassages(tabId = null) {
    const keys = Number.isInteger(tabId) ? [passagesKey(tabId), "passages"] : ["passages"];
    const collected = [];
    const current = now();
    for (const key of keys) {
      const items = await serializeKey(key, async () => {
        const stored = await chrome.storage.session.get(key);
        const list = Array.isArray(stored?.[key]) ? stored[key] : [];
        if (list.length > 0) await chrome.storage.session.remove(key).catch(() => undefined);
        return list;
      });
      for (const item of items) {
        if (item?._queuedAt && current - item._queuedAt >= PASSAGE_TTL_MS) continue;
        const { _queuedAt: _dropped, ...clean } = item;
        collected.push(clean);
      }
    }
    return collected;
  }

  function enablePanel(tabId) {
    return chrome.sidePanel.setOptions({ tabId, path: `src/sidepanel.html?tab=${tabId}`, enabled: true });
  }

  /** Tabs whose side panel page currently holds an open port (`tabId -> { tabId, initialTabId, port, releaseTimer }`). */
  const openPanels = new Map();
  /** Tabs currently showing xMatrix's own Web App, where the extension stays disabled. */
  const excludedTabs = new Set();
  /** In-memory index of tabs known to have a bound thread so `tabs.onUpdated` avoids storage reads for unbound tabs. */
  let boundThreadTabs = null;

  function sendTabExcludedState(tabId) {
    return chrome.tabs.sendMessage(tabId, {
      type: "panel-state",
      open: false,
      hasThread: false,
      excluded: true,
    }).catch(() => undefined);
  }

  async function syncTabAvailability(tabId, url) {
    if (!Number.isInteger(tabId)) return;
    if (isOwnWebAppUrl(url)) {
      excludedTabs.add(tabId);
      await Promise.resolve(chrome.action?.disable?.(tabId)).catch(() => undefined);
      await Promise.resolve(chrome.action?.setTitle?.({ tabId, title: "Already in xMatrix" })).catch(() => undefined);
      await chrome.sidePanel.setOptions({ tabId, enabled: false }).catch(() => undefined);
      await clearPendingAsk(tabId).catch(() => undefined);
      void sendTabExcludedState(tabId);
      return;
    }
    if (!excludedTabs.delete(tabId)) return;
    await Promise.resolve(chrome.action?.enable?.(tabId)).catch(() => undefined);
    await Promise.resolve(chrome.action?.setTitle?.({
      tabId,
      title: manifest.action?.default_title || "Open xMatrix",
    })).catch(() => undefined);
    const thread = await tabPageThread(chrome, tabId).catch(() => null);
    if (thread && !openPanels.has(tabId)) {
      await enablePanel(tabId).catch(() => undefined);
    }
  }

  function clearPanelReleaseTimer(binding) {
    if (binding?.releaseTimer !== undefined) {
      clearTimeoutFn(binding.releaseTimer);
      binding.releaseTimer = undefined;
    }
  }

  function releaseTabInlineApp(tabId) {
    clearPanelReleaseTimer(openPanels.get(tabId));
    if (!Number.isInteger(tabId)) return;
    void chrome.tabs.sendMessage(tabId, { type: "panel-release" }).catch(() => undefined);
  }

  async function ensureBoundThreadTabs() {
    if (boundThreadTabs) return boundThreadTabs;
    const stored = await chrome.storage.local.get(null).catch(() => ({}));
    const ids = new Set();
    for (const [key, thread] of Object.entries(stored ?? {})) {
      if (!key.startsWith("askThread:") || !thread?.channelId || !thread?.spaceId) continue;
      const id = Number(key.slice("askThread:".length));
      if (Number.isInteger(id)) ids.add(id);
    }
    boundThreadTabs = ids;
    return ids;
  }

  async function notifyTabPanelState(tabId, open) {
    if (!Number.isInteger(tabId)) return;
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (excludedTabs.has(tabId) || isOwnWebAppUrl(tab?.url ?? "")) {
      await sendTabExcludedState(tabId);
      return;
    }
    const thread = await tabPageThread(chrome, tabId);
    if (!open && thread) await enablePanel(tabId).catch(() => undefined);
    await chrome.tabs.sendMessage(tabId, {
      type: "panel-state",
      open,
      hasThread: Boolean(thread),
      ...(thread ? { thread: { spaceId: thread.spaceId, channelId: thread.channelId } } : {}),
    }).catch(() => undefined);
  }

  chrome.runtime.onConnect.addListener((port) => {
    const match = /^sidepanel:(\d+)$/u.exec(port.name);
    if (!match) return;
    const initialTabId = Number(match[1]);
    clearPanelReleaseTimer(openPanels.get(initialTabId));
    const binding = { tabId: initialTabId, initialTabId, port, releaseTimer: undefined };
    openPanels.set(initialTabId, binding);
    notifyTabPanelState(initialTabId, true).catch(() => undefined);
    binding.releaseTimer = setTimeoutFn(() => {
      binding.releaseTimer = undefined;
      if (openPanels.get(binding.tabId) === binding) releaseTabInlineApp(binding.tabId);
    }, 10_000);
    port.onDisconnect.addListener(() => {
      if (openPanels.get(binding.tabId) === binding) {
        openPanels.delete(binding.tabId);
        clearPanelReleaseTimer(binding);
        void clearOpenPath(binding.tabId);
        void chrome.storage.session.remove(passagesKey(binding.tabId)).catch(() => undefined);
        notifyTabPanelState(binding.tabId, false).catch(() => undefined);
      }
    });
  });

  /** Opens a tab's own panel. Not awaited between the two: Chrome opens a panel only within the person's gesture. */
  function openPanel(tab) {
    if (tab?.id === undefined) return;
    if (isOwnWebAppUrl(tab.url ?? "")) {
      void syncTabAvailability(tab.id, tab.url);
      return;
    }
    enablePanel(tab.id).catch(() => undefined);
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => undefined);
  }

  // ---- Quick ask: a question about a passage, started straight through the Hub.

  async function quickAskSpace(token, { fresh = false } = {}) {
    const { lastSpace } = await chrome.storage.local.get("lastSpace");
    if (lastSpace?.id && !fresh) return lastSpace;
    const spaces = await listSpaces(deps, token);
    return spaces.find((space) => space.id === lastSpace?.id) ?? spaces[0] ?? null;
  }

  const MAX_COPY_HTML_CHARS = 64 * 1024;
  /** Strictly in-memory rich HTML for the active tab's selection (never persisted to storage). */
  const pendingAskHtmlByTab = new Map();

  async function setPendingAsk(tab, text, page = {}) {
    const targetUrl = tab.url ?? page.url ?? "";
    if (isOwnWebAppUrl(targetUrl)) throw new Error("xMatrix extension doesn’t run on the xMatrix web app.");
    const passage = pagePassage({ text, title: tab.title ?? page.title, url: targetUrl, target: "new" });
    if (!passage || tab.id === undefined) throw new Error("xMatrix can only ask about web pages.");
    const cameFrom = askablePageUrl(String(page.referrer ?? ""));
    const seq = typeof page.seq === "number" && Number.isFinite(page.seq) ? page.seq : undefined;
    const html = typeof page.html === "string" && page.html.length > 0 && page.html.length <= MAX_COPY_HTML_CHARS
      ? page.html
      : "";
    if (html) pendingAskHtmlByTab.set(tab.id, { seq: seq ?? 0, html });
    else pendingAskHtmlByTab.delete(tab.id);
    const key = `ask:${tab.id}`;
    await serializeKey(key, () => chrome.storage.session.set({
      [key]: {
        text: passage.text,
        label: passage.label || new URL(passage.href).host,
        href: passage.href,
        ...(cameFrom ? { cameFrom: new URL(cameFrom).origin } : {}),
        ...(seq !== undefined ? { seq } : {}),
      },
    }));
    await enablePanel(tab.id).catch(() => undefined);
  }

  async function clearPendingAsk(tabId, seq) {
    const key = `ask:${tabId}`;
    return serializeKey(key, async () => {
      if (typeof seq === "number" && Number.isFinite(seq)) {
        const { [key]: pending } = await chrome.storage.session.get(key);
        if (pending && typeof pending.seq === "number" && pending.seq > seq) return;
      }
      const cachedHtml = pendingAskHtmlByTab.get(tabId);
      if (!cachedHtml || typeof seq !== "number" || !Number.isFinite(seq) || cachedHtml.seq <= seq) {
        pendingAskHtmlByTab.delete(tabId);
      }
      await chrome.storage.session.remove(key).catch(() => undefined);
    });
  }

  async function pendingAsk(tabId) {
    const key = `ask:${tabId}`;
    const { [key]: pending } = await chrome.storage.session.get(key);
    if (!pending) throw new Error("Select some text on the page first.");
    const cachedHtml = pendingAskHtmlByTab.get(tabId);
    const html = cachedHtml && (pending.seq === undefined || cachedHtml.seq === pending.seq) ? cachedHtml.html : undefined;
    return { ...pending, ...(html ? { html } : {}) };
  }

  async function readSnapshotAnswer(targetTab) {
    const href = askablePageUrl(targetTab?.url ?? "");
    if (!targetTab?.id || !href) return { refusal: "no-page" };
    const text = await readTabSnapshot(chrome, targetTab.id);
    return text ? { title: targetTab.title || "", href, text } : { refusal: "unreadable" };
  }

  async function joinedTabShowing(channelId, href) {
    const clean = askablePageUrl(href);
    if (!clean || !channelId) return null;
    const target = pageKey(clean);
    const tabs = await conversationTabs(chrome, channelId);
    return tabs.find((tab) => pageKey(askablePageUrl(tab.url ?? "") ?? "") === target) ?? null;
  }

  async function withOtherPages(answer, channelId, readTabId) {
    if (!answer || answer.refusal || !channelId) return answer;
    const others = (await conversationTabs(chrome, channelId).catch(() => []))
      .filter((tab) => tab.id !== readTabId)
      .map((tab) => ({ title: pageTitle(tab.title), href: askablePageUrl(tab.url ?? "") }))
      .filter((page, index, all) => page.href && page.href !== answer.href
        && all.findIndex((other) => other.href === page.href) === index)
      .slice(0, 8);
    return others.length > 0 ? { ...answer, pages: others } : answer;
  }

  async function pickApprovalPanelPort(preferredTabId = null) {
    if (openPanels.size === 0) return null;
    const [front] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
    if (front?.id !== undefined && openPanels.has(front.id)) return openPanels.get(front.id).port;
    if (Number.isInteger(preferredTabId) && openPanels.has(preferredTabId)) return openPanels.get(preferredTabId).port;
    return openPanels.values().next().value?.port ?? null;
  }

  async function rememberRecent({ spaceId, channelId, title, href }) {
    const path = `/app/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}`;
    const { recentThreads = [] } = await chrome.storage.local.get("recentThreads");
    await chrome.storage.local.set({
      recentThreads: [
        { path, title: String(title ?? "").slice(0, 300), href, at: now() },
        ...recentThreads.filter((item) => item.path !== path),
      ].slice(0, 5),
    });
  }

  async function askThread(tab, spaceId) {
    const thread = await tabPageThread(chrome, tab.id);
    return thread && thread.spaceId === spaceId ? thread : null;
  }

  async function deliverOutboxEntry(entry, { onChannelCreated }) {
    const session = await store.get();
    if (!session) throw Object.assign(new Error("Sign in to xMatrix first."), { code: "signed_out" });
    if (entry.userId && session.user?.id && entry.userId !== session.user.id) {
      throw new HubError(403, "Outbox entry belongs to another account.", "account_mismatch");
    }
    let resolvedChannelId = entry.channelId ?? null;
    let resolvedSpaceId = entry.spaceId ?? entry.channelCreate?.spaceId ?? null;
    let createdSnapshot = null;
    await authed(async (scoped, token) => {
      if (entry.channelCreate && !entry.channelCreated) {
        if (!resolvedSpaceId) {
          const space = await quickAskSpace(token);
          if (!space) throw new HubError(404, "You are not in any Space yet.");
          resolvedSpaceId = space.id;
        }
        const createName = entry.channelCreate.name
          || discussionTitle(entry.channelCreate.body || entry.body);
        const created = await createConversation(scoped, token, {
          spaceId: resolvedSpaceId,
          name: createName,
          mode: entry.channelCreate.mode,
          memberName: entry.channelCreate.memberName || session.user?.name || "Human",
          metadata: entry.channelCreate.metadata,
          requestKey: entry.channelCreate.requestKey,
        });
        resolvedChannelId = created.id;
        resolvedSpaceId = created.spaceId || resolvedSpaceId;
        createdSnapshot = created.snapshot ?? null;
        await onChannelCreated({ channelId: resolvedChannelId, spaceId: resolvedSpaceId });
      }
      if (!resolvedChannelId) throw new HubError(400, "Missing conversation ID for outbox send.");
      await sendMessage(scoped, token, {
        channelId: resolvedChannelId,
        body: entry.body,
        clientMessageId: entry.clientMessageId,
        ...(entry.launch === false ? { launch: false } : {}),
        invocationSelections: entry.invocationSelections,
        metadata: entry.metadata,
        replyToMessageId: entry.replyToMessageId,
        appMentions: entry.appMentions,
      });
    });
    if (resolvedSpaceId && resolvedChannelId) {
      const page = entry.metadata?.browserPage;
      const href = askablePageUrl(String(entry.href || page?.href || ""));
      const title = String(createdSnapshot?.name || entry.title || page?.title || "").slice(0, 300);
      if (href) {
        void rememberRecent({ spaceId: resolvedSpaceId, channelId: resolvedChannelId, title: title || href, href })
          .catch(() => undefined);
      }
      if (Number.isInteger(entry.tabId)) {
        const tab = await chrome.tabs.get(entry.tabId).catch(() => null);
        if (tab) {
          const existing = await tabPageThread(chrome, entry.tabId).catch(() => null);
          if (!existing) {
            await setTabThread(chrome, entry.tabId, {
              page: href ? pageKey(href) : "",
              spaceId: resolvedSpaceId,
              channelId: resolvedChannelId,
              title,
              snapshot: createdSnapshot,
            }).catch(() => undefined);
            boundThreadTabs?.add(entry.tabId);
          }
        }
      }
    }
  }

  const outbox = createOutbox({
    storage: chrome.storage.local,
    sessionStorage: chrome.storage.session,
    alarms: chrome.alarms,
    deliver: deliverOutboxEntry,
    onUpgradeRequired: () => { void markUpgradeRequired(); },
    now,
    setTimer: setTimeoutFn,
    clearTimer: clearTimeoutFn,
  });

  async function endSession() {
    const session = await store.get();
    await chrome.storage.local.set({ signedOutExplicitly: true }).catch(() => undefined);
    await chrome.storage.local.remove(["lastSpace", "recentThreads"]).catch(() => undefined);
    await clearAllTabThreads(chrome).catch(() => undefined);
    boundThreadTabs?.clear();
    pendingAskHtmlByTab.clear();
    await outbox.clearAll().catch(() => undefined);
    const allSession = await chrome.storage.session.get(null).catch(() => ({}));
    const sessionKeysToDrop = Object.keys(allSession ?? {}).filter((key) => (
      key === "signIn"
      || key === "passages"
      || key.startsWith("passages:")
      || key.startsWith("openPath:")
      || key.startsWith("ask:")
      || key.startsWith("playBucketHint:")
    ));
    if (sessionKeysToDrop.length > 0) {
      await chrome.storage.session.remove(sessionKeysToDrop).catch(() => undefined);
    }
    await store.set(null);
    const openTabs = await chrome.tabs.query({}).catch(() => []);
    await Promise.allSettled(openTabs.map((tab) => (
      Number.isInteger(tab?.id)
        ? notifyTabPanelState(tab.id, openPanels.has(tab.id))
        : Promise.resolve()
    )));
    if (session) await signOut(deps, session).catch(() => undefined);
  }

  async function askContext(tab, { optionalPassage = false } = {}) {
    const passage = optionalPassage
      ? await pendingAsk(tab.id).catch(() => {
        const href = askablePageUrl(tab.url ?? "");
        return href ? { text: "", label: pageTitle(tab.title) || new URL(href).host, href } : null;
      })
      : await pendingAsk(tab.id);
    let stored = await store.get();
    if (!stored) {
      const silent = await trySilentSignIn();
      if (silent.signedIn) stored = silent.session;
    }
    const session = stored ? { token: stored.token, user: stored.user ?? null } : null;
    if (!session?.user) throw Object.assign(new Error("Sign in to xMatrix in the side panel first."), { code: "signed_out" });
    const [{ lastSpace }, { upgradeRequired = false }] = await Promise.all([
      chrome.storage.local.get("lastSpace"),
      chrome.storage.session.get("upgradeRequired").catch(() => ({})),
    ]);
    const [thread, outboxFailures] = await Promise.all([
      tabPageThread(chrome, tab.id),
      outbox.listFailures().catch(() => []),
    ]);
    if (thread) await enablePanel(tab.id).catch(() => undefined);
    const continueThreads = thread ? [] : await continuableThreads(chrome, tab, lastSpace?.id ?? "",
      { cameFrom: passage?.cameFrom }).catch(() => []);
    return {
      token: session.token,
      user: session.user,
      spaceId: thread?.spaceId ?? lastSpace?.id ?? null,
      passage: passage ? {
        text: passage.text,
        label: passage.label,
        href: passage.href,
        ...(passage.html ? { html: passage.html } : {}),
        ...(typeof passage.seq === "number" ? { seq: passage.seq } : {}),
      } : null,
      thread: thread ? {
        spaceId: thread.spaceId,
        channelId: thread.channelId,
        title: thread.title ?? passage?.label ?? "",
        snapshot: thread.snapshot ?? null,
      } : null,
      continueThreads,
      outboxFailures,
      panelOpen: openPanels.has(tab.id),
      tabId: tab.id,
      ...(upgradeRequired === true ? { upgradeRequired: true } : {}),
    };
  }

  async function askDock(tab, { spaceId, channelId, messageId } = {}) {
    const existing = await tabPageThread(chrome, tab.id);
    const resolvedSpaceId = typeof spaceId === "string" && spaceId ? spaceId : existing?.spaceId;
    const resolvedChannelId = typeof channelId === "string" && channelId ? channelId : existing?.channelId;
    const cleanMessageId = typeof messageId === "string" && /^[A-Za-z0-9_.:-]{1,128}$/u.test(messageId)
      ? messageId
      : "";
    await enablePanel(tab.id).catch(() => undefined);
    if (resolvedSpaceId && resolvedChannelId) {
      const hash = cleanMessageId ? `#doc:${cleanMessageId}` : "";
      await setOpenPath(tab.id, {
        channel: existing?.snapshot ?? null,
        path: `/app/${encodeURIComponent(resolvedSpaceId)}/channels/${encodeURIComponent(resolvedChannelId)}${hash}`,
        at: now(),
      });
    }
    return { ok: true };
  }

  async function askSend(tab, {
    body,
    invocationSelections,
    launch,
    channelId: explicitChannelId,
    spaceId: explicitSpaceId,
    page: explicitPage,
    clientMessageId: explicitClientMessageId,
    title: explicitTitle,
  }) {
    const passage = await pendingAsk(tab.id).catch(() => {
      const href = askablePageUrl(explicitPage?.href ?? tab.url ?? "");
      if (!href) throw new Error("Select some text on the page first.");
      return { text: "", label: pageTitle(explicitPage?.label || tab.title) || new URL(href).host, href };
    });
    const text = typeof body === "string" ? body.slice(0, 64 * 1024) : "";
    if (!text.trim()) throw new Error("Write a question first.");
    const session = await store.get();
    if (!session) throw new Error("Sign in to xMatrix in the side panel first.");
    const clientMessageId = typeof explicitClientMessageId === "string" && /^[A-Za-z0-9_-]{8,128}$/u.test(explicitClientMessageId)
      ? explicitClientMessageId : cryptoApi.randomUUID();
    const metadata = { browserPage: { title: passage.label, href: passage.href } };
    const threadTitle = discussionTitle(passage.text || passage.label);
    const show = async (space, channel) => {
      await setTabThread(chrome, tab.id, {
        page: pageKey(passage.href),
        spaceId: space.id,
        channelId: channel.id,
        title: channel.snapshot?.name || channel.title || threadTitle,
        snapshot: channel.snapshot ?? null,
      });
      boundThreadTabs?.add(tab.id);
      await chrome.storage.local.set({ lastSpace: { id: space.id, name: space.name } });
      const openPathPayload = {
        channel: channel.snapshot ?? null,
        path: `/app/${encodeURIComponent(space.id)}/channels/${encodeURIComponent(channel.id)}`,
        at: now(),
        pending: { clientMessageId, body: text, metadata },
      };
      const panelBinding = openPanels.get(tab.id);
      let deliveredOverPort = false;
      if (panelBinding?.port) {
        try {
          panelBinding.port.postMessage({
            type: "panel-pending-send",
            path: openPathPayload.path,
            channel: openPathPayload.channel,
            pending: openPathPayload.pending,
          });
          deliveredOverPort = true;
        } catch {
          // Port disconnected mid-send; fall back to storage.session openPath.
        }
      }
      if (deliveredOverPort) {
        await clearOpenPath(tab.id);
      } else {
        await setOpenPath(tab.id, openPathPayload);
      }
      void rememberRecent({ spaceId: space.id, channelId: channel.id, title: passage.label, href: passage.href });
    };
    const result = await authed(async (scoped, token) => {
      const create = (space) => createConversation(scoped, token, {
        spaceId: space.id, name: threadTitle, memberName: session.user?.name || "Human",
      });
      let space = await quickAskSpace(token);
      if (!space) throw new Error("You are not in any Space yet.");
      const remembered = (await chrome.storage.local.get("lastSpace")).lastSpace?.id;
      const message = (channelId, inSpace) => sendMessage(scoped, token, {
        channelId,
        body: text,
        clientMessageId,
        ...(launch === false ? { launch: false } : {}),
        metadata,
        ...(inSpace === remembered && invocationSelections && typeof invocationSelections === "object"
          ? { invocationSelections } : {}),
      });
      if (typeof explicitChannelId === "string" && explicitChannelId) {
        const targetSpace = typeof explicitSpaceId === "string" && explicitSpaceId
          ? { id: explicitSpaceId, name: space.name } : space;
        const channel = {
          id: explicitChannelId,
          snapshot: null,
          title: typeof explicitTitle === "string" ? explicitTitle.slice(0, 300) : "",
        };
        await show(targetSpace, channel);
        try {
          await message(explicitChannelId, targetSpace.id);
        } catch (error) {
          if (error instanceof HubError && [403, 404].includes(error.status)) {
            await clearTabThread(chrome, tab.id);
            boundThreadTabs?.delete(tab.id);
            await clearOpenPath(tab.id);
            throw Object.assign(new Error("That conversation is no longer available."), { code: "conversation_gone" });
          }
          throw error;
        }
        return { space: targetSpace, channel };
      }
      const thread = await askThread(tab, space.id);
      if (thread) {
        const channel = { id: thread.channelId, snapshot: thread.snapshot ?? null };
        await show(space, channel);
        try {
          await message(thread.channelId, space.id);
          return { space, channel };
        } catch (error) {
          if (!(error instanceof HubError) || ![403, 404].includes(error.status)) throw error;
        }
      }
      let channel;
      try {
        channel = await create(space);
      } catch (error) {
        if (!(error instanceof HubError) || ![403, 404].includes(error.status)) throw error;
        space = await quickAskSpace(token, { fresh: true });
        if (!space) throw new Error("You are not in any Space yet.");
        channel = await create(space);
      }
      await show(space, channel);
      await message(channel.id, space.id);
      return { space, channel };
    });
    await clearPendingAsk(tab.id);
    return {
      spaceName: result.space.name,
      spaceId: result.space.id,
      channelId: result.channel.id,
      title: result.channel.snapshot?.name || threadTitle,
      snapshot: result.channel.snapshot ?? null,
      clientMessageId,
    };
  }

  function sameStringSet(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const set = new Set(a);
    return set.size === b.length && b.every((value) => set.has(value));
  }

  async function syncSelectionScript() {
    const granted = await chrome.permissions.contains({ origins: WEB_ORIGINS });
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [SELECTION_SCRIPT] });
    const spec = {
      id: SELECTION_SCRIPT,
      matches: WEB_ORIGINS,
      excludeMatches: [...OWN_WEB_APP_EXCLUDE_MATCHES],
      js: ["src/selection.js"],
      runAt: "document_idle",
    };
    if (granted && registered.length === 0) {
      await chrome.scripting.registerContentScripts([spec]);
    } else if (granted && registered.length > 0) {
      if (!sameStringSet(registered[0]?.excludeMatches, spec.excludeMatches)) {
        if (typeof chrome.scripting.updateContentScripts === "function") {
          await chrome.scripting.updateContentScripts([spec]);
        } else {
          await chrome.scripting.unregisterContentScripts({ ids: [SELECTION_SCRIPT] });
          await chrome.scripting.registerContentScripts([spec]);
        }
      }
    } else if (!granted && registered.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: [SELECTION_SCRIPT] });
    }
  }

  const browserReadClaims = new Set();

  async function syncPlayBucketForSpace({ bucket, spaceId } = {}) {
    const clean = typeof bucket === "string" ? bucket.trim() : "";
    if (!PLAY_BUCKET_PATTERN.test(clean)) {
      throw new Error("Expected a Play Console Cloud Storage bucket ID (pubsite_prod_rev_…).");
    }
    return authed(async (scoped, token) => {
      let target = null;
      if (typeof spaceId === "string" && spaceId) {
        const { lastSpace } = await chrome.storage.local.get("lastSpace");
        if (lastSpace?.id === spaceId) {
          target = lastSpace;
        } else {
          const spaces = await listSpaces(scoped, token);
          target = spaces.find((space) => space.id === spaceId) ?? { id: spaceId, name: spaceId };
        }
      } else {
        target = await quickAskSpace(token);
      }
      if (!target) throw new Error("You are not in any Space yet.");
      await saveConnectorCredentials(scoped, token, {
        spaceId: target.id,
        providerId: "googleplay",
        providerName: "Google Play Console",
        fields: { reportsBucket: clean },
      });
      return { bucket: clean, spaceId: target.id, spaceName: target.name };
    });
  }

  async function resolveBrowserRead({ requestId, target, channelId, agentName, panelTabId } = {}) {
    if (typeof requestId !== "string" || !requestId || !panelHandlers.claimBrowserRead({ requestId })) return;
    const conversationId = typeof channelId === "string" ? channelId : "";
    if (target !== "current" && target !== "conversation") {
      const joined = await joinedTabShowing(conversationId, String(target ?? "")).catch(() => null);
      if (joined) {
        const answer = await readSnapshotAnswer(joined).catch(() => ({ refusal: "unreadable" }));
        await panelHandlers.browserReadAnswer({ requestId, answer: await withOtherPages(answer, conversationId, joined.id) });
        return;
      }
      const port = await pickApprovalPanelPort(panelTabId);
      if (port) {
        try {
          port.postMessage({
            type: "approve-browser-read",
            requestId,
            target: String(target ?? ""),
            channelId: conversationId,
            agentName: typeof agentName === "string" ? agentName : "",
          });
          return;
        } catch {
          // Port disconnected right before post; fall through to refuse immediately.
        }
      }
      await panelHandlers.browserReadAnswer({ requestId, answer: { refusal: "panel-closed" } });
      return;
    }
    let answer;
    try {
      const selected = await selectBrowserReadTab(chrome, {
        channelId: conversationId,
        openPanelTabIds: openPanels,
      });
      if (selected.refusal || !selected.tab) {
        answer = { refusal: selected.refusal ?? "no-page" };
      } else {
        answer = await withOtherPages(await readSnapshotAnswer(selected.tab), conversationId, selected.tab.id);
      }
    } catch {
      answer = { refusal: "unreadable" };
    }
    await panelHandlers.browserReadAnswer({ requestId, answer });
  }

  const panelHandlers = {
    async state() {
      const session = await store.get();
      const { signIn, upgradeRequired = false } = await chrome.storage.session.get(["signIn", "upgradeRequired"]);
      const activeSignIn = signIn && now() <= signIn.expiresAt
        ? (signIn.error ? { error: signIn.error } : {})
        : null;
      if (signIn && !activeSignIn) await chrome.storage.session.remove("signIn").catch(() => undefined);
      return { signedIn: Boolean(session), signIn: activeSignIn, upgradeRequired: upgradeRequired === true };
    },
    async reportUpgradeRequired() {
      await markUpgradeRequired();
      return { ok: true };
    },
    async trySilentSignIn() {
      const result = await trySilentSignIn();
      return { signedIn: result.signedIn };
    },
    signIn: beginSignIn,
    async cancelSignIn() {
      const { signIn } = await chrome.storage.session.get("signIn");
      await chrome.storage.session.remove("signIn");
      if (Number.isInteger(signIn?.tabId)) {
        await chrome.tabs.remove(signIn.tabId).catch(() => undefined);
      }
    },
    signOut: endSession,
    async session({ renew = false }) {
      let session = await store.get();
      if (!session) return null;
      const previousUserId = session.user?.id ?? null;
      if (renew || tokenExpiresAt(session.token) - now() <= 10 * 60 * 1000) {
        const token = await freshAccessToken(deps, store, renew ? Infinity : undefined, session);
        if (!token) {
          // Only attempt same-account silent cookie recovery when the store is genuinely empty
          // (i.e. not replaced by a newer sign-in while the old refresh was in flight).
          if (previousUserId && !(await store.get())) {
            const recovered = await trySilentSignIn({ expectedUserId: previousUserId });
            if (recovered.signedIn && recovered.session) {
              return { token: recovered.session.token, user: recovered.session.user ?? null };
            }
          }
          return null;
        }
        session = await store.get();
        if (session?.token !== token) return null;
      }
      return session ? { token: session.token, user: session.user ?? null } : null;
    },
    async rememberAccount({ user }) {
      const account = accountFrom(user);
      const session = await store.get();
      if (!session || !account || (session.user?.id && session.user.id !== account.id)) return;
      await store.set({ ...session, user: account }, session);
    },
    takePassages: ({ tabId = null } = {}) => takePassages(tabId),
    async rememberPageThread({ tabId, path, title, href, recordRecent = true }) {
      const match = typeof path === "string" && path.match(/^\/app\/([A-Za-z0-9_-]{1,128})\/channels\/([A-Za-z0-9_-]{1,128})$/u);
      if (!match || !Number.isInteger(tabId)) return;
      if (excludedTabs.has(tabId)) return;
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      if (isOwnWebAppUrl(tab?.url ?? "")) return;
      const page = askablePageUrl(String(href ?? ""));
      await setTabThread(chrome, tabId, {
        page: page ? pageKey(page) : "",
        spaceId: match[1],
        channelId: match[2],
        title: String(title ?? "").slice(0, 300),
        snapshot: null,
      });
      boundThreadTabs?.add(tabId);
      if (page && recordRecent !== false) await rememberRecent({ spaceId: match[1], channelId: match[2], title, href: page });
      await notifyTabPanelState(tabId, openPanels.has(tabId)).catch(() => undefined);
    },
    async clearPageThread({ tabId }) {
      if (!Number.isInteger(tabId)) return;
      await clearTabThread(chrome, tabId);
      boundThreadTabs?.delete(tabId);
      await notifyTabPanelState(tabId, openPanels.has(tabId)).catch(() => undefined);
    },
    async boundTabs({ channelId, panelTabId } = {}) {
      const cleanChannelId = typeof channelId === "string" ? channelId.trim() : "";
      if (!cleanChannelId) return { channelId: "", tabs: [] };
      const tabs = await conversationTabs(chrome, cleanChannelId).catch(() => []);
      return {
        channelId: cleanChannelId,
        tabs: tabs
          .map((tab) => {
            const href = askablePageUrl(tab?.url ?? "");
            if (!Number.isInteger(tab?.id) || !href) return null;
            return {
              tabId: tab.id,
              title: pageTitle(tab.title) || new URL(href).host,
              href,
              ...(Number.isInteger(panelTabId) && tab.id === panelTabId ? { current: true } : {}),
              ...(tab.active ? { active: true } : {}),
            };
          })
          .filter(Boolean),
      };
    },
    async detachTab({ tabId } = {}) {
      if (!Number.isInteger(tabId)) return { ok: false };
      await panelHandlers.clearPageThread({ tabId });
      return { ok: true };
    },
    async attachTabToThread({ tabId, spaceId, channelId, title } = {}) {
      if (!Number.isInteger(tabId) || typeof spaceId !== "string" || !spaceId || typeof channelId !== "string" || !channelId) {
        return { ok: false };
      }
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      const href = askablePageUrl(tab?.url ?? "");
      if (!href) return { ok: false };
      await panelHandlers.rememberPageThread({
        tabId,
        path: `/app/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}`,
        title: (typeof title === "string" && title.trim()) || pageTitle(tab?.title) || new URL(href).host,
        href,
        recordRecent: false,
      });
      return { ok: true };
    },
    claimBrowserRead({ requestId }) {
      if (typeof requestId !== "string" || !requestId || browserReadClaims.has(requestId)) return false;
      browserReadClaims.add(requestId);
      setTimeoutFn(() => browserReadClaims.delete(requestId), 120_000);
      return true;
    },
    resolveBrowserRead,
    browserReadAnswer({ requestId, answer }) {
      if (typeof requestId !== "string" || !answer || typeof answer !== "object") throw new Error("Invalid answer");
      const body = typeof answer.refusal === "string"
        ? { refusal: answer.refusal.slice(0, 500) }
        : {
          title: String(answer.title ?? "").slice(0, 300),
          href: String(answer.href ?? ""),
          text: String(answer.text ?? "").slice(0, 200_000),
          ...(Array.isArray(answer.pages) && answer.pages.length > 0 ? { pages: answer.pages.slice(0, 8) } : {}),
        };
      return authed((scoped, token) => answerBrowserRead(scoped, token, requestId, body));
    },
    async rememberSpace({ space }) {
      const id = typeof space?.id === "string" ? space.id.slice(0, 128) : "";
      const name = typeof space?.name === "string" ? space.name.slice(0, 300) : "";
      if (id) await chrome.storage.local.set({ lastSpace: { id, name } });
    },
    async quickSelectState() {
      const { quickSelectAsked = false } = await chrome.storage.local.get("quickSelectAsked");
      return { granted: await chrome.permissions.contains({ origins: WEB_ORIGINS }), asked: quickSelectAsked };
    },
    async quickSelectAsked() {
      await chrome.storage.local.set({ quickSelectAsked: true });
    },
    panelReady({ tabId }) {
      if (!Number.isInteger(tabId)) return { ok: true };
      const binding = openPanels.get(tabId)
        ?? [...openPanels.values()].find((entry) => entry.initialTabId === tabId);
      if (binding) releaseTabInlineApp(binding.tabId);
      return { ok: true };
    },
    outboxRegister(args) {
      return outbox.register(args);
    },
    outboxAck({ clientMessageId } = {}) {
      return outbox.ack(clientMessageId);
    },
    outboxFlushTab({ tabId, source } = {}) {
      return outbox.flushForTab(tabId, { source: source ?? null });
    },
    outboxFailures() {
      return outbox.listFailures();
    },
    dismissOutboxFailures() {
      return outbox.clearFailures();
    },
    async takeOpenPath({ tabId }) {
      if (!Number.isInteger(tabId)) return null;
      const key = `openPath:${tabId}`;
      return serializeKey(key, async () => {
        const { [key]: openPath } = await chrome.storage.session.get(key);
        if (!openPath) return null;
        await chrome.storage.session.remove(key);
        if (now() - openPath.at >= 60_000) return null;
        return { path: openPath.path, channel: openPath.channel ?? null, pending: openPath.pending ?? null };
      });
    },
    queuePassage: ({ passage, tabId = null }) => queuePassage(pagePassage(passage ?? {}), tabId),
    quickSelect: () => chrome.permissions.contains({ origins: WEB_ORIGINS }),
    showPage: ({ href, preferredTabId }) => showWebPage(chrome, href, {
      preferredTabId: Number.isInteger(preferredTabId) ? preferredTabId : null,
    }),
    async inspectPlayBucket({ tabId }) {
      if (!Number.isInteger(tabId)) return { isPlayConsole: false };
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      const hintKey = `playBucketHint:${tabId}`;
      const { [hintKey]: rawHint } = await chrome.storage.session.get(hintKey);
      const hint = rawHint && now() - rawHint.at < 60_000 ? rawHint : null;
      const playUrl = isPlayConsoleUrl(tab?.url ?? "") ? tab.url : (hint && isPlayConsoleUrl(hint.url) ? hint.url : "");
      if (!playUrl) return { isPlayConsole: false };

      const liveBuckets = await readPlayBucketsFromTab(chrome, tabId);
      const buckets = [...new Set([...liveBuckets, ...(Array.isArray(hint?.buckets) ? hint.buckets : [])])]
        .filter((value) => PLAY_BUCKET_PATTERN.test(value));

      let space = null;
      let savedBucket = null;
      let permissionError = null;
      if (await store.get()) {
        try {
          await authed(async (scoped, token) => {
            space = await quickAskSpace(token);
            if (!space) return;
            const view = await readConnectorCredentials(scoped, token, { spaceId: space.id, providerId: "googleplay" });
            const existing = typeof view?.plain?.reportsBucket === "string" ? view.plain.reportsBucket.trim() : "";
            savedBucket = PLAY_BUCKET_PATTERN.test(existing) ? existing : null;
          });
        } catch (error) {
          if (error instanceof HubError && error.status === 403) {
            permissionError = "Only a Space admin can update Google Play Console settings.";
          }
        }
      }
      return {
        isPlayConsole: true,
        url: playUrl,
        onDownloadReports: isPlayDownloadReportsUrl(playUrl),
        downloadReportsUrl: playDownloadReportsUrl(playUrl),
        buckets,
        space,
        savedBucket,
        synced: hint?.synced ?? null,
        error: hint?.error ?? permissionError,
      };
    },
    async syncPlayBucket({ bucket, spaceId, tabId }) {
      const result = await syncPlayBucketForSpace({ bucket, spaceId });
      if (Number.isInteger(tabId)) await chrome.storage.session.remove(`playBucketHint:${tabId}`).catch(() => undefined);
      return result;
    },
  };

  function isExtensionPage(sender) {
    return sender.id === chrome.runtime.id && Boolean(sender.url?.startsWith(chrome.runtime.getURL("")));
  }

  function originOfSender(sender) {
    if (typeof sender?.origin === "string" && sender.origin) return sender.origin;
    try {
      return sender?.url ? new URL(sender.url).origin : "";
    } catch {
      return "";
    }
  }

  function replyAsync(work, reply, { includeValue = true } = {}) {
    Promise.resolve()
      .then(work)
      .then((value) => reply(includeValue ? { ok: true, value } : { ok: true }))
      .catch((error) => reply({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        ...(typeof error?.code === "string" ? { code: error.code } : {}),
      }));
    return true;
  }

  chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
    if (!isTrustedWebAppOrigin(originOfSender(sender), { allowLocalhost: Boolean(manifest.key) })) return false;
    if (message?.protocol !== "xmatrix-embed/1") return false;
    if (message.type === "auth-code") {
      return replyAsync(() => completeExternalSignIn(message, sender?.tab?.id), reply, { includeValue: false });
    }
    if (message.type === "google-play-bucket") {
      return replyAsync(() => findOpenPlayConsoleBuckets(chrome), reply);
    }
    if (message.type !== "show-page") return false;
    const href = capturableUrl(String(message.href ?? ""));
    if (!href) {
      reply({ ok: false, error: "Invalid web page address." });
      return false;
    }
    return replyAsync(() => showWebPage(chrome, href), reply, { includeValue: false });
  });

  async function tabAskPageState(tabId) {
    const thread = await tabPageThread(chrome, tabId);
    if (thread && !openPanels.has(tabId)) await enablePanel(tabId).catch(() => undefined);
    return { panelOpen: openPanels.has(tabId), hasThread: Boolean(thread) };
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return false;
    const answer = (work) => replyAsync(() => work, reply);
    if (message?.type === "askWarm" && sender.tab && !isExtensionPage(sender)) {
      if (isOwnWebAppUrl(sender.tab.url ?? "")) {
        reply({ ok: true });
        return false;
      }
      store.get().then((existing) => (existing ? panelHandlers.session({}) : trySilentSignIn())).catch(() => undefined);
      reply({ ok: true });
      return false;
    }
    if (message?.type === "askPrepare" && sender.tab && !isExtensionPage(sender)) {
      return answer((async () => {
        const url = typeof message.url === "string" ? message.url : sender.tab.url;
        await setPendingAsk(sender.tab, String(message.text ?? ""), {
          title: typeof message.title === "string" ? message.title : undefined,
          url,
          referrer: typeof message.referrer === "string" ? message.referrer.slice(0, 2_000) : undefined,
          seq: typeof message.seq === "number" ? message.seq : undefined,
          html: typeof message.html === "string" ? message.html : undefined,
        });
        return tabAskPageState(sender.tab.id);
      })());
    }
    if (message?.type === "askPageState" && sender.tab && !isExtensionPage(sender)) {
      const url = typeof message.url === "string" ? message.url : sender.tab.url ?? "";
      if (isOwnWebAppUrl(url)) {
        return answer(syncTabAvailability(sender.tab.id, url).then(() => ({
          panelOpen: false,
          hasThread: false,
          excluded: true,
        })));
      }
      return answer(tabAskPageState(sender.tab.id));
    }
    if (message?.type === "askClearPassage" && sender.tab?.id !== undefined) {
      const seq = typeof message.seq === "number" ? message.seq : typeof message.args?.seq === "number" ? message.args.seq : undefined;
      return answer(clearPendingAsk(sender.tab.id, seq));
    }
    if (isExtensionPage(sender) && sender.tab?.id !== undefined) {
      if (message?.type === "askTabId") return answer({ tabId: sender.tab.id });
      if (message?.type === "askPassage") return answer(pendingAsk(sender.tab.id).catch(() => null));
      if (message?.type === "askContext") return answer(askContext(sender.tab, message.args ?? {}));
      if (message?.type === "askSend") return answer(askSend(sender.tab, message.args ?? {}));
      if (message?.type === "askDock") return answer(askDock(sender.tab, message.args ?? {}));
      if (message?.type === "askRememberThread") {
        return answer((async () => {
          await panelHandlers.rememberPageThread({ tabId: sender.tab.id, ...message.args });
          await chrome.storage.session.remove(`ask:${sender.tab.id}`).catch(() => undefined);
        })());
      }
      if (message?.type === "askClearThread") return answer(panelHandlers.clearPageThread({ tabId: sender.tab.id }));
      if (message?.type === "askBrowserRead") return answer(resolveBrowserRead(message.args ?? {}));
      if (message?.type === "outboxRegister") {
        const args = message.args ?? {};
        return answer(outbox.register({
          ...args,
          tabId: Number.isInteger(args.tabId) ? args.tabId : sender.tab.id,
          source: args.source === "sidepanel" ? "sidepanel" : "inline",
        }));
      }
      if (message?.type === "outboxAck") return answer(outbox.ack(message.args?.clientMessageId));
      if (message?.type === "outboxFlushTab") {
        return answer(outbox.flushForTab(sender.tab.id, { source: message.args?.source ?? "inline" }));
      }
      if (message?.type === "outboxFailures") return answer(outbox.listFailures());
      if (message?.type === "dismissOutboxFailures") return answer(outbox.clearFailures());
    }
    const handler = isExtensionPage(sender) ? panelHandlers[message?.type] : undefined;
    if (!handler) return false;
    return replyAsync(() => handler(message.args ?? {}), reply);
  });

  function installMenus() {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: MENU_ASK,
        title: "Ask about “%s”",
        contexts: ["selection"],
        documentUrlPatterns: WEB_ORIGINS,
      });
      chrome.contextMenus.create({
        id: MENU_PAGE,
        title: "Ask about this page",
        contexts: ["page"],
        documentUrlPatterns: WEB_ORIGINS,
      });
      chrome.contextMenus.create({
        id: MENU_PLAY_BUCKET,
        title: "Sync Google Play reports bucket to xMatrix",
        contexts: ["page"],
        documentUrlPatterns: ["https://play.google.com/console/*"],
      });
    });
  }

  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (tab?.id === undefined) return;
    if (info.menuItemId === MENU_PLAY_BUCKET) {
      openPanel(tab);
      const url = info.pageUrl ?? tab.url ?? "";
      const buckets = await readPlayBucketsFromTab(chrome, tab.id);
      let synced = null;
      let error = null;
      if (buckets.length === 1 && await store.get()) {
        try {
          synced = await syncPlayBucketForSpace({ bucket: buckets[0] });
        } catch (caught) {
          error = caught instanceof Error ? caught.message : String(caught);
        }
      }
      await chrome.storage.session.set({
        [`playBucketHint:${tab.id}`]: { url, buckets, synced, error, at: now() },
      });
      return;
    }
    if (info.menuItemId !== MENU_ASK && info.menuItemId !== MENU_PAGE) return;
    const targetUrl = info.pageUrl ?? tab.url ?? "";
    if (isOwnWebAppUrl(targetUrl)) {
      await syncTabAvailability(tab.id, targetUrl);
      return;
    }
    try {
      await setPendingAsk({ ...tab, url: targetUrl }, info.menuItemId === MENU_ASK ? info.selectionText ?? "" : "");
      const existingThread = await tabPageThread(chrome, tab.id);
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/selection.js"] });
      await chrome.tabs.sendMessage(tab.id, {
        type: "open-ask",
        page: info.menuItemId === MENU_PAGE,
        text: info.selectionText ?? "",
        hasThread: Boolean(existingThread),
      });
    } catch {
      void clearPendingAsk(tab.id);
      openPanel(tab);
      void queuePassage(pagePassage({ text: info.selectionText ?? "", title: tab.title, url: info.pageUrl ?? tab.url, target: "new" }), tab.id);
    }
  });

  chrome.action.onClicked.addListener((tab) => openPanel(tab));

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === OUTBOX_ALARM_NAME) outbox.flushDue().catch(() => undefined);
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    clearPanelReleaseTimer(openPanels.get(tabId));
    openPanels.delete(tabId);
    excludedTabs.delete(tabId);
    boundThreadTabs?.delete(tabId);
    outbox.flushForTab(tabId, { tabRemoved: true }).catch(() => undefined);
    clearTabThread(chrome, tabId).catch(() => undefined);
    void clearOpenPath(tabId);
    pendingAskHtmlByTab.delete(tabId);
    chrome.storage.session.get("signIn").then(({ signIn }) => {
      if (signIn?.tabId === tabId) return chrome.storage.session.remove("signIn");
    }).catch(() => undefined);
    chrome.storage.session.remove([`ask:${tabId}`, `playBucketHint:${tabId}`, passagesKey(tabId)]).catch(() => undefined);
  });

  chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
    const existing = openPanels.get(removedTabId);
    if (existing) {
      openPanels.delete(removedTabId);
      clearPanelReleaseTimer(openPanels.get(addedTabId));
      existing.tabId = addedTabId;
      openPanels.set(addedTabId, existing);
    }
    if (excludedTabs.delete(removedTabId)) excludedTabs.add(addedTabId);
    if (boundThreadTabs?.delete(removedTabId)) boundThreadTabs.add(addedTabId);
    migrateTabThread(chrome, removedTabId, addedTabId).catch(() => undefined);
  });

  chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.status === "loading") {
      outbox.flushForTab(tabId, { source: "inline" }).catch(() => undefined);
    }
    if (change.url || change.status === "complete") {
      void syncTabAvailability(tabId, tab?.url ?? "");
    }
    if (!change.url && change.title === undefined && change.status !== "complete") return;
    const href = askablePageUrl(tab?.url ?? "");
    if (!href) return;
    if (boundThreadTabs && !boundThreadTabs.has(tabId)) return;
    void ensureBoundThreadTabs().then((bound) => {
      if (!bound.has(tabId)) return;
      return chrome.tabs.sendMessage(tabId, {
        type: "page-updated",
        title: pageTitle(tab.title) || new URL(href).host,
        href,
      });
    }).catch(() => undefined);
  });

  async function syncOpenTabsAvailability() {
    const tabs = await chrome.tabs.query({}).catch(() => []);
    await Promise.all(tabs.map((tab) => (
      Number.isInteger(tab?.id) && isOwnWebAppUrl(tab.url ?? "")
        ? syncTabAvailability(tab.id, tab.url)
        : Promise.resolve()
    )));
  }

  async function reachOpenPages() {
    if (!(await chrome.permissions.contains({ origins: WEB_ORIGINS }))) return;
    const tabs = await chrome.tabs.query({ url: WEB_ORIGINS });
    await Promise.all(tabs.map((tab) => {
      if (isOwnWebAppUrl(tab.url ?? "")) {
        return syncTabAvailability(tab.id, tab.url);
      }
      return chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/selection.js"] })
        .catch(() => undefined);
    }));
  }

  chrome.permissions.onAdded.addListener(() => {
    syncSelectionScript().then(reachOpenPages).catch(() => undefined);
  });
  chrome.permissions.onRemoved.addListener(() => syncSelectionScript());

  function start() {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined);
    chrome.sidePanel.setOptions({ enabled: false }).catch(() => undefined);
    chrome.alarms.clear("needs-you").catch(() => undefined);
    chrome.action.setBadgeText({ text: "" }).catch(() => undefined);
    syncSelectionScript().catch(() => undefined);
    syncOpenTabsAvailability().catch(() => undefined);
    outbox.recover().catch(() => undefined);
  }

  chrome.runtime.onInstalled.addListener(() => {
    installMenus();
    start();
    reachOpenPages().catch(() => undefined);
  });
  chrome.runtime.onStartup.addListener(() => {
    start();
    boundThreadTabs = new Set();
    clearAllTabThreads(chrome).catch(() => undefined);
  });

  // Resume any persisted outbox sends immediately whenever the service worker wakes up.
  outbox.recover().catch(() => undefined);
}
