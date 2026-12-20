import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_SPACE,
  E2E_USER_SENDER,
  installWorkspaceStubs,
  openGeneralChannelWithHistory,
  routeHumanSocket,
} from "./workspace-fixtures";

const CHANNEL_PATH = "/app/personal-sspaceperso/channels/general-cchannelgen";

const SAMPLE_PAGE = {
  pageId: "p-voice-ui",
  parentPageId: null,
  title: "Voice UI Spec",
  position: "a0",
  accessMode: "open",
  headRevision: 1,
  agentSuggestOnly: false,
  canEdit: true,
  updatedAt: "2026-12-08T00:00:00.000Z",
};

/**
 * Installs a lightweight fake WebRTC + getUserMedia pair in the browser so E2E
 * can exercise live, muted, transcript, watch, and pending-send states without
 * real microphone hardware or an external OpenAI Realtime endpoint.
 */
async function installFakeVoiceWebRtc(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const win = window as unknown as Record<string, unknown>;
    let activeChannel: { onmessage: ((ev: { data: string }) => void) | null; send: (data: string) => void } | null = null;

    win.__xmatrixEmitVoiceEvent = (payload: unknown) => {
      activeChannel?.onmessage?.({ data: JSON.stringify(payload) });
    };

    class FakeAudioTrack {
      enabled = true;
      kind = "audio";
      readyState = "live";
      stop() {
        this.readyState = "ended";
      }
    }

    class FakeMediaStream {
      private tracks: FakeAudioTrack[];
      constructor(tracks?: FakeAudioTrack[]) {
        this.tracks = tracks ?? [new FakeAudioTrack()];
      }
      getTracks() {
        return this.tracks;
      }
      getAudioTracks() {
        return this.tracks;
      }
    }

    class FakeEventTarget {
      private listeners = new Map<string, Set<() => void>>();
      addEventListener(type: string, fn: () => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type)!.add(fn);
      }
      removeEventListener(type: string, fn: () => void) {
        this.listeners.get(type)?.delete(fn);
      }
      protected emit(type: string) {
        for (const fn of this.listeners.get(type) ?? []) fn();
      }
    }

    class FakeDataChannel extends FakeEventTarget {
      readyState = "connecting";
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onclose: (() => void) | null = null;
      send() {}
      close() {
        this.readyState = "closed";
        this.onclose?.();
      }
      _open() {
        this.readyState = "open";
        this.onopen?.();
        this.emit("open");
      }
    }

    class FakePeerConnection extends FakeEventTarget {
      iceGatheringState = "complete";
      connectionState = "connecting";
      iceConnectionState = "checking";
      localDescription: { type: string; sdp: string } | null = null;
      remoteDescription: { type: string; sdp: string } | null = null;
      ontrack: ((ev: unknown) => void) | null = null;
      ondatachannel: ((ev: unknown) => void) | null = null;
      onconnectionstatechange: (() => void) | null = null;
      oniceconnectionstatechange: (() => void) | null = null;
      private dc: FakeDataChannel | null = null;
      addTrack() {}
      createDataChannel() {
        const dc = new FakeDataChannel();
        this.dc = dc;
        activeChannel = dc;
        return dc;
      }
      async createOffer() {
        return { type: "offer", sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n" };
      }
      async setLocalDescription(desc: { type: string; sdp: string }) {
        this.localDescription = desc;
      }
      async setRemoteDescription(desc: { type: string; sdp: string }) {
        win.__voiceTransportChange = (state: string) => {
          this.connectionState = state;
          this.onconnectionstatechange?.();
        };
        this.remoteDescription = desc;
        setTimeout(() => {
          this.connectionState = "connected";
          this.iceConnectionState = "connected";
          this.dc?._open();
          this.onconnectionstatechange?.();
          this.emit("connectionstatechange");
        }, 25);
      }
      close() {
        this.connectionState = "closed";
        this.iceConnectionState = "closed";
      }
    }

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => new FakeMediaStream(),
      },
    });
    win.RTCPeerConnection = FakePeerConnection;
  });
}

