import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { Hono } from "hono";
import {
  crossSpaceGrantDecide, crossSpaceGrantEffectiveStatus,
  pagePublishGateStatus, tombstoneMutationGate,
} from "@xmatrix/core-mbt";
import { ControlError, CrossSpaceReadError, MessageAuthorityError, SpaceSecretError } from "@xmatrix/db";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { AgentRunDelegationError } from "../src/agent-run-channel-delegation.ts";
import { GitHubFileError } from "../src/app-connectors.ts";
import {
  AUTHORITY_PROBE_INITIAL_DELAY_MS, AUTHORITY_PROBE_MAX_DELAY_MS,
  awaitAuthorityProbeBackoff, probeAuthorityUntilTerminal, probeDelayMs,
} from "../src/authority-probe-backoff.ts";
import { ChannelCatalogTimeoutError } from "../src/channel-catalog-deadline.ts";
import { ServiceUnavailable } from "../src/error-contract.ts";
import { requestErrorResponse } from "../src/index-shared.ts";
import { RelayR2UploadPrivateApiError } from "../src/relay-r2-upload-private-api.ts";
import { authorityFailure } from "../src/run-principal.ts";
import { runtimeOperationFailure } from "../src/runtime-transport/runtime-operation-failure.ts";

async function answer(respond) {
  const app = new Hono();
  app.get("/", (c) => respond(c));
  const res = await app.request("/");
  return { status: res.status, headers: res.headers, body: await res.json() };
}

test("ControlError / ServiceUnavailable HTTP & socket mapping and static single-error-shape guardrails", async () => {
  const moving = new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
  assert.deepEqual((await answer((c) => authorityFailure(c, moving))).body, { error: "Space placement is unavailable", code: "space_placement_unavailable", retryable: true });
  assert.equal((await answer((c) => requestErrorResponse(c, new ControlError("space_placement_unavailable", 503, "Moving", true)))).body.retryable, true);
  assert.equal((await answer((c) => authorityFailure(c, new MessageAuthorityError("forbidden", 403, "No")))).body.retryable, false);

  for (const [error, status, code, retryable] of [
    [new SpaceSecretError("secret_not_found", 404), 404, "secret_not_found", false],
    [new CrossSpaceReadError("cross_space_read_grant_required", 403, "Ask"), 403, "cross_space_read_grant_required", false],
    [new AgentRunDelegationError("agent_run_channel_unavailable", 503), 503, "agent_run_channel_unavailable", true],
    [new GitHubFileError("github_file_not_found", 404), 404, "github_file_not_found", false],
    [new RelayR2UploadPrivateApiError("invalid_request", 400, "Bad"), 400, "invalid_request", false],
  ]) {
    const out = await answer((c) => requestErrorResponse(c, error));
    assert.deepEqual([out.status, out.body.code, out.body.retryable], [status, code, retryable], code);
  }

  for (const [error, code, retryAfter] of [
    [new AgentLaunchHandoverUnavailable(500), "agent_launch_handover_unavailable", "1"],
    [new ServiceUnavailable("page_session_unavailable", "Page session is unavailable"), "page_session_unavailable", "1"],
    [new ChannelCatalogTimeoutError("projection"), "channel_catalog_timeout", "2"],
  ]) {
    const out = await answer((c) => requestErrorResponse(c, error));
    assert.deepEqual([out.status, out.headers.get("retry-after"), out.headers.get("cache-control"), out.body.code, out.body.retryable, runtimeOperationFailure(error).retryable], [503, retryAfter, "private, no-store", code, true, true], code);
  }

  // Static guardrails: no duplicate code+status Error classes & no hand-written Retry-After / retryable 503.
  const relayed = new Set(["BetterAuthRequestError"]);
  const errOffenders = [];
  for (const root of ["src", "../db/src"]) {
    const dir = new URL(`../${root}/`, import.meta.url);
    for (const entry of readdirSync(dir, { recursive: true })) {
      if (!String(entry).endsWith(".ts")) continue;
      const src = readFileSync(join(dir.pathname, String(entry)), "utf8");
      for (const m of src.matchAll(/class (\w+) extends Error \{(\}|[\s\S]*?\n\})/gu)) {
        if (m[1] === "ControlError" || relayed.has(m[1])) continue;
        const has = (f) => new RegExp(`readonly ${f}\\b|this\\.${f} =`, "u").test(m[2]);
        if (has("code") && has("status")) errOffenders.push(`${entry}: ${m[1]}`);
      }
    }
  }
  assert.deepEqual(errOffenders, []);

  const retryOwners = new Set(["error-contract.ts", "request-rate-limit.ts", "private-response.ts", "postgres-message-authority.ts", "app-connectors.ts", "connectors/http.ts"]);
  const retryOffenders = [];
  const srcDir = new URL("../src/", import.meta.url);
  for (const entry of readdirSync(srcDir, { recursive: true })) {
    if (!String(entry).endsWith(".ts") || retryOwners.has(String(entry))) continue;
    const src = readFileSync(join(srcDir.pathname, String(entry)), "utf8");
    if (/["']retry-after["']/iu.test(src) || /retryable: true \}, 503/u.test(src)) retryOffenders.push(String(entry));
  }
  assert.deepEqual(retryOffenders, []);
});

test("authority mutation, tombstone, cross-Space grant, and page publish formal Z3 contracts", () => {
  for (const isOriginalAuthor of [false, true]) {
    for (const isStreaming of [false, true]) {
      for (const isCollaborativelyEditable of [false, true]) {
        for (const actorIsUser of [false, true]) {
          for (const revisionsFlagEnabled of [false, true]) {
            const gate = tombstoneMutationGate({ isOriginalAuthor, isStreaming, isCollaborativelyEditable, actorIsUser, revisionsFlagEnabled });
            assert.equal(gate.recordBlockRevision, revisionsFlagEnabled || !isOriginalAuthor);
            const expected = isOriginalAuthor ? "allow_coedit_or_admin" : isStreaming ? "reject_streaming" : isCollaborativelyEditable ? "allow_coedit_or_admin" : actorIsUser ? "allow_author_escalated" : "reject_not_editable";
            assert.equal(gate.verdict, expected);
          }
        }
      }
    }
  }

  const statuses = ["pending", "approved", "denied", "revoked", "expired"];
  for (const status of statuses) {
    for (const isExpired of [false, true]) {
      assert.equal(crossSpaceGrantEffectiveStatus(status, isExpired), (status === "pending" || status === "approved") && isExpired ? "expired" : status);
    }
    for (const action of ["approve", "deny", "revoke"]) {
      for (const currentScope of ["channel", "space"]) {
        for (const requestedScope of [undefined, "channel", "space"]) {
          const res = crossSpaceGrantDecide({ currentStatus: status, action, requestedScope, currentScope });
          if (action === "revoke") {
            assert.deepEqual([res.outcome, res.nextStatus], status === "revoked" ? ["idempotent", "revoked"] : status === "approved" ? ["apply", "revoked"] : ["reject_not_active", status]);
          } else if (action === "deny") {
            assert.deepEqual([res.outcome, res.nextStatus], status === "denied" ? ["idempotent", "denied"] : status === "pending" ? ["apply", "denied"] : ["reject_not_pending", status]);
          } else {
            const sameScope = !requestedScope || requestedScope === currentScope;
            const want = status === "approved" && sameScope ? ["idempotent", "approved"] : status !== "pending" ? ["reject_not_pending", status] : requestedScope === "space" && currentScope === "channel" ? ["reject_scope_widening", "pending"] : ["apply", "approved"];
            assert.deepEqual([res.outcome, res.nextStatus], want);
          }
        }
      }
    }
  }
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: true, pageExists: true, requestedPublish: true, openToEveryMember: true }), 200);
  assert.equal(pagePublishGateStatus({ isAdminOrOwner: false, pageExists: true, requestedPublish: true, openToEveryMember: true }), 403);
});

