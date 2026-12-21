import { expect, type Page } from "@playwright/test";

/**
 * In-page API fixtures.
 *
 * `page.route` handlers run in the *test runner's* Node process, so every
 * stubbed response has to wait for that process to be scheduled. Under a loaded
 * host — several worktrees running their own suites at once — a fulfil that
 * should cost a millisecond was measured at 2.9s, and the channel-scoped wave
 * never landed inside the 10s assertion budget at all. The app then rendered
 * "no channels" and every content assertion failed, which read as flakiness but
 * was really the fixtures never arriving.
 *
 * These fixtures are synthesised inside the browser instead. A response costs
 * one `new Response(...)` on the page's own main thread, so how fast a spec
 * gets its data no longer depends on how busy the machine is, or on how many
 * other suites share it.
 *
 * Semantics deliberately mirror `page.route` so specs port across unchanged:
 * patterns are Playwright globs or regular expressions matched against the full
 * URL, and the most recently registered rule wins. Rules are seeded as init
 * scripts, so they are reinstalled on every navigation in registration order.
 */

export type FixtureResponder =
  | { kind: "channelRead"; attention?: unknown }
  | { kind: "documentTransaction"; status?: number; held?: boolean; response: Record<string, unknown> }
  /** A successful write acknowledges the submitted text, including subsequent edits. */
  | { kind: "messageAppend" | "messageEdit"; message: Record<string, unknown> }
  | { kind: "memoryEdit"; revision: number }
  | { kind: "static"; status?: number; json: unknown; forChannelId?: string; forOpenCursor?: { beforeMessageId: string } | { afterSequence: number }; delayMs?: number; echoRequestId?: boolean; echoChannelId?: boolean; headers?: Record<string, string> }
  /**
   * Keyset history: `beforeSequence` is exclusive, newest page first.
   *
   * `sparse-head` covers the server that returns a short first page and says
   * `hasMore` anyway — the case that proves the client follows the server's
   * continuation cursor instead of counting rows.
   */
  | {
      kind: "pagedHistory";
      messages: ReadonlyArray<{ sequence: number }>;
      mode?: "keyset" | "sparse-head";
      firstPage?: ReadonlyArray<{ sequence: number }>;
    }
  /** Versioned preference document with optimistic-concurrency PATCH. */
  | {
      kind: "channelViewPreference";
      preference: Record<string, unknown>;
      /** Reject a patch whose `expectedVersion` is stale. On by default. */
      enforceVersion?: boolean;
    }
  /**
   * The Channel's authorized launch targets. The Channel and Profiles come from
   * the request, because the client rejects an answer about another Channel.
   */
  | {
      kind: "launchTargets";
      repos: ReadonlyArray<{ value: string; private?: boolean }>;
      repoStatus?: "authorized" | "not-connected" | "unavailable";
      repoStatusDetail?: string;
      workspaces: ReadonlyArray<Record<string, unknown>>;
    }
  /** Server-paged Channel catalog plus exact resolution, backed by one fixture list. */
  | {
      kind: "channelCatalog";
      channels: ReadonlyArray<Record<string, unknown>>;
      /** Answer only once the spec calls `releaseFixture(page, id)`, as `deferred` does. */
      held?: boolean;
    }
  /** One response per call, clamped to the last entry once exhausted. */
  | { kind: "sequence"; responses: ReadonlyArray<{ status?: number; json: unknown }>; delayMs?: number }
  /** Faces read by id (protocol faces.ts): each id asked for, with its picture in `images` (`user:<id>`, `agent:<id>`) or none. */
  | { kind: "faces"; images: Readonly<Record<string, string>> }
  /** Mirror the Hub-selected scoped upload path from an upload-intent body. */
  | {
      kind: "relayV2UploadIntent";
      /** Match one file independently of the order its upload starts. */
      forContentHash?: string;
      /** Answer only once the spec calls `releaseFixture(page, id)`, as `deferred` does. */
      held?: boolean;
    }
  /**
   * A Channel create, answered as the Hub answers it: the Channel takes the id
   * the Hub derives from the user and the request's create key, which the
   * client has already shown it under.
   */
  | {
      kind: "channelCreate"; channel: Record<string, unknown>; userId: string; loseFirstReceipt?: boolean;
      /** Answer only once the spec calls `releaseFixture(page, id)`, as `deferred` does. */
      held?: boolean;
    }
  /**
   * A response the spec releases by hand, for the loading states that only
   * exist while a request is still outstanding. Release it with
   * `releaseFixture(page, id)`.
   */
  | { kind: "deferred"; status?: number; json: unknown; headers?: Record<string, string> };

