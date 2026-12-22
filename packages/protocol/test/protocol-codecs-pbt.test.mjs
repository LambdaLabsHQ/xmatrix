import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { forAll, forAllAsync, WEIRD_VALUES } from "./pbt.mjs";
import * as codec from "../dist/codec.js";
import * as cbor from "../dist/relay-v2/canonical-clone-cbor.js";
import { canonicalJsonStringify, isCanonicalJsonRecord } from "../dist/relay-v2/canonical-json.js";
import { legacyCanonicalJson } from "../dist/legacy-canonical-json.js";
import * as msgAttach from "../dist/relay-v2/message-attachment.js";
import * as hubTransport from "../dist/hub-transport.js";
import * as human from "../dist/connections/human.js";
import * as errContract from "../dist/error-report-contract.js";
import * as P from "../dist/index.js";

const toHex = (bytes) => Buffer.from(bytes).toString("hex");
const fromHex = (hex) => Uint8Array.from(hex.match(/.{2}/gu)?.map((b) => Number.parseInt(b, 16)) ?? []);

test("codec.ts combinator kit properties (seeded PBT)", () => {
  forAll(101, 120, (r) => ({
    a: r.id("val"),
    b: r.int(0, 10_000),
    c: r.bool(),
    d: r.pick(["x", "y", "z"]),
    e: r.chance(0.5, () => r.iso()),
    f: r.chance(0.5, () => r.array(0, 4, () => r.id("item"))),
    g: r.chance(0.5, () => null, r.chance(0.5, () => r.id("opt"))),
  }), (sample) => {
    const dec = (v) => codec.decodeRecord(v, {
      a: codec.trimmedStr(64),
      b: codec.nonNegInt,
      c: codec.bool,
      d: codec.oneOf(["x", "y", "z"]),
      e: codec.opt(codec.isoTimestamp),
      f: codec.opt(codec.arr(codec.str(64), { max: 10 })),
      g: codec.opt(codec.str(64), { nullish: true }),
    }, { exact: true });
    const out = dec(sample);
    assert.ok(out);
    assert.equal(out.a, sample.a);
    assert.equal(out.b, sample.b);
    assert.equal(out.c, sample.c);
    assert.equal(out.d, sample.d);
    assert.equal(out.e, sample.e);
    assert.deepEqual(out.f, sample.f);
    assert.equal(out.g, sample.g ?? undefined);
    assert.equal(dec({ ...sample, extraKey: 1 }), undefined);
    assert.equal(codec.decodeRecord({ ...sample, extraKey: 1 }, { a: codec.str() }, { allowExtraKeys: ["b", "c", "d", "e", "f", "g", "extraKey"] })?.a, sample.a);
  });

  for (const weird of WEIRD_VALUES) {
    assert.equal(codec.decodeRecord(weird, { a: codec.str() }), undefined);
    if (typeof weird !== "string" || !weird.trim()) assert.equal(codec.trimmedStr()(weird), undefined);
  }
  assert.equal(codec.posInt(0), undefined);
  assert.equal(codec.posInt(1), 1);
  assert.equal(codec.anyStr(10)(""), "");
  assert.equal(codec.nullableId()(null), null);
  assert.equal(codec.nullableId()("  x  "), "x");
  assert.equal(codec.lit("ok")("ok"), "ok");
  assert.equal(codec.lit("ok")("no"), undefined);
  assert.deepEqual(codec.filterArr(codec.posInt)([1, -1, "a", 2]), [1, 2]);
  assert.equal(codec.hasOnlyKeys({ a: 1 }, ["a", "b"]), true);
});