async function installVoiceApiFixtures(page: import("@playwright/test").Page) {
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "voice-pref", "**/api/xmatrix/me/codex-voice", { voice: "cove" });
  await fixtureJson(
    page,
    "voice-status",
    /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/status$/u,
    { available: true, machineId: "machine-studio", machineName: "Mac Studio" },
  );
  await fixtureJson(page, "voice-page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [SAMPLE_PAGE],
  });
  await fixtureJson(page, "voice-page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-ui\/live$/u, {
    protocol: "xmatrix-page-v2.ticket",
    socketPath: "/ws/pages/space-personal/p-voice-ui",
    canEdit: true,
    headRevision: 1,
  });
  await fixtureJson(page, "voice-page-doc", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-ui$/u, {
    page: {
      ...SAMPLE_PAGE,
      body: "# Voice UI Spec\n\nIn-place top bar voice control.\n",
      revisionInfo: { revision: 1, kind: "edit", authors: [], conversationIds: [], createdAt: SAMPLE_PAGE.updatedAt },
    },
  });
  await fixtureJson(page, "voice-page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-ui\/awareness(?:\?.*)?$/u, {
    pageId: SAMPLE_PAGE.pageId,
    headRevision: 1,
    blocks: [],
  });
  await fixtureJson(page, "voice-page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-ui\/read$/u, {
    revision: 1,
  });
  await fixtureJson(
    page,
    "voice-action-post",
    /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions$/u,
    { controlId: "ctrl-voice-1" },
    { method: "POST" },
  );
  await fixtureRule(page, {
    id: "voice-action-get",
    pattern: /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions\/[^/]+$/u,
    method: "GET",
    responder: {
      kind: "sequence",
      delayMs: 60,
      responses: [
        {
          json: {
            controlId: "ctrl-voice-1",
            status: "ready",
            sdpAnswer: "v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n",
            events: [],
          },
        },
        {
          json: {
            controlId: "ctrl-voice-1",
            status: "events",
            events: [],
            nextSeq: 0,
          },
        },
      ],
    },
  });

  const voiceChannel = {
    id: "ch-voice-e2e",
    spaceId: E2E_SPACE.id,
    name: "voice-session",
    mode: "open",
    metadata: { source: "codex_voice" },
    createdBy: "user-e2e",
    createdAt: "2026-12-08T23:30:00.000Z",
    updatedAt: "2026-12-08T23:30:00.000Z",
    messageCount: 0,
    historyHeadSequence: 0,
    readSequence: 0,
  };
  await fixtureJson(page, "voice-channel-create", /\/api\/xmatrix\/channels$/u, { channel: voiceChannel }, {
    method: "POST",
    status: 201,
  });
  await fixtureJson(
    page,
    "anchored-channel-post",
    new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/messages$`, "u"),
    { message: { messageId: "anchored-voice-msg-1", channelId: E2E_CHANNEL.id, entityVersion: 1 } },
    { method: "POST", status: 201 },
  );
  await fixtureJson(
    page,
    "anchored-channel-patch",
    new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/[^/]+$`, "u"),
    { ok: true, message: { entityVersion: 2 } },
    { method: "PATCH" },
  );
  await fixtureJson(
    page,
    "voice-channel-post",
    /\/api\/xmatrix\/channels\/ch-voice-e2e\/messages$/u,
    { message: { messageId: "voice-msg-1", channelId: "ch-voice-e2e", entityVersion: 1 } },
    { method: "POST", status: 201 },
  );
  await fixtureJson(
    page,
    "voice-channel-patch",
    /\/api\/xmatrix\/channels\/ch-voice-e2e\/messages\/[^/]+$/u,
    { ok: true, message: { entityVersion: 2 } },
    { method: "PATCH" },
  );
  await fixtureJson(page, "voice-channel-history", /\/api\/xmatrix\/channels\/ch-voice-e2e\/history(?:\?.*)?$/u, {
    messages: [],
  });
  await fixtureJson(page, "voice-channel-open", /\/api\/xmatrix\/channels\/ch-voice-e2e\/open$/u, {
    channelId: "ch-voice-e2e",
    spaceId: E2E_SPACE.id,
    evaluationTraces: [],
    pendingCrossSpaceReads: [],
    connectorActionRequests: [],
    outline: { entries: [] },
  });
}

async function emitSidebandVoiceEvents(
  page: import("@playwright/test").Page,
  id: string,
  nextSeq: number,
  events: ReadonlyArray<Record<string, unknown>>,
) {
  await fixtureRule(page, {
    id,
    pattern: /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions\/[^/]+$/u,
    method: "GET",
    responder: {
      kind: "sequence",
      delayMs: 40,
      responses: [
        { json: { controlId: "ctrl-voice-1", status: "events", nextSeq, events } },
        { json: { controlId: "ctrl-voice-1", status: "events", nextSeq, events: [] } },
      ],
    },
  });
}

