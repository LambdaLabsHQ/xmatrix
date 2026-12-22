import type { ConnectorReceiptFix, EventCard } from "@xmatrix/protocol";
import type { AgentRegistrationIdentity } from "./agent-caller";
import type { Env } from "../types";
import type { XActionCapability } from "./x-accounts";
import type { XMediaCapability } from "./x-media";
import type { StripeActionCapability } from "./stripe-accounts";
import type { UpstreamMeter } from "../usage-cost-metering";
import type { ProviderEgress } from "./provider-egress";

export interface ConnectorProvider {
  id: string;
  commands?: ConnectorCommandHandler;
  events?: ConnectorEventSource;
  actions?: Readonly<Record<string, ConnectorAction>>;
  subscriptions?: ConnectorSubscriptionSync;
  verify?: (credentials: Readonly<Record<string, string>>, meter?: UpstreamMeter, egress?: ProviderEgress) => Promise<void>;
}

export interface ConnectorSubscriptionSync {
  seed?(env: Env, input: {
    commandId: string; spaceId: string; channelId: string; actorUserId: string; at: string; sourceRef?: string;
  }): Promise<{ wokenInstanceIds: string[] }>;
  sync?(input: {
    env: Env; spaceId: string; credentials: Readonly<Record<string, string>>;
    source: string; subscribed: boolean; actorUserId: string;
  }): Promise<string | undefined>;
}

export interface ConnectorActionStatement {
  target: string;
  text: string;
}

export interface ConnectorActionContext {
  x?: XActionCapability;
  stripe?: StripeActionCapability;
  appReviewSetup?: import("./app-store-connect-review-setup").ReviewSetupCapability;
  appleCommerce?: { status(bundleId: string): Promise<string> };
  xMedia?: XMediaCapability;
  mailSnapshot?: import("./mail-snapshot-link").MailSnapshotLinks;
  mailAttachments?: import("./gmail-attachments").MailAttachments;
  commandFiles?: import("./gmail-attachments").MailAttachments;
  authorizeWrite?: () => Promise<void>;
  credentials: Readonly<Record<string, string>>;
  googlePlayStorageScope?: boolean;
  gcpWebhookIngressUrl?: () => string;
  egress?: ProviderEgress;
  usage?: UpstreamMeter;
  saveCredentials?: (fields: Readonly<Record<string, string>>) => Promise<void>;
  caller?: { userId: string; agent?: () => Promise<AgentRegistrationIdentity | undefined> };
  teams?: { postMessage(text: string): Promise<void> };
  googleChat?: { postMessage(text: string): Promise<void> };
  discord?: { postMessage(channel: string, text: string): Promise<void> };
  feishu?: { sendMessage(chat: string, text: string): Promise<void> };
  telegram?: { sendMessage(chat: string, text: string): Promise<void> };
  wecom?: { sendMessage(recipient: string, text: string): Promise<void> };
  dingtalk?: {
    readMember(recipient: string): Promise<{ memberId: string; name: string; active: true }>;
    sendMessage(recipient: string, text: string): Promise<{ taskId: number; summary: string }>;
  };
}

export interface ConnectorActionResult {
  summary: string;
  url?: string;
  data?: Readonly<Record<string, unknown>>;
}

export interface ConnectorAction {
  effect: "read" | "write";
  callerOnly?: true;
  requires: readonly string[];
  parse(statement: ConnectorActionStatement): Record<string, string> | string;
  prepare?: (context: ConnectorActionContext, input: Record<string, string>) => Promise<Record<string, string>>;
  execute(context: ConnectorActionContext, input: Record<string, string>): Promise<ConnectorActionResult>;
}

export interface ConnectorCommandInput {
  env: Env;
  channelId: string;
  messageId: string;
  commandMessageId?: string | null;
  body: string;
  attachments?: readonly { id: string }[];
  actorUserId: string;
  senderKind?: "user" | "agent";
  senderId?: string;
  fixes?: ConnectorReceiptFix[];
}

export interface ConnectorCommandHandler {
  accepts(body: string): boolean;
  run(input: ConnectorCommandInput): Promise<void>;
}

export interface ConnectorDelivery {
  rawBody: string;
  headers: Headers;
  url: URL;
  credentials: Readonly<Record<string, string>>;
  egress?: ProviderEgress;
}

export interface ConnectorEvent {
  eventId: string;
  factKey?: string;
  factRank?: number;
  sourceRef: string;
  feature: string;
  summary: string;
  body: string;
  localizedBody?: { zh?: string };
  card: EventCard;
  url?: string;
  data?: Record<string, unknown>;
  subject?: { entity: string; id: string };
}

export type ConnectorDeliveryResult =
  | { ok: true; events: ConnectorEvent[] }
  | { ok: false; status: 400 | 401; error: string }
  | { ok: "respond"; response: Response };

export interface ConnectorEventSource {
  receive(delivery: ConnectorDelivery): Promise<ConnectorDeliveryResult>;
}
