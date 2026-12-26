import {
  clChannelRouteKey,
  clEffectiveShareState,
  clExactChannelIdFromDecodedKey,
  clParseInternalPath,
  clResolveCachedSpaceId,
  clResolveChannelRouteIndex,
  clResolveSpaceRouteKey,
  clRouteChannelTarget,
  clShareSnapshotTag,
  clSpaceRouteKey,
} from "#mbt/voice_workspace_models";
import {
  formatChannelDocumentHash,
  loneMessageReference,
  parseChannelDocumentHash,
  parseShareShortLink,
  unifiedSharePath,
  type ChannelDocumentFragment,
  type ChannelSnapshot,
  type SerializedSpace,
} from "@xmatrix/protocol";
import { allowedInternalAppOrigins, allowedInternalShareOrigins, appAddressOrigin, siteAddressOrigin } from "../../lib/app-address";

export type InternalChannelLink = {
  spaceKey: string | null;
  channelKey: string;
  /** Opaque 12-char `publicId` when parsed from a unified `/f/<seg>` short link. */
  publicId?: string;
  /** Canonical document address parsed from `#section:…`, `#doc:…`, or legacy `#message:…`. */
  documentAddress?: ChannelDocumentFragment;
  messageId?: string;
};

export function channelDocumentPath(
  channel: ChannelSnapshot,
  spaces: SerializedSpace[],
  address?: ChannelDocumentFragment,
): string {
  const base = channelAppPath(channel, spaces);
  return address ? `${base}${formatChannelDocumentHash(address)}` : base;
}

type ChannelShareOverlay = {
  readonly publicId?: string | null;
  readonly publicSlug?: string | null;
  readonly published?: boolean;
  readonly mode?: "open" | "closed";
};

const channelShareOverlay = new WeakMap<ChannelSnapshot, ChannelShareOverlay>();

/**
 * Stable tag for a Channel snapshot's share-relevant fields so React Query scopes
 * `channel-sharing` cache entries to the current catalog snapshot and discards stale
 * or late-arriving responses once a newer snapshot arrives.
 */
export function channelShareSnapshotTag(channel: ChannelSnapshot): string {
  const version = Reflect.get(channel, "version");
  return clShareSnapshotTag(
    version === undefined || version === null ? "" : String(version),
    channel.updatedAt ?? "",
    channel.mode,
    Boolean(channel.published),
    channel.publicSlug !== null && channel.publicSlug !== undefined,
    channel.publicSlug ?? "",
  );
}

/**
 * Checks whether `current` is still the same Channel snapshot base that a pending
 * share read/write started from (prevents late HTTP responses from overwriting a newer
 * catalog snapshot, including ABA toggles with or without explicit version/updatedAt).
 */
export function matchesChannelSnapshotBase(current: ChannelSnapshot, base: ChannelSnapshot): boolean {
  if (current === base) return true;
  const hasMonotonicToken =
    Reflect.get(current, "version") !== undefined
    || Reflect.get(base, "version") !== undefined
    || current.updatedAt !== undefined
    || base.updatedAt !== undefined;
  return hasMonotonicToken && channelShareSnapshotTag(current) === channelShareSnapshotTag(base);
}

/**
 * Records fresh publication/slug/id state returned by `FlowShareDialog` scoped to the exact
 * `ChannelSnapshot` instance it was derived from, so menu, outline, inline-comment, and
 * cross-channel origin links immediately match the Share panel before the next catalog refresh,
 * and automatically yield as soon as any newer `ChannelSnapshot` object arrives.
 */
export function syncChannelShareSnapshot(
  channel: ChannelSnapshot,
  state: ChannelShareOverlay,
): void {
  if (!channel.id) return;
  channelShareOverlay.set(channel, state);
}