test("canonical-clone-cbor-v1 golden vectors + seeded roundtrip PBT + malformed rejection", async () => {
  const fixture = JSON.parse(await readFile(new URL("./fixtures/canonical-clone-cbor-v1-golden.json", import.meta.url), "utf8"));
  assert.equal(fixture.encoding, cbor.CANONICAL_CLONE_CBOR_V1_ENCODING);
  assert.deepEqual(fixture.applicationTags, cbor.CANONICAL_CLONE_CBOR_V1_APPLICATION_TAGS);
  const hi = String.fromCharCode(0xd800);
  const lo = String.fromCharCode(0xdfff);
  const sparse = [];
  sparse.length = 3; sparse[1] = undefined; sparse[2] = null;
  const plainObj = { [hi]: "lone", a: 1 };
  const nullObj = Object.assign(Object.create(null), { [lo]: "tail", a: 1 });
  const backing = Uint8Array.from([0, 1, 2, 3, 4, 5]).buffer;
  const presence = cbor.canonicalCloneFieldPresence([[7, 2], [1, 0], [4, 1]]);
  const logical = cbor.canonicalCloneLogicalRecord([[9, { z: undefined, a: null }], [2, presence], [1, `id${hi}`]]);
  const golden = new Map([
    ["null", null], ["false", false], ["true", true], ["undefined", undefined],
    ["negative-zero", -0], ["nan", Number.NaN], ["positive-infinity", Number.POSITIVE_INFINITY],
    ["bigint-negative", -258n], ["date-valid", new Date(-1)], ["date-invalid", new Date(Number.NaN)],
    ["array-buffer", Uint8Array.from([0, 255, 16]).buffer], ["uint16-view", new Uint16Array(backing, 2, 2)],
    ["sparse-array", sparse], ["plain-object", plainObj], ["null-object", nullObj],
    ["clone-string", `A\0${hi}`], ["field-presence", presence], ["logical-record", logical],
  ]);
  for (const v of fixture.vectors) {
    const val = golden.get(v.name);
    const enc = cbor.encodeCanonicalCloneCborV1(val);
    assert.equal(toHex(enc), v.hex, v.name);
    assert.equal(await cbor.digestCanonicalCloneCborV1(val), v.digest, v.name);
    assert.equal(await cbor.digestCanonicalCloneCborV1Bytes(enc), v.digest, v.name);
    assert.equal(toHex(cbor.encodeCanonicalCloneCborV1(cbor.decodeCanonicalCloneCborV1(enc))), v.hex, v.name);
  }

  await forAllAsync(102, 80, (r) => {
    const kind = r.int(0, 7);
    if (kind === 0) return r.json(2);
    if (kind === 1) return BigInt(r.int(-1_000_000, 1_000_000)) * 1_000_000_000_000n;
    if (kind === 2) return new Date(r.int(-86_400_000, 1_800_000_000_000));
    if (kind === 3) return Uint8Array.from(r.array(0, 16, () => r.int(0, 255))).buffer;
    if (kind === 4) return new Int32Array(r.array(0, 8, () => r.int(-1000, 1000)));
    if (kind === 5) return new DataView(Uint8Array.from(r.array(4, 12, () => r.int(0, 255))).buffer, 1, 2);
    if (kind === 6) return cbor.canonicalCloneFieldPresence([[r.int(0, 10), r.pick([0, 1, 2])], [r.int(11, 20), r.pick([0, 1, 2])]]);
    const fp = cbor.canonicalCloneFieldPresence([[1, 2]]);
    return cbor.canonicalCloneLogicalRecord([[0, fp], [2, r.json(1)], [5, undefined]]);
  }, async (val) => {
    const bytes = cbor.encodeCanonicalCloneCborV1(val);
    const dec = cbor.decodeCanonicalCloneCborV1(bytes);
    const reenc = cbor.encodeCanonicalCloneCborV1(dec);
    assert.equal(toHex(reenc), toHex(bytes));
    assert.equal(await cbor.digestCanonicalCloneCborV1Bytes(bytes), await cbor.digestCanonicalCloneCborV1(dec));
  });

  const shared = { x: 1 };
  assert.throws(() => cbor.encodeCanonicalCloneCborV1([shared, shared]), (e) => e.code === "shared-identity");
  assert.throws(() => cbor.encodeCanonicalCloneCborV1(() => {}), (e) => e.code === "unsupported-type");
  assert.throws(() => cbor.encodeCanonicalCloneCborV1(Symbol("s")), (e) => e.code === "unsupported-type");
  assert.throws(() => cbor.encodeCanonicalCloneCborV1(new Map()), (e) => e.code === "unsupported-object");
  assert.throws(() => cbor.canonicalCloneFieldPresence([[1, 0], [1, 1]]), (e) => e.code === "invalid-field-presence");
  assert.throws(() => cbor.canonicalCloneLogicalRecord([[1, "a"]]), (e) => e.code === "invalid-logical-record");
  for (const badHex of ["", "00", "f7", "ff", "f6f6", "d9ea6140", "d9ea604100", "d9ea6b4100", "d9ea624700000000000000", "d9ea63820140", "d9ea638200420001"]) {
    assert.throws(() => cbor.decodeCanonicalCloneCborV1(fromHex(badHex)), (e) => e.code === "malformed-cbor");
  }
});

test("canonical-json & legacy-canonical-json key-order invariance (seeded PBT)", () => {
  forAll(103, 100, (r) => {
    const keys = [...new Set(r.array(1, 6, () => r.str(1, 8)))];
    const objA = {}, objB = {};
    for (const k of keys) objA[k] = r.json(1);
    for (const k of [...keys].reverse()) objB[k] = objA[k];
    return [objA, objB];
  }, ([a, b]) => {
    assert.equal(isCanonicalJsonRecord(a), true);
    assert.equal(canonicalJsonStringify(a), canonicalJsonStringify(b));
    assert.equal(legacyCanonicalJson(a), legacyCanonicalJson(b));
    assert.deepEqual(JSON.parse(canonicalJsonStringify(a)), a);
  });
});

test("hub-transport route table, matching, edge proxy, and CORS methods", () => {
  assert.equal(hubTransport.webProxyHubPath("/api/xmatrix/me"), "/api/auth/me");
  assert.equal(hubTransport.webProxyHubPath("/api/xmatrix/me?x=1"), "/api/auth/me?x=1");
  assert.equal(hubTransport.webProxyHubPath("/api/xmatrix/spaces/s1"), "/api/spaces/s1");
  assert.equal(hubTransport.webProxyHubPath("/api/secret-requests/status"), "/api/secret-requests/status");
  assert.equal(hubTransport.webProxyHubPath("https://evil.test/api/xmatrix/me"), undefined);

  assert.equal(hubTransport.matchesHubTransportSegment(":positive", "12"), true);
  assert.equal(hubTransport.matchesHubTransportSegment(":positive", "0"), false);
  assert.equal(hubTransport.matchesHubTransportSegment(":number", "0"), true);
  assert.equal(hubTransport.matchesHubTransportSegment(":number", "abc"), false);

  for (const [method, expectedTransport, template] of hubTransport.HUB_TRANSPORT_ROUTES) {
    const concrete = `/api/${template.split("/").map((seg) =>
      seg === ":positive" ? "7" : seg === ":number" ? "0" : seg.startsWith(":") ? "seg_1" : seg).join("/")}`;
    assert.equal(hubTransport.hubTransport(method, concrete), expectedTransport, `${method} ${concrete}`);
    assert.equal(hubTransport.isEdgeHubRouteAllowed(method, concrete), expectedTransport !== "direct");
    assert.ok(hubTransport.directHubMethods(concrete).includes(method));
  }
  assert.equal(hubTransport.hubTransport("GET", "/other/path"), undefined);
  assert.equal(hubTransport.hubTransport("DELETE", "/api/spaces/s1"), undefined);
});

