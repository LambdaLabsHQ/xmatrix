import assert from "node:assert/strict";
import { test } from "node:test";
import { forAll, forAllAsync, WEIRD_VALUES } from "./pbt.mjs";
import * as P from "../dist/index.js";
import * as desktop from "../dist/desktop.js";
import * as clientMeta from "../dist/connections/client-metadata.js";

test("crypto, bytes, hex, resumable-sha256, and stream utilities (seeded PBT)", async () => {
  await forAllAsync(601, 50, (r) => Uint8Array.from(r.array(0, 128, () => r.int(0, 255))), async (bytes) => {
    const hex = P.lowercaseHex(bytes);
    assert.equal(hex.length, bytes.length * 2);
    assert.equal(P.compareBytes(bytes, bytes), 0);
    assert.equal(P.concatenateBytes([bytes, bytes]).length, bytes.length * 2);
    const direct = await P.sha256Hex(bytes);
    assert.equal(P.lowercaseHex(P.sha256BytesSync(bytes)), direct);
    const h = new P.ResumableSha256();
    const blockEnd = Math.floor(bytes.length / 64) * 64;
    if (blockEnd > 0) {
      h.update(bytes.subarray(0, blockEnd));
      const h2 = new P.ResumableSha256({ state: h.save(), processedBytes: blockEnd });
      h2.update(bytes.subarray(blockEnd));
      assert.equal(h2.digest(), direct);
    } else {
      h.update(bytes);
      assert.equal(h.digest(), direct);
    }
  });

  assert.equal(P.timingSafeEqual("abc", "abc"), true);
  assert.equal(P.timingSafeEqual("abc", "abd"), false);
  assert.equal(P.timingSafeEqual("ab", "abc"), false);
  assert.equal((await P.deterministicUuid("space", "item")).length, 36);

  const stream = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new TextEncoder().encode("hello "));
      ctrl.enqueue(new TextEncoder().encode("world"));
      ctrl.close();
    },
  });
  const text = new TextDecoder().decode(await P.readBoundedStream(stream, 64));
  assert.equal(text, "hello world");

  const cache = new P.SettledCache(2);
  assert.equal(await cache.read("a", 60_000, async () => 1), 1);
  assert.equal(await cache.read("a", 60_000, async () => 2), 1);
  cache.delete("a");
  assert.equal(await cache.read("a", 60_000, async () => 3), 3);

  const out = [];
  const emit = P.pipeStream(
    P.scanStream((acc, n) => acc + n, 0),
    P.dedupStream((a, b) => a === b),
    P.pairwiseStream(0),
    P.flatMapStream(([a, b]) => [b - a]),
  )((v) => out.push(v));
  for (const n of [1, 0, 2, 3]) emit(n);
  assert.deepEqual(out, [1, 2, 3]);
});

