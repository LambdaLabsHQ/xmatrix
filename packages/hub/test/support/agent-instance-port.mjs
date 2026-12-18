// The Agent Instance socket port over stub message commands and a runtime that
// record every command they are sent.
import {
  PostgresAgentInstancePort,
} from "../../src/runtime-transport/postgres-agent-instance-port.ts";

/**
 * A port that records each command as `{ family, input, context }`
 * in `commands` and answers it with `respond`; history is inert.
 */
export function recordingAgentInstancePort({ respond = () => ({}), signals = { async publish() {} },
  pullRequestOpened, settleQuestionnaire, recordCommandResult, markResting, signedOutTurn, offerUsageLimitRetry, handoffUsageLimitedInstance, holdsNornRequest, recordSignedOutTurn, updateWorkActivity, updateSystemNotice, upsertEvaluationTrace, settleEvaluationTracesForInstance } = {}) {
  const commands = [];
  const port = new PostgresAgentInstancePort({
    atomicInstanceConnect: true,
    history: { async join() {}, async leave() {}, async replay() {}, async history() {} },
    messages: {
      async append(input, context) {
        commands.push({ family: "append-message", input, context });
        return respond("append-message", input);
      },
      async acknowledge(input) {
        commands.push({ family: "acknowledge-message", input, context: undefined });
        return respond("acknowledge-message", input);
      },
      ...(updateWorkActivity ? {
        async updateWorkActivity(input) {
          commands.push({ family: "update-work-activity", input, context: undefined });
          return updateWorkActivity(input);
        },
      } : {}),
      ...(updateSystemNotice ? {
        async updateSystemNotice(input) {
          commands.push({ family: "update-system-notice", input, context: undefined });
          return updateSystemNotice(input);
        },
      } : {}),
      ...(upsertEvaluationTrace ? {
        async upsertEvaluationTrace(input) {
          commands.push({ family: "upsert-evaluation-trace", input, context: undefined });
          return upsertEvaluationTrace(input);
        },
      } : {}),
      ...(settleEvaluationTracesForInstance ? {
        async settleEvaluationTracesForInstance(input) {
          commands.push({ family: "settle-evaluation-traces", input, context: undefined });
          return settleEvaluationTracesForInstance(input);
        },
      } : {}),
    },
    runtime: {
      async getRun() { throw new Error("unexpected Run read"); },
      async transition(input) {
        commands.push({ family: "domain", input });
        return respond("domain", input);
      },
      async holdUsageLimit(input) {
        commands.push({ family: "registration-usage-limit-hold", input });
        return respond("registration-usage-limit-hold", input);
      },
      ...(markResting ? { markResting } : {}),
    },
    signals,
    ...(pullRequestOpened ? { pullRequestOpened } : {}),
    ...(offerUsageLimitRetry ? { offerUsageLimitRetry: async (input) => {
      commands.push({ family: "offer-usage-limit-retry", input });
      return offerUsageLimitRetry(input);
    } } : {}),
    ...(handoffUsageLimitedInstance ? { handoffUsageLimitedInstance: async (input) => {
      commands.push({ family: "reconcile-usage-limit-handoff", input });
      return handoffUsageLimitedInstance(input);
    } } : {
      handoffUsageLimitedInstance: async (input) => {
        commands.push({ family: "reconcile-usage-limit-handoff", input });
        return respond("reconcile-usage-limit-handoff", input);
      },
    }),
    ...(holdsNornRequest ? { holdsNornRequest: async (session) => holdsNornRequest(session) } : {}),
    ...(signedOutTurn ? { signedOutTurn: async (session) => {
      commands.push({ family: "signed-out-turn", input: session.principal.runId });
      return signedOutTurn(session);
    } } : {}),
    ...(recordSignedOutTurn ? { recordSignedOutTurn: async (session) => {
      commands.push({ family: "signed-out-turn-recorded", input: session.principal.runId });
      return recordSignedOutTurn(session);
    } } : {}),
    ...(settleQuestionnaire ? { settleQuestionnaire: async (input) => {
      commands.push({ family: "settle-questionnaire", input });
      return settleQuestionnaire(input);
    } } : {}),
    recordCommandResult: async (input) => {
      commands.push({ family: "record-command-result", input });
      return recordCommandResult ? recordCommandResult(input) : respond("record-command-result", input);
    },
  });
  return { port, commands };
}

/** A writing Channel Instance session of a Run named codex:2, owned by "owner". */
export function channelInstanceSession() {
  return {
    principal: { ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "agent-1",
      agentName: "codex", runId: "run-1", executionKey: "execution-1" },
    run: { instanceId: "instance-1", channelId: "channel", channelInstanceId: "2" },
  };
}