test("authority-routes, human connection parsers, and relay-v2 message-attachment codecs", () => {
  assert.equal(P.normalizeHubUrl("wss://hub.example.test/ws/"), "https://hub.example.test");
  assert.equal(P.normalizeHubUrl("ws://localhost:8787/ws"), "http://localhost:8787");
  assert.equal(P.deriveHumanConnectionUrl("https://hub.example.test/"), "wss://hub.example.test/ws/humans");
  assert.equal(P.withRoute("https://hub.example.test", P.HUB_ROUTES.space("s/1")), "https://hub.example.test/api/spaces/s%2F1");
  assert.ok(P.HUB_ROUTES.github_app_install("s1", { mode: "manage", installationId: "i1" }).includes("installationId=i1"));
  assert.ok(P.WEB_PROXY_ROUTES.space_page_promote("s1", "p1", 3).endsWith("/revisions/3/promote"));
  for (const routes of [P.HUB_ROUTES, P.WEB_PROXY_ROUTES]) {
    for (const [k, v] of Object.entries(routes)) {
      const url = typeof v === "function" ? v("a", "b", "c", "d", "e") : v;
      assert.equal(typeof url, "string", k);
      assert.ok(url.startsWith("/"), `${k}: ${url}`);
    }
  }

  forAll(104, 50, (r) => {
    const status = r.pick(["pending", "approved", "denied", "revoked", "expired"]);
    const baseMs = 1_760_000_000_000 + r.int(0, 1_000_000);
    return {
      id: r.id("g"), ownerUserId: r.id("u"), viewerUserId: `v-${r.id("v")}`, agentId: r.id("a"),
      duration: r.pick(["permanent", "channel", "once"]),
      status,
      requestedAt: new Date(baseMs).toISOString(),
      ...(status !== "pending" && status !== "expired" ? { decidedAt: new Date(baseMs + 1000).toISOString() } : {}),
      version: r.int(1, 5),
    };
  }, (grant) => {
    const parsed = human.parseTraceAccessGrant(grant);
    assert.equal(parsed?.id, grant.id);
    const msgType = grant.status === "pending" ? "trace_access_requested" : "trace_access_updated";
    assert.equal(human.parseHumanTraceAccessServerMessage({ type: msgType, grant })?.grant.id, grant.id);
  });
  assert.equal(human.parseHumanChannelCatalogChangedMessage({ type: "space_channel_catalog_changed", spaceId: "s1", revision: 2 })?.revision, 2);
  assert.equal(human.parseHumanWorkspaceResourceChangedMessage({ type: "workspace_resource_changed", spaceId: "s1", resource: "page_comments", revision: 3 })?.resource, "page_comments");
  assert.equal(human.parseBrowserReadAnswer({ title: "T", href: "https://a.test", text: "hi" })?.title, "T");
  assert.equal(human.parseBrowserReadAnswer({ refusal: "denied" })?.refusal, "denied");
  for (const w of WEIRD_VALUES) {
    assert.equal(human.parseTraceAccessGrant(w), undefined);
    assert.equal(human.parseBrowserReadAnswer(w), null);
  }

  // relay-v2 message-attachment
  assert.equal(msgAttach.relayV2BlobPartCount(0), 1);
  assert.equal(msgAttach.relayV2BlobPartCount(msgAttach.RELAY_V2_BLOB_PART_BYTES + 1), 2);
  assert.equal(msgAttach.relayV2BlobPartBytes(msgAttach.RELAY_V2_BLOB_PART_BYTES), msgAttach.RELAY_V2_BLOB_FAST_PART_BYTES);
  assert.ok(msgAttach.relayV2BlobUploadPaths("intent-1", "scope-1").single.includes("intent-1"));
  const sha = "a".repeat(64);
  const validAuth = msgAttach.parseRelayV2MessageAttachmentAuthority({
    id: "att-1", name: "a.pdf", mimeType: "application/pdf", size: 123,
    contentHash: sha, objectKey: `objects/${sha}`, version: 1,
  });
  assert.equal(validAuth.attachment.id, "att-1");
  assert.throws(() => msgAttach.parseRelayV2MessageAttachmentAuthority({}), msgAttach.RelayV2MessageAttachmentProtocolError);
});