export type FixtureRule = {
  /** Stable id so a spec can read back the requests this rule served. */
  id: string;
  /** Playwright glob, or a RegExp matched against the full URL. */
  pattern: string | RegExp;
  method?: string;
  responder: FixtureResponder;
};

const STORE_KEY = "__XMATRIX_E2E_API__";
const LOG_STORAGE_KEY = "xmatrix-e2e-api-log";

/**
 * Playwright glob semantics: `**` crosses path separators, `*` does not, `?` is
 * a single character. Everything else is literal.
 */
export function globToRegExpSource(glob: string): string {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === "*") {
      if (glob[index + 1] === "*") {
        source += ".*";
        index += 1;
      } else {
        source += "[^/]*";
      }
      continue;
    }
    if (char === "?") {
      source += ".";
      continue;
    }
    source += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return `^${source}$`;
}

function ruleSource(pattern: string | RegExp): string {
  return pattern instanceof RegExp ? pattern.source : globToRegExpSource(pattern);
}

type SerializedRule = {
  id: string;
  source: string;
  method?: string;
  responder: FixtureResponder;
};

/**
 * Install the interceptor. Safe to call more than once per page; only the first
 * call takes effect, so a helper that composes other helpers cannot double-wrap
 * `fetch`.
 */
export async function installApiFixtures(page: Page): Promise<void> {
  await page.addInitScript(installInterceptor, {
    storeKey: STORE_KEY,
    logStorageKey: LOG_STORAGE_KEY,
  });
  // Same reason as `fixtureRule`: a page may already be open.
  await page
    .evaluate(installInterceptor, { storeKey: STORE_KEY, logStorageKey: LOG_STORAGE_KEY })
    .catch(() => undefined);
}

