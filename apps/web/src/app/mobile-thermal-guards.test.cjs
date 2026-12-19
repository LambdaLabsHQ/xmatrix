const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const webSrc = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(webSrc, rel), "utf8");

test("globals.css keeps app-live-doing-sweep GPU-composited and avoids forcing glass backdrop-filter onto glass={false} or page-tree avatars", () => {
  const globals = read("app/globals.css");
  const liveDoingBlock = globals.match(/@keyframes\s+app-live-doing-sweep\s*\{[\s\S]*?\}/u)?.[0] ?? "";
  assert.ok(liveDoingBlock.length > 0, "app-live-doing-sweep keyframe must exist");
  assert.doesNotMatch(liveDoingBlock, /mask-position/u, "app-live-doing-sweep must not animate non-composited mask-position");

  assert.match(
    globals,
    /\.identity-avatar-face\.app-liquid-glass-surface/u,
    "avatar glass recipe must scope to .app-liquid-glass-surface so glass={false} avatars never trigger backdrop-filter blur layers",
  );
  assert.doesNotMatch(
    globals,
    /\.xmatrix-app\s+:is\(\.identity-avatar-face,/u,
    "unscoped .identity-avatar-face must not force backdrop-filter onto glass={false} avatars",
  );
  assert.match(
    globals,
    /:is\(\.app-channel-row\.app-channel-chat-row,\s*\.app-page-row\)\s*\{\s*--app-liquid-backdrop-filter:\s*none;/u,
    "Memory tree .app-page-row must disable avatar/chip liquid backdrop-filter just like .app-channel-row.app-channel-chat-row",
  );
});

test("collaborative and local cursors pause offscreen/hidden breathing animations and avoid permanent idle will-change layers", () => {
  const collab = read("components/pages/collaborative-cursor.tsx");
  assert.match(collab, /useAnimationVisibility\(/u, "PageCollaborativeCursor must pause breathing caret via useAnimationVisibility");

  const localCursor = read("components/pages/local-human-editor-cursor.tsx");
  assert.match(localCursor, /useAnimationVisibility\(/u, "LocalHumanEditorCursor must pause breathing caret via useAnimationVisibility");
  assert.doesNotMatch(localCursor, /will-change-transform/u, "LocalHumanEditorCursor must not keep permanent will-change-transform GPU layers");

  const cursorDom = read("components/pages/page-cursor-dom.ts");
  assert.doesNotMatch(cursorDom, /willChange\s*=\s*["']transform["']/u, "buildUnifiedPageCursorElement must not pin permanent willChange on idle cursors");

  const cursorMotion = read("components/pages/cursor-motion.ts");
  assert.match(
    cursorMotion,
    /\}, \[actorKey, blockId, ref, streaming, textOffset, tracker\]\);/u,
    "useCursorGlide useLayoutEffect must carry an explicit dependency array to avoid forced reflows on unrelated parent renders",
  );

  const editorPlugins = read("components/document/document-editor-plugins.ts");
  assert.match(editorPlugins, /observeAnimationVisibility/u, "cursorGlide must observe .ProseMirror-yjs-cursor animation visibility");
  assert.match(editorPlugins, /if \(liveCursors\.length === 0\)/u, "cursorGlide must short-circuit before layout reads when no remote cursors exist");
});

test("touch-scroll pointerdown/pointerenter never triggers speculative CRDT WebSocket prewarming", () => {
  const files = [
    "components/dashboard/use-channel-block-yjs-pool.ts",
    "components/pages/page-tree-panel.tsx",
    "components/dashboard/memory-live-block-window.tsx",
    "components/dashboard/page-edit-cards.tsx",
    "components/dashboard/page-reference-chip.tsx",
  ];
  for (const file of files) {
    const src = read(file);
    assert.match(src, /pointerType\s*[!=]==\s*["']touch["']/u, `${file} must ignore touch pointer events before speculative prewarm`);
  }
});

test("inline page/request/program chips gate 30s HTTP polling on pane activity and WS push state", () => {
  const refChip = read("components/dashboard/page-reference-chip.tsx");
  assert.doesNotMatch(refChip, /refetchInterval:\s*30_000/u, "PageReferenceChip must not poll unconditionally every 30s");
  assert.match(refChip, /refetchUnlessHumanPush\(30_000\)/u, "PageReferenceChip/useNornRequest must pause polling while human push is connected");
  assert.match(refChip, /useAnimationActivity\(\)/u, "PageReferenceChip/useNornRequest must pause polling when pane is inactive");

  const programFlow = read("components/dashboard/message-program-flow.tsx");
  assert.match(programFlow, /refetchUnlessHumanPush\(30_000\)/u, "MessageProgramFlowProvider must pause polling while human push is connected");
  assert.match(programFlow, /useAnimationActivity\(\)/u, "MessageProgramFlowProvider must pause polling when pane is inactive");

  const mentionChip = read("components/dashboard/mention-invocation-chip.tsx");
  assert.match(mentionChip, /useNow\(1_000,\s*working\)/u, "MentionInstanceCallChip must stop ticking once settled");

  const workIntent = read("components/dashboard/agent-work-intent.tsx");
  assert.match(workIntent, /sharedClocksByWindow/u, "useNow must coalesce active timers into one shared clock per intervalMs");
});

test("video uploads skip main-thread mobile transcoding, release video decoders on teardown, and avoid mobile backdrop-blur leaks", () => {
  const compression = read("components/dashboard/video-attachment-compression.ts");
  assert.match(compression, /shouldCompressVideoAttachment/u, "video compression must gate mobile/oversized clients");
  assert.match(compression, /await output\?\.cancel\(\)/u, "video compression must await output.cancel() to close WebCodecs encoders");

  const mediaPlayer = read("components/dashboard/media-player.tsx");
  assert.match(mediaPlayer, /releaseMediaElement\(/u, "MediaPlayer must release native media decoders on unmount/src swap");

  const nodeViews = read("components/dashboard/live-block-node-views.ts");
  assert.match(nodeViews, /releaseMediaElement\(this\.mediaEl\)/u, "LiveBlockImageNodeView must release video decoders on reset/destroy");

  const rowFrames = read("components/dashboard/row-frames.ts");
  assert.doesNotMatch(
    rowFrames,
    /\bbackdrop-blur-(?!none)/u,
    "message meta pills must not allocate backdrop-blur compositor layers on desktop or mobile",
  );
});

test("mobile GPU/thermal boundaries stay off Android SVG lens, 24px mobile blur override, universal inert restyle, and hidden mobile details rail", () => {
  const globals = read("app/globals.css");
  assert.doesNotMatch(globals, /blur\(24px\)/u, "globals.css must not reintroduce mobile 24px backdrop-filter blur override");

  const materials = read("app/themes/materials.css");
  assert.doesNotMatch(materials, /\.xmatrix-app\.xmatrix-app\.xmatrix-app\s*\*/u, "materials.css must not apply a mobile universal * rule");

  const lens = read("components/ui/liquid-glass-lens.tsx");
  assert.match(lens, /Android\|Mobile/u, "LiquidGlassLens must disable Canvas-PNG + SVG feDisplacementMap refraction on mobile/Android");

  const shellView = read("components/dashboard/workspace-shell-view.tsx");
  assert.doesNotMatch(shellView, /\[&\[inert\]_\*\]/u, "mobile dock panes must not apply universal [inert] * restyle selectors");
  assert.match(shellView, /\(canDockDesktopDetails \|\| mobileChannelDetailsOpen\)/u, "ChannelDetails must stay gated by canDockDesktopDetails on mobile viewports");
  assert.doesNotMatch(shellView, /<LiquidGlassFilter/u, "WorkspaceShellView must not mount a duplicate <LiquidGlassFilter /> (already in site-document.tsx)");
  assert.doesNotMatch(read("components/dashboard/workspace-channel-sidebar.tsx"), /<LiquidGlassFilter/u, "StartupShell must not mount a duplicate <LiquidGlassFilter />");
});

test("iOS WKWebView thermal boundaries eliminate backdrop blur, idle 120Hz animations, redundant HTTP polls, and native 30Hz UITabBar animations", () => {
  const globals = read("app/globals.css");
  assert.doesNotMatch(globals, /blur\(18px\)/u, "globals.css must not keep legacy 18px backdrop-filter blur rules");
  assert.doesNotMatch(globals, /blur\(8px\)/u, "globals.css must not force 8px backdrop-filter blur on mobile sidebar");

  const materials = read("app/themes/materials.css");
  const mobileShell = String.raw`html:is\(\[data-desktop-platform="ios"\], \[data-desktop-platform="android"\], \[data-mobile-power\]\)`;
  assert.match(materials, new RegExp(`${mobileShell}\\s*\\{[\\s\\S]*--app-liquid-backdrop-filter:\\s*none;`, "u"), "materials.css must zero glass blur tokens on iOS and Android shells");
  assert.match(materials, new RegExp(`${mobileShell}\\s+\\.xmatrix-app\\.xmatrix-app\\.xmatrix-app\\.xmatrix-app\\.xmatrix-app-shell\\s+:is\\([\\s\\S]*backdrop-filter:\\s*none\\s*!important;`, "u"), "materials.css must override backdrop-filter to none on mobile shells");
  assert.match(materials, new RegExp(`${mobileShell}\\s+\\.xmatrix-app\\s+:is\\([\\s\\S]*\\.app-live-doing[\\s\\S]*animation:\\s*none\\s*!important;`, "u"), "materials.css must disable passive infinite 120Hz animations on mobile shells");
  assert.match(materials, /--app-mobile-glass-off:\s*none;/u, "portaled popovers and dialogs must read the mobile glass-off token");

  assert.match(read("components/dashboard/channel-history-read.ts"), /resolveIosThermalPolicy\([\s\S]*wsPushLive:\s*relaySocketLive\(\)/u, "channel-history-read must skip 30s HTTP fallback polls when WS push is connected");
  assert.match(read("components/dashboard/composer-hints.ts"), /resolveIosThermalPolicy\(/u, "composer-hints must disable 4s hint rotation timers on iOS and inactive panes");
  assert.match(read("components/dashboard/agent-work-intent.tsx"), /resolveIosThermalPolicy\(/u, "useNow must enforce the Z3-proved iOS clock floor");
  assert.match(read("components/dashboard/channel-frame-stream.ts"), /streamCoalesceMs/u, "channel-frame-stream must coalesce burst notifications per thermal policy");
  assert.doesNotMatch(read("components/dashboard/bring-agents-in.tsx"), /useNow\(1_000\);/u, "BringAgentsIn must gate its 1s timer on active setup intent");

  assert.match(read("components/dashboard/workspace-shell-view.tsx"), /statusLive:\s*statusLive\s*&&\s*allowNativeStatusPulse/u, "WorkspaceShellView must suppress native UITabBar 30Hz status pulse animation on iOS via Z3-proved thermal policy");
});

test("iOS thermal/bandwidth boundaries eliminate hidden-pane HTTP storms, unviewed connector prefetches, 120Hz stream flushes, and redundant radio pings", () => {
  const humanRelay = read("components/dashboard/human-relay.ts");
  assert.match(humanRelay, /refetchType:\s*onFleetView\s*\?\s*"active"\s*:\s*"none"/u, "registration_quota must not trigger active HTTP refetches outside Fleet views");
  assert.match(humanRelay, /refetchType:\s*onPagesView\s*\?\s*"active"\s*:\s*"none"/u, "page-tree-agents invalidation must not trigger active HTTP refetches outside Pages view");
  assert.match(humanRelay, /selected\s*&&\s*tokenRef\.current\s*&&\s*hasMissingPrivateConnectorResults/u, "channel_message_received must only prefetch private connector results for the selected channel");

  const pageTree = read("components/pages/page-tree-panel.tsx");
  assert.match(pageTree, /usePageAgents\(spaceId,\s*token,\s*\{\s*live:\s*paneActive,\s*enabled:\s*paneActive\s*\}\)/u, "PageTreePanel must gate usePageAgents on paneActive");

  const fleetView = read("components/dashboard/fleet-view.tsx");
  assert.match(fleetView, /useInstalledHarnesses\(spaceId,\s*token,\s*currentUserId,\s*paneActive\)/u, "FleetView must gate useInstalledHarnesses on paneActive");
  assert.match(fleetView, /useAgentRegistrationCatalog\(spaceId\s*\?\?\s*"",\s*token\s*\?\?\s*"",\s*ready\s*&&\s*paneActive/u, "FleetView must gate useAgentRegistrationCatalog on paneActive");

  const instanceLive = read("components/dashboard/instance-live-store.ts");
  assert.match(instanceLive, /streamCoalesceMs\s*>\s*16/u, "scheduleAnimationFlush must coalesce iOS streaming flushes instead of waking 120Hz rAF");

  const channelLive = read("components/dashboard/use-channel-live.ts");
  assert.match(channelLive, /xmatrix:native-suspend/u, "useChannelLiveWatch must pause channel live watch on xmatrix:native-suspend");

  const hubDigest = fs.readFileSync(path.join(webSrc, "../../../packages/hub/src/runtime-transport/human-presence-digest.ts"), "utf8");
  assert.match(hubDigest, /discard\(socket:\s*WebSocket\)/u, "Hub presence digest must discard pending unfocused timers when mobile focuses a channel");

  const hubPort = fs.readFileSync(path.join(webSrc, "../../../packages/hub/src/runtime-transport/human-port.ts"), "utf8");
  assert.match(hubPort, /iosHubMobileFanoutPolicy\(/u, "Hub must enforce the Z3-proved iosHubMobileFanoutPolicy for mobile sockets");
  assert.match(hubPort, /if \(!fanout\.deliverUnfocusedPresence\) continue;/u, "Hub must drop unfocused presence/activity for focused mobile sockets");
  assert.match(hubPort, /if \(!fanout\.deliverMessageUpdate\) continue;/u, "Hub must drop unfocused edit-only Markdown bodies for mobile sockets");

  assert.match(humanRelay, /patchRegistrationCatalogQuota\(/u, "human-relay must patch agent-registration-catalog in place from WS registration_quota frames (0 HTTP GET)");
});

test("zero-seesaw loading & mobile thermal guardrails: edge fast-paths, conditional WS focus, IDB revision short-circuit, and tiered warmup", () => {
  const worker = fs.readFileSync(path.join(webSrc, "../worker.mjs"), "utf8");
  const workerRuntime = fs.readFileSync(path.join(webSrc, "../worker-runtime.mjs"), "utf8");
  assert.match(worker, /createNativeWebWorker\(/u, "worker.mjs must delegate to createNativeWebWorker");
  assert.match(workerRuntime, /tryProxyEdgeHubRequest\(/u, "worker-runtime.mjs must run direct /_hub/api/* passthrough before fallbackHandler");
  assert.match(workerRuntime, /tryServeFastNativeSession\(/u, "worker-runtime.mjs must answer unexpired native-session cookies at the edge with 0 Hub RTT");

  const warmup = read("components/dashboard/use-channel-history-warmup.ts");
  assert.match(warmup, /resolveChannelWarmupBudget\(/u, "useChannelHistoryWarmup must apply the thermal-aware tiered warmup budget");
  assert.doesNotMatch(warmup, /prefetchChannelPrivateConnectorResults/u, "useChannelHistoryWarmup must not fan out per-channel private connector POSTs for unviewed channels");

  const shellState = read("components/dashboard/use-workspace-shell-state.ts");
  assert.match(shellState, /leavingFocusedChannel\s*&&\s*relayPushConnectedRef\.current\s*&&\s*isMobilePowerClient\(\)/u, "leavingFocusedChannel reconcileInstances must stay scoped to Hub-mobile sockets (0 redundant desktop POST /channels/resolve)");

  const pageTree = read("components/pages/page-tree-panel.tsx");
  assert.match(pageTree, /readCachedPageDocument\(userId,\s*spaceId,\s*pageId,\s*knownHeadRevision\)/u, "pageDocumentQuery must short-circuit IDB hits matching knownHeadRevision with 0 HTTP requests");
  assert.match(pageTree, /isUnderThermalPressure\(\)/u, "PageTreePanel background prefetch must pause under iOS thermal pressure / Low Power Mode");

  const pageCache = read("lib/pages/page-presentation-cache.ts");
  assert.doesNotMatch(pageCache, /finally\s*\{\s*store\.close\(\)/u, "page-presentation-cache must reuse a singleton per-user IDB store instead of opening/closing per read");

  const focusSend = read("components/dashboard/send-human-channel-focus.ts");
  assert.match(focusSend, /resolveCachedFocusHistoryWatermark\(/u, "sendHumanChannelFocus must attach knownContentRevision/knownHeadSequence when a verified window is cached");
  const humanRelay = read("components/dashboard/human-relay.ts");
  assert.match(humanRelay, /message\.unchanged === true && historyBook\.has\(message\.channelId\)/u, "human-relay must apply unchanged/delta channel_history frames without re-rendering untouched windows");
});