test("channel-activity, block-stream, blocks, working-presence, live-block-draft codecs (seeded PBT)", () => {
  const workAct = P.normalizeChannelActivity({
    kind: "work", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:05Z",
    steps: [{ tool: "bash", detail: "pnpm test", diff: "+ok", at: "2026-01-01T00:00:02Z" }],
    subjectBlockId: "b1",
  });
  assert.equal(workAct?.kind, "work");
  const workMeta = { xmatrixProvenance: P.CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: workAct };
  assert.equal(P.channelActivityOf(workMeta)?.kind, "work");
  assert.ok(P.channelActivityLine(workAct));
  assert.equal(P.isDocumentBlockRecord({ messageId: "m1", body: "hi", metadata: workMeta }), true);
  assert.equal(P.isNonDocumentRuntimeRecord({ messageId: "m2", body: "wake", metadata: { xmatrixCollaboratorGoalSync: true } }), true);
  assert.equal(P.isQuestionnaireAnswerMetadata({ [P.QUESTIONNAIRE_ANSWER_KIND]: { version: 1 } }), false);
  assert.ok(P.callerMessageMetadata({ note: "ok", xmatrixActivity: "stripped" }));

  forAll(105, 50, (r) => ({
    blockId: r.id("blk"),
    verb: r.pick(P.WORKING_PRESENCE_VERBS),
    object: r.chance(0.5, () => r.sentence(1, 3)),
    since: r.int(1, 2_000_000_000_000),
    charOffset: r.chance(0.5, () => r.int(0, 500)),
  }), (wp) => {
    const parsed = P.parseWorkingPresenceInput(wp);
    assert.equal(parsed?.verb, wp.verb);
    const full = P.parseWorkingPresenceRecord({ ...wp, actor: { kind: "agent", id: "inst-1", name: "codex" } });
    assert.equal(full?.actor.id, "inst-1");
  });
  for (const w of WEIRD_VALUES) {
    assert.equal(P.parseWorkingPresenceInput(w), undefined);
    assert.equal(P.parseWorkingPresenceRecord(w), undefined);
  }

  // block-stream
  forAll(106, 40, (r) => ({
    type: "block_stream_open", requestId: r.id("req"), channelId: r.id("ch"),
    blockId: r.id("blk"), mode: r.pick(["create", "replace", "append"]),
  }), (open) => {
    assert.equal(P.parseAgentBlockStreamOpen(open)?.type, "block_stream_open");
  });
  assert.equal(P.parseAgentBlockStreamDelta({ type: "block_stream_delta", channelId: "c1", blockId: "b1", seq: 1, append: "hi" })?.seq, 1);
  assert.equal(P.parseAgentBlockStreamClose({ type: "block_stream_close", requestId: "r1", channelId: "c1", blockId: "b1", finalBody: "done" })?.finalBody, "done");
  assert.equal(P.parseAgentBlockStreamAbort({ type: "block_stream_abort", channelId: "c1", blockId: "b1", reason: "cancelled" })?.type, "block_stream_abort");
  assert.equal(P.parseHumanChannelBlockStateMessage({ type: "channel_block_state", channelId: "c1", blockId: "b1", entityVersion: 1, liveRev: 1, status: "streaming", body: "hi" })?.status, "streaming");

  // live-block-draft
  const draftIn = P.parseLiveBlockDraftInput({ draftId: "d1", blockId: "b1", mode: "edit", body: "draft text", caretOffset: 5, active: true });
  assert.equal(draftIn?.blockId, "b1");
  const draftRec = P.parseLiveBlockDraftRecord({
    draftId: "d1", blockId: "b1", mode: "edit", body: "draft text", caretOffset: 5, active: true,
    createdAt: 1000, updatedAt: 1000, expiresAt: 2000,
    actor: { kind: "user", id: "u1", name: "Ada" },
  });
  assert.equal(draftRec?.blockId, "b1");
  assert.ok(P.liveBlockDraftKey("u1", "b1"));

  // blocks.ts
  const baseBlock = { containerId: "c1", containerKind: "channel", blockId: "b1", updatedAt: "2026-01-01T00:00:00Z" };
  assert.equal(P.parseUnifiedBlockDiffFrame({ ...baseBlock, type: "block_collapsed", collapsed: true, summary: "Done", entityVersion: 1 })?.blockId, "b1");
  assert.equal(P.parseUnifiedBlockDiffFrame({ ...baseBlock, type: "block_placement_changed", action: "moved", position: "0001" })?.action, "moved");
  assert.equal(P.parseUnifiedBlockDiffFrame({ ...baseBlock, type: "block_updated", homeContainerId: "c1", homeContainerKind: "channel", entityVersion: 2, readOnlyView: true, body: "hi" })?.entityVersion, 2);
  assert.equal(P.parseUnifiedBlockDiffFrame({ ...baseBlock, type: "block_conflict", entityVersion: 2, baseRevision: 1, hasConflict: true, conflictCount: 1 })?.hasConflict, true);
});

