import { ControlError } from "@xmatrix/db";
import {
  ONBOARDING_MESSAGE_KIND,
  onboardingLocale,
  parseHarnessInventory,
  type AgentRegistrationSummary,
  type OnboardingLocale,
  type OnboardingStage,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { listAgentRegistrations } from "./agent-registrations";
import { deterministicConversationId } from "./deterministic-id";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { postgresMessageExists, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { productAgentSystemNoticeSenderSnapshot } from "./product-agent-mention-authority-adapter";
import { dispatchProductMessageAppend } from "./product-message-append";
import { hubRouter, PRIVATE_NO_STORE as NO_STORE, readJsonObjectOrNull } from "./route-helpers";
import { channelSpaceId, createChannel, getSpace, personalSpaceId } from "./spaces";
import type { Env } from "./types";
import { readLocalePreference } from "./user-preference-postgres-authority";
import { isRegisteredXMatrixAiEnabled, runRegisteredXMatrixAiInFlow } from "./xmatrix-ai-flow-runtime";
import { XMATRIX_SYSTEM_AVATAR_URL, XMATRIX_SYSTEM_LABEL } from "./xmatrix-system-identity";

const WELCOME: Record<OnboardingLocale, {
  name: string; bringAgents: string; agentsIn: (handles: string[]) => string; connectAgents: string;
}> = {
  en: {
    name: "Welcome to xMatrix",
    bringAgents: "Bring your agents into xMatrix. They keep running on your own computer: open xmatrix.page there, "
      + "sign in and run the one command it shows, or download the desktop app.",
    agentsIn: (handles) => `${handles.join(", ")} ${handles.length === 1 ? "is" : "are"} in. `
      + `Mention ${handles.length === 1 ? "it" : "one"} here to give ${handles.length === 1 ? "it" : "them"} work.`,
    connectAgents: "No agent can answer here yet: agents run on your own computer. Open xmatrix.page there, "
      + "sign in and run the one command it shows, or download the desktop app. Once an Agent is in, mention it with your question.",
  },
  zh: {
    name: "欢迎来到 xMatrix",
    bringAgents: "把你的 Agent 带进 xMatrix。它们照常在你自己的电脑上运行：在那台电脑上打开 xmatrix.page，"
      + "登录后运行页面上的那条命令，或者下载桌面 App。",
    agentsIn: (handles) => `${handles.join("、")} 已接入。在这里 @ ${handles.length === 1 ? "它" : "其中一个"}就能派活。`,
    connectAgents: "这里还没有 Agent 能回复：Agent 运行在你自己的电脑上。在那台电脑上打开 xmatrix.page，"
      + "登录后运行页面上的那条命令，或者下载桌面 App。接好后，用 @ 点名 Agent 并带上你的问题。",
  },
};

const welcomeConversationId = (personalId: string) => deterministicConversationId("welcome-conversation", personalId);

export function registerWelcomeRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: NO_STORE });
  r.post("/api/spaces/:spaceId/welcome", { auth: "human" }, async ({ c, user: owner }) => {
    const spaceId = c.req.param("spaceId");
    const request = await readJsonObjectOrNull(c);
    const words = WELCOME[onboardingLocale(typeof request?.locale === "string" ? request.locale : null)];
    if (spaceId !== await personalSpaceId(owner.id)) return { channelId: null };
    const principal = { kind: "user" as const, id: owner.id };
    await getSpace(c.env, { spaceId, principal });
    const channelId = await welcomeConversationId(spaceId);
    try {
      await createChannel(c.env, {
        commandId: `welcome-conversation:${spaceId}`, channelId, spaceId,
        name: words.name, mode: "closed", principal, metadata: { welcome: true },
      });
    } catch (error) {
      if (!(error instanceof ControlError && error.status === 409)) throw error;
    }
    const senderSnapshot = {
      identityId: `user:${owner.id}`, kind: "user", userId: owner.id, email: owner.email,
      label: XMATRIX_SYSTEM_LABEL, name: XMATRIX_SYSTEM_LABEL, avatarUrl: XMATRIX_SYSTEM_AVATAR_URL,
    };
    const postStep = (stage: OnboardingStage, body: string) => appendOnboardingStep(c.env, {
      ownerUserId: owner.id, channelId, stage, body, senderSnapshot,
      messageId: `system:welcome:${channelId}:${stage}`, commandId: `product:welcome:${channelId}:${stage}`,
    });
    await postStep("bring-agents", words.bringAgents);
    const handles = await enabledAgentHandles(c.env, owner.id, spaceId);
    if (handles.length > 0) await postStep("agents-in", words.agentsIn(handles));
    return { channelId };
  });
}

export async function isOwnWelcomeConversation(channelId: string, userId: string): Promise<boolean> {
  return channelId === await welcomeConversationId(await personalSpaceId(userId));
}