function installInterceptor({
  storeKey,
  logStorageKey,
}: {
  storeKey: string;
  logStorageKey: string;
}) {
  {
      const scope = window as unknown as Record<string, unknown>;
      if (scope[storeKey]) return;

      type Rule = {
        id: string;
        source: string;
        method?: string;
        responder: Record<string, unknown> & { kind: string };
      };
      type Gate = { promise: Promise<void>; release: () => void; released: boolean };
      type Store = {
        rules: Rule[];
        state: Record<string, unknown>;
        log: Array<{ id: string; method: string; url: string; body: string | null }>;
        gates: Record<string, Gate>;
        gateFor: (id: string) => Gate;
      };

      /* The log outlives navigations: a spec sets its fixtures up, the helper
         navigates, and only then does the spec assert on what was requested. */
      // Keep each append synchronous across navigations, but only serialize
      // the open page. Rewriting all earlier requests made long runs quadratic.
      const pageSize = 16;
      const logKey = (start: number) => `${logStorageKey}:${start}`;
      const restored: Store["log"] = [];
      try {
        for (;;) {
          const value = sessionStorage.getItem(logKey(restored.length));
          if (!value) break;
          const entries = JSON.parse(value);
          if (!Array.isArray(entries) || entries.length > pageSize) break;
          restored.push(...entries);
          if (entries.length < pageSize) break;
        }
      } catch {
        // Keep the readable prefix if storage is unavailable or malformed.
      }

      const store: Store = {
        rules: [],
        state: {},
        log: restored,
        gates: {},
        gateFor(id: string) {
          let gate = store.gates[id];
          if (!gate) {
            let release = () => undefined as void;
            const promise = new Promise<void>((resolve) => {
              release = resolve;
            });
            gate = { promise, release, released: false };
            store.gates[id] = gate;
          }
          return gate;
        },
      };
      scope[storeKey] = store;

      function persistLog() {
        try {
          const start = Math.floor((store.log.length - 1) / pageSize) * pageSize;
          sessionStorage.setItem(logKey(start), JSON.stringify(store.log.slice(start)));
        } catch {
          // A full or unavailable sessionStorage must not fail the request.
        }
      }

      function jsonResponse(body: unknown, status: number, headers?: Record<string, string>) {
        return new Response(JSON.stringify(body ?? null), {
          status,
          headers: { ...headers, "content-type": "application/json" },
        });
      }

      function pagedHistory(rule: Rule, url: URL) {
        const senderKind = url.searchParams.get("senderKind");
        type PagedMsg = { messageId?: string; sequence: number; position?: string; from?: { kind?: string } };
        const effectivePos = (m: PagedMsg) =>
          typeof m.position === "string" && m.position.length > 0
            ? m.position
            : String(m.sequence).padStart(19, "0");
        const cmpPos = (a: PagedMsg, b: PagedMsg) => {
          const pa = effectivePos(a);
          const pb = effectivePos(b);
          if (pa !== pb) return pa < pb ? -1 : 1;
          const ia = a.messageId || "";
          const ib = b.messageId || "";
          return ia < ib ? -1 : ia > ib ? 1 : 0;
        };
        const messages = ((rule.responder.messages || []) as PagedMsg[])
          .filter((message) => !senderKind || message.from?.kind === senderKind);
        const limit = Number(url.searchParams.get("limit") || 10);
        const order = url.searchParams.get("order");
        const beforeValue = url.searchParams.get("beforeSequence");
        const beforeSequence = beforeValue === null ? null : Number(beforeValue);
        const afterValue = url.searchParams.get("afterSequence");
        const afterSequence = afterValue === null ? null : Number(afterValue);
        const beforePosition = url.searchParams.get("beforePosition");
        const beforeMessageId = url.searchParams.get("beforeMessageId");
        const historyHeadSequence = messages.reduce((max, m) => Math.max(max, m.sequence || 0), 0);

        if (rule.responder.mode === "sparse-head") {
          const firstPage = (rule.responder.firstPage || []) as PagedMsg[];
          if (beforeSequence === null && beforePosition === null && afterSequence === null) {
            return jsonResponse({ messages: firstPage, hasMore: true, historyHeadSequence }, 200);
          }
          if (beforePosition !== null) {
            const ordered = [...messages].sort(cmpPos);
            const eligible = ordered.filter((m) => {
              const p = effectivePos(m);
              if (p !== beforePosition) return p < beforePosition;
              return beforeMessageId ? (m.messageId || "") < beforeMessageId : false;
            });
            return jsonResponse({ messages: eligible, hasMore: false, historyHeadSequence }, 200);
          }
          return jsonResponse(
            {
              messages: messages.filter((message) => beforeSequence !== null && message.sequence < beforeSequence),
              hasMore: false,
              historyHeadSequence,
            },
            200
          );
        }

        if (afterSequence !== null) {
          const eligible = [...messages]
            .filter((m) => m.sequence > afterSequence)
            .sort((a, b) => a.sequence - b.sequence);
          return jsonResponse(
            { messages: eligible.slice(0, limit), hasMore: eligible.length > limit, historyHeadSequence },
            200
          );
        }

        if (order === "position" || beforePosition !== null) {
          const ordered = [...messages].sort(cmpPos);
          const eligible = beforePosition === null
            ? ordered
            : ordered.filter((m) => {
                const p = effectivePos(m);
                if (p !== beforePosition) return p < beforePosition;
                return beforeMessageId ? (m.messageId || "") < beforeMessageId : false;
              });
          return jsonResponse(
            { messages: eligible.slice(-limit), hasMore: eligible.length > limit, historyHeadSequence },
            200
          );
        }

        const eligible =
          beforeSequence === null
            ? messages
            : messages.filter((message) => message.sequence < beforeSequence);
        return jsonResponse(
          { messages: eligible.slice(-limit), hasMore: eligible.length > limit, historyHeadSequence },
          200
        );
      }

      function faces(rule: Rule, url: URL) {
        const images = (rule.responder.images as Record<string, string>) || {};
        const read = (kind: string) => url.searchParams.getAll(kind)
          .map((id) => ({ id, imageUrl: images[`${kind}:${id}`] ?? null }));
        return jsonResponse({ users: read("user"), agents: read("agent") }, 200);
      }

      function launchTargets(rule: Rule, url: URL) {
        const segments = url.pathname.split("/").filter(Boolean);
        const spaceId = segments[segments.indexOf("spaces") + 1] || "";
        const repos = (rule.responder.repos as Array<Record<string, unknown>>) || [];
        return jsonResponse({
          spaceId: decodeURIComponent(spaceId),
          repos: repos.map((repo) => ({ value: repo.value, private: repo.private === true })),
          repoStatus: rule.responder.repoStatus || "authorized",
          ...(rule.responder.repoStatusDetail
            ? { repoStatusDetail: rule.responder.repoStatusDetail }
            : {}),
          workspaces: rule.responder.workspaces || [],
        }, 200);
      }

      async function channelViewPreference(rule: Rule, method: string, body: string | null) {
        const state = (store.state[rule.id] ||= JSON.parse(
          JSON.stringify(rule.responder.preference)
        )) as Record<string, unknown> & { version: number };
        if (method === "PATCH") {
          let patch: Record<string, unknown> = {};
          try {
            patch = body ? JSON.parse(body) : {};
          } catch {
            patch = {};
          }
          if (
            rule.responder.enforceVersion !== false &&
            patch.expectedVersion !== state.version
          ) {
            return jsonResponse({ error: "stale preference" }, 409);
          }
          if (patch.childViews && typeof patch.childViews === "object") {
            state.childViews = patch.childViews;
          }
          /* `[]` is a real write (unpin the last pin). Only `undefined` means
             leave the stored list alone, matching Core's omitted-field
             contract. */
          if (Array.isArray(patch.pinnedChannelIds)) {
            state.pinnedChannelIds = patch.pinnedChannelIds.filter(
              (id: unknown): id is string => typeof id === "string" && id.length > 0
            );
          }
          if (typeof patch.followUpReviewSchedule === "string") {
            state.followUpReviewSchedule = patch.followUpReviewSchedule;
          }
          state.version += 1;
        }
        return jsonResponse(state, 200);
      }

      function channelCatalog(rule: Rule, url: URL, method: string, body: string | null) {
        type Channel = Record<string, unknown> & {
          id: string;
          name?: string;
          updatedAt?: string;
          metadata?: Record<string, unknown>;
          lastMessage?: { sentAt?: string };
          attention?: { unreadAttentionCount?: number; primaryTriggerKind?: string };
        };
        const channels = (rule.responder.channels || []) as Channel[];
        const byId = new Map(channels.map((channel) => [channel.id, channel]));
        const activity = (channel: Channel) =>
          channel.lastMessage?.sentAt || channel.updatedAt || "1970-01-01T00:00:00.000Z";
        const attentionCount = (channel: Channel) =>
          Number(channel.attention?.unreadAttentionCount || 0);
        const matchesFilter = (channel: Channel, filter: string) =>
          filter === "all" || attentionCount(channel) > 0;

        if (method === "POST" || url.pathname.endsWith("/resolve")) {
          let request: { channelIds?: unknown } = {};
          try {
            request = body ? JSON.parse(body) : {};
          } catch {
            request = {};
          }
          const requested = Array.isArray(request.channelIds)
            ? request.channelIds.filter((id): id is string => typeof id === "string")
            : [];
          const pathsByChannelId: Record<string, string[]> = {};
          const selected = new Set<string>();
          for (const channelId of requested) {
            if (!byId.has(channelId)) continue;
            pathsByChannelId[channelId] = [channelId];
            selected.add(channelId);
          }
          return jsonResponse({
            protocolVersion: 1,
            channels: channels.filter((channel) => selected.has(channel.id)),
            pathsByChannelId,
          }, 200);
        }

        // The Hub lists every readable conversation flat, archived or not.
        const view = url.searchParams.get("view") || "flat";
        const filter = url.searchParams.get("filter") || "all";
        const query = (url.searchParams.get("query") || "").toLocaleLowerCase();
        let candidates = channels.filter((channel) => {
          // An open project's intake is its own list, as the Hub keeps it.
          const intake = typeof channel.metadata?.intakeOf === "string";
          if (view === "intake") return intake && matchesFilter(channel, filter);
          if (view === "search") {
            return String(channel.name || "").toLocaleLowerCase().includes(query);
          }
          return !intake && matchesFilter(channel, filter);
        });
        candidates = candidates.sort((left, right) =>
          activity(right).localeCompare(activity(left)) || left.id.localeCompare(right.id)
        );
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 50);
        const offset = Math.max(Number(url.searchParams.get("cursor") || 0), 0);
        const page = candidates.slice(offset, offset + limit);
        const active = channels;
        return jsonResponse({
          protocolVersion: 1,
          catalogRevision: 1,
          rows: page.map((channel) => ({
            channel,
            ownActivityAt: activity(channel),
          })),
          nextCursor: offset + limit < candidates.length ? String(offset + limit) : null,
          counts: {
            active: active.length,
            unread: active.filter((channel) => attentionCount(channel) > 0).length,
            mentions: active.filter((channel) => attentionCount(channel) > 0).length,
          },
        }, 200);
      }

      function sequence(rule: Rule) {
        const responses = (rule.responder.responses || []) as Array<{
          status?: number;
          json: unknown;
        }>;
        const index = (store.state[rule.id] as number) ?? 0;
        store.state[rule.id] = index + 1;
        const picked = responses[Math.min(index, responses.length - 1)];
        return jsonResponse(picked?.json ?? {}, picked?.status ?? 200);
      }

      function relayV2UploadIntent(body: string | null) {
        let intent: Record<string, unknown> = {};
        try {
          intent = body ? JSON.parse(body) as Record<string, unknown> : {};
        } catch {
          return jsonResponse({ error: "invalid upload intent" }, 400);
        }
        const intentId = typeof intent.intentId === "string" ? intent.intentId : "";
        const visibilityScopeId = typeof intent.visibilityScopeId === "string"
          ? intent.visibilityScopeId
          : "";
        if (!intentId || !visibilityScopeId) {
          return jsonResponse({ error: "invalid upload intent" }, 400);
        }
        const root = `/api/relay-v2/private-r2/uploads/${encodeURIComponent(intentId)}`;
        const scope = `/scope/${encodeURIComponent(visibilityScopeId)}`;
        return jsonResponse({
          ...intent,
          upload: {
            finalPath: `${root}${scope}`,
            stagingPath: `${root}/staging${scope}`,
            verifyPath: `${root}/verify${scope}`,
            checksumHeader: "x-xmatrix-content-sha256",
          },
        }, 200);
      }

      async function channelCreate(rule: Rule, key: string | null) {
        const channel = rule.responder.channel as Record<string, unknown>;
        if (!key) return jsonResponse({ channel }, 200);
        const bytes = new TextEncoder().encode(`create-channel\0${rule.responder.userId as string}\0${key.slice(0, 120)}`);
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (byte) => byte.toString(16).padStart(2, "0")).join("");
        const id = [digest.slice(0, 8), digest.slice(8, 12), digest.slice(12, 16), digest.slice(16, 20),
          digest.slice(20, 32)].join("-");
        const created = `created:${rule.id}`;
        const attempts = (store.state[created] as string[] | undefined) ?? [];
        store.state[created] = [...attempts, id];
        if (rule.responder.loseFirstReceipt && attempts.length === 0) return jsonResponse({}, 502);
        return jsonResponse({ channel: { ...channel, id } }, 200);
      }

      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : null;
        const rawUrl = request ? request.url : String(input);
        const method = String(
          init?.method || request?.method || "GET"
        ).toUpperCase();

        let url: URL;
        try {
          url = new URL(rawUrl, window.location.href);
        } catch {
          return originalFetch(input as RequestInfo, init);
        }

        for (let index = store.rules.length - 1; index >= 0; index -= 1) {
          const rule = store.rules[index];
          if (rule.method && rule.method.toUpperCase() !== method) continue;
          if (!new RegExp(rule.source).test(url.href)) continue;

          /* Read the body before responding: specs assert on what the app sent
             (a thread-create payload, a preference patch), which the old Node
             handlers captured through a callback. */
          let body: string | null = null;
          if (init?.body != null) body = String(init.body);
          else if (request) body = await request.clone().text().catch(() => null);

          // A single POST /channels/open URL serves every Flow. Match the
          // request before logging it as evidence of a particular prewarm.
          if (rule.responder.kind === "static" && rule.responder.forChannelId !== undefined
            && JSON.parse(body || "{}").channelId !== rule.responder.forChannelId) continue;
          if (rule.responder.kind === "static" && rule.responder.forOpenCursor) {
            const cursor = rule.responder.forOpenCursor as { beforeMessageId: string } | { afterSequence: number };
            const requestBody = JSON.parse(body || "{}");
            if ("afterSequence" in cursor
              ? requestBody.afterSequence !== cursor.afterSequence || requestBody.includeOpenBundle !== false
              : requestBody.beforeMessageId !== cursor.beforeMessageId || !requestBody.beforePosition) continue;
          }
          if (rule.responder.kind === "relayV2UploadIntent" && rule.responder.forContentHash !== undefined
            && JSON.parse(body || "{}").contentHash !== rule.responder.forContentHash) continue;
          store.log.push({ id: rule.id, method, url: url.href, body });
          persistLog();

          if (rule.responder.kind === "pagedHistory") return pagedHistory(rule, url);
          if (rule.responder.kind === "documentTransaction") {
            if (rule.responder.held) await store.gateFor(rule.id).promise;
            const { opId } = JSON.parse(body || "{}");
            return jsonResponse({ ...rule.responder.response as Record<string, unknown>, opId }, Number(rule.responder.status ?? 200));
          }
          if (rule.responder.kind === "memoryEdit") {
            const edit = JSON.parse(body || "{}");
            const revision = (store.state[rule.id] as number | undefined) ?? Number(rule.responder.revision);
            const placed = method === "PATCH";
            if ((placed ? edit.expectedVersion : edit.baseRevision) !== revision) {
              return jsonResponse({ error: "Stale Memory edit" }, 409);
            }
            const next = revision + 1;
            store.state[rule.id] = next;
            return jsonResponse(placed
              ? { kind: "edit", blockId: url.pathname.split("/").at(-1), entityVersion: next,
                  body: edit.body, updatedAt: new Date().toISOString() }
              : { revision: next, headRevision: next }, 200);
          }
          if (rule.responder.kind === "messageAppend" || rule.responder.kind === "messageEdit") {
            const append = rule.responder.kind === "messageAppend";
            const write = JSON.parse(body || "{}");
            if (method !== (append ? "POST" : "PATCH") || typeof write.body !== "string") {
              return jsonResponse({ error: "Expected a message body" }, 400);
            }
            const message = { ...(rule.responder.message as Record<string, unknown>), body: write.body };
            return append ? jsonResponse({ message }, 201)
              : jsonResponse({ message: { ...message, editedAt: new Date().toISOString() } }, 200);
          }
          if (rule.responder.kind === "channelRead") {
            const { sequence, responded } = JSON.parse(body ?? "{}");
            // A passive read advances the cursor. Only an explicit response clears Needs you.
            const key = `responded:${rule.id}:${url.pathname}`;
            if (responded) store.state[key] = true;
            return jsonResponse({ readSequence: sequence, attention: store.state[key] ? null : rule.responder.attention }, 200);
          }
          if (rule.responder.kind === "sequence") {
            const delayMs = rule.responder.delayMs as number | undefined;
            if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
            return sequence(rule);
          }
          if (rule.responder.kind === "relayV2UploadIntent") {
            const gate = rule.responder.held === true ? store.gateFor(rule.id) : null;
            if (gate && !gate.released) await gate.promise;
            return relayV2UploadIntent(body);
          }
          if (rule.responder.kind === "channelCreate") {
            const gate = rule.responder.held === true ? store.gateFor(rule.id) : null;
            if (gate && !gate.released) await gate.promise;
            return channelCreate(rule, new Headers(init?.headers ?? request?.headers).get("x-xmatrix-idempotency-key"));
          }
          if (rule.responder.kind === "deferred") {
            const gate = store.gateFor(rule.id);
            if (!gate.released) await gate.promise;
            return jsonResponse(
              rule.responder.json,
              (rule.responder.status as number | undefined) ?? 200,
              rule.responder.headers as Record<string, string> | undefined
            );
          }
          if (rule.responder.kind === "channelViewPreference") {
            return channelViewPreference(rule, method, body);
          }
          if (rule.responder.kind === "channelCatalog") {
            const gate = rule.responder.held === true ? store.gateFor(rule.id) : null;
            if (gate && !gate.released) await gate.promise;
            return channelCatalog(rule, url, method, body);
          }
          if (rule.responder.kind === "launchTargets") {
            return launchTargets(rule, url);
          }
          if (rule.responder.kind === "faces") return faces(rule, url);
          if (rule.responder.echoRequestId === true) {
            const requestId = method === "GET" ? url.searchParams.get("requestId") : (body ? JSON.parse(body).requestId : undefined);
            return jsonResponse({ ...(rule.responder.json as Record<string, unknown>), requestId },
              (rule.responder.status as number | undefined) ?? 200);
          }
          const delayMs = rule.responder.delayMs as number | undefined;
          if (delayMs) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
          let responseJson = rule.responder.json;
          if (rule.responder.echoChannelId === true && responseJson && typeof responseJson === "object") {
            const chMatch = /\/api\/xmatrix\/channels\/([^/?#]+)/u.exec(url.pathname);
            const echoedChannelId = chMatch ? decodeURIComponent(chMatch[1]!) : undefined;
            if (echoedChannelId) {
              const copy = { ...(responseJson as Record<string, unknown>) };
              if (copy.message && typeof copy.message === "object") {
                copy.message = { ...(copy.message as Record<string, unknown>), channelId: echoedChannelId };
              }
              if (Array.isArray(copy.messages)) {
                copy.messages = copy.messages.map((item) =>
                  item && typeof item === "object"
                    ? { ...(item as Record<string, unknown>), channelId: echoedChannelId }
                    : item
                );
              }
              responseJson = copy;
            }
          }
          return jsonResponse(
            responseJson,
            (rule.responder.status as number | undefined) ?? 200,
            rule.responder.headers as Record<string, string> | undefined
          );
        }

        return originalFetch(input as RequestInfo, init);
      };

      /* Attachment uploads go out over XMLHttpRequest, not fetch, because they
         need upload progress events. Patching only `fetch` let those PUTs
         escape to the network, where they failed and the composer never
         reached "Ready". */
      const OriginalXhr = window.XMLHttpRequest;
      function matchRule(url: string, method: string): Rule | undefined {
        for (let index = store.rules.length - 1; index >= 0; index -= 1) {
          const rule = store.rules[index];
          if (rule.method && rule.method.toUpperCase() !== method) continue;
          if (new RegExp(rule.source).test(url)) return rule;
        }
        return undefined;
      }

      class PatchedXhr extends OriginalXhr {
        private xmMethod = "GET";
        private xmUrl = "";

        open(method: string, url: string | URL, ...rest: unknown[]) {
          this.xmMethod = String(method).toUpperCase();
          try {
            this.xmUrl = new URL(String(url), window.location.href).href;
          } catch {
            this.xmUrl = String(url);
          }
          // @ts-expect-error - forwarding the browser's own overload set.
          return super.open(method, url, ...rest);
        }

        send(body?: Document | XMLHttpRequestBodyInit | null) {
          const rule = matchRule(this.xmUrl, this.xmMethod);
          if (!rule) {
            super.send(body as XMLHttpRequestBodyInit | null);
            return;
          }
          const responder = rule.responder as Record<string, unknown>;
          const status = (responder.status as number | undefined) ?? 200;
          const text = JSON.stringify(responder.json ?? null);
          store.log.push({
            id: rule.id,
            method: this.xmMethod,
            url: this.xmUrl,
            body: typeof body === "string" ? body : null,
          });
          persistLog();

          const settle = () => {
            for (const [name, value] of [
              ["readyState", 4],
              ["status", status],
              ["statusText", status === 200 ? "OK" : String(status)],
              ["responseText", text],
              ["response", text],
              ["responseURL", this.xmUrl],
            ] as const) {
              Object.defineProperty(this, name, { configurable: true, value });
            }
            const total = 1;
            this.upload?.dispatchEvent(
              Object.assign(new ProgressEvent("progress", {
                lengthComputable: true,
                loaded: total,
                total,
              }))
            );
            this.dispatchEvent(new Event("readystatechange"));
            this.dispatchEvent(new ProgressEvent("load"));
            this.dispatchEvent(new ProgressEvent("loadend"));
          };
          // Asynchronous like a real request, so callers that attach handlers
          // after `send` still see the events.
          setTimeout(settle, 0);
        }
      }
      window.XMLHttpRequest = PatchedXhr as unknown as typeof XMLHttpRequest;
  }
}