test("codex-voice, harness-management, harness-parameters, worktree, support-handoff, norn-request-card", () => {
  const uuid = "aaaaaaaa-1111-4111-a111-bbbbbbbbbbbb";
  // codex-voice
  const startReq = P.parseCodexVoiceRequest({ requestId: `voice:${uuid}`, sessionId: uuid, action: "start", sdpOffer: "v=0\r\n" });
  assert.equal(startReq.action, "start");
  assert.equal(P.parseCodexVoiceResult({ sessionId: uuid, action: "start", status: "ready", sdpAnswer: "v=0\r\n", voice: "ash" }, startReq).status, "ready");
  assert.equal(P.parseCodexVoiceResult({ sessionId: uuid, action: "start", status: "failed", error: "offline" }, startReq).status, "failed");
  assert.equal(P.parseCodexVoicePreference({ voice: "ash" }).voice, "ash");
  assert.equal(P.parseCodexVoicePreference({ voice: null }).voice, null);
  assert.throws(() => P.parseCodexVoiceRequest({}));

  // harness-management
  const hmReq = P.parseHarnessActionRequest({ requestId: `harness:${uuid}`, presetId: "codex", action: "install" });
  assert.equal(hmReq.action, "install");
  assert.equal(P.parseHarnessActionResult({ presetId: "codex", action: "install", status: "succeeded", version: "1.2.3" }, hmReq).status, "succeeded");
  const inv = P.parseHarnessInventory({
    schemaVersion: 1, capturedAt: "2026-01-01T00:00:00Z",
    items: [{ id: "codex", installed: true, probeStatus: "ok", version: "1.2.3", login: "signed_in" }],
  });
  assert.equal(inv?.items.length, 1);

  // harness-parameters
  const params = P.parseHarnessParameters([
    { id: "fast", label: "Fast", kind: "boolean", options: ["on", "off"], currentValue: "off" },
    { id: "tier", label: "Tier", kind: "enum", options: ["std", "pro"], choices: [{ value: "std", label: "Standard" }, { value: "pro", label: "Pro" }], currentValue: "std" },
  ]);
  assert.equal(P.harnessParameterKind(params[0]), "boolean");
  assert.equal(P.harnessParameterValue(params[0], "true"), "on");
  assert.equal(P.harnessParameterValueLabel(params[1], "pro"), "Pro");
  assert.deepEqual(P.parseHarnessParameterValues({ fast: "true", tier: "pro" }), { fast: "on", tier: "pro" });
  P.validateHarnessParameterValues(params, { fast: "on", tier: "pro" });
  assert.throws(() => P.validateHarnessParameterValues(params, { tier: "invalid" }));
  assert.ok(P.harnessParameterObservation(params, "2026-01-01T00:00:00Z", "m1", ["m1"], Date.parse("2026-01-01T01:00:00Z")));

  // worktree-management
  const wtList = P.parseWorktreeActionRequest({ requestId: `worktree:${uuid}`, action: "list" });
  assert.equal(P.parseWorktreeActionResult({
    action: "list", status: "succeeded",
    inventory: { capturedAt: "2026-01-01T00:00:00Z", foreignAutoReclaim: false, trees: [{ path: "/repo/wt", origin: "run-worktree", locked: false, missing: false, inUse: false }] },
  }, wtList).inventory?.trees.length, 1);
  const wtReclaim = P.parseWorktreeActionRequest({ requestId: `worktree:${uuid}`, action: "reclaim", paths: ["/repo/wt"] });
  assert.equal(P.parseWorktreeActionResult({ action: "reclaim", status: "succeeded", reclaimed: [{ path: "/repo/wt", snapshotted: true, sizeBytes: 100 }], kept: [] }, wtReclaim).reclaimed?.length, 1);
  assert.throws(() => P.parseWorktreeActionResult({ action: "reclaim", status: "succeeded", reclaimed: [{ path: "/evil", snapshotted: false }] }, wtReclaim));

  // support-handoff
  const shReq = P.parseSupportHandoffRequest({ line: "Help with bug", parts: ["messages", "logs"], logExcerpt: "line1\nline2", consent: true });
  assert.equal(shReq?.parts.length, 2);
  assert.ok(P.supportHandoffRequestProblem({ line: "x", parts: ["logs"], consent: true }));
  assert.ok(P.parseLogExcerptRequest({ requestId: `logs:${uuid}` }).requestId.startsWith("logs:"));
  assert.equal(P.parseLogExcerptResult({ status: "succeeded", excerpt: "ok\tlog" }).status, "succeeded");
  assert.equal(P.parseLogExcerptResult({ status: "failed", error: "nope" }).status, "failed");
  assert.ok(P.parseSupportDiagnosticEvent({ kind: "launch", state: "spawned", retryable: false, attempt: 1, createdAt: 1000 }));
  assert.ok(P.parseSupportDiagnosticEvent({ kind: "run", status: "running", createdAt: 1000 }));

  // norn-request-card
  const pres = P.normalizeNornCardPresentation({ header: "Env", selectionMode: "single", allowOther: true, richOptions: [{ label: "A", description: "Opt A" }, { label: "B" }] });
  assert.equal(P.parseNornCardPresentation(P.serializeNornCardPresentation(pres))?.header, "Env");
  assert.deepEqual(P.parseNornRequestOptionShorthand("A :: Opt A"), { value: "A", label: "A", description: "Opt A" });
  const card = P.parseNornRequestCardMetadata({
    nornRequest: {
      ref: "req-1", verb: "choose", text: "Pick one", holder: "@ada", holderUserId: "u1",
      options: ["A", "B"], header: "Env", other: true,
    },
  });
  assert.equal(card?.verb, "choose");
  assert.equal(P.parseNornRequestCardMetadata({}), null);
});