export async function guideAgentlessMessage(
  env: Env,
  input: {
    channelId: string;
    messageId: string;
    body: string;
    actorUserId: string;
    summon?: boolean;
    /** When `false`, ordinary non-welcome Flows stay quiet instead of posting static `connect-agents` when AI is disabled. */
    allowStaticFallback?: boolean;
  },
  deps: {
    resolveSpaceId?: typeof channelSpaceId;
    listHandles?: typeof enabledAgentHandles;
    runAi?: typeof runRegisteredXMatrixAiInFlow;
    readLocale?: typeof readLocalePreference;
    appendStep?: typeof appendOnboardingStep;
  } = {},
): Promise<boolean> {
  if (!input.summon && input.allowStaticFallback === false && !deps.runAi && !isRegisteredXMatrixAiEnabled(env)) {
    return false;
  }
  const spaceId = await (deps.resolveSpaceId ?? channelSpaceId)(env, input.channelId);
  if ((await (deps.listHandles ?? enabledAgentHandles)(env, input.actorUserId, spaceId)).length > 0) return false;
  // An explicit BYO agent summon (e.g. `@codex read pricing page`) that failed with
  // `registration_not_found` must never invoke commercial AI or reserve AI Credits.
  if (!input.summon) {
    const aiResult = await (deps.runAi ?? runRegisteredXMatrixAiInFlow)({
      env,
      channelId: input.channelId,
      messageId: input.messageId,
      body: input.body,
      actorUserId: input.actorUserId,
    }).catch(() => ({ handled: false as const }));
    if (aiResult.handled) return true;
  }
  if (input.allowStaticFallback === false) return false;
  const saved = await (deps.readLocale ?? readLocalePreference)(env, { spaceId, userId: input.actorUserId })
    .then((preference) => preference.displayLocale, () => null);
  const words = WELCOME[saved ? onboardingLocale(saved) : /\p{Script=Han}/u.test(input.body) ? "zh" : "en"];
  const key = input.summon ? `${input.channelId}:${input.messageId}` : input.channelId;
  await (deps.appendStep ?? appendOnboardingStep)(env, {
    ownerUserId: input.actorUserId, channelId: input.channelId, stage: "connect-agents",
    body: words.connectAgents, replyToMessageId: input.messageId,
    messageId: `system:connect-agents:${key}`, commandId: `product:connect-agents:${key}`,
    senderSnapshot: productAgentSystemNoticeSenderSnapshot(input.actorUserId),
  });
  return true;
}

async function appendOnboardingStep(env: Env, step: {
  ownerUserId: string; channelId: string; stage: OnboardingStage; body: string;
  messageId: string; commandId: string; senderSnapshot: Record<string, string>; replyToMessageId?: string;
}): Promise<void> {
  const { channelId, messageId, stage } = step;
  const written = () => withPostgresMessageRequestScope(env, (scope) => postgresMessageExists(env, {
    channelId, messageId, principal: { kind: "user", id: step.ownerUserId },
  }, scope));
  if (await written()) return;
  const response = await dispatchProductMessageAppend(env, channelId, {
    commandId: step.commandId, messageId, channelId, body: step.body,
    messageKind: ONBOARDING_MESSAGE_KIND,
    principal: { kind: "user", id: step.ownerUserId },
    senderSnapshot: step.senderSnapshot,
    residual: {
      appMetadata: { kind: ONBOARDING_MESSAGE_KIND, stage, xmatrixProvenance: "system_fact", xmatrixSystemNotice: true },
      ...(step.replyToMessageId ? { replyToMessageId: step.replyToMessageId } : {}),
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    if (response.status === 409) {
      const failure = JSON.parse(detail);
      if (["idempotency_conflict", "message_exists", "message_sequence_reservation_invalid"].includes(failure.code) && await written()) return;
    }
    throw new Error(`welcome ${stage} message failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
}

async function enabledAgentHandles(env: Env, ownerUserId: string, spaceId: string): Promise<string[]> {
  const daemons = await listOwnerMachineDaemons(machineRepository(env), ownerUserId);
  const signedOut = new Set(daemons.flatMap((daemon) => {
    const metadata = daemon.metadata as Record<string, unknown> | undefined;
    return (parseHarnessInventory(metadata?.harnesses)?.items ?? [])
      .filter((item) => item.login === "signed_out")
      .map((item) => `${daemon.userId}\0${daemon.machineId}\0${item.id}`);
  }));
  const handles = new Set<string>();
  let cursor: string | null | undefined;
  do {
    const page = await listAgentRegistrations(env, { actorUserId: ownerUserId, spaceId, cursor, limit: 200 });
    for (const registration of page.registrations as AgentRegistrationSummary[]) {
      const { key } = registration;
      if (registration.state === "enabled" && !signedOut.has(`${key.ownerUserId}\0${key.machineId}\0${key.harness}`)) {
        handles.add(`@${registration.displayName}`);
      }
    }
    cursor = page.cursor;
  } while (cursor);
  return [...handles];
}