/**
 * Register one rule. Later rules win, so a spec overrides a shared fixture by
 * registering after it — exactly as it would with `page.route`.
 */
export async function fixtureRule(page: Page, rule: FixtureRule): Promise<void> {
  const serialized: SerializedRule = {
    id: rule.id,
    source: ruleSource(rule.pattern),
    method: rule.method,
    responder: rule.responder,
  };
  await page.addInitScript(seedRule, { storeKey: STORE_KEY, entry: serialized });
  /* `addInitScript` only reaches documents that have not loaded yet, but
     `page.route` — which these rules replace — also applies to the document
     already on screen. Specs rely on that: they open the workspace, then stub
     the endpoint an interaction is about to hit, without navigating again. */
  await page
    .evaluate(seedRule, { storeKey: STORE_KEY, entry: serialized })
    .catch(() => undefined);
}

function seedRule({ storeKey, entry }: { storeKey: string; entry: SerializedRule }) {
  const store = (window as unknown as Record<string, { rules: unknown[] } | undefined>)[storeKey];
  store?.rules.push(entry);
}

/**
 * Let a `deferred` rule answer. Safe to call before the request arrives: the
 * gate records the release, so a request that starts later is not held.
 * With an event, release from its first dispatch in the browser, keeping
 * the test runner out of frame-by-frame measurements.
 */