test("authority probe backoff bounds delays, never overshoots or probes past deadline, and propagates probe errors", async () => {
  const DEADLINE = 20_000;
  const mkClock = (ms = 1_000) => { const s = { ms, slept: [] }; return { s, now: () => s.ms, sleep: (d) => { s.slept.push(d); s.ms += d; return Promise.resolve(); } }; };

  assert.deepEqual([AUTHORITY_PROBE_INITIAL_DELAY_MS, AUTHORITY_PROBE_MAX_DELAY_MS, probeDelayMs(1, DEADLINE), probeDelayMs(2, DEADLINE), probeDelayMs(3, DEADLINE), probeDelayMs(4, DEADLINE), probeDelayMs(40, DEADLINE), probeDelayMs(1, 0), probeDelayMs(9, -1), probeDelayMs(5, 50)], [100, 500, 100, 200, 400, 500, 500, 0, 0, 50]);
  assert.throws(() => probeDelayMs(0, DEADLINE), TypeError);

  // Sleep-first wait reaches deadline exactly with growing intervals.
  const c1 = mkClock();
  const d1 = c1.s.ms + DEADLINE;
  for (let a = 1; await awaitAuthorityProbeBackoff(a, d1, c1.now, c1.sleep); a += 1) { /* loop */ }
  assert.deepEqual([c1.s.ms, c1.s.slept.slice(0, 5)], [d1, [100, 200, 400, 500, 500]]);

  // Probe-first wait: first probe before sleep, no probe at/past deadline, early exit, expired skip, error propagation.
  const c2 = mkClock();
  const probed2 = [];
  const r2 = await probeAuthorityUntilTerminal({ deadlineAtMs: c2.s.ms + DEADLINE, probe: async () => { probed2.push(c2.s.ms); return probed2.length === 2 ? "done" : undefined; }, now: c2.now, sleep: c2.sleep });
  assert.deepEqual([r2, probed2], ["done", [1_000, 1_100]]);

  const c3 = mkClock();
  const d3 = c3.s.ms + DEADLINE;
  const probed3 = [];
  assert.equal(await probeAuthorityUntilTerminal({ deadlineAtMs: d3, probe: async () => { probed3.push(c3.s.ms); }, now: c3.now, sleep: c3.sleep }), undefined);
  assert.ok(probed3.every((at) => at < d3) && c3.s.ms === d3);

  const c4 = mkClock();
  assert.equal(await probeAuthorityUntilTerminal({ deadlineAtMs: c4.s.ms, probe: async () => "x", now: c4.now, sleep: c4.sleep }), undefined);
  assert.deepEqual(c4.s.slept, []);
  let errProbes = 0;
  await assert.rejects(probeAuthorityUntilTerminal({ deadlineAtMs: c4.s.ms + DEADLINE, probe: async () => { errProbes += 1; throw new Error("boom"); }, now: c4.now, sleep: c4.sleep }), /boom/u);
  assert.equal(errProbes, 1);
});
