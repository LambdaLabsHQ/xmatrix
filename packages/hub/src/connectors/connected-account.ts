import { bingConnectedAccount } from "./actions/bing-webmaster";
import { linear, linearRecord } from "./actions/linear-api";
import { providerJson } from "./http";
import type { ProviderEgress } from "./provider-egress";

type Credentials = Readonly<Record<string, string>>;
type Identify = (credentials: Credentials, egress?: ProviderEgress) => Promise<string | undefined>;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : undefined);

const google: Identify = async credentials => credentials.oauthToken
  ? text((await providerJson("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${credentials.oauthToken}` } })).email)
  : undefined;

const IDENTIFY: Record<string, Identify> = {
  ...Object.fromEntries([
    "google", "googlesearchconsole", "googleadsense", "googleadmob", "googlecalendar",
    "googleanalytics", "googleads", "googlebusinessprofile", "gcp", "googleplay",
  ].map(id => [id, google])),
  linear: async credentials => credentials.oauthToken || credentials.apiKey
    ? text(linearRecord((await linear(credentials, "query { organization { name } }", {})).organization).name) : undefined,
  slack: async credentials => {
    if (!credentials.botToken) return undefined;
    const team = await providerJson("https://slack.com/api/auth.test", { method: "POST", headers: { authorization: `Bearer ${credentials.botToken}` } });
    return team.ok === true ? text(team.team) : undefined;
  },
  notion: async credentials => credentials.integrationToken
    ? text(((await providerJson("https://api.notion.com/v1/users/me", {
      headers: { authorization: `Bearer ${credentials.integrationToken}`, "notion-version": "2022-06-28" },
    })).bot as { workspace_name?: unknown } | undefined)?.workspace_name)
    : undefined,
  bingwebmaster: bingConnectedAccount,
  mail: async credentials => text(credentials.email),
};

export async function connectedAccount(providerId: string, credentials: Credentials, egress?: ProviderEgress): Promise<string | undefined> {
  try { return await IDENTIFY[providerId]?.(credentials, egress); } catch { return undefined; }
}

export const hasConnectedAccount = (providerId: string): boolean => providerId in IDENTIFY;
