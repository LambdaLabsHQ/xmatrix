import { trimOuterChar } from "@xmatrix/core-mbt";
import {
  formatChannelDocumentHash,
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
  const slug = channel.publicSlug === null || channel.publicSlug === undefined ? "null" : `s:${channel.publicSlug}`;
  return `${version ?? ""}|${channel.updatedAt ?? ""}|${channel.mode}|${channel.published ? "1" : "0"}|${slug}`;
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
  const publicId = overlay?.publicId ?? channel.publicId ?? null;
  const publicSlug = overlay && overlay.publicSlug !== undefined
    ? overlay.publicSlug
    : (channel.publicSlug ?? null);
  const mode = overlay?.mode ?? channel.mode;
  const published = Boolean(overlay && overlay.published !== undefined ? overlay.published : channel.published)
    && mode === "open";
  return { publicId, publicSlug, published, mode };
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
    channelRouteKey(channel)
  )}`;
}

export function spaceAppPath(spaceId: string, spaces: SerializedSpace[]): string {
  const space = spaces.find((item) => item.id === spaceId);
  return `/app/${encodeURIComponent(spaceRouteKey(space, spaceId))}`;
}

export function spaceRouteKey(space: SerializedSpace | undefined, fallbackId: string): string {
  const label = slugForRoute(space?.name || "space");
  return `${label}-${entityToken(space?.id || fallbackId, "s")}`;
}

export function channelRouteKey(channel: ChannelSnapshot): string {
  const label = slugForRoute(channelTitle(channel) || "channel");
  return `${label}--${channel.id}`;
}

/** Extract the immutable Channel id embedded by current canonical links. */
export function exactChannelIdFromRouteKey(key: string): string | null {
  const decoded = decodePathSegment(key).trim();
  const separator = decoded.indexOf("--");
  if (separator < 0) return null;
  return decoded.slice(separator + 2).trim() || null;
}

// A Channel's own id, as a page names its conversation (`?conversation=<id>`).
const CHANNEL_ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * What a route's channel key asks for: a Channel by its id, or a legacy route token to resolve. A bare id
 * whose last group starts with "c" is an id, not a token.
 */
export function routeChannelTarget(key: string): { channelId: string; routeToken: null }
  | { channelId: null; routeToken: string } | null {
  const trimmed = key.trim();
  if (!trimmed) return null;
  const exact = exactChannelIdFromRouteKey(trimmed);
  if (exact) return { channelId: exact, routeToken: null };
  if (CHANNEL_ID_SHAPE.test(trimmed)) return { channelId: trimmed, routeToken: null };
  const routeToken = routeEntityTokenFromKey(trimmed, "c");
  return routeToken ? { channelId: null, routeToken } : { channelId: trimmed, routeToken: null };
}

export function routeEntityTokenFromKey(key: string, prefix: "s" | "c"): string | null {
  const match = key.match(new RegExp(`(?:^|-)${prefix}([a-z0-9]{8,12})$`));
  return match ? `${prefix}${match[1]}` : null;
}

const HEX_ONLY_RE = /^[0-9a-f]+$/u;

export function entityToken(id: string, prefix: "s" | "c"): string {
  const compact = id.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  if (!compact) return `${prefix}unknown`;
  if (!HEX_ONLY_RE.test(compact)) return `${prefix}${compact.slice(0, 10)}`;

  try {
    return `${prefix}${BigInt(`0x${compact}`).toString(36).slice(0, 10)}`;
  } catch {
    return `${prefix}${compact.slice(0, 10)}`;
  }
}

export function slugForRoute(value: string): string {
  const slug = trimOuterChar(
    value
      .trim()
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
  return slug || "untitled";
}

export function normalizeRouteKey(value: string): string {
  return decodePathSegment(value).trim().toLowerCase();
}

export function channelTitle(channel: ChannelSnapshot): string {
  return (channel.name || channel.id.slice(0, 10)).replace(/^#/, "");
}

export function parseInternalChannelLink(
  href: string,
  currentHref: string,
  allowedOrigins?: readonly string[],
): InternalChannelLink | null {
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
    const documentAddress = appLinkDocumentAddressFromHash(shortChannel.hash);
    return {
      spaceKey: null,
      channelKey: "",
      publicId: shortChannel.publicId,
      ...(documentAddress ? { documentAddress } : {}),
      messageId: documentAddress && documentAddress.kind !== "section" ? documentAddress.blockId : undefined,
    };
  }

  if (!allowedInternalAppOrigins(currentUrl.origin).includes(url.origin)) return null;
  const segments = url.pathname.split("/").filter(Boolean).map(decodePathSegment);
  // The short address an Agent or the CLI writes: `/channels/<channel id>`, no Space.
  if ((segments[0] === "channels" || segments[0] === "c") && segments.length === 2) {
    const channelKey = segments[1]?.trim();
    if (!channelKey) return null;
    const documentAddress = appLinkDocumentAddressFromHash(url.hash);
    return {
      spaceKey: null,
      channelKey,
      ...(documentAddress ? { documentAddress } : {}),
      messageId: documentAddress && documentAddress.kind !== "section" ? documentAddress.blockId : undefined,
    };
  }
  if (segments[0] !== "app") return null;

  const spaceKey = segments[1] || null;
  const channelSegment = segments[2];
  const channelKey =
    channelSegment === "channels" || channelSegment === "c"
      ? segments[3]?.trim()
      : url.searchParams.get("channel")?.trim();
  if (!channelKey) return null;

  const documentAddress = appLinkDocumentAddressFromHash(url.hash);
  return {
    spaceKey,
    channelKey,
    ...(documentAddress ? { documentAddress } : {}),
    messageId: documentAddress && documentAddress.kind !== "section" ? documentAddress.blockId : undefined,
  };
}

export function resolveSpaceRouteKey(spaces: SerializedSpace[], key: string | null): string | null {
  if (!key) return null;
  const normalizedKey = normalizeRouteKey(key);
  const direct = spaces.find((space) => space.id === key || normalizeRouteKey(space.id) === normalizedKey);
  if (direct) return direct.id;

  const exact = spaces.find((space) => normalizeRouteKey(spaceRouteKey(space, space.id)) === normalizedKey);
  if (exact) return exact.id;

  const token = routeEntityTokenFromKey(normalizedKey, "s");
  if (!token) return null;
  return spaces.find((space) => entityToken(space.id, "s") === token)?.id || null;
}

/** Resolves a route space key against cached channel rows before the Spaces query settles. */
export function resolveCachedSpaceIdForRouteKey(
  channels: readonly ChannelSnapshot[],
  key: string | null,
): string | null {
  if (!key || channels.length === 0) return null;
  const normalizedKey = normalizeRouteKey(key);
  const direct = channels.find((channel) => channel.spaceId === key || normalizeRouteKey(channel.spaceId) === normalizedKey);
  if (direct) return direct.spaceId;
  const token = routeEntityTokenFromKey(normalizedKey, "s");
  if (!token) return null;
  return channels.find((channel) => entityToken(channel.spaceId, "s") === token)?.spaceId || null;
}

export function resolveChannelRouteKey(
  channels: ChannelSnapshot[],
  key: string | null,
  spaceId: string | null
): ChannelSnapshot | null {
  if (!key) return null;
  const scopedChannels = spaceId
    ? channels.filter((channel) => channel.spaceId === spaceId)
    : channels;
  const normalizedKey = normalizeRouteKey(key);
  const direct = scopedChannels.find(
    (channel) =>
      channel.id === key
      || normalizeRouteKey(channel.id) === normalizedKey
      || (channel.publicId && normalizeRouteKey(channel.publicId) === normalizedKey)
  );
  if (direct) return direct;

  const exactChannelId = exactChannelIdFromRouteKey(key);
  if (exactChannelId) {
    const exactIdMatch = scopedChannels.find((channel) => channel.id === exactChannelId);
    if (exactIdMatch) return exactIdMatch;
  }

  const exact = scopedChannels.find(
    (channel) => normalizeRouteKey(channelRouteKey(channel)) === normalizedKey
  );
  if (exact) return exact;

  const token = routeEntityTokenFromKey(normalizedKey, "c");
  if (!token) return null;
  return scopedChannels.find((channel) => entityToken(channel.id, "c") === token) || null;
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
