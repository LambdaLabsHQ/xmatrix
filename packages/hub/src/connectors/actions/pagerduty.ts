import { createDeclarativeGatewayActions, gatewayRoutes } from "../gateway";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { requireText } from "./common";
import { pagerDutyApiOrigin } from "../pagerduty-oauth";
import { pagerDutyHeaders, PAGERDUTY_READ_INCIDENT } from "./pagerduty-context";

const INCIDENT = /^[A-Za-z0-9]{1,32}$/u;

function statusAction(status: "acknowledged" | "resolved", verb: string): ConnectorAction {
  return {
    effect: "write", requires: ["apiKey|oauthToken"],
    parse: s => INCIDENT.test(s.target) ? { incident: s.target.toUpperCase() } : `name an incident id: @pagerduty:${verb}:Q1ABC2DEF`,
    async execute({ credentials }, input) {
      await providerJson(`${pagerDutyApiOrigin(credentials)}/incidents/${encodeURIComponent(input.incident!)}`, {
        method: "PUT", headers: pagerDutyHeaders(credentials, true), json: { incident: { type: "incident_reference", status } },
      });
      return { summary: `Incident ${input.incident} ${status}` };
    },
  };
}

const PD_GATEWAY = createDeclarativeGatewayActions({
  providerId: "pagerduty",
  providerName: "PagerDuty",
  requires: ["apiKey|oauthToken"],
  resolveUrl: (credentials, path) => providerUrl(pagerDutyApiOrigin(credentials), path),
  headers: (credentials, effect) => pagerDutyHeaders(credentials, effect === "write"),
  omitOutputKey: key => /^(?:email|avatar_url|contact_methods|notification_rules|phone_number)$/iu.test(key),
  recipes: ["User contact-method endpoints (`/users`) and personal emails/phones are excluded."],
  routes: gatewayRoutes([
    ["/incidents", "List incidents (`?statuses[]=triggered&limit=25`)"],
    ["/incidents/{id}", "Read one PagerDuty incident"],
    ["PUT", "/incidents/{id}", "write", "Update incident status, urgency, or escalation"],
    ["/incidents/{id}/notes", "List incident notes"],
    ["POST", "/incidents/{id}/notes", "write", "Add a note to an incident", { snapshotPath: null }],
    ["/incidents/{id}/alerts", "List alerts grouped under an incident"],
    ["/services", "List PagerDuty services"],
    ["/services/{id}", "Read one PagerDuty service"],
    ["/oncalls", "List active on-call shifts (without contact PII)"],
    ["/schedules", "List on-call schedules"],
    ["/escalation_policies", "List escalation policies"],
  ]),
});

export const PAGERDUTY_ACTIONS: Record<string, ConnectorAction> = {
  ...PD_GATEWAY,
  read_incident: PAGERDUTY_READ_INCIDENT,
  acknowledge: statusAction("acknowledged", "acknowledge"),
  resolve: statusAction("resolved", "resolve"),
  note: {
    effect: "write", requires: ["apiKey|oauthToken"],
    parse(s) {
      if (!INCIDENT.test(s.target)) return "name an incident id: @pagerduty:note:Q1ABC2DEF <text>";
      const text = requireText(s);
      return text ? { incident: s.target.toUpperCase(), text } : "write the note after the incident id";
    },
    async execute({ credentials }, input) {
      await providerJson(`${pagerDutyApiOrigin(credentials)}/incidents/${encodeURIComponent(input.incident!)}/notes`, {
        method: "POST", headers: pagerDutyHeaders(credentials, true), json: { note: { content: input.text } },
      });
      return { summary: `Added a note to incident ${input.incident}` };
    },
  },
};

export async function verifyPagerDuty(credentials: Readonly<Record<string, string>>): Promise<void> {
  if (!credentials.apiKey && !credentials.oauthToken) {
    if (credentials.webhookSecret) return;
    throw new ProviderRequestError(400, "PagerDuty needs OAuth, an API key, or a webhook signing secret");
  }
  const result = await providerJson(`${pagerDutyApiOrigin(credentials)}/abilities`, { headers: pagerDutyHeaders(credentials) });
  if (!Array.isArray(result.abilities) || !result.abilities.every(v => typeof v === "string")) {
    throw new ProviderRequestError(502, "PagerDuty did not confirm account abilities");
  }
}