export async function releaseFixture(page: Page, id: string, onEvent?: keyof WindowEventMap): Promise<void> {
  await page.evaluate(
    ({ storeKey, ruleId, onEvent }) => {
      const store = (window as unknown as Record<string, {
        gateFor: (value: string) => { release: () => void; released: boolean };
      } | undefined>)[storeKey];
      const gate = store?.gateFor(ruleId);
      if (!gate) return;
      const release = () => {
        gate.released = true;
        gate.release();
      };
      if (onEvent) window.addEventListener(onEvent, release, { capture: true, once: true, passive: true });
      else release();
    },
    { storeKey: STORE_KEY, ruleId: id, onEvent }
  );
}

/** Shorthand for the common "always answer with this JSON" rule. */
export async function fixtureJson(
  page: Page,
  id: string,
  pattern: string | RegExp,
  json: unknown,
  options: { status?: number; method?: string; delayMs?: number; echoRequestId?: boolean; echoChannelId?: boolean; headers?: Record<string, string> } = {}
): Promise<void> {
  await fixtureRule(page, {
    id,
    pattern,
    method: options.method,
    responder: { kind: "static", status: options.status, json, delayMs: options.delayMs, echoRequestId: options.echoRequestId, echoChannelId: options.echoChannelId, headers: options.headers },
  });
}

