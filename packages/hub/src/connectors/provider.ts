import type { ConnectorReceiptFix, EventCard } from "@xmatrix/protocol";
import type { AgentRegistrationIdentity } from "./agent-caller";
import type { Env } from "../types";
import type { XActionCapability } from "./x-accounts";
import type { XMediaCapability } from "./x-media";
import type { StripeActionCapability } from "./stripe-accounts";
import type { UpstreamMeter } from "../usage-cost-metering";
import type { ProviderEgress } from "./provider-egress";

/**
 * One provider's Hub-side behavior (docs/design/connector-platform.md §3.1).
 * The shared manifest in `@xmatrix/protocol` stays the data contract; this is
 * what the Hub runs for it. Generic code dispatches through the registry and
 * never branches on a provider id.
 */
export interface ConnectorProvider {
  /** The manifest id this module implements. */
  id: string;
  /** Channel commands (`@<id>:<action> …`), if the provider takes any. */
  commands?: ConnectorCommandHandler;
  /** Inbound deliveries through the per-connection ingress, if any. */
  events?: ConnectorEventSource;
  /** Outbound actions (§3.5), keyed by manifest action id. */
  actions?: Readonly<Record<string, ConnectorAction>>;
  /** Provider-side configuration that follows the Space's subscriptions, if the provider keeps any. */
  subscriptions?: ConnectorSubscriptionSync;
  /** One cheap authenticated provider call proving the stored credentials work; throws when they do not. */
  verify?: (credentials: Readonly<Record<string, string>>, meter?: UpstreamMeter, egress?: ProviderEgress) => Promise<void>;
}

/**
 * Makes the provider's own configuration match whether any Channel in the
 * Space subscribes to a source: before a subscribe is recorded, and after the
 * last Channel unsubscribes. A returned string refuses the subscription.
 */
export interface ConnectorSubscriptionSync {
  /** An event source can seed the Channel once its relation is committed. */
  seed?(env: Env, input: { commandId: string; spaceId: string; channelId: string; actorUserId: string; at: string; sourceRef?: string }):
    Promise<{ wokenInstanceIds: string[] }>;
  sync?(input: { env: Env; spaceId: string; credentials: Readonly<Record<string, string>>; source: string; subscribed: boolean;
    /** The Human the command acts for: its writer, or the owner of the Agent's Run. */
    actorUserId: string }):
    Promise<string | undefined>;
}

/** `@<provider>:<action>:<target> <text…>` after the mention is stripped. */
export interface ConnectorActionStatement {
  target: string;
  /** Everything after the target: the rest of the first line and every later line. */
  text: string;
}

export interface ConnectorActionContext {
  /** X accounts scoped to this caller; grants remain inside the Hub. */
  x?: XActionCapability;
  /** Stripe accounts scoped to this Space's retained OAuth grants; tokens stay inside the Hub. */
  stripe?: StripeActionCapability;
  /** Private App Review setup; the capability keeps credentials in the Hub. */
  appReviewSetup?:import("./app-store-connect-review-setup").ReviewSetupCapability;
  /** Read only commerce notification status scoped by the server to this Channel and caller. */
  appleCommerce?: { status(bundleId:string):Promise<string> };
  /** Channel attachment access and account-bound X video upload receipts. */
  xMedia?: XMediaCapability;
  /** Short-lived Hub URLs that let Composio fetch an approved Gmail draft snapshot too large to send inline. */
  mailSnapshot?: import("./mail-snapshot-link").MailSnapshotLinks;
  /** The files on a Gmail send or reply command, read as its Human through the Channel attachment authority. */
  mailAttachments?: import("./gmail-attachments").MailAttachments;
  /** The files attached to the command message, for an action that takes a request body too large for a command. */
  commandFiles?: import("./gmail-attachments").MailAttachments;
  /** Revalidates current app permission immediately before an outbound write. */
  authorizeWrite?: () => Promise<void>;
  /** The connection's decrypted credential values. */
  credentials: Readonly<Record<string, string>>;
  /** True when this Hub requests Google Play's Cloud Storage read scope (`devstorage.read_only`) on OAuth connect. */
  googlePlayStorageScope?: boolean;
  /** Builds this Space's authenticated GCP Monitoring webhook ingress URL at execution time without exposing secrets in command parameters. */
  gcpWebhookIngressUrl?: () => string;
  /** The relay this provider's calls go through, when the deployment configures one. */
  egress?: ProviderEgress;
  /** Meters the operator-paid upstream calls (Composio) this action makes, to its Space. */
  usage?: UpstreamMeter;
  /**
   * Stores values the provider itself renewed during the call (a web session's rotated cookies) in the same
   * encrypted connection credentials, as the Hub's own write. Only fields the manifest declares are accepted.
   */
  saveCredentials?: (fields: Readonly<Record<string, string>>) => Promise<void>;
  /**
   * Who runs the action: the Human, or an Agent and the user whose Run it is.
   * `agent` resolves the Agent's registration only when an action needs it.
   */
  caller?: { userId: string; agent?: () => Promise<AgentRegistrationIdentity | undefined> };
  /** Hub-authorized native app capability, scoped to one confirmed Google Chat room. */
  teams?: { postMessage(text: string): Promise<void> };
  googleChat?: { postMessage(text: string): Promise<void> };
  /** Shared Discord bot constrained by the current encrypted installation grant and live policy. */
  discord?: { postMessage(channel: string, text: string): Promise<void> };
  /** Company app constrained by current tenant lifecycle and explicitly confirmed group grants. */
  feishu?: { sendMessage(chat: string, text: string): Promise<void> };
  /** Shared company bot constrained to currently confirmed Telegram groups. */
  telegram?: { sendMessage(chat: string, text: string): Promise<void> };
  /** Direct member recipient selected by a Human admin; native tokens never enter action credentials. */
  wecom?: { sendMessage(recipient: string, text: string): Promise<void> };
  dingtalk?: {
    readMember(recipient: string): Promise<{ memberId: string; name: string; active: true }>;
    sendMessage(recipient: string, text: string): Promise<{ taskId: number; summary: string }>;
  };
}