export function effectiveChannelShareState(channel: ChannelSnapshot): {
  readonly publicId: string | null;
  readonly publicSlug: string | null;
  readonly published: boolean;
  readonly mode: ChannelSnapshot["mode"];
} {
  const overlay = channelShareOverlay.get(channel);
  const res = clEffectiveShareState(
    overlay !== undefined,
    overlay?.publicId !== undefined && overlay.publicId !== null,
    overlay?.publicId ?? "",
    overlay !== undefined && overlay.publicSlug !== undefined,
    overlay?.publicSlug === null,
    overlay?.publicSlug ?? "",
    overlay !== undefined && overlay.published !== undefined,
    Boolean(overlay?.published),
    overlay?.mode !== undefined,
    overlay?.mode ?? "",
    channel.publicId !== undefined && channel.publicId !== null,
    channel.publicId ?? "",
    channel.publicSlug !== undefined && channel.publicSlug !== null,
    channel.publicSlug ?? "",
    Boolean(channel.published),
    channel.mode,
  );
  return {
    publicId: res.publicId ?? null,
    publicSlug: res.publicSlug ?? null,
    published: res.published,
    mode: res.mode as ChannelSnapshot["mode"],
  };
}

export function absoluteChannelDocumentUrl(
  channel: ChannelSnapshot,
  spaces: SerializedSpace[],
  address?: ChannelDocumentFragment,
  origin?: string,
): string {
  const share = effectiveChannelShareState(channel);
  if (share.publicId) {
    const hash = address ? formatChannelDocumentHash(address) : "";
    return new URL(
      `${unifiedSharePath("channel", {
        publicId: share.publicId,
        publicSlug: share.publicSlug,
        title: channel.name,
        published: share.published,
      })}${hash}`,
      origin ?? siteAddressOrigin(),
    ).toString();
  }
  return new URL(channelDocumentPath(channel, spaces, address), origin ?? appAddressOrigin()).toString();
}

export function absoluteChannelUrl(
  channel: ChannelSnapshot,
  spaces: SerializedSpace[],
  origin?: string,
): string {
  const share = effectiveChannelShareState(channel);
  if (share.publicId) {
    return new URL(
      unifiedSharePath("channel", {
        publicId: share.publicId,
        publicSlug: share.publicSlug,
        title: channel.name,
        published: share.published,
      }),
      origin ?? siteAddressOrigin(),
    ).toString();
  }
  return new URL(channelAppPath(channel, spaces), origin ?? appAddressOrigin()).toString();
}

export function channelAppPath(channel: ChannelSnapshot, spaces: SerializedSpace[]): string {
  return `${spaceAppPath(channel.spaceId, spaces)}/channels/${encodeURIComponent(
    channelRouteKey(channel),
  )}`;
}

export function spaceAppPath(spaceId: string, spaces: SerializedSpace[]): string {
  const space = spaces.find((item) => item.id === spaceId);
  return `/app/${encodeURIComponent(spaceRouteKey(space, spaceId))}`;
}

export function spaceRouteKey(space: SerializedSpace | undefined, fallbackId: string): string {
  return clSpaceRouteKey(space !== undefined, space?.name ?? "", space?.id ?? "", fallbackId);
}

export function channelRouteKey(channel: ChannelSnapshot): string {
  return clChannelRouteKey(channel.name ?? "", channel.id);
}

/** Extract the immutable Channel id embedded by current canonical links. */
export function exactChannelIdFromRouteKey(key: string): string | null {
  return clExactChannelIdFromDecodedKey(decodePathSegment(key)) ?? null;
}

/**
 * What a route's channel key asks for: a Channel by its id, or a legacy route token to resolve. A bare id
 * whose last group starts with "c" is an id, not a token.
 */
export function routeChannelTarget(key: string): { channelId: string; routeToken: null }
  | { channelId: null; routeToken: string } | null {
  const res = clRouteChannelTarget(key, decodePathSegment(key.trim()));
  if (!res.found) return null;
  if (res.channelId !== undefined) return { channelId: res.channelId, routeToken: null };
  return res.routeToken !== undefined ? { channelId: null, routeToken: res.routeToken } : null;
}

export function normalizeRouteKey(value: string): string {
  return decodePathSegment(value).trim().toLowerCase();
}