test.describe("In-place Codex Voice UI — desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("renders flat in-place status strip and borderless PaperPopover without any floating corner dock", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);

    await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
    const header = page.locator(".app-panel-header");
    const voiceBtn = header.getByTestId("codex-voice-button");
    await expect(voiceBtn).toBeVisible();
    await expect(page.getByTestId("codex-voice-button")).toHaveCount(1);

    // Start channel voice from inside #general: expands in place inside the top bar AND shows
    // an inline live Voice Block directly inside the channel document with no corner dock.
    await voiceBtn.click();
    const strip = header.getByTestId("codex-voice-control");
    await expect(strip).toBeVisible();
    await expect(strip).toHaveAttribute("data-voice-state", "live");
    await expect(strip).toHaveAttribute("data-voice-mode", "channel");
    await expect(strip).toContainText("Live");
    await expect(page.getByTestId("live-channel-voice-block")).toBeVisible();
    await expect(page.getByTestId("codex-voice-dock")).toHaveCount(0);

    // Call ringback cue stopped on connect, pickup chime mounted via CSP-safe blob URL,
    // and proactive opening greeting (`append_speech`) fired immediately on live without
    // prematurely creating an open Voice Channel before the user speaks.
    const callCues = await page.evaluate(() => {
      const ringback = document.querySelector<HTMLAudioElement>('audio[data-codex-voice-cue="ringback"]');
      const connected = document.querySelector<HTMLAudioElement>('audio[data-codex-voice-cue="connected"]');
      return {
        hasRingback: Boolean(ringback),
        ringbackLoop: ringback?.loop ?? false,
        ringbackPaused: ringback?.paused ?? false,
        ringbackBlob: ringback?.src.startsWith("blob:") ?? false,
        hasConnected: Boolean(connected),
        connectedBlob: connected?.src.startsWith("blob:") ?? false,
      };
    });
    expect(callCues).toEqual({
      hasRingback: true,
      ringbackLoop: true,
      ringbackPaused: true,
      ringbackBlob: true,
      hasConnected: true,
      connectedBlob: true,
    });
    await expect
      .poll(async () => {
        const actions = (await fixtureRequestBodies(page, "voice-action-post")) as Array<{
          action?: string;
          text?: string;
        }>;
        return actions.some(
          (entry) =>
            entry.action === "append_speech" &&
            typeof entry.text === "string" &&
            entry.text.includes("[Voice Call Connected]") && entry.text.includes("E2E Tester"),
        );
      })
      .toBe(true);
    expect((await fixtureRequestBodies(page, "voice-channel-create")).length).toBe(0);

    const startup = await fixtureRequestBodies(page, "voice-action-post") as Array<{ action: string; initialItems?: unknown }>;
    expect(startup.find((a) => a.action === "start")?.initialItems).toBeUndefined();

    // A transient transport drop and recovery must not tear down the call.
    await page.evaluate(() => {
      const change = (window as unknown as { __voiceTransportChange: (s: string) => void }).__voiceTransportChange;
      change("disconnected");
      change("connected");
    });
    await expect(strip).toHaveAttribute("data-voice-state", "live");

    // Strip follows flat paper design: zero border, zero drop shadow, zero backdrop-blur.
    const stripStyle = await strip.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        borderTopWidth: s.borderTopWidth,
        boxShadow: s.boxShadow,
        backdropFilter: s.backdropFilter,
      };
    });
    expect(stripStyle.borderTopWidth).toBe("0px");
    expect(stripStyle.boxShadow).toBe("none");
    expect(stripStyle.backdropFilter).toBe("none");

    // Inline mute toggles cleanly in place.
    await strip.getByRole("button", { name: "Mute microphone" }).click();
    await expect(strip).toHaveAttribute("data-voice-state", "muted");
    await expect(strip).toContainText("Muted");
    await strip.getByRole("button", { name: "Unmute microphone" }).click();
    await expect(strip).toHaveAttribute("data-voice-state", "live");

    // Emit a pending-send directive + transcript via the single-source sideband poll_events feed;
    // anchored PaperPopover opens directly under the control.
    await page.mouse.move(10, 10);
    await emitSidebandVoiceEvents(page, "voice-sideband-pending-send", 2, [
      { seq: 1, kind: "user_done", text: "Post an update to general" },
      { seq: 2, kind: "assistant_done", text: "Ready to post [[send:Voice UI is now live in place]]" },
    ]);

    const popover = page.getByTestId("codex-voice-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toHaveAttribute("data-material", "paper-popover");
    await expect(popover.getByTestId("codex-voice-pending-send")).toContainText("Confirm send to #general");
    await expect(strip).toContainText("Confirm send");

    const popoverStyle = await popover.evaluate((el) => {
      const s = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const visibleShadow =
        s.boxShadow !== "none" &&
        s.boxShadow.split(/,(?![^(]*\))/).some((layer) => {
          const trimmed = layer.trim();
          return trimmed.length > 0 && !trimmed.startsWith("rgba(0, 0, 0, 0)");
        });
      return {
        borderTopWidth: s.borderTopWidth,
        visibleShadow,
        boxShadow: s.boxShadow,
        backdropFilter: s.backdropFilter,
        top: rect.top,
      };
    });
    expect(popoverStyle.borderTopWidth).toBe("0px");
    expect(popoverStyle.visibleShadow, popoverStyle.boxShadow).toBe(false);
    expect(popoverStyle.backdropFilter).toBe("none");
    expect(popoverStyle.top).toBeLessThan(120);

    // Cancel pending send and press Escape to dismiss popover while call remains live.
    await popover.getByRole("button", { name: "Cancel" }).click();
    await expect(popover.getByTestId("codex-voice-pending-send")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(strip).toHaveAttribute("data-voice-state", "live");

    // Navigate in-app to a Page and then Agents: exactly one live voice control stays visible in the top bar
    // and clearly stays anchored to #general.
    await page.locator(".app-sidebar").getByText("Voice UI Spec", { exact: true }).click();
    await expect(page.getByTestId("pages-view")).toBeVisible();
    await expect(page.getByTestId("codex-voice-control")).toHaveCount(1);
    await expect(page.getByTestId("codex-voice-control")).toHaveAttribute("data-voice-state", "live");
    await expect(page.getByTestId("codex-voice-anchored-badge")).toContainText("#general");

    await page.getByRole("button", { name: "Agents" }).click();
    await expect(page.getByTestId("codex-voice-control")).toHaveCount(1);
    await expect(page.getByTestId("codex-voice-control")).toHaveAttribute("data-voice-state", "live");

    // Emit a task delegation via sideband -> channel mode stays anchored to #general (never creates
    // a separate open Voice channel), records transcript block with voiceBlock metadata, and posts
    // the delegated task with launch:true directly into #general.
    await emitSidebandVoiceEvents(page, "voice-sideband-delegation", 3, [
      { seq: 3, kind: "delegation", itemId: "del-write-1", text: "帮我新建一个叫语音测试的频道并新建文档" },
    ]);
    await expect.poll(async () => (await fixtureRequestBodies(page, "anchored-channel-post")).length).toBe(2);
    expect((await fixtureRequestBodies(page, "voice-channel-create")).length).toBe(0);
    const postedBodies = (await fixtureRequestBodies(page, "anchored-channel-post")) as Array<Record<string, unknown>>;
    expect(postedBodies[0]?.launch).toBe(false);
    expect((postedBodies[0]?.metadata as { voiceBlock?: { mode?: string } } | undefined)?.voiceBlock?.mode).toBe("channel");
    expect(postedBodies[1]?.launch).toBe(true);
    expect(String(postedBodies[1]?.body ?? "")).toContain("帮我新建一个叫语音测试的频道并新建文档");
    const activeStrip = page.getByTestId("codex-voice-control");
    await expect(activeStrip).toContainText("Thinking…");

    // Navigation, edits and transcript persistence must not feed unsolicited
    // viewport or history updates back into the ongoing call.
    const actions = await fixtureRequestBodies(page, "voice-action-post") as Array<{ action: string; text?: string }>;
    expect(actions.filter((a) => a.action === "append_speech")).toHaveLength(1);
    expect(actions.filter((a) => a.action === "append_context").map((a) => a.text).join(" "))
      .not.toMatch(/View Switched|Live (Channel|Page) Update|xMatrix Viewport|Space Activity/u);

    // Clicking the strip reveals the anchored PaperPopover with the Anchored channel jump row.
    await activeStrip.getByTestId("codex-voice-button").click();
    const voiceChannelLink = page.getByTestId("codex-voice-popover").getByTestId("codex-voice-channel-link");
    await expect(voiceChannelLink).toContainText("Anchored channel · #general");
    const saving = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save call diagnostics" }).click();
    const saved = await saving;
    expect(saved.suggestedFilename()).toBe("voice-diagnostics.json");
    const metrics = await (await saved.createReadStream()).toArray();
    const json = Buffer.concat(metrics).toString("utf8");
    expect(JSON.parse(json).events.map((e: { kind: string }) => e.kind))
      .toEqual(expect.arrayContaining(["session_live", "opening_greeting_sent", "delegation_dispatched"]));
    expect(json).not.toMatch(/Voice UI is now live|Post an update|ch-voice-e2e|machine-studio|语音测试/u);
    await page.keyboard.press("Escape");

    // End call directly from the in-place strip: seals & folds the active voice block, and mounts hangup cue.
    await page.getByTestId("codex-voice-control").getByRole("button", { name: "End call" }).click();
    await expect(page.getByTestId("codex-voice-control")).toHaveCount(0);
    await expect(page.getByTestId("codex-voice-button")).toHaveCount(1);
    await expect(page.locator("audio[data-codex-voice-cue='ended']")).toHaveCount(1);
    const sealedPatches = (await fixtureRequestBodies(page, "anchored-channel-patch")) as Array<{
      fold?: { defaultCollapsed?: boolean; kind?: string };
    }>;
    expect(sealedPatches.some((p) => p.fold?.defaultCollapsed === true && p.fold?.kind === "voice")).toBe(true);
  });

  test("global voice from top bar lazily creates a standalone open voice channel on delegation", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);

    await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Agents" }).click();
    const voiceBtn = page.getByTestId("codex-voice-button");
    await expect(voiceBtn).toBeVisible();
    await voiceBtn.click();

    const strip = page.getByTestId("codex-voice-control");
    await expect(strip).toHaveAttribute("data-voice-state", "live");
    await expect(strip).toHaveAttribute("data-voice-mode", "global");

    await emitSidebandVoiceEvents(page, "voice-global-delegation", 2, [
      { seq: 1, kind: "delegation", itemId: "del-global-1", text: "帮我新建一个全局语音测试频道" },
      { seq: 2, kind: "user_done", text: "帮我新建一个全局语音测试频道" },
    ]);
    await expect.poll(async () => (await fixtureRequestBodies(page, "voice-channel-create")).length).toBe(1);
    const createdBodies = (await fixtureRequestBodies(page, "voice-channel-create")) as Array<Record<string, unknown>>;
    expect(createdBodies[0]?.mode).toBe("open");
    await expect.poll(async () => (await fixtureRequestBodies(page, "voice-channel-post")).length).toBe(2);
    const postedBodies = (await fixtureRequestBodies(page, "voice-channel-post")) as Array<Record<string, unknown>>;
    expect(postedBodies[0]?.launch).toBe(false);
    expect(postedBodies[1]?.launch).toBe(true);
    expect(typeof postedBodies[1]?.clientMessageId).toBe("string");
    expect(postedBodies[1]?.clientMessageId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u,
    );
    const handoff = postedBodies[1]?.voiceHandoff as Record<string, unknown> | undefined;
    expect(handoff).toBeTruthy();
    expect(typeof handoff?.callId).toBe("string");
    expect(typeof handoff?.voiceBlockId).toBe("string");
    expect(handoff?.surface).toBeUndefined();
    expect(String(postedBodies[1]?.body ?? "")).not.toContain("[Voice task");
    expect(String(postedBodies[1]?.body ?? "")).not.toContain("[[end_call]]");
    expect(String(postedBodies[1]?.body ?? "")).toContain("帮我新建一个全局语音测试频道");
    // Follow-up user transcript patches the living transcript block in place (never opens a 3rd POST / Part 2).
    await expect.poll(async () => (await fixtureRequestBodies(page, "voice-channel-patch")).length).toBe(1);
    expect((await fixtureRequestBodies(page, "voice-channel-post")).length).toBe(2);

    await strip.getByTestId("codex-voice-button").click();
    await expect(page.getByTestId("codex-voice-popover").getByTestId("codex-voice-channel-link"))
      .toContainText("Voice channel · #voice-session");
  });

  test("renders sealed Voice Transcript Blocks as 1-line collapsible blocks with structured turns on expand", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await routeHumanSocket(page);
    await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
      {
        messageId: "voice-sealed-1",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        from: E2E_USER_SENDER,
        body: "**Voice transcript**\n\n- **You**: 我们先看一下登录重构方案\n- **Voice**: 好的，我先梳理一下现有逻辑。",
        sentAt: "2026-12-18T17:00:00.000Z",
        metadata: {
          voiceBlock: {
            callId: "call-sealed-1",
            mode: "channel",
            segmentIndex: 1,
            startedAt: "2026-12-18T17:00:00.000Z",
          },
          xmatrixFold: {
            defaultCollapsed: true,
            kind: "voice",
            summary: "我们先看一下登录重构方案 · 2 turns",
          },
        },
      },
    ]);

    const voiceBlock = page.getByTestId("voice-transcript-block");
    await expect(voiceBlock).toBeVisible();
    await expect(voiceBlock).toHaveAttribute("data-voice-block-state", "sealed");
    await expect(voiceBlock).toHaveAttribute("data-fold-expanded", "false");
    await expect(voiceBlock.getByTestId("voice-block-toggle")).toContainText("我们先看一下登录重构方案 · 2 turns");
    await expect(voiceBlock.getByTestId("voice-block-body")).toHaveCount(0);

    await voiceBlock.getByTestId("voice-block-toggle").click();
    await expect(voiceBlock).toHaveAttribute("data-fold-expanded", "true");
    const body = voiceBlock.getByTestId("voice-block-body");
    await expect(body).toBeVisible();
    await expect(body).toContainText("You");
    await expect(body).toContainText("我们先看一下登录重构方案");
    await expect(body).toContainText("Voice");
    await expect(body).toContainText("好的，我先梳理一下现有逻辑。");
  });

  test("keeps greeting, handoff, and user speech in one live Voice Block with inline merged handoff details", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    const sockets: Array<(frame: Record<string, unknown>) => void> = [];
    await installVoiceApiFixtures(page);
    await routeHumanSocket(page, (frame, reply) => {
      if (frame.type === "human_connect") sockets.push(reply);
    });

    const { strip } = await openLiveDesktopVoice(page);
    await expect(strip).toHaveAttribute("data-voice-mode", "channel");

    await emitSidebandVoiceEvents(page, "voice-channel-handoff-live", 4, [
      { seq: 1, kind: "assistant_done", text: "Hi, Daniel!" },
      { seq: 2, kind: "delegation", itemId: "del-channel-1", text: "看一下这个空间最近有什么要注意的事情" },
      { seq: 3, kind: "user_done", text: "Hello, 你看一下这个空间最近有什么要注意的事情吗" },
      { seq: 4, kind: "assistant_done", text: "好，我来看看。" },
    ]);

    await expect.poll(async () => (await fixtureRequestBodies(page, "anchored-channel-post")).length).toBe(2);
    await expect.poll(async () => (await fixtureRequestBodies(page, "anchored-channel-patch")).length).toBe(2);

    const postedBodies = (await fixtureRequestBodies(page, "anchored-channel-post")) as Array<Record<string, unknown>>;
    expect(postedBodies).toHaveLength(2);
    expect(postedBodies[0]?.launch).toBe(false);
    expect(postedBodies[1]?.launch).toBe(true);
    const handoff = postedBodies[1]?.voiceHandoff as Record<string, unknown> | undefined;
    expect(handoff?.voiceBlockId).toBe("anchored-voice-msg-1");
    expect(handoff?.surface).toBeUndefined();
    expect(String(postedBodies[1]?.body ?? "")).not.toContain("[Voice task");

    // Push the live persisted Voice Block over the human socket and verify inline live rendering + details fold.
    const latestPatch = (await fixtureRequestBodies(page, "anchored-channel-patch")).at(-1) as { voiceTranscript?: string };
    for (const send of sockets) {
      send({
        type: "channel_message_received",
        message: {
          messageId: "anchored-voice-msg-1",
          channelId: E2E_CHANNEL.id,
          sequence: 1,
          from: E2E_USER_SENDER,
          body: latestPatch?.voiceTranscript ?? "**Voice transcript**\n\n- **You**: Hello, 你看一下这个空间最近有什么要注意的事情吗",
          sentAt: "2026-12-19T22:00:00.000Z",
          metadata: {
            voiceBlock: {
              callId: String(handoff?.callId ?? "call-1"),
              mode: "channel",
              segmentIndex: 1,
              startedAt: "2026-12-19T22:00:00.000Z",
            },
          },
        },
      });
    }

    const liveBlock = page.getByTestId("voice-transcript-block");
    await expect(liveBlock).toBeVisible();
    await expect(liveBlock).toHaveAttribute("data-voice-block-state", "live");
    await expect(liveBlock).toHaveAttribute("data-voice-segment", "1");
    await expect(liveBlock).toContainText("Hello, 你看一下这个空间最近有什么要注意的事情吗");
    await expect(liveBlock).not.toContainText("Part 2");
    await expect(liveBlock).not.toContainText("[Voice task");

    const handoffStrip = liveBlock.getByTestId("voice-handoff-strip");
    await expect(handoffStrip).toBeVisible();
    await expect(strip).not.toContainText("Thinking…");
    await expect(liveBlock).not.toContainText("Thinking…");
    await expect(handoffStrip.getByTestId("voice-handoff-status")).toHaveText("Dispatched");
    await expect(handoffStrip.getByTestId("voice-handoff-details")).toHaveCount(0);

    await handoffStrip.getByTestId("voice-handoff-details-toggle").click();
    const details = handoffStrip.getByTestId("voice-handoff-details");
    await expect(details).toBeVisible();
    await expect(details).toContainText("Mac Studio");
    await expect(details).toContainText("看一下这个空间最近有什么要注意的事情");
  });

  test("automatically fails over to the next candidate machine when the first machine fails voice start", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);
    await fixtureJson(
      page,
      "voice-status-multi",
      /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/status$/u,
      {
        available: true,
        machineId: "machine-workstation",
        machineName: "Workstation",
        daemonId: "daemon-workstation",
        candidates: [
          { machineId: "machine-workstation", machineName: "Workstation", daemonId: "daemon-workstation" },
          { machineId: "machine-studio-b", machineName: "Studio Server", daemonId: "daemon-studio-b" },
        ],
      },
    );

    await fixtureRule(page, {
      id: "voice-failover-post",
      pattern: /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions$/u,
      method: "POST",
      responder: {
        kind: "sequence",
        responses: [
          { status: 202, json: { controlId: "ctrl-fail-1" } },
          { status: 202, json: { controlId: "ctrl-ok-2" } },
          { status: 202, json: { controlId: "ctrl-other" } },
        ],
      },
    });
    await fixtureJson(
      page,
      "voice-failover-get-fail",
      /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions\/ctrl-fail-1$/u,
      {
        controlId: "ctrl-fail-1",
        status: "failed",
        error: "workspace routing discovery timed out",
      },
      { method: "GET" },
    );
    await fixtureJson(
      page,
      "voice-failover-get-ok",
      /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions\/ctrl-ok-2$/u,
      {
        controlId: "ctrl-ok-2",
        status: "ready",
        sdpAnswer: "v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n",
      },
      { method: "GET" },
    );
    await fixtureJson(
      page,
      "voice-failover-get-other",
      /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/actions\/ctrl-other$/u,
      {
        controlId: "ctrl-other",
        status: "events",
        events: [],
        nextSeq: 0,
      },
      { method: "GET", delayMs: 80 },
    );

    const { strip } = await openLiveDesktopVoice(page);
    const actionBodies = (await fixtureRequestBodies(page, "voice-failover-post")) as Array<{
      action?: string;
      machineId?: string;
    }>;
    const attemptedMachines = actionBodies
      .filter((entry) => entry.action === "start")
      .map((entry) => entry.machineId ?? "");
    expect(attemptedMachines).toEqual(["machine-workstation", "machine-studio-b"]);

    await strip.getByTestId("codex-voice-button").click();
    await expect(page.getByTestId("codex-voice-popover")).toContainText("Live · Studio Server · Cove");
  });

  test("lets the voice assistant hang up cleanly after its farewell finishes draining", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);
    const { header, strip } = await openLiveDesktopVoice(page);
    await emitSidebandVoiceEvents(page, "voice-ignore-prose", 1, [
      { seq: 1, kind: "assistant_done", text: "Explaining the old [[end_call]] marker." },
    ]);
    await expect(strip).not.toContainText("Ending call…");
    await fixtureRule(page, {
      id: "voice-goodbye-post",
      pattern: new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/messages$`, "u"),
      method: "POST",
      responder: { kind: "sequence", responses: [
        { json: { message: { messageId: "transcript", entityVersion: 1, sequence: 1 } } },
        { json: { message: { entityVersion: 1, sequence: 2 } } },
      ] },
    });
    await emitSidebandVoiceEvents(page, "voice-ask-goodbye", 2, [
      { seq: 2, kind: "delegation", itemId: "del-hangup-1", text: "好了，拜拜！" },
    ]);
    await expect.poll(async () => (await fixtureRequestBodies(page, "voice-goodbye-post")).length).toBe(2);
    const [, request] = await fixtureRequestBodies(page, "voice-goodbye-post");
    const handoffId = request!.clientMessageId;
    const { callId } = request!.voiceHandoff as { callId: string };
    await fixtureJson(page, "voice-goodbye-receipt", /\/channels\/[^/]+\/agent-launches\/query$/u, {
      launches: [],
      executions: [{
        id: "execution-1", channelId: E2E_CHANNEL.id, sourceMessageId: handoffId, state: "completed",
        finalReply: { messageId: "goodbye", voiceAction: { kind: "end_call", callId, handoffId } },
      }],
    }, { method: "POST" });
    await fixtureJson(page, "voice-goodbye-body", /\/channels\/[^/]+\/history(?:\?.*)?$/u, {
      messages: [{ messageId: "goodbye", from: { kind: "agent", label: "Agent" }, body: "拜拜！" }],
    });
    await expect(strip).toContainText("Ending call…", { timeout: 12_000 });

    // Hold output audio open while the assistant says goodbye; status must show Ending call… without cutting off.
    await page.evaluate(() => {
      const emit = (window as unknown as { __xmatrixEmitVoiceEvent?: (p: unknown) => void }).__xmatrixEmitVoiceEvent;
      emit?.({ type: "output_audio_buffer.started" });
    });
    await expect(strip).toContainText("Ending call…");
    await expect(strip).toHaveAttribute("data-voice-state", "live");

    // Once farewell playback finishes, the call plays the hangup cue, returns to idle, and notifies stop.
    await page.evaluate(() => {
      const emit = (window as unknown as { __xmatrixEmitVoiceEvent?: (p: unknown) => void }).__xmatrixEmitVoiceEvent;
      emit?.({ type: "output_audio_buffer.stopped" });
    });
    await expect(page.getByTestId("codex-voice-control")).toHaveCount(0, { timeout: 5_000 });
    await expect(header.getByTestId("codex-voice-button")).toHaveAttribute("data-voice-state", "idle");
    await expect(page.locator("audio[data-codex-voice-cue='ended']")).toHaveCount(1);

    const actions = (await fixtureRequestBodies(page, "voice-action-post")) as Array<{ action?: string }>;
    expect(actions.some((entry) => entry.action === "stop")).toBe(true);
  });

  test("clears the desktop voice error strip when clicking Dismiss call error after a disconnect", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);
    const { header, strip } = await openLiveDesktopVoice(page);

    await page.evaluate(() => {
      const change = (window as unknown as { __voiceTransportChange: (s: string) => void }).__voiceTransportChange;
      change("failed");
    });
    await expect(strip).toHaveAttribute("data-voice-state", "error");

    await strip.getByRole("button", { name: "Dismiss call error" }).click();
    await expect(page.getByTestId("codex-voice-control")).toHaveCount(0);
    await expect(header.getByTestId("codex-voice-button")).toHaveAttribute("data-voice-state", "idle");
  });
});

async function openLiveDesktopVoice(page: import("@playwright/test").Page) {
  await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
  const header = page.locator(".app-panel-header");
  await header.getByTestId("codex-voice-button").click();
  const strip = header.getByTestId("codex-voice-control");
  await expect(strip).toHaveAttribute("data-voice-state", "live");
  return { header, strip };
}

test.describe("In-place Codex Voice UI — mobile", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("shows live voice state in the mobile top bar and opens a viewport-clamped PaperPopover", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);

    await page.addInitScript(() => {
      const calls: string[] = [];
      const shell = { client: "ios", platform: "ios", version: "5.0.4" };
      const noop = async () => undefined;
      Object.assign(window, {
        __voiceCalls: calls,
        xmatrixDesktop: {
          ...shell, getContext: async () => shell,
          setBadge: noop, setTitle: noop, setMobileTabState: noop, openExternal: noop,
          notify: async () => true, checkCliInstalled: async () => ({ installed: false }),
          getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
          setVoiceSessionState: async ({ active }: { active: boolean }) => { calls.push(active ? "active" : "inactive"); },
          setVoiceCallCue: async (cue: string) => { calls.push(cue); },
        },
      });
    });

    await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
    const voiceBtn = page.locator(".app-mobile-channel-detail-bar [data-testid='codex-voice-button']");
    await expect(voiceBtn).toBeVisible();
    await voiceBtn.tap();

    await expect(voiceBtn).toHaveAttribute("data-voice-state", "live");
    await expect(page.getByTestId("codex-voice-dock")).toHaveCount(0);

    // Tapping the live top-bar button opens a viewport-clamped PaperPopover with Mute and End.
    await voiceBtn.tap();
    const popover = page.getByTestId("codex-voice-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toHaveAttribute("data-material", "paper-popover");
    const box = await popover.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(12);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390 - 12);

    await popover.getByRole("button", { name: "End call" }).tap();
    await expect(popover).toHaveCount(0);
    await expect(voiceBtn).toHaveAttribute("data-voice-state", "idle");
    // The native player must have the session before ringing and receive
    // the ending cue before deactivation. WebKit must not play a second copy.
    expect(await page.evaluate(() => (window as unknown as { __voiceCalls: string[] }).__voiceCalls))
      .toEqual(["active", "ringback", "connected", "ended", "inactive"]);
    await expect(page.locator("audio[data-codex-voice-cue]")).toHaveCount(0);
  });

  test("dismissing Voice connection ended clears the mobile red alert icon and does not replay end cue", async ({ page }) => {
    await installFakeVoiceWebRtc(page);
    await installVoiceApiFixtures(page);

    await page.addInitScript(() => {
      const calls: string[] = [];
      const shell = { client: "ios", platform: "ios", version: "5.1.35" };
      const noop = async () => undefined;
      Object.assign(window, {
        __voiceCalls: calls,
        xmatrixDesktop: {
          ...shell, getContext: async () => shell,
          setBadge: noop, setTitle: noop, setMobileTabState: noop, openExternal: noop,
          notify: async () => true, checkCliInstalled: async () => ({ installed: false }),
          getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
          setVoiceSessionState: async ({ active }: { active: boolean }) => { calls.push(active ? "active" : "inactive"); },
          setVoiceCallCue: async (cue: string) => { calls.push(cue); },
        },
      });
    });

    await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
    const voiceBtn = page.locator(".app-mobile-channel-detail-bar [data-testid='codex-voice-button']");
    await voiceBtn.tap();
    await expect(voiceBtn).toHaveAttribute("data-voice-state", "live");

    await emitSidebandVoiceEvents(page, "voice-mobile-disconnect-transcript", 2, [
      { seq: 1, kind: "user_done", text: "你好" },
      { seq: 2, kind: "assistant_done", text: "在的" },
    ]);
    await voiceBtn.tap();
    const popover = page.getByTestId("codex-voice-popover");
    await expect(popover).toContainText("Transcript (2)");

    await page.evaluate(() => {
      const change = (window as unknown as { __voiceTransportChange: (s: string) => void }).__voiceTransportChange;
      change("failed");
    });
    await expect(voiceBtn).toHaveAttribute("data-voice-state", "error");
    await expect(popover).toContainText("Voice connection ended");
    await expect(popover).toContainText("Transcript (2)");

    await popover.getByRole("button", { name: "Dismiss" }).tap();
    await expect(popover).toHaveCount(0);
    await expect(voiceBtn).toHaveAttribute("data-voice-state", "idle");

    const nativeCalls = await page.evaluate(() => (window as unknown as { __voiceCalls: string[] }).__voiceCalls);
    expect(nativeCalls).toEqual(["active", "ringback", "connected", "stop", "inactive", "stop"]);
  });
});