export interface ConnectorActionResult {
  summary: string;
  url?: string;
  /** Optional structured JSON fields returned alongside `summary` for typed Norn `Actions.read` consumers. */
  data?: Readonly<Record<string, unknown>>;
}

export interface ConnectorAction {
  effect: "read" | "write";
  /**
   * A write whose result is a capability for its caller alone (an upload URL anyone could use). It runs only as
   * a call, where the app permission allows writes without asking, and its Channel receipt is always masked.
   */
  callerOnly?: true;
  /** Credential fields the action cannot run without. */
  requires: readonly string[];
  /** Validates the statement before any provider call; a string is the reason it is invalid. */
  parse(statement: ConnectorActionStatement): Record<string, string> | string;
  /** Freeze the provider destination and preview before asking a Human. */
  prepare?: (context: ConnectorActionContext, input: Record<string, string>) => Promise<Record<string, string>>;
  execute(context: ConnectorActionContext, input: Record<string, string>): Promise<ConnectorActionResult>;
}

/** A Human-authored message, after its Authority commit, that may be a command. */
export interface ConnectorCommandInput {
  env: Env;
  channelId: string;
  messageId: string;
  /** The original command for a later attempt; null publishes an unthreaded decision with no retained message reference. */
  commandMessageId?: string | null;
  body: string;
  /** The files on the command message, as committed. */
  attachments?: readonly { id: string }[];
  actorUserId: string;
  /** Who wrote the message; an Agent runs write actions only where the Channel allows it. */
  senderKind?: "user" | "agent";
  /** The Agent Instance when an Agent wrote it. */
  senderId?: string;
  /** Collects the fixes a person can make for statements that stopped, for the command's receipt. */
  fixes?: ConnectorReceiptFix[];
}

export interface ConnectorCommandHandler {
  /**
   * Whether the message's leading statement is a command this provider runs.
   * Cheap and pure: it decides whether the post-commit hook schedules any work.
   */
  accepts(body: string): boolean;
  run(input: ConnectorCommandInput): Promise<void>;
}

/** One delivery as the ingress received it, after the ingress key matched. */
export interface ConnectorDelivery {
  rawBody: string;
  headers: Headers;
  url: URL;
  /** The connection's decrypted credential values. */
  credentials: Readonly<Record<string, string>>;
  /** The relay this provider's calls go through, when the deployment configures one. */
  egress?: ProviderEgress;
}

/** A provider event in the one shape routing, messages and programs read. */
export interface ConnectorEvent {
  /** Stable per delivery: message ids dedupe on it. */
  eventId: string;
  /**
   * Optional stable entity key for stateful external facts (e.g. Vercel deployment id,
   * Sentry issue id, Stripe object id, GitHub release id, App Store Connect commerce resource).
   * When set, Channel delivery updates one fact block in place instead of appending a new log row.
   */
  factKey?: string;
  /**
   * Optional monotonic lifecycle rank paired with `factKey` (e.g. created=10,
   * prereleased=20, published=30). Out-of-order stale webhook deliveries with a
   * lower rank never overwrite a newer state.
   */
  factRank?: number;
  /** Lower-case source ref a Channel subscribes to, e.g. `webhook:deploys`. */
  sourceRef: string;
  /** One of the manifest's `events.features` ids. */
  feature: string;
  /** One line, said to the programs that wait for the event. */
  summary: string;
  /** Bounded markdown posted to subscribed Channels. Untrusted content. */
  body: string;
  /** The same message in another language a Space can choose; a Space set to it gets this instead of `body`. */
  localizedBody?: { zh?: string };
  /** What the Web draws in place of `body` (EVENT_CARD_METADATA_KEY); required on every ConnectorEvent so inbound bypasses are unrepresentable. `body` stays what Agents, search and notifications read. */
  card: EventCard;
  url?: string;
  /** Optional structured payload fields forwarded to Norn `Events` streams. */
  data?: Record<string, unknown>;
  /**
   * The provider object the event is about, for a provider whose one delivery
   * serves several connections that may each read different things (Linear):
   * each connection takes it only if its own grant reads this object.
   */
  subject?: { entity: string; id: string };
}

export type ConnectorDeliveryResult =
  | { ok: true; events: ConnectorEvent[] }
  /** The delivery is not this provider's to accept; nothing is written. */
  | { ok: false; status: 400 | 401; error: string }
  /** A provider handshake the ingress answers directly (e.g. URL verification). */
  | { ok: "respond"; response: Response };

export interface ConnectorEventSource {
  /**
   * Authenticates and normalizes one delivery. Pure apart from Web Crypto:
   * it never reads Hub state, so fixture tests drive it directly.
   */
  receive(delivery: ConnectorDelivery): Promise<ConnectorDeliveryResult>;
}