/** The id a created Channel takes: the Hub derives it from the create key, so a spec cannot name it. */
export const CREATED_CHANNEL_ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Channel creates, each answered with this Channel under the id the Hub would give it. */
export async function fixtureChannelCreate(page: Page, id: string, channel: Record<string, unknown>,
  options: { held?: boolean; loseFirstReceipt?: boolean } = {}): Promise<void> {
  await fixtureRule(page, { id, pattern: /\/api\/xmatrix\/channels$/u, method: "POST",
    responder: { kind: "channelCreate", channel, userId: "e2e-user", ...options } });
}

/** Stub both paged catalog reads and exact channel resolution. */
export async function fixtureChannelCatalog(
  page: Page,
  id: string,
  channels: ReadonlyArray<Record<string, unknown>>
): Promise<void> {
  await fixtureRule(page, {
    id,
    pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
    responder: { kind: "channelCatalog", channels },
  });
}

export type FixtureRequestRecord = { method: string; url: string; body: string | null };

/** Every request a rule served, in order, for specs that assert on traffic. */
export async function fixtureRequestRecords(
  page: Page,
  id: string
): Promise<FixtureRequestRecord[]> {
  return page.evaluate(
    ({ storeKey, ruleId }) => {
      const store = (window as unknown as Record<string, {
        log: Array<{ id: string; method: string; url: string; body: string | null }>;
      }>)[storeKey];
      return (store?.log || [])
        .filter((entry) => entry.id === ruleId)
        .map((entry) => ({ method: entry.method, url: entry.url, body: entry.body }));
    },
    { storeKey: STORE_KEY, ruleId: id }
  );
}

