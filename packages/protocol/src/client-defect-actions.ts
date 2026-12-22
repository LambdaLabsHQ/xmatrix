import {
  clientDefectAction as mbtClientDefectAction,
  parseClientDefectReportJson,
} from "#mbt/authority_mentions";
import { encodeMbtSentinelJson } from "./plain-record.js";

/**
 * What a person was doing when the browser failed: the headline `describeError`
 * shows and the one fact a browser defect report carries about it. The set is
 * closed because the report crosses a trust boundary: the web Worker writes it
 * to error reporting from an unauthenticated request, and the Hub reads it back
 * to Agents. Only these exact sentences pass; any other text stays private.
 * The web types its actions with this set, so a new one is added here.
 */
export type ClientDefectAction =
  | "Couldn't accept the invite"
  | "Couldn't add local directory"
  | "Couldn't add the agent to this Space"
  | "Couldn't answer the app's request"
  | "Couldn't answer the connection request"
  | "Couldn't apply this revision"
  | "Couldn't approve the terminal sign-in"
  | "Couldn't attach the file"
  | "Couldn't cancel deletion"
  | "Couldn't change automatic assignment"
  | "Couldn't change notifications"
  | "Couldn't change the GitHub account"
  | "Couldn't change these secrets"
  | "Couldn't change two-step verification"
  | "Couldn't change who can join"
  | "Couldn't change who can read this page"
  | "Couldn't change who edits this page"
  | "Couldn't check deletion requirements"
  | "Couldn't check deletion status"
  | "Couldn't check the app"
  | "Couldn't check whether this app is up to date"
  | "Couldn't complete the purchase"
  | "Couldn't confirm the recovery"
  | "Couldn't confirm the transfer"
  | "Couldn't connect the app"
  | "Couldn't create the Space"
  | "Couldn't create the invite code"
  | "Couldn't create the page"
  | "Couldn't decide this request"
  | "Couldn't decline the sign-in"
  | "Couldn't delegate the request"
  | "Couldn't delete secret"
  | "Couldn't delete the account"
  | "Couldn't delete the Space"
  | "Couldn't delete the evaluator lineage"
  | "Couldn't delete this page"
  | "Couldn't delete your account"
  | "Couldn't disable the agent"
  | "Couldn't disconnect the app"
  | "Couldn't discover local agents"
  | "Couldn't hand the session to your terminal"
  | "Couldn't hand this conversation to support"
  | "Couldn't import workspace"
  | "Couldn't install xMatrix update"
  | "Couldn't issue the Pro code"
  | "Couldn't join this Space"
  | "Couldn't leave the Space"
  | "Couldn't link the room"
  | "Couldn't start Codex Voice"
  | "Couldn't load Codex voices"
  | "Couldn't load App Store products"
  | "Couldn't load Automations"
  | "Couldn't load GitHub accounts"
  | "Couldn't load Google Play subscriptions"
  | "Couldn't load app actions"
  | "Couldn't load app connections"
  | "Couldn't load apps"
  | "Couldn't load channels"
  | "Couldn't load earlier messages"
  | "Couldn't load launch targets"
  | "Couldn't load messages"
  | "Couldn't load platform data"
  | "Couldn't load registered locations"
  | "Couldn't load routing decisions"
  | "Couldn't load secrets"
  | "Couldn't load the agent list"
  | "Couldn't load the credentials"
  | "Couldn't load this access request"
  | "Couldn't load this agent"
  | "Couldn't load this file"
  | "Couldn't load this secret request"
  | "Couldn't load transfer proposals"
  | "Couldn't load your Spaces"
  | "Couldn't load your workspace"
  | "Couldn't move this Space to pages"
  | "Couldn't move this page"
  | "Couldn't name this machine"
  | "Couldn't open the thread"
  | "Couldn't open this channel link"
  | "Couldn't open this invite"
  | "Couldn't open this page link"
  | "Couldn't prepare a setup command"
  | "Couldn't prepare the message"
  | "Couldn't propose the move"
  | "Couldn't read the app's request"
  | "Couldn't read the settings on this card"
  | "Couldn't read this machine's name"
  | "Couldn't read this support handoff"
  | "Couldn't read your daemon logs"
  | "Couldn't record your decision"
  | "Couldn't redeem the Pro code"
  | "Couldn't refresh the local daemon session"
  | "Couldn't remove local directory"
  | "Couldn't remove the Machine"
  | "Couldn't remove the app"
  | "Couldn't remove your photo"
  | "Couldn't rename the Machine"
  | "Couldn't rename the Space"
  | "Couldn't rename the channel"
  | "Couldn't rename the page"
  | "Couldn't request the sign-in"
  | "Couldn't request the sign-out"
  | "Couldn't request the summary"
  | "Couldn't restart the Agent"
  | "Couldn't restore the Space"
  | "Couldn't restore the purchase"
  | "Couldn't run it again"
  | "Couldn't run the Automation"
  | "Couldn't save secret"
  | "Couldn't save setup status"
  | "Couldn't save the app settings"
  | "Couldn't save the credentials"
  | "Couldn't save the harness switch"
  | "Couldn't save the secret"
  | "Couldn't save the setting"
  | "Couldn't send that to the machine"
  | "Couldn't send the answer to the person"
  | "Couldn't send the invite"
  | "Couldn't send the message"
  | "Couldn't send the question"
  | "Couldn't send the request to the Agent"
  | "Couldn't send your answer"
  | "Couldn't share this page"
  | "Couldn't show this screen"
  | "Couldn't sign in to the service"
  | "Couldn't sign you in"
  | "Couldn't start drafting pages"
  | "Couldn't start the Agent"
  | "Couldn't start the conversation"
  | "Couldn't stop sharing this page"
  | "Couldn't stop the Agent"
  | "Couldn't switch environments"
  | "Couldn't take the request back"
  | "Couldn't undo the Agent's change"
  | "Couldn't update member permissions"
  | "Couldn't update the Automation"
  | "Couldn't update the agent"
  | "Couldn't update the member"
  | "Couldn't update the message"
  | "Couldn't update your photo"
  | "Couldn't update your profile"
  | "Couldn't upload the file"
  | "Couldn't use that folder"
  | "Couldn't withdraw support access"
  | "That didn't work";

export interface ClientDefectReport {
  action: ClientDefectAction;
  name: string;
  code?: string;
  stack: string;
}

/** One defect as a browser sends it; anything else is not reported. */
export function parseClientDefectReport(value: unknown): ClientDefectReport | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const parsed = parseClientDefectReportJson(encodeMbtSentinelJson(value));
  if (!parsed) return undefined;
  return parsed.code !== undefined
    ? { action: parsed.action as ClientDefectAction, name: parsed.name, code: parsed.code, stack: parsed.stack }
    : { action: parsed.action as ClientDefectAction, name: parsed.name, stack: parsed.stack };
}

/** The action `value` names exactly, or undefined. */
export function clientDefectAction(value: unknown): ClientDefectAction | undefined {
  return typeof value === "string"
    ? (mbtClientDefectAction(value) as ClientDefectAction | undefined)
    : undefined;
}