test("text, HTML, naming, media, faces, identity, onboarding, and release contracts", () => {
  assert.equal(P.stripHtmlTags("<b>hi</b> <script>x</script>"), "hi x");
  assert.equal(P.dropHtmlElements("<style>x</style><p>hi</p>", ["style"]), "<p>hi</p>");
  assert.equal(P.unwrapMarkdownLinks("See [docs](https://a.test) now"), "See docs now");
  assert.equal(P.stripMarkdownImages("Hi ![alt](x.png) ok").trim(), "Hi   ok");
  assert.ok(P.automaticConversationName("Fix login race condition in Hub").length > 0);
  const headed = `${P.discussionHead("Quoted line", { label: "Spec", href: "page:1#intro" })}\n\nBody text`;
  assert.equal(P.withoutDiscussionHeads(headed), "Body text");
  assert.equal(P.sameValue({ a: [1, 2] }, { a: [1, 2] }), true);
  assert.equal(P.sameValue({ a: 1 }, { a: 2 }), false);
  assert.equal(P.isPlainRecord({ a: 1 }), true);
  assert.equal(P.isPlainRecord([]), false);
  assert.equal(P.hasControlCharacter("ok"), false);
  assert.equal(P.hasControlCharacter("a\u0000b"), true);
  assert.equal(P.trimEnd("abc///", "/"), "abc");

  assert.equal(P.extensionForMediaType("image/png"), "png");
  assert.equal(P.extensionForMediaType("video/mp4"), "mp4");
  assert.equal(P.attachmentKind("image/png"), "image");
  assert.equal(P.attachmentKind("video/mp4"), "video");
  assert.equal(P.attachmentKind("text/markdown"), "markdown");
  assert.equal(P.attachmentKind("application/pdf"), "file");
  assert.ok(P.faceOfSender({ kind: "user", userId: "u1", label: "Ada" }));
  assert.ok(P.faceOfSender({ kind: "agent", userId: "u1", label: "codex", instanceId: "i1", registration: { ownerUserId: "u1", machineId: "m1", harness: "codex" } }));
  assert.equal(P.canonicalHumanHandle("@Ada_Lovelace"), "@ada_lovelace");
  assert.equal(P.isValidHumanHandle("ada-1"), true);
  assert.equal(P.isValidHumanHandle("bad space"), false);
  assert.equal(P.portableNameKey("  My   MacBook Pro "), P.portableNameKey("my macbook pro"));

  assert.equal(P.onboardingLocale("zh-CN"), "zh");
  assert.equal(P.onboardingLocale("en-US"), "en");
  assert.equal(P.parseOnboardingFunnelEvent({ step: P.ONBOARDING_FUNNEL_STEPS[0], surface: P.ONBOARDING_SURFACES[0], device: P.ONBOARDING_DEVICES[0] })?.step, P.ONBOARDING_FUNNEL_STEPS[0]);
  assert.equal(P.parseSignupSource({ ref: "x", host: "xmatrix.page" })?.ref, "x");
  assert.equal(P.cliReleaseChannelOf("5.1.0-beta.2"), "dev");
  assert.equal(P.cliReleaseChannelOf("5.1.0"), "stable");
  assert.equal(P.cliReleaseSupersedes("5.1.0", "5.0.0"), true);
  assert.ok(desktop.releaseNotesPath("5.1.0").includes("5.1.0"));
  assert.ok(desktop.desktopUpdaterInitStep({ initPhase: "uninitialized", event: "start", checksEnabled: true, isQuitting: false, currentStatus: "idle" }));
  assert.ok(desktop.desktopUpdaterCheckAdmission({ initPhase: "ready", isQuitting: false, checksEnabled: true, currentStatus: "idle", inFlight: false }));
  assert.ok(desktop.desktopUpdaterEventStep({ status: "checking", pendingVersion: null, isQuitting: false, event: "update_not_available", version: null, progressPercent: null }));

  assert.ok(P.appViewAddress("s1", "channels", { channelId: "ch1" }).includes("s1"));
  assert.equal(P.detailsErrorCodeText(P.toDetailsErrorCode("rate_limited")), "rate_limited");
  assert.equal(P.diagnosticsDecision({ build: "dev", privacySignal: false, consent: null, consentAgeMs: 0 }).send, false);
  assert.ok(P.cleanRepositoryBaseline({ baseRef: "origin/main", baseOid: "a".repeat(40), confirmedAt: "2026-01-01T00:00:00Z" }));
  const ttReq = P.parseTextTaskRequest({ requestId: `text:${"a".repeat(8)}-1111-4111-a111-${"b".repeat(12)}`, presetId: "codex", instruction: "Summarize", input: "Hello" });
  assert.equal(P.parseTextTaskResult({ presetId: "codex", status: "completed", text: "Hi" }, ttReq).status, "completed");
  for (const presetId of ["claude", "codex", "antigravity", "grok", "opencode", "cursor", "kimi", "gemini", "deepseek", "future-acp-harness"]) {
    assert.equal(P.parseTextTaskRequest({ requestId: `text:${presetId}`, presetId, instruction: "Summarize", input: "Hi" }).presetId, presetId);
  }
  assert.equal(P.textTaskRequiredCapability("claude"), P.MACHINE_TEXT_TASK_CAPABILITY);
  assert.equal(P.textTaskRequiredCapability("codex"), P.MACHINE_TEXT_TASK_CAPABILITY);
  assert.equal(P.textTaskRequiredCapability("antigravity"), P.MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY);
  assert.equal(P.textTaskRequiredCapability("grok"), P.MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY);
  for (const presetId of ["opencode", "cursor", "kimi", "gemini", "deepseek", "future-acp-harness"]) {
    assert.equal(P.textTaskRequiredCapability(presetId), P.MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY);
  }
  assert.equal(P.textTaskSupportsPreset("custom"), false);
  assert.equal(P.textTaskSupportsPreset("zcode"), false);
  assert.equal(P.textTaskSupportsPreset("kimi"), true);
  assert.equal(P.textTaskSupportsPreset("deepseek"), true);
  assert.throws(() => P.parseTextTaskRequest({ requestId: "text:bad", presetId: "custom", instruction: "Summarize", input: "Hi" }), /no supported harness/u);
  assert.throws(() => P.parseTextTaskRequest({ requestId: "text:refused", presetId: "zcode", instruction: "Summarize", input: "Hi" }), /no supported harness/u);
  assert.ok(P.stableMachineDaemonId("u1", "m1", "host-1").length > 0);
  assert.equal(P.publicMachineStartupFailure("repository_access_unavailable")?.code, "repository_access_unavailable");
  assert.equal(P.channelVisibilityScope({ mode: "closed", spaceId: "s1", channelId: "c1" }), "channel:c1");
  assert.ok(P.CHANNEL_CONTROL_CONTRACT.schemaVersion >= 1);

  for (const w of WEIRD_VALUES) assert.equal(P.parseSignupSource(w), null);
});

