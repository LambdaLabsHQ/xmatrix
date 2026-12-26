import { ControlError, PostgresSpaceSecretRepository, SECRET_USE_ADMISSION, SpaceSecretError, type RunSecretCaller } from "@xmatrix/db";
import { HUB_ROUTES, parseSecretAccessRequestCard, parseSecretRequestCard, parseSettingAddress } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { admit } from "./admission-policy";
import type { AgentRunPrincipal, AuthUser } from "./auth";
import { markCardAnswered } from "./channel-messages";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { hubRouter, PRIVATE_NO_STORE, readBoundedJsonObject, waitUntilOrAwait, type HubContext } from "./route-helpers";
import { deliverAgentInboxWakeOrResume } from "./agent-inbox";
import { secretAccessRequestAppend, secretCardProof, secretRequestAppend } from "./secret-request-card";
import { appendHubCard } from "./settings-card";
import { admissionSettingsDomain } from "./settings-domain-admission";
import { SettingWriteRefused } from "./settings-registry";
import type { Env } from "./types";

const CLI_WAITS_ON = ["is not saved", "not configured for this Agent"];
const HUMAN_SECRET_AUTH = {
  kind: "human" as const,
  forbidden: { error: "A person manages a Space's secrets", code: "human_required" },
};
const AGENT_SECRET_AUTH = {
  kind: "agent" as const,
  forbidden: { error: "An Agent Run reads its Space's secrets", code: "agent_run_required" },
};

export function admissionRefusal(secretRef: string, why: string): string {
  const reason = why.trim().slice(0, 500);
  const said = reason && !CLI_WAITS_ON.some((phrase) => reason.includes(phrase)) ? reason : "its adopted policy refuses this request";
  const subject = CLI_WAITS_ON.some((phrase) => secretRef.includes(phrase)) ? "this secret" : secretRef;
  return `This Space refuses ${subject}: ${said}`;
}

export async function admitSecretUse(
  secrets: PostgresSpaceSecretRepository,
  run: RunSecretCaller,
  secretRef: string,
): Promise<"readable" | "card"> {
  const { policy, work } = await secrets.runAdmission(run);
  if (!policy) return "card";
  const answer = admit(policy.sourceText, {
    what: SECRET_USE_ADMISSION, target: secretRef, place: run.channelId, owner: run.ownerUserId, ...(work ? { work } : {}),
  });
  if (answer.answer === "deny") {
    throw new SpaceSecretError("secret_request_refused", 403, admissionRefusal(secretRef, answer.reason));
  }
  if (answer.answer === "card") {
    if (!answer.why.startsWith("the policy answers AlsoAsk")) {
      console.warn("Admission policy decided nothing; the request gets its card", { spaceId: run.spaceId, why: answer.why.slice(0, 300) });
    }
    return "card";
  }
  const approved = await secrets.runAdmit(run, { secretRef, sourceSha256: policy.sourceSha256, ...(work ? { work } : {}) });
  return approved.readable ? "readable" : "card";
}

export function spaceSecretRepository(env: Env): PostgresSpaceSecretRepository {
  return new PostgresSpaceSecretRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-space-secrets", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
  }), env.XMATRIX_SECRET_CATALOG_KEY?.trim() ?? "");
}

function caller(run: AgentRunPrincipal): RunSecretCaller {
  return {
    runId: run.runId, ownerUserId: run.ownerUserId, spaceId: run.spaceId, channelId: run.channelId,
    instanceId: run.instanceId ?? "", executionKey: run.executionKey,
  };
}

async function body(c: HubContext): Promise<Record<string, unknown>> {
  const parsed = await readBoundedJsonObject(c.req.raw, 512 * 1024);
  if (parsed.ok) return parsed.body;
  if (parsed.reason === "too_large") throw new SpaceSecretError("invalid_request", 413, "Secret request is too large");
  throw new SpaceSecretError("invalid_request", 400, "Invalid secret request");
}

export async function secretAdmission(
  secrets: PostgresSpaceSecretRepository,
  run: RunSecretCaller,
  secretRef: string,
): Promise<"readable" | "card"> {
  try {
    return await admitSecretUse(secrets, run, secretRef);
  } catch (error) {
    const status = (error as { status?: unknown } | null)?.status;
    if (typeof status === "number" && status >= 400 && status < 500) throw error;
    console.warn("Admission policy could not be consulted; the request gets its card", {
      spaceId: run.spaceId, error: error instanceof Error ? error.message : String(error),
    });
    return "card";
  }
}

