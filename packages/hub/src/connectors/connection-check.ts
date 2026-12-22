import { verifyTeamsNativeConnection } from "./teams-native";
import { verifyDingTalkNativeConnection } from "./dingtalk-native";
import { verifyTelegramNativeConnection } from "./telegram-native";
import { verifyWeComNativeConnection } from "./wecom-native";
import { getAppConnectorProvider } from "../app-connectors";
import type { Env } from "../types";
import { upstreamMeter } from "../usage-cost-metering";
import { connectionCredentials } from "./connection-credentials";
import { ProviderRequestError } from "./http";
import { providerEgress } from "./provider-egress";
import { connectedAccount, hasConnectedAccount } from "./connected-account";
import { connectorProvider } from "./registry";
import { verifyDiscordNativeConnection } from "./discord-native";
import { verifyFeishuNativeConnection } from "./feishu-native";
import { verifyGoogleChatNativeConnection } from "./googlechat-native";
import { verifyXConnection } from "./x-api";
import { verifyStripeAccounts } from "./stripe-accounts";

const NATIVE_VERIFIERS: Readonly<Record<string, (env: Env, spaceId: string) => Promise<boolean>>> = {
  stripe: verifyStripeAccounts, teams: verifyTeamsNativeConnection, dingtalk: verifyDingTalkNativeConnection,
  wecom: verifyWeComNativeConnection, discord: verifyDiscordNativeConnection, telegram: verifyTelegramNativeConnection,
  feishu: verifyFeishuNativeConnection, googlechat: verifyGoogleChatNativeConnection,
};

export async function verifyConnectorConnection(env: Env, spaceId: string, providerId: string, _commandId?: string): Promise<string | void> {
  const manifest = getAppConnectorProvider(providerId);
  if (!manifest) throw new Error("Unknown app");
  if (providerId === "x") return verifyXConnection(env, spaceId);
  if (await NATIVE_VERIFIERS[providerId]?.(env, spaceId)) return;
  const credentials = await connectionCredentials(env, spaceId, providerId);
  const stripeSignIn = providerId === "stripe" && Boolean(credentials.stripeUserId);
  const missing = (manifest.credentials ?? []).filter(f =>
    f.required && !f.generated && !f.managed && !credentials[f.id] && !(stripeSignIn && f.id === "signingSecret"));
  if (missing.length) throw new Error(`Save ${missing.map(f => f.label).join(", ")} under Credentials`);
  try {
    await connectorProvider(providerId)?.verify?.(
      credentials, upstreamMeter(env, { spaceId, connector: providerId, action: "verify" }), providerEgress(env, providerId),
    );
  } catch (error) {
    if (error instanceof ProviderRequestError) throw new Error(`${manifest.name} refused the credentials: ${error.message}`);
    throw new Error(error instanceof DOMException && error.name === "TimeoutError"
      ? `${manifest.name} did not answer in time` : `${manifest.name} could not be reached`);
  }
}

export async function checkedConnectedAccount(env: Env, spaceId: string, providerId: string): Promise<string | undefined> {
  return hasConnectedAccount(providerId)
    ? connectedAccount(providerId, await connectionCredentials(env, spaceId, providerId), providerEgress(env, providerId)) : undefined;
}