test("client-compatibility, channel-document-session, channel-block-yjs, instance-record, invocation-failure, diagnostic/error-report", () => {
  forAll(107, 40, (r) => [
    `${r.int(1, 9)}.${r.int(0, 20)}.${r.int(0, 20)}`,
    `${r.int(1, 9)}.${r.int(0, 20)}.${r.int(0, 20)}`,
  ], ([a, b]) => {
    const rev = P.compareClientVersions(b, a);
    assert.equal(typeof rev, "number");
    assert.equal(P.compareClientVersions(a, b), -(rev ?? 0));
    assert.equal(P.compareClientVersions(a, a), 0);
  });
  const okCompat = P.evaluateClientCompatibility({
    component: "cli", version: "99.0.0", protocolVersion: P.CLIENT_COMPATIBILITY_POLICY.protocolVersion,
  });
  assert.equal(okCompat.compatible, true);
  assert.equal(P.evaluateClientCompatibility({ component: "cli", version: "0.0.1", protocolVersion: P.CLIENT_COMPATIBILITY_POLICY.protocolVersion }).reason, "version_too_old");
  assert.equal(P.missingClientCompatibilityDecision().reason, "identity_missing");
  assert.ok(P.withClientCompatibilityQuery("wss://hub.test/ws", { component: "app", version: "99.0.0", protocolVersion: 1, platform: "web" }).includes("x-xmatrix-client-version=99.0.0"));

  assert.deepEqual(P.parseChannelDocumentYjsTicketRequest(undefined), {});
  assert.equal(P.parseChannelDocumentYjsTicketRequest({ document: P.CHANNEL_DOC_YJS_FRAGMENT, limit: 20, anchorBlockId: "a", focusBlockId: "b" })?.limit, 20);
  assert.equal(P.parseChannelDocumentYjsTicketRequest({ anchorBlockId: "a" }), undefined);
  assert.equal(P.parseChannelDocumentYjsFlushPayload({ reason: "submit", mode: "edit", blockId: "b1", opId: "op1", expectedContentRevision: 3, launch: true })?.opId, "op1");
  assert.equal(P.parseChannelDocumentYjsFlushPayload({ mode: "append", blockId: "b1" }), undefined);
  assert.ok(P.channelDocumentSessionSocketPath("ch1", "scope1").includes("scope=scope1"));
  assert.deepEqual(P.parseChannelBlockYjsFlushPayload({ reason: "pause", commandId: "c1", expectedEntityVersion: 2, recoveryOpIds: ["r1", "r1", "r2"] })?.recoveryOpIds, ["r1", "r2"]);
  assert.ok(P.channelBlockYjsSocketPath("ch1", "b1").includes("/blocks/b1/yjs"));

  const reg = { ownerUserId: "u1", machineId: "m1", harness: "codex" };
  const rec1 = P.parseInstanceRecord({
    id: "i1", channelId: "c1", channelInstanceId: "1", agentName: "codex", label: "codex",
    status: "online", connectedAt: "2026-01-01T00:00:00Z", lastSeenAt: "2026-01-01T00:00:00Z",
    registration: reg, revision: { version: 1, sequence: 1 },
    registrationPresentation: { key: { spaceId: "s1", ...reg }, version: 1, displayName: "Codex" },
  });
  const rec2 = P.parseInstanceRecord({ ...rec1, revision: { version: 1, sequence: 2 }, checkedOutRepositories: ["org/repo"] });
  assert.equal(P.mergeInstanceRecord(rec1, rec2).revision.sequence, 2);
  assert.equal(P.mergeInstanceRecord(rec2, rec1).revision.sequence, 2);
  const act1 = P.parseInstanceActivity({ instanceId: "i1", channelId: "c1", revision: { version: 1, sequence: 1 }, activity: "reading" });
  const act2 = P.parseInstanceActivity({ instanceId: "i1", channelId: "c1", revision: { version: 1, sequence: 3 }, activity: "writing" });
  assert.equal(P.mergeInstanceActivity(act1, act2).activity, "writing");

  for (const code of P.REGISTRATION_PREPARATION_REJECTION_CODES) {
    assert.ok(P.preparationFailureSummary(code));
  }
  assert.equal(errContract.scrubDiagnosticText('failed "secret" user@example.com https://a.test/x?k=1 /Users/alice/f token=abc123').includes("alice"), false);
  assert.equal(errContract.redactAppShellLocation("https://xmatrix.page/app/space-123/channels/chan-456"), "https://xmatrix.page/app/*/channels/*");
  const serverEv = errContract.serverErrorReport({
    event_id: "e1", message: 'bad "secret" user@test.com',
    exception: { values: [{ type: "Error", value: "boom token=xyz", stacktrace: { frames: [{ filename: "https://xmatrix.page/app/s1/a.js?q=1", function: "fn", lineno: 10, colno: 2 }] } }] },
    tags: { component: "hub", dropped: "no" },
    extra: { count: 2, ok: true, database_failure_1: JSON.stringify({ operation: "op", durationMs: 10 }) },
  });
  assert.ok(!serverEv.message.includes("secret"));
  assert.equal(errContract.clientErrorReport({ event_id: "e2" }, new Error("x")), null);
  const cliEv = errContract.clientErrorReport({ event_id: "e3", exception: { values: [{ type: "TypeError", value: "private text" }] } }, Object.assign(new TypeError("private"), { code: "rate_limited" }));
  assert.equal(cliEv?.exception?.values?.[0]?.value, "rate_limited");

  const vhId = "11111111-2222-4333-a444-555555555555";
  const vh = P.parseVoiceHandoff({ callId: "call-1", voiceBlockId: "vb-1", previousHandoffId: vhId, surface: { kind: "channel", id: "c1" } });
  assert.equal(P.voiceHandoffOf({ [P.VOICE_HANDOFF_KEY]: vh })?.callId, "call-1");
  assert.equal(P.parseVoiceAction({ kind: "end_call", callId: "call-1", handoffId: vhId })?.kind, "end_call");
  assert.equal(P.projectStreamingVoiceFinalBody("{").kind, "suppressed");
  assert.equal(P.projectStreamingVoiceFinalBody(JSON.stringify({ voiceAction: { kind: "end_call", callId: "c1", handoffId: vhId }, goodbye: "Bye!" })).kind, "goodbye");
  assert.equal(P.projectStreamingVoiceFinalBody("plain message").kind, "passthrough");

  const vbMeta = P.normalizeVoiceBlockMetadata({ callId: "c1", mode: "channel", segmentIndex: 2, startedAt: "2026-01-01T00:00:00Z" });
  const vbParsed = P.parseVoiceTranscriptBlock({ body: `${P.VOICE_TRANSCRIPT_HEADER}\n- **Ada**: Hello\n- **Voice**: Hi`, metadata: { [P.VOICE_BLOCK_METADATA_KEY]: vbMeta } });
  assert.equal(vbParsed?.turns.length, 2);
  assert.ok(P.deriveVoiceBlockSummary(vbParsed.turns, { segmentIndex: 2, durationMs: 65_000 }).includes("Part 2"));
  assert.equal(P.formatVoiceDuration(3_700_000), "1h 01m");
  assert.equal(P.decideVoiceBlockPlacement({ activeBlock: null, externalWriteSinceActiveBlock: false, nowMs: 1000 }).action, "create_new");
  assert.equal(P.decideVoiceBlockPlacement({ activeBlock: { messageId: "m1", segmentIndex: 1, lastTurnAt: 1000 }, externalWriteSinceActiveBlock: true, nowMs: 2000 }).action, "seal_and_create");

  assert.equal(P.adminOverviewRowLimit("999"), P.ADMIN_OVERVIEW_MAX_ROWS);
  assert.equal(P.adminOverviewActivityDays("bad"), P.ADMIN_OVERVIEW_DEFAULT_ACTIVITY_DAYS);
  assert.equal(P.adminHandleBackfillLimit(9999), P.ADMIN_HANDLE_BACKFILL_MAX_LIMIT);
  assert.equal(P.adminAuditLimit(50), 50);
  assert.ok(P.adminUserDetailHubRoute("u/1").includes("u%2F1"));
});

