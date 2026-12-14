require("./typescript-require.cjs").installTypeScriptRequire();
const assert = require("node:assert/strict");
const test = require("node:test");
const { agentFailureEvidence } = require("@xmatrix/protocol");
const { isUpstreamTurnProblem, stalledTurnNoticeInfoOf, turnFailureEvidenceOf, turnFailuresContinuedByLaterSpeech, turnProblem } = require("./turn-failure.ts");

/* The details failed turns reported in the last two weeks, read the way the Hub records them. */
const problem = (detail) => turnProblem(agentFailureEvidence(detail));

test("a failed turn's cause comes from the evidence the Hub recorded, not its prose", () => {
  assert.equal(problem("exceeded retry limit, last status: 429 Too Many Requests | codexErrorInfo=responseTooManyFailedAttempts | httpStatusCode=429"), "rate_limited");
  assert.equal(problem("unexpected status 403 Forbidden: Unknown error, url: https://chatgpt.com/backend-api/codex/responses"), "provider_refused");
  assert.equal(problem("The Claude process exited before responding. exit code: 1"), "process_exited");
  assert.equal(problem("request timed out after 120s"), "unreachable");
  assert.equal(isUpstreamTurnProblem(agentFailureEvidence("request timed out after 120s")), true);
  assert.equal(problem("Google Antigravity ACP turn timed out after 1800s without agent events"), "turn_stalled");
  assert.equal(problem("Google Antigravity ACP turn timed out after 2700s without agent events while waiting on a stalled background command or tool (restarting session; code=acp_background_command_stalled)"), "turn_stalled");
  assert.equal(isUpstreamTurnProblem(agentFailureEvidence("Google Antigravity ACP turn timed out after 1800s without agent events")), false);
  assert.equal(problem("error_during_execution: [ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use"), "no_status");
  assert.equal(problem("API Error: 500"), "unknown");
  // A number in prose is not an HTTP status, so the turn stays in the no-status bucket.
  assert.equal(problem("wrote 429 lines before stopping"), "no_status");
});

test("a later message from the same agent settles its turn-failure notice", () => {
  const evidence = { xmatrixTurnFailure: true, xmatrixFailureEvidence: { version: 1, ...agentFailureEvidence("error_during_execution") } };
  const failure = { id: "fail", author: "claude:1", senderKind: "agent", senderInstanceId: "inst-1", provenance: "system_fact", metadata: evidence };
  const speech = { id: "next", author: "claude:1", senderKind: "agent", senderInstanceId: "inst-1", body: "continued" };
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([failure, speech])], ["fail"]);
  assert.equal(turnFailuresContinuedByLaterSpeech([failure, { ...speech, senderKind: "user", author: "Daniel" }]).size, 0);
  assert.equal(turnFailuresContinuedByLaterSpeech([failure, { ...speech, provenance: "system_fact" }]).size, 0);
  assert.equal(turnFailuresContinuedByLaterSpeech([failure, { ...speech, senderInstanceId: "inst-2", author: "claude:1" }]).size, 0);
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([
    { ...failure, senderInstanceId: undefined },
    { ...speech, senderInstanceId: undefined },
  ])], ["fail"]);
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([
    failure,
    { id: "fail-2", author: "claude:1", senderKind: "agent", senderInstanceId: "inst-1", provenance: "system_fact", metadata: evidence },
    speech,
  ])], ["fail", "fail-2"]);
  assert.equal(turnFailuresContinuedByLaterSpeech([speech, failure]).size, 0);
  assert.equal(turnFailuresContinuedByLaterSpeech([failure, { ...speech, recalledAt: "2026-10-26T22:30:00.000Z" }]).size, 0);
});

test("only a turn-failure notice with well-formed evidence is read as one", () => {
  const evidence = agentFailureEvidence("unexpected status 429");
  assert.deepEqual(turnFailureEvidenceOf({ xmatrixTurnFailure: true, xmatrixFailureEvidence: { version: 1, ...evidence } }), evidence);
  assert.equal(turnFailureEvidenceOf({ xmatrixFailureEvidence: evidence }), null);
  assert.equal(turnFailureEvidenceOf({ xmatrixTurnFailure: true }), null);
  assert.equal(turnFailureEvidenceOf({ xmatrixTurnFailure: true, xmatrixFailureEvidence: { ...evidence, category: "guess" } }), null);
});

test("quota presentation uses only the Hub classification, ahead of any HTTP rate limit", () => {
  const metadata = (usageLimit) => ({ xmatrixTurnFailure: true,
    xmatrixFailureEvidence: { ...agentFailureEvidence("unexpected status 429"), usageLimit } });
  assert.equal(turnProblem(turnFailureEvidenceOf(metadata({}))), "usage_limited");
  for (const malformed of [true, "usage_limited", []]) {
    assert.equal(turnProblem(turnFailureEvidenceOf(metadata(malformed))), "rate_limited");
  }
  assert.deepEqual(turnFailureEvidenceOf(metadata({ resetsAt: "not a date" })).usageLimit, {});
});

test("stalled-turn notices parse structured metadata and are cleared by later speech from the same instance", () => {
  assert.deepEqual(stalledTurnNoticeInfoOf({
    source: "turn_stalled",
    instanceId: "ch-1:3",
    address: "@antigravity:3",
    stalledMinutes: 19,
    stalledTurns: 3,
  }), {
    instanceId: "ch-1:3",
    address: "@antigravity:3",
    stalledMinutes: 19,
    stalledTurns: 3,
  });
  assert.equal(stalledTurnNoticeInfoOf({ source: "other" }), null);

  const stalled = {
    id: "stalled-1",
    author: "xMatrix",
    senderKind: "user",
    provenance: "system_fact",
    metadata: { source: "turn_stalled", instanceId: "ch-1:3", address: "@antigravity:3", stalledMinutes: 6, stalledTurns: 1 },
  };
  const sameAgentSpeech = { id: "reply-1", author: "antigravity:3", senderKind: "agent", senderInstanceId: "ch-1:3" };
  const otherAgentSpeech = { id: "reply-2", author: "codex:1", senderKind: "agent", senderInstanceId: "ch-1:1" };
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([stalled, sameAgentSpeech])], ["stalled-1"]);
  assert.equal(turnFailuresContinuedByLaterSpeech([stalled, otherAgentSpeech]).size, 0);
  assert.equal(turnFailuresContinuedByLaterSpeech([sameAgentSpeech, stalled]).size, 0);
});

test("recovery retires only the legacy action that names this exact failed turn", () => {
  const failure = { id: "row", messageId: "fact", senderKind: "agent", senderInstanceId: "agent",
    metadata: { xmatrixTurnFailure: true, xmatrixFailureEvidence: agentFailureEvidence("timed out") } };
  const offer = { id: "action", metadata: { xmatrixSystemNotice: true, xmatrixProvenance: "system_fact",
    kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: "a".repeat(64), sourceMessageId: "fact" } };
  const other = { id: "independent", metadata: { ...offer.metadata, sourceMessageId: "another" } };
  const reply = { id: "answer", senderKind: "agent", senderInstanceId: "agent" };
  assert.deepEqual([...turnFailuresContinuedByLaterSpeech([failure, offer, other, reply])], ["row", "action"]);
});