export function channelTitle(channel: ChannelSnapshot): string {
  return (channel.name || channel.id.slice(0, 10)).replace(/^#/, "");
}

function withDocumentHash(
  base: { spaceKey: string | null; channelKey: string; publicId?: string },
  hash: string,
): InternalChannelLink {
  const documentAddress = appLinkDocumentAddressFromHash(hash);
  return {
    ...base,
    ...(documentAddress ? { documentAddress } : {}),
    messageId: documentAddress && documentAddress.kind !== "section" ? documentAddress.blockId : undefined,
  };
}

export function parseInternalChannelLink(
  href: string,
  currentHref: string,
  allowedOrigins?: readonly string[],
): InternalChannelLink | null {
  const bareReference = loneMessageReference(href);
  if (bareReference?.kind === "channel") {
    return { spaceKey: null, channelKey: bareReference.channelId };
  }

  let url: URL;
  let currentUrl: URL;
  try {
    currentUrl = new URL(currentHref);
    url = new URL(href, currentUrl);
  } catch {
    return null;
  }

  const shareOrigins = allowedOrigins ?? allowedInternalShareOrigins(currentUrl.origin);
  const shortChannel = parseShareShortLink(href, { base: currentHref, allowedOrigins: shareOrigins });
  if (shortChannel?.kind === "channel") {
    return withDocumentHash({ spaceKey: null, channelKey: "", publicId: shortChannel.publicId }, shortChannel.hash);
  }

  if (!allowedInternalAppOrigins(currentUrl.origin).includes(url.origin)) return null;
  const segments = url.pathname.split("/").filter(Boolean).map(decodePathSegment);
  const parsed = clParseInternalPath(segments, url.searchParams.get("channel") ?? "");
  if (!parsed.matched) return null;
  return withDocumentHash({ spaceKey: parsed.spaceKey ?? null, channelKey: parsed.channelKey }, url.hash);
}

export function resolveSpaceRouteKey(spaces: SerializedSpace[], key: string | null): string | null {
  if (!key) return null;
  return clResolveSpaceRouteKey(
    spaces.map((s) => s.id),
    spaces.map((s) => s.name),
    spaces.map((s) => normalizeRouteKey(s.id)),
    spaces.map((s) => normalizeRouteKey(spaceRouteKey(s, s.id))),
    key,
    normalizeRouteKey(key),
  ) ?? null;
}

/** Resolves a route space key against cached channel rows before the Spaces query settles. */
export function resolveCachedSpaceIdForRouteKey(
  channels: readonly ChannelSnapshot[],
  key: string | null,
): string | null {
  if (!key || channels.length === 0) return null;
  return clResolveCachedSpaceId(
    channels.map((c) => c.spaceId),
    channels.map((c) => normalizeRouteKey(c.spaceId)),
    key,
    normalizeRouteKey(key),
  ) ?? null;
}

export function resolveChannelRouteKey(
  channels: ChannelSnapshot[],
  key: string | null,
  spaceId: string | null,
): ChannelSnapshot | null {
  if (!key) return null;
  const idx = clResolveChannelRouteIndex(
    channels.map((c) => c.id),
    channels.map((c) => c.spaceId),
    channels.map((c) => normalizeRouteKey(c.id)),
    channels.map((c) => (c.publicId ? normalizeRouteKey(c.publicId) : "")),
    channels.map((c) => normalizeRouteKey(channelRouteKey(c))),
    key,
    decodePathSegment(key),
    normalizeRouteKey(key),
    spaceId ?? "",
  );
  return idx >= 0 ? channels[idx] ?? null : null;
}

export function appLinkDocumentAddressFromHash(hash: string): ChannelDocumentFragment | undefined {
  return parseChannelDocumentHash(hash) ?? undefined;
}

export function appLinkMessageIdFromHash(hash: string): string | undefined {
  const parsed = parseChannelDocumentHash(hash);
  if (!parsed || parsed.kind === "section") return undefined;
  return parsed.blockId;
}

function decodePathSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