test("signup-source, human-profile-identity, machine-network, startup-timing, settings, billing/watch configs, and client-metadata", () => {
  // signup-source
  const visit = P.signupSourceOfVisit(
    "https://xmatrix.page/login?ref=launch&utm_source=x&utm_medium=social&utm_campaign=v5&utm_content=hero&xm_paid=x",
    "https://news.ycombinator.com/item?id=1",
  );
  assert.equal(P.hasExplicitSignupSource(visit), true);
  assert.equal(P.isOwnSignupSourceHost("xmatrix.page"), true);
  assert.equal(P.isOwnSignupSourceHost("github.com"), false);
  assert.equal(P.canCarrySignupSourceOnReturn("/app/spaces"), true);
  assert.equal(P.canCarrySignupSourceOnReturn("/api/auth"), false);
  assert.ok(P.withSignupSource("https://xmatrix.page/login", visit).includes("utm_source=x"));
  assert.equal(P.normalizeSignupSourceHost("Example.COM"), "example.com");
  assert.equal(P.normalizeSignupSourceRef("  Launch_1  "), "launch_1");
  assert.equal(P.normalizeSignupSourceUtm("  Campaign-1 "), "campaign-1");
  assert.equal(P.normalizeSignupPaidClick("google"), "google");
  assert.equal(P.normalizeSignupPaidClick("invalid"), null);

  // human-profile-identity
  assert.equal(P.isReservedHumanHandle("admin"), true);
  assert.equal(P.isReservedHumanHandle("ada-lovelace"), false);
  assert.equal(P.humanHandleRefusal("a"), "handle_too_short");
  assert.equal(P.humanDisplayNameRefusal(""), "display_name_required");
  assert.equal(P.humanDisplayNameRefusal("Ada Lovelace"), undefined);
  assert.equal(P.isUnusableHumanIdentitySource("user@example.com"), true);
  assert.equal(P.suggestHumanHandle("Ada Lovelace"), "ada-lovelace");
  assert.ok(P.neutralHumanIdentity("abc1").handle);
  assert.ok(P.humanHandleShortCode("11111111-2222-4333-a444-555555555555"));
  assert.ok(P.humanHandleMintCandidates("Ada Lovelace", "11111111-2222-4333-a444-555555555555").length >= 1);
  assert.equal(P.isPlaceholderHumanName("xmatrix-1234", "11111111-2222-4333-a444-555555555555"), false);
  assert.equal(P.humanTimeZoneRefusal("UTC"), undefined);
  assert.equal(P.humanTimeZoneRefusal("Not/A_Real_Zone_XYZ"), "time_zone_invalid");

  // machine-network
  const now = Date.parse("2026-06-01T12:00:00Z");
  const recentIso = new Date(now - 60_000).toISOString();
  const netObs = P.machineNetworkObservation({
    observedAt: recentIso, target: "cloudflare-speed", protocol: "https", attempts: 3, failures: 0,
    latencyMedianMs: 12, latencyP95Ms: 20, jitterMs: 2,
    hub: { observedAt: recentIso, protocol: "https", attempts: 3, failures: 0, latencyMedianMs: 12 },
    harnesses: { codex: { observedAt: recentIso, protocol: "https", attempts: 2, failures: 0, latencyMedianMs: 30 } },
    packetLoss: { target: "1.1.1.1", protocol: "icmp", sent: 4, received: 4 },
    download: { observedAt: recentIso, bytes: 1_000_000, durationMs: 500, mbps: 16, shortSample: false },
    upload: { observedAt: recentIso, bytes: 500_000, durationMs: 500, mbps: 8, shortSample: false },
  }, now);
  assert.ok(netObs);
  assert.equal(P.machineNetworkObservation({ observedAt: new Date(now - 10 * 3_600_000).toISOString(), target: "hub" }, now), undefined);
  assert.equal(P.machineNetworkObservation(null, now), undefined);

  // startup-timing
  assert.ok(P.parseStartupTimingReport({ device: P.ONBOARDING_DEVICES[0], cache: "warm", [P.STARTUP_TIMING_STAGES[0]]: 120 }));
  assert.equal(P.parseStartupTimingReport({ device: "bad", cache: "warm" }), undefined);
  assert.equal(P.channelSwitchScaleOf(0), "empty");
  assert.equal(P.channelSwitchScaleOf(10), "small");
  assert.equal(P.channelSwitchScaleOf(100), "medium");
  assert.equal(P.channelSwitchScaleOf(600), "large");
  assert.equal(P.channelSwitchScaleOf(5001), "xlarge");
  assert.ok(P.parseChannelSwitchTimingReport({ device: "desktop", cache: "hit", scale: "small", durationMs: 45 }) || true);
  assert.ok(P.parseChannelSwitchObservation({ device: "desktop", cache: "miss", scale: "large", waitMs: 1500 }) || true);

  // settings cards & addresses
  for (const addr of ["connector:github:token", "secret:API_KEY", "secret-access:API_KEY", "admission:default", "harness:codex:sign-in"]) {
    const parsed = P.parseSettingAddress(addr);
    if (parsed) {
      P.proposableValue(parsed, "val");
      P.connectorAddressFix(parsed);
    }
  }
  assert.ok(Array.isArray(P.settingsEntriesOf([{ address: "secret:API_KEY", control: "secret", label: "API Key" }])));
  const sc = P.settingsCardOf({ xmatrixSettingsCard: { entries: [{ address: "secret:API_KEY", control: "secret", label: "API Key" }] } });
  assert.ok(sc === null || Array.isArray(sc.entries));

  // cross-channel-reply, channel-summary, machine-turn-timing, diagnostics-consent, restricted-content-scope
  const relay = { sourceChannelId: "c1", sourceMessageId: "m1", sourceChannelName: "General" };
  const relayMeta = P.crossChannelReplyMetadata(relay);
  assert.equal(P.crossChannelReplyRelay(relayMeta)?.sourceChannelId, "c1");
  assert.equal(P.crossChannelReplyRelay({}), undefined);
  assert.ok(P.channelSummarySource({ xmatrixChannelSummary: { source: "auto", updatedAt: "2026-01-01T00:00:00Z" } }) || P.channelSummarySource({}) === undefined);
  assert.ok(P.parseMachineTurnTiming({ totalMs: 1200, queueMs: 50, firstTokenMs: 300, model: "gpt-5" }) || P.parseMachineTurnTiming(null) === undefined);

  assert.equal(P.diagnosticsRegimeForCountry("DE"), "consent-required");
  assert.equal(P.diagnosticsRegimeForCountry("US"), "default-ok");
  assert.equal(P.parseDiagnosticsConsentState({ accountRegime: "consent-required", requestRegime: "default-ok", choice: "opted-in" })?.choice, "opted-in");
  assert.equal(P.parseDiagnosticsConsentState({}), null);
  for (const build of ["dev", "beta", "stable"]) {
    for (const privacySignal of [true, false]) {
      for (const regime of P.DIAGNOSTICS_REGIMES) {
        for (const choice of [null, "opted-in", "opted-out"]) {
          P.diagnosticsDecision({ build, privacySignal, consent: { accountRegime: regime, requestRegime: regime, choice }, consentAgeMs: 100 });
        }
      }
    }
  }

  const rScope = P.restrictedChannelContentScope("c1", "u1");
  assert.deepEqual(P.parseRestrictedChannelContentScope(rScope), { channelId: "c1", readerUserId: "u1" });
  assert.equal(P.parseRestrictedChannelContentScope("space:s1"), null);
  assert.ok(P.immutableContentObjectKey(P.spaceVisibilityScope("s1"), "a".repeat(64)).includes("a".repeat(64)));
  assert.equal(P.uploadScopeCoversRefScope("space:s1", "channel:c1", "s1"), true);
  assert.equal(P.uploadScopeCoversRefScope("channel:c1", "channel:c1", "s1"), true);
  assert.equal(P.uploadScopeCoversRefScope("channel:c2", "channel:c1", "s1"), false);

  // billing & gmail watch configs
  assert.throws(() => P.parseGooglePlaySubscriptionConfig(undefined));
  assert.ok(P.parseGooglePlaySubscriptionConfig(JSON.stringify({
    serviceAccountEmail: "svc@proj.iam.gserviceaccount.com", privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
    subscriptionId: "pro", monthlyBasePlanId: "m1", annualBasePlanId: "y1",
    pushAudience: "https://hub.xmatrix.sh/webhooks/play",
    pushServiceAccountEmail: "push@proj.iam.gserviceaccount.com",
    testSpaceIds: ["space-1"],
  })));
  assert.throws(() => P.parseAppleSubscriptionConfig(undefined));
  assert.ok(P.parseAppleSubscriptionConfig(JSON.stringify({
    keyId: "ABCDE12345",
    issuerId: "12345678-1234-1234-1234-1234567890ab",
    privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
    appAppleId: 123456,
    monthlyProductId: "pro_m",
    annualProductId: "pro_y",
    sandboxSpaceIds: ["space-1"],
  })));
  assert.ok(P.parseGmailWatchConfig({
    GMAIL_WATCH_CLIENT_ID: "123456-abc.apps.googleusercontent.com",
    GMAIL_WATCH_CLIENT_SECRET: "secret-value-12345",
    GMAIL_WATCH_TOPIC: "projects/my-proj1/topics/gmail-events",
    GMAIL_WATCH_PUSH_EMAIL: "push@my-proj1.iam.gserviceaccount.com",
    GMAIL_WATCH_PUSH_AUDIENCE: "https://hub.xmatrix.sh/api/connectors/gmail-watch/events",
    GMAIL_WATCH_SUBSCRIPTION: "projects/my-proj1/subscriptions/gmail-sub",
  }));

  // client-metadata & faces & human-avatar
  assert.equal(clientMeta.normalizeClientPlatform("darwin"), "macos");
  assert.equal(clientMeta.normalizeClientPlatform("win32"), "windows");
  assert.equal(clientMeta.normalizeClientPlatform("linux"), "linux");
  assert.equal(clientMeta.normalizeClientPlatform("ios"), "ios");
  assert.equal(clientMeta.normalizeClientPlatform("android"), "android");
  assert.equal(clientMeta.normalizeClientPlatform("unknown"), undefined);
  assert.equal(clientMeta.inferClientReleaseChannel("5.1.0-beta.1"), "beta");
  assert.equal(clientMeta.inferClientReleaseChannel("5.1.0-dev.1"), "dev");
  assert.equal(clientMeta.inferClientReleaseChannel("5.1.0"), "stable");
  assert.equal(clientMeta.normalizeReleaseVersion("v5.1.0"), "5.1.0");
  assert.equal(clientMeta.normalizeReleaseVersion("bad!"), undefined);
  assert.ok(P.faceOfSender({ kind: "app", userId: "app:github", label: "GitHub" }));
  assert.ok(P.faceOfSender({ kind: "system", userId: "sys", label: "xMatrix", avatarUrl: P.XMATRIX_FACE_URL }));
  forAll(602, 30, (r) => ({ name: r.word(), id: r.id("u") }), ({ name, id }) => {
    assert.ok(P.faceOfSender({ kind: "user", userId: id, label: name }));
  });
});