export async function fixtureRequests(page: Page, id: string): Promise<string[]> {
  return (await fixtureRequestRecords(page, id)).map((entry) => entry.url);
}

/** The ids of the Channels a `channelCreate` rule created, in order. */
export async function fixtureCreatedChannelIds(page: Page, id: string): Promise<string[]> {
  return page.evaluate(({ storeKey, ruleId }) => {
    const store = (window as unknown as Record<string, { state: Record<string, unknown> }>)[storeKey];
    return (store?.state[`created:${ruleId}`] as string[] | undefined) ?? [];
  }, { storeKey: STORE_KEY, ruleId: id });
}

/** The one Channel a `channelCreate` rule has created, once it has. */
export async function fixtureCreatedChannelId(page: Page, id: string): Promise<string> {
  let created: string[] = [];
  await expect.poll(async () => (created = await fixtureCreatedChannelIds(page, id)).length).toBe(1);
  return created[0]!;
}

/** Parsed JSON bodies a rule received, for specs that assert on what was sent. */
export async function fixtureRequestBodies(
  page: Page,
  id: string
): Promise<Array<Record<string, unknown>>> {
  const records = await fixtureRequestRecords(page, id);
  return records.flatMap((record) => {
    if (!record.body) return [];
    try {
      return [JSON.parse(record.body) as Record<string, unknown>];
    } catch {
      return [];
    }
  });
}

/**
 * The `beforeSequence` cursors a keyset-history rule was asked for, in order.
 * `null` is the first page, which carries no cursor.
 */
export async function requestedBeforeSequences(
  page: Page,
  id: string
): Promise<Array<number | null>> {
  const urls = await fixtureRequests(page, id);
  return urls.map((url) => {
    const params = new URL(url).searchParams;
    const seqValue = params.get("beforeSequence");
    if (seqValue !== null) return Number(seqValue);
    const posValue = params.get("beforePosition");
    if (posValue !== null && /^\d{19}$/u.test(posValue)) return Number(posValue);
    return null;
  });
}

/** Answers the Web's face reads with `images`, keyed `user:<id>` / `agent:<instanceId>`; any other id has no picture. */
export async function fixtureFaces(page: Page, images: Readonly<Record<string, string>> = {}) {
  await fixtureRule(page, { id: "faces", pattern: /\/api\/xmatrix\/spaces\/[^/]+\/faces(?:\?.*)?$/u,
    responder: { kind: "faces", images } });
}
