// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAppStoreCardInput {
  readonly kind: string;
  readonly app?: string | undefined;
  readonly previous?: string | undefined;
  readonly next?: string | undefined;
  readonly url?: string | undefined;
  readonly feedbackKind?: string | undefined;
  readonly feedbackId?: string | undefined;
  readonly build?: string | undefined;
  readonly device?: string | undefined;
  readonly os?: string | undefined;
  readonly comment?: string | undefined;
  readonly screenshotCount?: number | undefined;
  readonly productKind?: string | undefined;
  readonly productId?: string | undefined;
}

export interface MbtBlockFold {
  readonly defaultCollapsed: boolean;
  readonly kind: string;
  readonly summary: string;
  readonly updatedAt?: string | undefined;
}

export interface MbtEventCard {
  readonly tone: string;
  readonly provider?: string | undefined;
  readonly title: MbtEventCardWords;
  readonly value?: string | undefined;
  readonly note?: MbtEventCardWords | undefined;
  readonly excerpt?: string | undefined;
  readonly meta: MbtEventCardWords[];
  readonly link?: MbtEventCardLink | undefined;
}

export interface MbtEventCardLink {
  readonly url: string;
  readonly label: MbtEventCardWords;
}

export interface MbtEventCardWords {
  readonly en: string;
  readonly zh: string;
}

export interface MbtFactIdentity {
  readonly factKey: string;
  readonly factRank?: number | undefined;
}

export interface MbtModelLabelEntry {
  readonly id: string;
  readonly displayName?: string | undefined;
}

export interface MbtSpaceFlowFeedFact {
  readonly version: number;
  readonly spaceId: string;
  readonly scope: string;
  readonly updatedAt: string;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
  readonly latest?: MbtSpaceFlowFeedItem | undefined;
  readonly items: MbtSpaceFlowFeedItem[];
}

export interface MbtSpaceFlowFeedItem {
  readonly channelId: string;
  readonly name: string;
  readonly summary?: string | undefined;
  readonly kind: string;
  readonly at: string;
}

export interface MbtSpaceFlowFlushResult {
  readonly body: string;
  readonly hasMetadata: boolean;
  readonly fold?: MbtBlockFold | undefined;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact?: MbtSpaceFlowFeedFact | undefined;
}

export interface MbtSpaceFlowMergeResult {
  readonly body: string;
  readonly fold: MbtBlockFold;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact: MbtSpaceFlowFeedFact;
}

export interface MbtSpacePageFeedFact {
  readonly version: number;
  readonly spaceId: string;
  readonly scope: string;
  readonly updatedAt: string;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
  readonly latest?: MbtSpacePageFeedItem | undefined;
  readonly items: MbtSpacePageFeedItem[];
}

export interface MbtSpacePageFeedItem {
  readonly pageId: string;
  readonly title: string;
  readonly revision: number;
  readonly summary?: string | undefined;
  readonly resultKind?: string | undefined;
  readonly resultText?: string | undefined;
  readonly blockId?: string | undefined;
  readonly blockTitle?: string | undefined;
  readonly at: string;
}

export interface MbtSpacePageFlushResult {
  readonly body: string;
  readonly hasMetadata: boolean;
  readonly fold?: MbtBlockFold | undefined;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact?: MbtSpacePageFeedFact | undefined;
}

export interface MbtSpacePageMergeResult {
  readonly body: string;
  readonly fold: MbtBlockFold;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact: MbtSpacePageFeedFact;
}

export interface MbtWakeDecision {
  readonly terminal: boolean;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
}

export function mergeAgentInstancePresentationJson(currentJson: string, updateJson: string, nowIso: string): string | undefined;

export function compactAgentInstancePresentationForHibernationJson(presentationJson: string): string | undefined;

export function agentMessagePresentationJson(presentationJson: string): string | undefined;

export function initialAgentInstancePresentationJson(messageJson: string, runMetadataJson: string, hasWorkspace: boolean, workspaceJson: string): string | undefined;

export function sanitizeAgentInstancePresentationJson(valueJson: string): string | undefined;

export function normalizeAgentInstanceDurablePresentationJson(inputJson: string): string;

export function agentModelLabel(model: string, hasModels: boolean, models: readonly MbtModelLabelEntry[], existingLabel: string | undefined): string;

export function agentRuntimePresentationJson(rawJson: string): string | undefined;

export function legacyConnectorEventCard(senderId: string | undefined, providerName: string | undefined, body: string): MbtEventCard | undefined;

export function legacyConnectorEventFactIdentity(senderId: string | undefined, providerName: string | undefined, body: string): MbtFactIdentity | undefined;

export function genericConnectorEventCard(providerId: string | undefined, providerName: string | undefined, providerLabel: string, feature: string | undefined, title: string, url: string | undefined, details: readonly string[], excerpt: string | undefined): MbtEventCard;

export function appStoreConnectEventCard(input: MbtAppStoreCardInput): MbtEventCard;

export function flushSpacePageFeedPendingWakeJson(existingMetadataJson: string, at: string, hasCooldownMs: boolean, cooldownMs: number): MbtSpacePageFlushResult;

export function flushSpaceFlowFeedPendingWakeJson(existingMetadataJson: string, at: string, hasCooldownMs: boolean, cooldownMs: number): MbtSpaceFlowFlushResult;

export function mergeSpacePageFeedFactJson(existingMetadataJson: string, inputJson: string): MbtSpacePageMergeResult;

export function mergeSpaceFlowFeedFactJson(existingMetadataJson: string, inputJson: string): MbtSpaceFlowMergeResult;

export function formatSpacePageFeedBody(fact: MbtSpacePageFeedFact): string;

export function formatSpaceFlowFeedBody(fact: MbtSpaceFlowFeedFact): string;

export function spacePageFeedBlockFold(fact: MbtSpacePageFeedFact): MbtBlockFold;

export function spaceFlowFeedBlockFold(fact: MbtSpaceFlowFeedFact): MbtBlockFold;

export function isSpaceLiveSourceMetadataJson(metadataJson: string): boolean;

export function spacePageFeedFactOfJson(metadataJson: string): MbtSpacePageFeedFact | undefined;

export function spaceFlowFeedFactOfJson(metadataJson: string): MbtSpaceFlowFeedFact | undefined;

export function decideSpaceFeedWake(previousLastWokeAt: string | undefined, previousPendingWakeSince: string | undefined, at: string, urgent: boolean, cooldownMs: number): MbtWakeDecision;

export function allowsSpaceFlowFanoutEdge(sourceChannelId: string, sourceChannelMode: string, sourceIsSubscriber: boolean, targetChannelId: string): boolean;

export function legacySpaceFlowFeedMessageId(channelId: string): string;

export function spacePageFeedMessageId(channelId: string): string;

export function spaceFlowFeedMessageId(channelId: string): string;