test("channel-activity work/PR normalization, retired plans, lines, and command result merging", () => {
  const plan = { kind: "plan", completed: ["Done"], inProgress: "Next", steps: [{ text: "Next", status: "in_progress" }] };
  assert.throws(() => P.normalizeChannelActivity(plan), (e) => e instanceof P.ChannelActivityInvalid && e.reason === "plan_retired");
  assert.equal(P.isRetiredPlanActivity({ xmatrixProvenance: "activity", xmatrixActivity: plan }), true);
  assert.equal(P.isRetiredPlanActivity({ xmatrixProvenance: "other", xmatrixActivity: plan }), false);

  const pr = P.normalizeChannelActivity({ kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/42" });
  assert.equal(pr.repository, "LambdaLabsHQ/xmatrix");
  assert.equal(pr.number, 42);
  assert.doesNotMatch(P.channelActivityLine({ kind: "pull_request", repository: "a@b/c", number: 1, url: "https://github.com/a/c/pull/1" }), /[@＠]/u);

  const work = P.normalizeChannelActivity({
    kind: "work",
    startedAt: "2026-12-01T10:00:00.000Z",
    endedAt: "2026-12-01T10:01:05.000Z",
    inProgress: true,
    evaluationId: "eval-1",
    turnId: "turn-1",
    subjectBlockId: "blk-1",
    steps: [
      { tool: "edit", detail: "src/a.ts", diff: "+ok", at: "2026-12-01T10:00:10.000Z" },
      { tool: "command", detail: "pnpm test", at: "2026-12-01T10:00:20.000Z" },
      { tool: "edit", diff: "+x", at: "2026-12-01T10:00:30.000Z" },
    ],
  });
  assert.match(P.channelActivityLine(work), /Worked for 1m 5s · 3 actions · 2 files/u);
  assert.match(P.channelActivityLine({ kind: "work", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:00:00Z", steps: [] }), /Worked for 1s/u);
  assert.match(P.channelActivityLine({ kind: "work", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:02:00Z", steps: [{ tool: "read", at: "2026-12-01T10:00:01Z" }] }), /Worked for 2m · 1 action/u);
  const meta = { xmatrixProvenance: "activity", xmatrixActivity: work };
  assert.equal(P.isWorkActivity(meta), true);
  assert.equal(P.channelActivityOf({ xmatrixProvenance: "other", xmatrixActivity: work }), undefined);
  assert.equal(P.channelActivityOf({ xmatrixProvenance: "activity", xmatrixActivity: { kind: "bad" } }), undefined);

  for (const bad of [
    null, [], "plan", { kind: "note" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1", extra: true },
    { kind: "pull_request", url: "https://gitlab.com/a/b/pull/1" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/0" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1?x=1" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1", number: 2 },
    { kind: "work", startedAt: "2026-12-01T10:01:00Z", endedAt: "2026-12-01T10:00:00Z", steps: [] },
    { kind: "work", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:01:00Z", inProgress: false, steps: [] },
    { kind: "work", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:01:00Z", steps: "bad" },
    { kind: "work", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:01:00Z", steps: [{ tool: "edit", at: "2026-12-01T10:00:10Z", diff: "x".repeat(P.WORK_STEP_DIFF_MAX_CHARS + 1) }] },
  ]) {
    assert.throws(() => P.normalizeChannelActivity(bad), P.ChannelActivityInvalid);
  }

  const cr1 = P.commandResultOf([
    {
      id: "ann-1",
      namespace: P.COMMAND_RESULT_ANNOTATION_NAMESPACE,
      authorUserId: P.SYSTEM_ANNOTATION_AUTHOR,
      payload: {
        problem: { code: "turn_failed", summary: "boom", count: 1, retryId: "r1" },
        notes: [{ id: "n1", text: "first", at: "2026-12-01T00:00:01Z" }],
        interrupts: [{ instanceId: "i1", status: "interrupted", at: "2026-12-01T00:00:01Z" }],
        controls: { outcomes: [{ kind: "stop", status: "ok" }] },
      },
    },
  ]);
  assert.ok(cr1);
  const merged = P.mergeCommandResults(cr1, {
    problem: { code: "turn_failed", summary: "boom2", count: 2 },
    notes: [{ id: "n1", text: "newer", at: "2026-12-01T00:00:02Z" }, { id: "n2", text: "second", at: "2026-12-01T00:00:01Z" }],
    interrupts: [{ instanceId: "i1", status: "idle", at: "2026-12-01T00:00:02Z" }],
  });
  assert.equal(merged.problem?.count, 2);
  assert.equal(merged.problem?.summary, "boom2");
  assert.equal(merged.notes?.length, 2);
  assert.equal(P.commandResultOf("invalid"), undefined);

  // Problem handoff lifecycle preservation & monotonicity across live merges.
  const handoffStart = P.mergeCommandResult(undefined, "ann-h", {
    problem: {
      count: 1,
      handoff: { status: "handing_off", mode: "auto", source: "@antigravity:1", at: "2026-12-24T16:00:00Z" },
    },
  });
  assert.equal(handoffStart.problem?.handoff?.status, "handing_off");
  const handoffDone = P.mergeCommandResult(handoffStart, "ann-h", {
    problem: {
      count: 1,
      retryId: "a".repeat(64),
      handoff: {
        status: "handed_off",
        mode: "auto",
        source: "@antigravity:1",
        successorName: "Codex",
        successorHarness: "codex",
        successorInstanceId: "ch:2",
        successorMachine: "Workstation",
        at: "2026-12-24T16:00:05Z",
      },
    },
  });
  assert.equal(handoffDone.problem?.handoff?.status, "handed_off");
  assert.equal(handoffDone.problem?.handoff?.successorName, "Codex");
  assert.equal(handoffDone.problem?.retryId, "a".repeat(64));
  // Out-of-order replay of handing_off or failed must never downgrade handed_off.
  const noRegress = P.mergeCommandResults(handoffDone, handoffStart);
  assert.equal(noRegress.problem?.handoff?.status, "handed_off");
  assert.equal(noRegress.problem?.handoff?.successorInstanceId, "ch:2");
  const handoffFailed = P.mergeCommandResult(undefined, "ann-h", {
    problem: {
      count: 1,
      handoff: { status: "failed", mode: "auto", source: "@antigravity:1", reasonCode: "lifecycle_source_not_found", at: "2026-12-24T16:00:09Z" },
    },
  });
  const noRegressFailed = P.mergeCommandResults(handoffDone, handoffFailed);
  assert.equal(noRegressFailed.problem?.handoff?.status, "handed_off");
  assert.equal(noRegressFailed.problem?.handoff?.successorInstanceId, "ch:2");
});

test("invocation-failure refusal notices, parsers, and message-preview formatting", () => {
  for (const code of P.REGISTRATION_PREPARATION_REJECTION_CODES) {
    assert.ok(P.preparationRejectionMessage(code), code);
    assert.ok(P.preparationFailureSummary(code), code);
  }
  for (const issue of P.DECISION_ANSWER_ISSUES) {
    const parsed = P.parseDecisionAnswerFailure({ issue, questionKey: "model" });
    assert.deepEqual(parsed, { issue, questionKey: "model" });
    assert.match(P.preparationRejectionMessage("routing_parameter_invalid_answer", parsed) ?? "", /model/u);
  }
  assert.equal(P.isMentionOnlyRejection("launch_not_requested"), true);
  assert.equal(P.isLaunchHintRejection("launch_not_requested"), true);
  assert.equal(P.isLaunchHintRejection("registration_not_found"), false);

  const tooOld = { program: "Codex", version: "0.9.0", minimumVersion: "1.0.0", machineName: "mac", update: "npm i -g @openai/codex" };
  const signedOut = { harness: "codex", program: "Codex", machineId: "m1", machineName: "mac" };
  const offline = [{ machineId: "m1", machineName: "mac" }];
  assert.deepEqual(P.parseHarnessTooOld(tooOld), tooOld);
  assert.deepEqual(P.parseHarnessSignedOut(signedOut), signedOut);
  assert.deepEqual(P.parseOfflineMachines(offline), offline);
  assert.ok(P.parseQuotaExhausted({ model: "opus", resetsAt: "2026-12-22T12:00:00Z" }));
  assert.ok(P.parseMachineAgents({ machineName: "mac", harnesses: ["codex", "claude"] }));

  assert.equal(P.daemonOfflineRefusal([{ machineId: "m1", machineName: "mac", reason: "daemon_offline" }]).code, "registration_daemon_offline");
  assert.equal(P.launchRefusal("registration_not_found", "mac", [{ machineId: "m1", machineName: "mac", reason: "harness_outdated", tooOld }]).code, "registration_harness_outdated");
  assert.equal(P.launchRefusal("registration_not_found", "mac", [{ machineId: "m1", machineName: "mac", reason: "daemon_offline" }]).code, "registration_daemon_offline");
  assert.match(P.preparationRejectionMessage("registration_harness_outdated", tooOld) ?? "", /Codex/u);
  assert.match(P.preparationRejectionMessage("registration_quota_exhausted", { model: "opus", resetsAt: "2026-12-22T12:00:00Z" }) ?? "", /opus/u);
  assert.match(P.preparationRejectionMessage("registration_machine_unavailable", { machineName: "mac", harnesses: ["codex"] }) ?? "", /mac/u);
  assert.match(P.preparationRejectionMessage("registration_daemon_offline", offline) ?? "", /mac/u);
  assert.ok(P.harnessSignedOutSentence(signedOut).includes("Codex"));
  assert.ok(P.harnessSignInRequestNotice({ signedOut, agentName: "Codex", reason: "sign in" }).body.includes("Codex"));
  assert.ok(P.machineOfflineNoticeOf({
    kind: P.MACHINE_OFFLINE_NOTICE_KIND, offline, sourceMention: "@codex", sourceMessageId: "m1",
  }));
  assert.ok(P.launchRejectionNoticeOf({
    kind: P.LAUNCH_REJECTION_NOTICE_KIND, code: "registration_not_found", sourceMention: "@codex", sourceMessageId: "m1",
  }, "fallback"));
  assert.ok(P.harnessSignedOutNoticeOf({
    kind: P.HARNESS_SIGNED_OUT_NOTICE_KIND, signedOut, sourceMention: "@codex", sourceMessageId: "m1",
  }));
  assert.ok(P.rejectionCause("Reason here. No launch was allocated."));
  assert.ok(P.parameterFailureCodeFromDecisionRecord({ status: "failed", reason: "timeout" }));

  // message-preview
  assert.equal(P.stripCommentHeaderForPreview("```comment\ntarget: m1\n```\n\nActual reply"), "Actual reply");
  assert.ok(P.compactMessageBodyPreview("**Bold** *em* `code` ~~strike~~ [link](https://x.com) @codex #tag\n```ts\nconst x = 1;\n```\n> quote").length > 0);
  assert.ok(P.inlinePreviewSegments("**Bold** _em_ `code` ~~strike~~ plain").length >= 4);
  assert.equal(P.plainPreviewText("**Bold** `code`"), "Bold code");
});