function finishSecretCard(c: HubContext, channelId: string, messageId: string, userId: string) {
  return waitUntilOrAwait(c, markCardAnswered(c.env, channelId, messageId, userId));
}

function change(input: Record<string, unknown>) {
  return {
    ...(typeof input.value === "string" && input.value.trim() ? { value: input.value } : {}),
    ...(input.envName === undefined ? {} : { envName: input.envName as string }),
    ...(input.description === undefined ? {} : { description: input.description as string | null }),
    ...(input.access === undefined ? {} : { access: input.access as "auto" | "ask" }),
  };
}

export function registerSecretRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });
  const repo = (c: HubContext) => spaceSecretRepository(c.env);
  const spaceSecrets = "/api/spaces/:spaceId/secrets";
  const admissionPolicy = "/api/spaces/:spaceId/admission-policy";
  const admissionReader = (c: HubContext, user: AuthUser) => ({ env: c.env, spaceId: c.req.param("spaceId")!, userId: user.id });

  r.get(spaceSecrets, { auth: HUMAN_SECRET_AUTH }, ({ c, user }) =>
    repo(c).list({ spaceId: c.req.param("spaceId"), userId: user.id }));
  r.put(spaceSecrets, { auth: HUMAN_SECRET_AUTH }, async ({ c, user }) => {
    const input = await body(c);
    return repo(c).put({ spaceId: c.req.param("spaceId"), userId: user.id, secretRef: String(input.secretRef ?? ""), ...change(input) });
  });
  r.delete(`${spaceSecrets}/:secretRef`, { auth: HUMAN_SECRET_AUTH }, ({ c, user }) =>
    repo(c).remove({ spaceId: c.req.param("spaceId"), userId: user.id, secretRef: c.req.param("secretRef") }));

  r.get(admissionPolicy, { auth: HUMAN_SECRET_AUTH }, async ({ c, user }) => {
    const reader = admissionReader(c, user);
    const adopted = await repo(c).admissionPolicy({ spaceId: reader.spaceId, userId: user.id });
    const address = parseSettingAddress(
      c.req.query("address") ?? (adopted.policy ? `admission:${adopted.policy.pageId}/${adopted.policy.libraryName}` : ""),
    );
    if (!address || address.domain !== "admission") return adopted;
    const described = await admissionSettingsDomain().describe(reader, [address]);
    return { ...adopted, ...(typeof described === "string" ? {} : { setting: described[0] }) };
  });
  r.put(admissionPolicy, { auth: HUMAN_SECRET_AUTH }, async ({ c, user }) => {
    const input = await body(c);
    const address = parseSettingAddress(input.address);
    if (!address || address.domain !== "admission" || typeof input.value !== "string") {
      throw new SettingWriteRefused("Name the library as admission:<page id>/<library>, with the text you read");
    }
    const reader = admissionReader(c, user);
    await admissionSettingsDomain().write!(reader, address, input.value);
    return repo(c).admissionPolicy({ spaceId: reader.spaceId, userId: user.id });
  });
  r.delete(admissionPolicy, { auth: HUMAN_SECRET_AUTH }, ({ c, user }) =>
    repo(c).withdrawAdmissionPolicy({ spaceId: c.req.param("spaceId"), userId: user.id }));

  r.post(HUB_ROUTES.secrets, { auth: AGENT_SECRET_AUTH }, async ({ c, run }) => {
    const input = await body(c);
    if (input.access === "ask" && input.value === undefined && input.envName === undefined && input.description === undefined) {
      return repo(c).runAsk(caller(run), String(input.secretRef ?? ""));
    }
    return repo(c).runCreate(caller(run), { secretRef: String(input.secretRef ?? ""), ...change(input) });
  });

  r.post(HUB_ROUTES.run_secrets, { auth: AGENT_SECRET_AUTH }, async ({ c, run }) => {
    const input = await body(c);
    return input.valuesOmitted === true ? repo(c).runList(caller(run)) : repo(c).runRead(caller(run), input.secretRefs);
  });

  r.post(HUB_ROUTES.secret_requests, { auth: AGENT_SECRET_AUTH }, async ({ c, user, run }) => {
    const input = await body(c);
    const secrets = repo(c);
    const runCaller = caller(run);
    const listed = (await secrets.runList(runCaller)).secrets;
    const post = async <T extends { messageId: string }>(append: T) => {
      const sequence = await appendHubCard(c.env, run.channelId, append).catch((error: unknown) => {
        if (error instanceof ControlError) {
          throw new SpaceSecretError("secret_request_failed", error.status, error.message, error.retryable);
        }
        throw error;
      });
      return { messageId: append.messageId, ...(sequence !== undefined ? { sequence } : {}) };
    };
    if (input.access === "auto") {
      const held = new Map(listed.map((secret) => [secret.secretRef, secret]));
      const asked = parseSecretAccessRequestCard({
        secretRefs: input.secretRefs, reason: input.reason, agentName: run.agentName, runId: run.runId, channelId: run.channelId,
      });
      if (!asked) throw new SpaceSecretError("invalid_request", 400, "Name the secrets to read without asking");
      const missing = asked.secretRefs.find((ref) => !held.has(ref));
      if (missing) throw new SpaceSecretError("secret_not_found", 404, `Secret ${missing} is not saved in this Space`);
      const secretRefs = asked.secretRefs.filter((ref) => held.get(ref)!.access !== "auto");
      if (!secretRefs.length) return { automatic: true, secretRefs: asked.secretRefs };
      const request = { ...asked, secretRefs };
      const posted = await post(await secretAccessRequestAppend(request, { id: run.ownerUserId, email: user.email }));
      return { automatic: false, request, ...posted };
    }
    const current = listed.find((secret) => secret.secretRef === input.secretRef);
    if (current?.readable || (current && await secretAdmission(secrets, runCaller, current.secretRef) === "readable")) {
      return { readable: true, secretRef: current.secretRef, envName: current.envName };
    }
    const card = parseSecretRequestCard({
      ...input, envName: current?.envName ?? input.envName, agentName: run.agentName, runId: run.runId, channelId: run.channelId,
    });
    if (!card || (!current && !card.envName) || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/u.test(card.secretRef)) {
      throw new SpaceSecretError("invalid_request", 400, "Name the secret's alias and environment variable");
    }
    const posted = await post(await secretRequestAppend(card, !!current, { id: run.ownerUserId, email: user.email }));
    return { readable: false, ...posted, request: card };
  });

  r.post(HUB_ROUTES.secret_request_fulfill, { auth: HUMAN_SECRET_AUTH }, async ({ c, user }) => {
    const input = await body(c);
    const access = parseSecretAccessRequestCard(input);
    if (access) {
      const { wake, ...changed } = await repo(c).makeAutomatic({ userId: user.id, ...access,
        card: secretCardProof(input.messageId, access) });
      if (wake) await waitUntilOrAwait(c, deliverAgentInboxWakeOrResume(c.env, wake));
      if (typeof input.messageId === "string" && input.messageId.startsWith("secret-access-request:")) {
        await finishSecretCard(c, access.channelId, input.messageId, user.id);
      }
      return changed;
    }
    const card = parseSecretRequestCard(input);
    if (!card) throw new SpaceSecretError("invalid_request", 400, "Invalid secret request");
    const { wake, ...approved } = await repo(c).approve({
      card: secretCardProof(input.messageId, card),
      userId: user.id, runId: card.runId, channelId: card.channelId, secretRef: card.secretRef,
      ...change({ ...input, envName: input.envName ?? card.envName }),
    });
    if (wake) await waitUntilOrAwait(c, deliverAgentInboxWakeOrResume(c.env, wake));
    if (typeof input.messageId === "string" && input.messageId.startsWith("secret-request:")) {
      await finishSecretCard(c, card.channelId, input.messageId, user.id);
    }
    return approved;
  });

  r.post(HUB_ROUTES.secret_request_status, { auth: HUMAN_SECRET_AUTH }, async ({ c, user }) => {
    const input = await body(c);
    const access = parseSecretAccessRequestCard(input);
    if (access) return repo(c).accessStatus({ userId: user.id, ...access });
    const card = parseSecretRequestCard(input);
    if (!card) throw new SpaceSecretError("invalid_request", 400, "Invalid secret request");
    return repo(c).requestStatus({ userId: user.id, runId: card.runId, channelId: card.channelId, secretRef: card.secretRef });
  });
}