test("block-placement, channel-presence & codec, authority-foundation, norn-request-card, and invocation-failure (seeded PBT)", () => {
  // block-placement
  const p1 = P.defaultMessagePosition(1), p2 = P.defaultMessagePosition(2), p3 = P.defaultMessagePosition(3);
  const blocks = [
    { messageId: "m1", position: p1, sequence: 1 },
    { messageId: "m2", position: p2, sequence: 2, parentMessageId: "m1" },
    { messageId: "m3", position: p3, sequence: 3 },
  ];
  assert.equal(P.effectiveBlockPosition({ sequence: 5 }), P.defaultMessagePosition(5));
  assert.equal(P.effectiveBlockPosition({ position: "abc" }), "abc");
  assert.equal(P.effectiveBlockPosition({}), undefined);
  assert.ok(P.compareBlockOrder(blocks[0], blocks[2]) < 0);
  assert.ok(P.compareBlockOrder({ messageId: "a", sequence: 1 }, { messageId: "b", sequence: 2 }) < 0);
  assert.equal(P.compareBlockOrder({ messageId: "a" }, { messageId: "a" }), 0);

  forAll(108, 40, (r) => r.pick([
    { kind: "append" },
    { kind: "insert", mode: "after", targetId: r.pick(["m1", "m2", "m3"]) },
    { kind: "insert", mode: "under", targetId: r.pick(["m1", "m2", "m3"]) },
    { kind: "edit", blockId: "m1" },
  ]), (intent) => {
    const res = P.resolveBlockPlacementInMemory(blocks, intent);
    if (intent.kind === "edit") assert.equal(res, undefined);
    else assert.ok(res && (res.kind === "insert" || res.kind === "append"));
  });
  assert.equal(P.resolveVisualInsertAnchorId(blocks, { underBlockId: "m1" }), "m2");
  assert.equal(P.resolveVisualInsertAnchorId(blocks, { afterBlockId: "m1" }), "m2");
  assert.equal(P.resolveVisualInsertAnchorId(blocks, { afterBlockId: "m3" }), "m3");
  assert.equal(P.resolveVisualInsertAnchorId(blocks, {}), undefined);
  assert.equal(P.resolveReplyPlacementIntent({ editMessageId: "m1" }).kind, "edit");
  assert.equal(P.resolveReplyPlacementIntent({ coalescedTargetId: "m1" }).kind, "edit");
  assert.equal(P.resolveReplyPlacementIntent({ afterMessageId: "m1" }).kind, "insert");
  assert.equal(P.resolveReplyPlacementIntent({ underMessageId: "m1" }).kind, "insert");
  assert.equal(P.resolveReplyPlacementIntent({ defaultUnderMessageId: "m1" }).kind, "insert");
  assert.equal(P.resolveReplyPlacementIntent({}).kind, "append");

  // channel-presence & codec
  const emptyPres = P.emptyChannelPresence("c1");
  const instA = {
    id: P.presenceInstanceId("inst-a"), channelId: "c1", agentName: "codex", label: "Codex A", status: "online",
    connectedAt: "2026-01-01T00:00:00Z", lastSeenAt: "2026-01-01T00:00:00Z",
    registration: { ownerUserId: "u1", machineId: "m1", harness: "codex" },
    revision: { version: 1, sequence: 1 },
  };
  const withInst = P.reduceChannelPresence(emptyPres, { type: "upsert", source: "snapshot", instance: instA });
  assert.equal(P.channelPresenceInstances(withInst).length, 1);
  const updated = P.reduceChannelPresence(withInst, { type: "upsert", source: "event", instance: { ...instA, status: "busy", revision: { version: 1, sequence: 2 } } });
  assert.equal(P.channelPresenceInstances(updated)[0].status, "busy");
  const encoded = P.encodeChannelPresence(updated);
  const decoded = P.decodeChannelAgentPresence("c1", encoded);
  assert.equal(P.channelPresenceInstances(decoded).length, 1);
  const afterRemove = P.reduceChannelPresence(updated, { type: "remove", instanceId: instA.id });
  assert.equal(P.channelPresenceInstances(afterRemove).length, 0);
  const snap = {
    id: "c1", spaceId: "s1", name: "General", mode: "open",
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    memberPresence: encoded,
  };
  const live = P.decodeChannelSnapshot(snap);
  assert.equal(P.isLiveChannel(live), true);
  assert.equal(P.encodeChannelSnapshot(live).id, "c1");
  assert.equal(P.decodeChannelCatalogPage({ rows: [{ channel: snap }], hasMore: false }).rows.length, 1);
  assert.equal(P.decodeChannelCatalogResolve({ channels: [snap] }).channels[0]?.id, "c1");

  // channel-activity additional branches
  const prAct = P.normalizeChannelActivity({ kind: "pull_request", repository: "acme/app", number: 42, url: "https://github.com/acme/app/pull/42" });
  assert.equal(prAct.kind, "pull_request");
  assert.ok(P.channelActivityLine(prAct).includes("#42"));
  const inProg = P.normalizeChannelActivity({
    kind: "work", startedAt: "2026-01-01T00:00:00Z", endedAt: "2026-01-01T00:00:02Z", inProgress: true,
    steps: [
      { tool: "read", detail: "a.ts", at: "2026-01-01T00:00:01Z" },
      { tool: "edit", detail: "b.ts", diff: "+line", at: "2026-01-01T00:00:02Z" },
    ],
  });
  assert.ok(P.channelActivityLine(inProg).length > 0);
  assert.throws(() => P.normalizeChannelActivity({ kind: "plan" }));
  assert.throws(() => P.normalizeChannelActivity({ kind: "pull_request", url: "https://evil.test/x" }));
  assert.throws(() => P.normalizeChannelActivity({ kind: "work", startedAt: "bad", steps: [] }));
  assert.throws(() => P.normalizeChannelActivity({ kind: "unknown" }));
  assert.equal(P.classifyChannelRecordSurface({ messageId: "m1", body: "hi", metadata: { xmatrixSystemNotice: true, xmatrixTurnRetry: { state: "issued", version: 1 } } }), "agent_inbox_wake");
  assert.equal(P.classifyChannelRecordSurface({ messageId: "m1", body: "hi", metadata: { xmatrixSystemNotice: true, xmatrixSwitchContinuation: {} } }), "agent_inbox_wake");
  assert.equal(P.classifyChannelRecordSurface({ messageId: "m1", body: "hi", metadata: { xmatrixProvenance: "system_fact", xmatrixConnectorReceiptWake: {} } }), "agent_inbox_wake");
  assert.equal(P.classifyChannelRecordSurface({ messageId: "m1", body: "hi", metadata: { xmatrixProvenance: "system_fact", xmatrixDocumentCommentWake: {} } }), "agent_inbox_wake");
  assert.equal(P.classifyChannelRecordSurface({ messageId: "m1", body: "hi", metadata: { xmatrixQuiet: true, xmatrixSettingsReady: {} } }), "agent_inbox_wake");

  // authority-foundation
  assert.equal(P.agentAvatarUrlFromMetadata({ avatarUrl: "https://a.test/a.png" }), "https://a.test/a.png");
  assert.ok(P.agentAvatarUrlFromMetadata({ presetId: "codex" }));
  assert.equal(P.isAddressableAgentInstance({ status: "online" }), true);
  assert.equal(P.isAddressableAgentInstance({ status: "offline", rest: "sleeping" }), true);
  assert.equal(P.isAddressableAgentInstance({ status: "offline", rest: "wake_failed" }), false);
  assert.equal(P.isChannelResidentInstance({ status: "online", residence: "resident" }), true);
  assert.equal(P.isAgentTurnFailureLifecycle({ layer: "application", status: "failed", reason: "turn_failed" }), true);
  assert.equal(P.isAgentUsageLimitLifecycle({ layer: "application", status: "failed", reason: "usage_limited" }), true);
  assert.equal(P.isHarnessCredentialRefusalError("invalid api key"), true);
  assert.equal(P.isAccountBillingRefusalError("credit balance is too low"), true);
  assert.equal(P.isScopedBillingRefusalError("add a payment method to continue"), true);
  assert.ok(P.agentUsageLimitFromError("usage limit exceeded, resets at 2026-06-01T12:00:00Z"));
  assert.ok(P.boundAgentTurnFailureDetail("x".repeat(5000)).length < 5000);
  assert.ok(P.agentTurnFailureNoticeBody({ agentName: "codex", detail: "boom", reason: "turn_failed" }).includes("codex"));
  assert.ok(P.parseSecretRequestCard({ secretRef: "API_KEY", envName: "API_KEY", runId: "r1", channelId: "c1", reason: "Deploy" }));
  assert.ok(P.parseSecretAccessRequestCard({ secretRefs: ["API_KEY"], runId: "r1", channelId: "c1", reason: "Run" }));
  assert.equal(P.parseSecretRequestCard({}), null);
  assert.equal(P.parseSecretAccessRequestCard({}), null);

  // norn-request-card deep branches
  const qList = [
    { id: "env", header: "Environment", label: "Which env?", options: [{ value: "prod", label: "Prod" }, { value: "dev", label: "Dev" }], selectionMode: "single" },
    { id: "tags", header: "Tags", label: "Pick tags", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], selectionMode: "multiple", allowOther: true },
  ];
  const fullPres = P.normalizeNornCardPresentation({
    header: "Deploy", selectionMode: "multiple", allowOther: true,
    richOptions: [{ value: "x", label: "X", description: "Desc" }],
    questions: qList, suggestions: ["yes", "no"],
    harnessBridge: { tool: "AskUserQuestion", requestId: "r1" },
  });
  assert.ok(fullPres?.questions?.length === 2);
  assert.deepEqual(P.parseNornFormAnswers("", qList, { env: ["prod"], tags: ["a", "b"] }), { env: ["prod"], tags: ["a", "b"] });
  assert.ok(P.parseNornFormAnswers("Environment: Prod\nTags: A, B", qList).env?.length === 1);
  assert.ok(P.parseNornRequestResolution({ status: "answered", actorKind: "person", actorLabel: "Ada", text: "Prod", selectedValues: ["prod"], formAnswers: { env: ["prod"] } }));

  // codex-voice + harness-management + invocation-failure extra branches
  const uuid = "aaaaaaaa-1111-4111-a111-bbbbbbbbbbbb";
  for (const req of [
    { requestId: `voice:${uuid}`, sessionId: uuid, action: "append_context", role: "user", text: "Hello" },
    { requestId: `voice:${uuid}`, sessionId: uuid, action: "append_speech", text: "Hi" },
    { requestId: `voice:${uuid}`, sessionId: uuid, action: "poll_events", afterSeq: 0 },
    { requestId: `voice:${uuid}`, sessionId: uuid, action: "stop" },
    { requestId: `voice:${uuid}`, sessionId: uuid, action: "list_voices" },
  ]) {
    const parsed = P.parseCodexVoiceRequest(req);
    assert.equal(parsed.action, req.action);
  }
  assert.equal(P.parseCodexVoiceResult({
    sessionId: uuid, action: "poll_events", status: "events", nextSeq: 2,
    events: [{ seq: 1, kind: P.CODEX_VOICE_EVENT_KINDS[0], text: "Hi" }],
  }).events?.length, 1);
  assert.equal(P.parseCodexVoiceResult({
    sessionId: uuid, action: "list_voices", status: "voices", defaultVoice: "ash",
    voices: ["ash", "coral"],
  }).voices?.length, 2);

  for (const act of ["update", "uninstall", "auto_update_on", "auto_update_off", "refresh", "release"]) {
    const req = P.parseHarnessActionRequest({ requestId: `harness:${uuid}`, presetId: "codex", action: act });
    assert.equal(req.action, act);
    assert.equal(P.parseHarnessActionResult({ presetId: "codex", action: act, status: "failed", error: "err" }, req).status, "failed");
  }

  for (const detail of [
    "rate limit exceeded", "401 unauthorized", "ECONNREFUSED", "ENOSPC no space left on device",
    "model not found", "context_length_exceeded", "timed out after 30s", "unknown crash",
  ]) {
    const inv = P.classifyInvocationFailure?.(detail);
    if (inv) assert.ok(inv.code);
  }
});
